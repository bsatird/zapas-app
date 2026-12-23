import { createAlerts, type AlertButton } from './alertState';

/** Drawn by ./AlertHost.web.tsx. */
export const alerts = createAlerts();

/** After a finger is lifted the browser still sends a click to whatever is then under it. */
const AFTER_TOUCH_MS = 100;

let held = false;
let waiting: (() => void) | null = null;
const lifted = () => {
  held = false;
  const show = waiting;
  waiting = null;
  if (show) setTimeout(show, AFTER_TOUCH_MS);
};
window.addEventListener('pointerdown', () => (held = true), true);
window.addEventListener('pointerup', lifted, true);
window.addEventListener('pointercancel', lifted, true);

/** A long press asks while the finger is still down: the alert waits, or lifting the finger would
 * press the button that has appeared under it. */
export function showAlert(title: string, message: string, buttons: readonly AlertButton[]): void {
  const show = () => alerts.show({ title, message, buttons });
  if (held) waiting = show;
  else show();
}
