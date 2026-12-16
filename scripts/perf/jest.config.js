// `npm run bench` only: the measurements of docs/09-performance.md, kept out of `npm test`.
const preset = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  rootDir: '../..',
  roots: ['<rootDir>/scripts/perf'],
  // listWindow.test.ts runs FlashList itself, which is published as ES modules.
  transformIgnorePatterns: preset.transformIgnorePatterns.map((pattern) =>
    pattern.replace('(?!', '(?!@shopify/flash-list|'),
  ),
};
