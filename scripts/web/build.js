// Builds the web version into dist/ and checks that it may be published (docs/18-pwa.md):
//   node scripts/web/build.js
// Wrangler leaves out every folder named node_modules, and that is where Expo puts SQLite and the
// fonts, so the folder gets another name here.
/* global __dirname */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { filesOf, writeRelease } = require('./release');

const root = path.join(__dirname, '../..');
const dist = path.join(root, 'dist');
const FROM = 'assets/node_modules/';
const TO = 'assets/vendor/';
// Cloudflare Pages, the free plan (docs/18-pwa.md).
const MOST_FILES = 20000;
const MOST_BYTES = 25 * 1024 * 1024;

execSync('npx expo export --platform web --output-dir dist', { cwd: root, stdio: 'inherit' });

// Copied, not renamed: Windows may refuse to rename a folder it has just written.
fs.cpSync(path.join(dist, FROM), path.join(dist, TO), { recursive: true });
fs.rmSync(path.join(dist, FROM), { recursive: true, maxRetries: 5, retryDelay: 200 });
for (const file of filesOf(dist).filter((name) => /\.(js|html|json)$/.test(name))) {
  const text = fs.readFileSync(file, 'utf8');
  if (text.includes(FROM)) fs.writeFileSync(file, text.replaceAll(FROM, TO));
}

// The service worker, last: it holds the hash of every file (docs/20-pwa-offline.md).
const clips = JSON.parse(fs.readFileSync(path.join(root, 'src/speech/clips.json'), 'utf8'));
const release = writeRelease(dist, { words: clips.version, at: new Date() });

// What must never be published: paths of this computer, its user, keys and settings.
const user = os.userInfo().username;
const FORBIDDEN = [
  ['a local path', /[A-Za-z]:[\\/]+(?:Users|dev)[\\/]|\/(?:Users|home)\/[\w.-]+\//i],
  ['the project folder', new RegExp(root.replace(/[\\/]+/g, '[\\\\/]+'), 'i')],
  ['the user name', new RegExp(`\\b${user}\\b`)],
  ['a key or a token', /-----BEGIN [A-Z ]*PRIVATE KEY|\b(?:sk|ghp|gho|github_pat|xox[bp])[-_][\w-]{20,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[\w-]{35}/],
  ['an e-mail address', /[\w.+-]+@(?:gmail|outlook|icloud|ukr|users\.noreply\.github)\.\w+/i],
];
const problems = [];
const files = filesOf(dist);
for (const file of files) {
  const name = path.relative(dist, file).replaceAll('\\', '/');
  if (/(^|\/)(\.env|\.git|node_modules)|\.(map|pem|key|p8|p12)$/.test(name)) problems.push(`${name}: must not be here`);
  const text = fs.readFileSync(file, 'latin1');
  for (const [what, pattern] of FORBIDDEN) {
    const found = pattern.exec(text);
    if (found) problems.push(`${name}: ${what}: …${text.slice(Math.max(0, found.index - 30), found.index + 50)}…`);
  }
}
if (files.length > MOST_FILES) problems.push(`${files.length} files: Cloudflare Pages takes ${MOST_FILES}`);
for (const file of files.filter((name) => fs.statSync(name).size > MOST_BYTES)) problems.push(`${path.relative(dist, file)}: over 25 MiB`);

// A word without its recording still sounds, read by Safari: so a missing one is easy to overlook.
const ids = Object.values(clips.words);
const recorded = ids.filter((id) => fs.existsSync(path.join(dist, 'words', clips.version, `${id}.mp3`))).length;
if (recorded < ids.length) console.warn(`WARNING: recordings of ${ids.length - recorded} of ${ids.length} words are missing (scripts/tts)`);

const bytes = files.reduce((sum, file) => sum + fs.statSync(file).size, 0);
console.log(`dist: ${files.length} files of ${MOST_FILES} allowed, ${(bytes / 1e6).toFixed(1)} MB, ${recorded} recorded words, release ${release.id}`);
if (problems.length > 0) {
  console.error(`NOT FOR PUBLISHING\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('No local paths, names, keys or source maps found.');
