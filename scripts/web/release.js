// Turns an exported dist/ into a release that works offline (docs/20-pwa-offline.md): marks the page with
// the time of the build and writes sw.js with the address and the hash of every file. Used by ./build.js.
/* global __dirname */
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Not files of the app: the rules of Pages, a note of Expo, the worker itself. Recordings are kept one by one.
const LEFT_OUT = /^(_headers|metadata\.json|sw\.js|words\/.*)$/;

const sha256 = (data) => createHash('sha256').update(data).digest('hex');

const filesOf = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesOf(full) : [full];
  });

/** As the browser writes it. Pages answers «/index.html» with a redirect to «/». */
const addressOf = (name) => (name === 'index.html' ? '/' : new URL(name, 'https://zapas.invalid/').pathname);

function writeRelease(dist, { words, at }) {
  // The time makes every build a new version, and tells two of them apart in «Про застосунок».
  const page = path.join(dist, 'index.html');
  const mark = `<meta name="zapas-build" content="${at.toISOString()}" />`;
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('<head>', `<head>\n    ${mark}`));

  const files = {};
  for (const file of filesOf(dist).sort()) {
    const name = path.relative(dist, file).replaceAll('\\', '/');
    if (!LEFT_OUT.test(name)) files[addressOf(name)] = sha256(fs.readFileSync(file));
  }
  const worker = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');
  const id = sha256(JSON.stringify([words, files, worker])).slice(0, 12);
  const release = { id, words, files };
  fs.writeFileSync(path.join(dist, 'sw.js'), `const BUILD = ${JSON.stringify(release)};\n${worker}`);
  return release;
}

module.exports = { filesOf, writeRelease };
