// What the bottom bar adds to its safe area (../../navigation/barSpace.ts). The iOS app adds nothing;
// the web version: ./barExtras.web.ts.
import type { BarExtras } from '../../navigation/barSpace';

export const barExtras: BarExtras = { gap: 0, grab: 0 };
