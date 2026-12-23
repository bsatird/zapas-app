// The web version of ./notifier.ts: a page cannot plan a notification for later without a server
// (docs/18-pwa.md), so there is nothing to ask for and nothing to schedule. The setting that came with
// a copy from an iPhone stays as it is and goes back there with the next copy.
import type { Notifier } from './service';

export function configureNotifications(): void {}

export function dismissDelivered(): void {}

export const notifier: Notifier = {
  access: async () => 'denied',
  request: async () => 'denied',
  replace: async () => undefined,
};
