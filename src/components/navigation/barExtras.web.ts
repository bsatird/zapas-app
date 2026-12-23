// The web version of ./barExtras.ts. The app on the Home Screen stood too low: a drag of the pill
// began where iOS takes a swipe for its own (docs/18-pwa.md).
import type { BarExtras } from '../../navigation/barSpace';
import { sizes } from '../../theme';

export const barExtras: BarExtras = { gap: sizes.tabBarGap, grab: sizes.tabGrab };
