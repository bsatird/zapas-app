/// <reference types="node" />
// An off switch must be seen (WCAG 1.4.11, decision 83): its track is borderStrong. On iOS
// `trackColor.false` colours only the rim, the track itself is `ios_backgroundColor`.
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

test('every switch has a visible off track', () => {
  const files = [...sources(join(root, 'src')), ...sources(join(root, 'app'))].filter((path) =>
    /<Switch\b/.test(readFileSync(path, 'utf-8')),
  );
  expect(files.length).toBeGreaterThan(0);
  const faint = files
    .filter((path) => {
      const text = readFileSync(path, 'utf-8');
      return !text.includes('false: colors.borderStrong') || !text.includes('ios_backgroundColor={colors.borderStrong}');
    })
    .map((path) => relative(root, path));
  expect(faint).toEqual([]);
});
