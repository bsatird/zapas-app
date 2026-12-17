/// <reference types="node" />
// docs/16-stage-12.md: a drag of the screen never begins on a control that has a horizontal touch
// of its own or a row of choices. This finds one on «Тест», «Прогрес» or «Профіль» that is not in a
// PressZone. «Слова» is dragged by its right edge only, outside every control.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const components = join(__dirname, '..');

const CONTROL = /<(?:Switch|DateTimePicker|TextInput|Slider)\b/g;
const WRAPPED = /<PressZone\b[^>]*>\s*<(?:Switch|DateTimePicker|TextInput|Slider)\b/g;
const BARE_TRACK = /<(?:View|Animated\.View)\b(?:(?!>\s)[^])*?accessibilityRole="(?:tablist|radiogroup)"/;
const CHOICES = /accessibilityRole="(?:tab|radio)"/;

/** What in `text` a drag of the screen would take the touches from. */
export function bareControls(text: string): string[] {
  const bare = (text.match(CONTROL) ?? []).length - (text.match(WRAPPED) ?? []).length;
  return [
    ...(bare > 0 ? [`${bare} without PressZone`] : []),
    ...(BARE_TRACK.test(text) || (CHOICES.test(text) && !text.includes('<PressZone')) ? ['a track without PressZone'] : []),
  ];
}

const files = (dir: string) =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => join(dir, name));

describe('the scanner', () => {
  it.each([
    '<View style={styles.row}>\n  <Switch value={value} />\n</View>',
    '<PressZone>\n  <Switch value={a} />\n</PressZone>\n<DateTimePicker mode="time" />',
    '<View style={styles.track} accessibilityRole="tablist">',
    '<View style={styles.track}>{options.map(() => <Chip accessibilityRole="radio" />)}</View>',
  ])('finds %s', (text) => expect(bareControls(text)).not.toEqual([]));

  it.each([
    '<PressZone>\n  <Switch value={value} />\n</PressZone>',
    '<PressZone style={styles.track} accessibilityRole="tablist">{tabs}</PressZone>',
    '<PressZone style={styles.track}>{options.map(() => <Chip accessibilityRole="radio" />)}</PressZone>',
    '<Button accessibilityRole="button" />',
  ])('accepts %s', (text) => expect(bareControls(text)).toEqual([]));
});

test('every control of the three tabs is in a PressZone', () => {
  const found = [
    ...['profile', 'progress', 'quiz'].flatMap((name) => files(join(components, name))),
    join(components, 'SlidingTabs.tsx'),
    ...['test', 'progress', 'profile'].map((name) => join(components, '../../app/(tabs)', `${name}.tsx`)),
  ].flatMap((path) => bareControls(readFileSync(path, 'utf-8')).map((what) => `${path.slice(components.length)}: ${what}`));
  expect(found).toEqual([]);
});
