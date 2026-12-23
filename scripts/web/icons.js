// Draws public/icons/ from scripts/web/icon.svg with the installed Chrome; run it after changing the drawing:
//   node scripts/web/icons.js [path to chrome.exe]
/* global __dirname */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CHROME = process.argv[2] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SIZES = { 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 };

const svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');
const out = path.join(__dirname, '../../public/icons');
fs.mkdirSync(out, { recursive: true });
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'zapas-icons-'));
for (const [name, size] of Object.entries(SIZES)) {
  const page = path.join(temp, `${size}.html`);
  // Chrome opens no window narrower than 500 px: the picture is cut out of a larger page.
  fs.writeFileSync(page, `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  execFileSync(CHROME, [
    '--headless=new', '--hide-scrollbars', '--force-device-scale-factor=1', `--user-data-dir=${temp}/profile`,
    `--window-size=${size},${size}`, `--screenshot=${path.join(out, name)}`, page,
  ], { stdio: 'ignore' });
}
fs.rmSync(temp, { recursive: true, maxRetries: 5, retryDelay: 300 });
