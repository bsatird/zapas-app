/// <reference types="node" />
// Stage 11b removed the development-only 5000-word toggle (docs/09-performance.md): measurements
// now run on a real 5000-word base with `npm run bench`. Nothing development-only ships.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { uk } from '../i18n/uk';

const root = join(__dirname, '../..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

test('no development-only code in src/ and app/', () => {
  const found = [...sources(join(root, 'src')), ...sources(join(root, 'app'))]
    .filter((path) => /__DEV__|devBulk|bulkSample/.test(readFileSync(path, 'utf-8')))
    .map((path) => relative(root, path));
  expect(found).toEqual([]);
  expect(existsSync(join(root, 'src/dev'))).toBe(false);
  expect(existsSync(join(root, 'src/components/dev'))).toBe(false);
  expect(Object.keys(uk)).not.toContain('dev');
});

test('no leftovers of the palette experiment', () => {
  const found = [...sources(join(root, 'src')), ...sources(join(root, 'app'))]
    .filter((path) => /ТИМЧАСОВО|тимчасово|ENABLE_PALETTE_PICKER|paletteExperiment|palette-experiment/i.test(readFileSync(path, 'utf-8')))
    .map((path) => relative(root, path));
  expect(found).toEqual([]);
  expect(Object.keys(uk)).not.toContain('paletteExperiment');
});
