/// <reference types="node" />
// An input must be seen as one (WCAG 1.4.11, decision 83): every text field has the
// borderStrong edge, at least sizes.inputBorder wide, never a hairline.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(__dirname, '../..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx$/.test(name) ? [path] : [];
  });
}

test('every text field has a visible edge', () => {
  const fields = [...sources(join(root, 'src')), ...sources(join(root, 'app'))].filter((path) =>
    readFileSync(path, 'utf-8').includes('<TextInput'),
  );
  expect(fields.length).toBeGreaterThan(0);
  const bare = fields
    .filter((path) => {
      const text = readFileSync(path, 'utf-8');
      return !text.includes('colors.borderStrong') || !/borderWidth: sizes\.(inputBorder|border)\b/.test(text);
    })
    .map((path) => relative(root, path));
  expect(bare).toEqual([]);
});
