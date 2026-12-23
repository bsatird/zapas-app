/// <reference types="node" />
// What the build adds to the web version: the service worker with its list of files, the manifest, the icon.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import appJson from '../../app.json';
import { palette } from '../theme';
import { sha256 } from './testing/workerScope';

const root = join(__dirname, '../..');
type Release = { id: string; words: string; files: Record<string, string> };
const { writeRelease } = jest.requireActual('../../scripts/web/release.js') as {
  writeRelease(dist: string, options: { words: string; at: Date }): Release;
};

let dist: string;
const put = (name: string, text: string) => {
  mkdirSync(dirname(join(dist, name)), { recursive: true });
  writeFileSync(join(dist, name), text);
};
const read = (name: string) => readFileSync(join(dist, name), 'utf8');
const AT = new Date('2026-12-23T04:51:00.000Z');

beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), 'zapas-release-'));
  put('index.html', '<html><head>\n</head></html>');
  put('_expo/static/js/web/[id]-1.js', 'word');
  put('assets/icon@2x.png', 'icon');
  put('words/2/1.mp3', 'what');
  put('_headers', '/*');
  put('metadata.json', '{}');
  put('sw.js', 'of the last build');
});
afterEach(() => rmSync(dist, { recursive: true }));

it('lists every file but the recordings and what is not served, by its address and hash', () => {
  const { files } = writeRelease(dist, { words: '2', at: AT });
  expect(files).toEqual({
    '/': sha256(read('index.html')),
    '/_expo/static/js/web/[id]-1.js': sha256('word'),
    '/assets/icon@2x.png': sha256('icon'),
  });
});

it('marks the page with the time of the build and writes the worker', () => {
  const release = writeRelease(dist, { words: '2', at: AT });
  expect(read('index.html')).toContain('<meta name="zapas-build" content="2026-12-23T04:51:00.000Z" />');
  const [first, ...rest] = read('sw.js').split('\n');
  expect(first).toBe(`const BUILD = ${JSON.stringify(release)};`);
  expect(rest.join('\n')).toBe(readFileSync(join(root, 'scripts/web/sw.js'), 'utf8'));
});

it('gives every build an id of its own, and the same one to the same files', () => {
  const page = read('index.html');
  const first = writeRelease(dist, { words: '2', at: AT }).id;
  put('index.html', page);
  expect(writeRelease(dist, { words: '2', at: AT }).id).toBe(first);
  put('index.html', page);
  expect(writeRelease(dist, { words: '2', at: new Date(AT.getTime() + 1) }).id).not.toBe(first);
  put('index.html', page);
  expect(writeRelease(dist, { words: '3', at: AT }).id).not.toBe(first);
});

describe('the manifest', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'public/manifest.webmanifest'), 'utf8'));
  const page = readFileSync(join(root, 'public/index.html'), 'utf8');

  it('opens the app in a window of its own, under its name and page colour', () => {
    expect(manifest).toMatchObject({ name: appJson.expo.name, display: 'standalone', start_url: '/', scope: '/' });
    expect(manifest.background_color).toBe(palette.light.bg);
    expect(page).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
  });

  it('has icons of the size it names, and so has the page for the iPhone', () => {
    const width = (path: string) => readFileSync(join(root, 'public', path)).readUInt32BE(16);
    for (const { src, sizes } of manifest.icons) expect(`${width(src)}x${width(src)}`).toBe(sizes);
    expect(page).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />');
    expect(width('icons/apple-touch-icon.png')).toBe(180);
  });

  it('draws the icon in the colours of the default palette', () => {
    const colors = readFileSync(join(root, 'scripts/web/icon.svg'), 'utf8').match(/#[0-9a-f]{6}/gi)!;
    const known = Object.values(palette.light).map((color) => color.toLowerCase());
    expect(colors.filter((color) => !known.includes(color.toLowerCase()))).toEqual([]);
  });
});
