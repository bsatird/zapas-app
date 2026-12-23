// Which hint about installing this page should show, until it is closed for good.
import { hintFor, type InstallHint } from './install';

const KEY = 'zapas-install-hint';

const closed = new Set<InstallHint>(); // where the storage is off, until the page is closed

export function currentHint(): InstallHint | null {
  const hint = hintFor({
    userAgent: navigator.userAgent,
    standalone:
      (navigator as { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches,
    telegram: 'TelegramWebviewProxy' in window,
    serviceWorker: 'serviceWorker' in navigator,
  });
  if (!hint || closed.has(hint)) return null;
  try {
    return localStorage.getItem(`${KEY}-${hint}`) === null ? hint : null;
  } catch {
    return hint;
  }
}

export function closeHint(hint: InstallHint): void {
  closed.add(hint);
  try {
    localStorage.setItem(`${KEY}-${hint}`, 'closed');
  } catch {}
}
