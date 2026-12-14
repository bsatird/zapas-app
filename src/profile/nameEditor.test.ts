import { createNameEditor } from './nameEditor';

function setup(saved = true) {
  const save = jest.fn(async (_name: string) => saved);
  const announce = jest.fn();
  const editor = createNameEditor({ save, announce });
  return { editor, save, announce };
}

it('shows the name as text until the pencil starts editing', () => {
  const { editor } = setup();
  expect(editor.getState().editing).toBe(false);
  editor.getState().start('Оля');
  expect(editor.getState().editing).toBe(true);
});

// The keyboard's ✓ submits and then blurs the field; a touch outside only blurs it.
it('saves on ✓ once, although the field also loses focus', async () => {
  const { editor, save, announce } = setup();
  editor.getState().start('Оля');
  editor.getState().change('Марко');
  const submitted = editor.getState().finish();
  const blurred = editor.getState().finish();
  await Promise.all([submitted, blurred]);
  expect(save.mock.calls).toEqual([['Марко']]);
  expect(announce).toHaveBeenCalledTimes(1);
  expect(editor.getState().editing).toBe(false);
});

it('saves when the field only loses focus', async () => {
  const { editor, save } = setup();
  editor.getState().start('');
  editor.getState().change('Марко');
  await editor.getState().finish();
  expect(save.mock.calls).toEqual([['Марко']]);
  expect(editor.getState().editing).toBe(false);
});

it('trims the spaces around the name', async () => {
  const { editor, save } = setup();
  editor.getState().start('Оля');
  editor.getState().change('  Марко  ');
  await editor.getState().finish();
  expect(save.mock.calls).toEqual([['Марко']]);
});

it.each(['', '   '])('keeps the previous name when the new one is "%s"', async (draft) => {
  const { editor, save, announce } = setup();
  editor.getState().start('Оля');
  editor.getState().change(draft);
  await editor.getState().finish();
  expect(save).not.toHaveBeenCalled();
  expect(announce).not.toHaveBeenCalled();
  expect(editor.getState().editing).toBe(false);
});

it('saves nothing when the name did not change', async () => {
  const { editor, save } = setup();
  editor.getState().start('Оля');
  await editor.getState().finish();
  expect(save).not.toHaveBeenCalled();
});

it('does not say "saved" when saving failed', async () => {
  const { editor, announce } = setup(false);
  editor.getState().start('Оля');
  editor.getState().change('Марко');
  await editor.getState().finish();
  expect(announce).not.toHaveBeenCalled();
});
