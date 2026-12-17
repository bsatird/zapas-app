// Applies the theme and the palette chosen in the profile. Appearance.setColorScheme overrides the iOS
// appearance of the app's windows, so native alerts, action sheets and the keyboard follow the
// choice too; 'auto' gives the system's appearance back.
import { Appearance } from 'react-native';

import { DEFAULT_PALETTE, isPaletteId } from './paletteIds';
import { paletteChoice, themeChoice, type ThemeChoice } from './useTheme';

export function applyThemeChoice(choice: ThemeChoice): void {
  themeChoice.setState({ choice });
  Appearance.setColorScheme(choice === 'system' ? 'auto' : choice);
}

/** Applies the palette chosen in the profile at once. An id this app does not know is the default. */
export function applyPalette(id: string): void {
  paletteChoice.setState({ id: isPaletteId(id) ? id : DEFAULT_PALETTE });
}
