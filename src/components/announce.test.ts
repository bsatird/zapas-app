/// <reference types="node" />
// accessibilityLiveRegion works only on Android: on iOS a status that appears is not read
// unless it is announced. Every live region therefore goes with useAnnounce (./useAnnounce.ts).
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

test('every live region is also announced for VoiceOver on iOS', () => {
  const silent = [...sources(join(root, 'src')), ...sources(join(root, 'app'))]
    .filter((path) => {
      const text = readFileSync(path, 'utf-8');
      return text.includes('accessibilityLiveRegion') && !text.includes('useAnnounce(');
    })
    .map((path) => relative(root, path));
  expect(silent).toEqual([]);
});
