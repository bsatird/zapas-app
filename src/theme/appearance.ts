// Applies the theme chosen in the profile. Appearance.setColorScheme overrides the iOS
// appearance of the app's windows, so native alerts, action sheets and the keyboard follow the
// choice too; 'auto' gives the system's appearance back.
import { Appearance } from 'react-native';

import { themeChoice, type ThemeChoice } from './useTheme';

export function applyThemeChoice(choice: ThemeChoice): void {
  themeChoice.setState({ choice });
  Appearance.setColorScheme(choice === 'system' ? 'auto' : choice);
}
