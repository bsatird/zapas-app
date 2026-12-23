// The test address is still open: progress made there stays in its own storage (docs/21-pwa-release.md).
export const ADDRESS = 'zapas-app.pages.dev';
const TEST_ADDRESS = 'zapas-pwa-test.pages.dev';

/** The address to move to, or null where the app is already at home. */
export function movedTo(hostname: string): string | null {
  return hostname === TEST_ADDRESS || hostname.endsWith(`.${TEST_ADDRESS}`) ? ADDRESS : null;
}
