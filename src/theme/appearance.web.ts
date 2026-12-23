// The web version of ./appearance.ts: react-native-web has no Appearance.setColorScheme, and there
// are no native windows to recolour. The app's own colours follow the choice through the stores.
import { DEFAULT_PALETTE, isPaletteId } from './paletteIds';
import { paletteChoice, themeChoice, type ThemeChoice } from './useTheme';

export function applyThemeChoice(choice: ThemeChoice): void {
  themeChoice.setState({ choice });
}

export function applyPalette(id: string): void {
  paletteChoice.setState({ id: isPaletteId(id) ? id : DEFAULT_PALETTE });
}
