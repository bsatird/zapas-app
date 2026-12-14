// The colours of the current theme. The scheme is the user's choice in the profile, or the
// system's appearance when the choice is "system"; a change re-renders without a restart.
import { useColorScheme } from 'react-native';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

import { palette, shadows, type Elevation, type Palette, type Scheme } from './index';

export type ThemeChoice = 'system' | 'light' | 'dark';

/** The saved choice; set through applyThemeChoice (./appearance.ts). */
export const themeChoice = createStore<{ choice: ThemeChoice }>()(() => ({ choice: 'system' }));

export type Theme = { scheme: Scheme; colors: Palette; elevation: Elevation };

const themes: Record<Scheme, Theme> = {
  light: { scheme: 'light', colors: palette.light, elevation: shadows(palette.light.shadow) },
  dark: { scheme: 'dark', colors: palette.dark, elevation: shadows(palette.dark.shadow) },
};

export const schemeOf = (choice: ThemeChoice, system: string | null | undefined): Scheme =>
  choice === 'system' ? (system === 'dark' ? 'dark' : 'light') : choice;

export const themeOf = (scheme: Scheme): Theme => themes[scheme];

export function useTheme(): Theme {
  const choice = useStore(themeChoice, (s) => s.choice);
  return themes[schemeOf(choice, useColorScheme())];
}

/**
 * Styles that depend on the theme: `const useStyles = themed((t) => StyleSheet.create({…}))` at
 * module level, `const styles = useStyles()` in the component. Each scheme's sheet is built once.
 */
export function themed<T>(factory: (theme: Theme) => T): (() => T) & { sheetOf: (theme: Theme) => T } {
  const built: Partial<Record<Scheme, T>> = {};
  const sheetOf = (theme: Theme) => (built[theme.scheme] ??= factory(theme));
  return Object.assign(
    function useThemedStyles() {
      return sheetOf(useTheme());
    },
    // For a component that reads the theme itself (a list row): one subscription, not two.
    { sheetOf },
  );
}
