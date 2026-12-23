// The web version of ./build.ts: scripts/web/release.js leaves the time in the page. `expo start` has none,
// and no service worker either.
const mark = typeof document === 'undefined' ? null : document.querySelector('meta[name="zapas-build"]')?.getAttribute('content');

export const builtAt: Date | null = mark ? new Date(mark) : null;
