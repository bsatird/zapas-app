import { createTabTick } from './tabTick';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(read: () => Promise<boolean>) {
  const vibrate = jest.fn();
  return { vibrate, tick: createTabTick(read, vibrate) };
}

it('vibrates on every border between two tabs', async () => {
  const { tick, vibrate } = setup(async () => true);
  tick.grab();
  tick.cross();
  tick.cross();
  await flush();
  expect(vibrate).toHaveBeenCalledTimes(2);
});

it('is silent when vibration is off in the profile', async () => {
  const { tick, vibrate } = setup(async () => false);
  tick.grab();
  tick.cross();
  await flush();
  expect(vibrate).not.toHaveBeenCalled();
});

it('reads the setting again for every drag', async () => {
  let on = false;
  const { tick, vibrate } = setup(async () => on);
  tick.grab();
  on = true;
  tick.grab();
  tick.cross();
  await flush();
  expect(vibrate).toHaveBeenCalledTimes(1);
});

it('a setting that cannot be read means no vibration and no error', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const { tick, vibrate } = setup(async () => Promise.reject(new Error('closed')));
  tick.grab();
  tick.cross();
  await flush();
  expect(vibrate).not.toHaveBeenCalled();
  expect(warn).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});
