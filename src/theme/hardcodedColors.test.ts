/// <reference types="node" />
// CLAUDE.md rule 2: colours come only from the tokens of src/theme/index.ts. This finds a
// colour written anywhere else in src/ and app/, in both themes' code paths at once.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import appJson from '../../app.json';
import { palette } from './index';

const root = join(__dirname, '../..');
const TOKENS = join('src', 'theme', 'index.ts');
// CSS colour keywords a style or an SVG attribute could take; 'transparent' is allowed.
const NAMED =
  'white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|brown|cyan|magenta|silver|gold|navy|teal|maroon|olive|lime|aqua|fuchsia|indigo|violet|coral|salmon|tomato|crimson|beige|ivory|khaki|lavender|turquoise';
const COLOR_LINE = /[cC]olor|tint|stroke|fill/;
const NAMED_VALUE = new RegExp(`['"\`](?:light|dark|medium|pale|deep|hot|ghost)?(?:${NAMED})(?:smoke)?['"\`]`, 'i');
const PATTERNS = [
  /#[0-9a-fA-F]{3,8}\b/, // #rgb … #rrggbbaa
  /\b(rgba?|hsla?)\s*\(/, // rgb(…), hsla(…)
  /\b(PlatformColor|DynamicColorIOS)\s*\(/, // system colours bypass both palettes
];

// A colour keyword on a line about colour: style keys, props, nested ones like trackColor.
const namedColor = (line: string) => COLOR_LINE.test(line) && NAMED_VALUE.test(line);

/** Lines of `text` that hold a colour outside the tokens, as `line: text`. */
export function hardcodedColors(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line, i) => [i + 1, line] as const)
    .filter(([, line]) => !/^\s*(\/\/|\*|\/\*)/.test(line)) // comments may name colours
    .filter(([, line]) => PATTERNS.some((pattern) => pattern.test(line)) || namedColor(line))
    .map(([n, line]) => `${n}: ${line.trim()}`);
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('the scanner', () => {
  it.each([
    "backgroundColor: '#FFFFFF',",
    'color: "#fff"',
    'shadowColor: rgba(0, 0, 0, 0.2)',
    "tintColor={'white'}",
    'stroke="red"',
    "fill: 'black',",
    'borderColor: `hsl(10, 50%, 50%)`',
    "trackColor={{ false: 'white', true: colors.primary }}",
    "backgroundColor: 'lightgray',",
    "color: 'whitesmoke',",
    "tintColor={PlatformColor('systemBlue')}",
    "color: DynamicColorIOS({ light: a, dark: b }),",
  ])('finds %s', (line) => {
    expect(hardcodedColors(line)).toHaveLength(1);
  });

  it.each([
    'backgroundColor: colors.surface,',
    "borderColor: 'transparent',",
    "tintColor={colors.primary}",
    '// the dark theme uses #0E1412',
    "label: 'Червоний',",
    "const red = 'red';", // a word, not a colour of anything
    'https://example.com/#section',
  ])('ignores %s', (line) => {
    expect(hardcodedColors(line)).toEqual([]);
  });
});

test('no colours outside the theme tokens in src/ and app/', () => {
  const found = [...sources(join(root, 'src')), ...sources(join(root, 'app'))]
    .filter((path) => relative(root, path) !== TOKENS)
    .flatMap((path) => hardcodedColors(readFileSync(path, 'utf-8')).map((hit) => `${relative(root, path)}:${hit}`));
  expect(found).toEqual([]);
});

// The splash is native and drawn before any setting is read: it takes the default palette's page
// colour; with another palette it shows for a moment in the default's (docs/07-palettes.md).
test('the splash screen takes the page colour of each theme of the default palette', () => {
  const splash = appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [
    string,
    { backgroundColor: string; dark: { backgroundColor: string } },
  ];
  expect(splash[1].backgroundColor).toBe(palette.light.bg);
  expect(splash[1].dark.backgroundColor).toBe(palette.dark.bg);
  expect(appJson.expo.userInterfaceStyle).toBe('automatic');
});
