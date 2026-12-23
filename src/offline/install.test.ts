// Which phone is told how to install the app (docs/20-pwa-offline.md).
import { hintFor, type PageEnv } from './install';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI = `${IPHONE} Version/26.2 Mobile/15E148 Safari/604.1`;
const page = (userAgent: string, more: Partial<PageEnv> = {}): PageEnv => ({
  userAgent,
  standalone: false,
  telegram: false,
  serviceWorker: true,
  ...more,
});

it('tells how to install in Safari on an iPhone', () => {
  expect(hintFor(page(SAFARI))).toBe('install');
});

it('says nothing once installed', () => {
  expect(hintFor(page(SAFARI, { standalone: true }))).toBeNull();
  expect(hintFor(page(`${IPHONE} Mobile/15E148`, { standalone: true }))).toBeNull();
});

it.each([
  ['Instagram', page(`${IPHONE} Mobile/22H20 Instagram 410.0.0.29.70 (iPhone17,1; iOS 18_7; uk_UA)`)],
  ['Instagram that calls itself Safari', page(`${SAFARI} Instagram 410.0.0.29.70`)],
  ['Facebook', page(`${IPHONE} Mobile/22H20 [FBAN/FBIOS;FBAV/530.0.0;FBLC/uk_UA]`)],
  ['Telegram by its name', page(`${SAFARI} Telegram-iOS/12.2`)],
  ['Telegram by its bridge', page(SAFARI, { telegram: true })],
  ['a window of an app without a name', page(`${IPHONE} Mobile/15E148`)],
  ['a window that cannot work offline', page(SAFARI, { serviceWorker: false })],
])('advises Safari in the browser inside an app: %s', (_, env) => {
  expect(hintFor(env)).toBe('safari');
});

it.each([
  ['Chrome on an iPhone', page(`${IPHONE} CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1`)],
  ['Firefox on an iPhone', page(`${IPHONE} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`)],
  ['Safari on a Mac', page('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15')],
  ['Chrome on Windows', page('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36')],
  ['Instagram on Android', page('Mozilla/5.0 (Linux; Android 15; SM-S921B; wv) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36 Instagram 410.0.0')],
])('says nothing in %s', (_, env) => {
  expect(hintFor(env)).toBeNull();
});
