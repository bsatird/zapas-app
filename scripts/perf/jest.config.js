// `npm run bench` only: the measurements of docs/09-performance.md, kept out of `npm test`.
module.exports = {
  preset: 'jest-expo',
  rootDir: '../..',
  roots: ['<rootDir>/scripts/perf'],
};
