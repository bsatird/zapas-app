// The colours of the current theme: the palette chosen in the profile, in its light or dark
// scheme. The scheme is the user's choice, or the system's appearance when the choice is
// "system"; a change of either re-renders without a restart.
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

import { useColorScheme } from './colorScheme';
import { DEFAULT_PALETTE, PALETTE_IDS, palettes, shadows, type Elevation, type Palette, type PaletteId, type Scheme } from './index';

export type ThemeChoice = 'system' | 'light' | 'dark';

/** The saved choice; set through applyThemeChoice (./appearance.ts). */
export const themeChoice = createStore<{ choice: ThemeChoice }>()(() => ({ choice: 'system' }));

/** The saved palette; set through applyPalette (./appearance.ts). A change re-renders every
 * themed screen in place. */
export const paletteChoice = createStore<{ id: PaletteId }>()(() => ({ id: DEFAULT_PALETTE }));

export type Theme = { scheme: Scheme; colors: Palette; elevation: Elevation };

const build = (scheme: Scheme, colors: Palette): Theme => ({ scheme, colors, elevation: shadows(colors.shadow) });

// One object per palette and scheme, built once: themed() keys its sheets by it.
const themes = Object.fromEntries(
  PALETTE_IDS.map((id) => [id, { light: build('light', palettes[id].light), dark: build('dark', palettes[id].dark) }]),
) as Record<PaletteId, Record<Scheme, Theme>>;

export const schemeOf = (choice: ThemeChoice, system: string | null | undefined): Scheme =>
  choice === 'system' ? (system === 'dark' ? 'dark' : 'light') : choice;

export const themeOf = (scheme: Scheme, id: PaletteId = paletteChoice.getState().id): Theme => themes[id][scheme];

export function useTheme(): Theme {
  const choice = useStore(themeChoice, (s) => s.choice);
  const id = useStore(paletteChoice, (s) => s.id);
  return themes[id][schemeOf(choice, useColorScheme())];
}

/**
 * Styles that depend on the theme: `const useStyles = themed((t) => StyleSheet.create({…}))` at
 * module level, `const styles = useStyles()` in the component. Each theme's sheet is built once.
 */
export function themed<T>(factory: (theme: Theme) => T): (() => T) & { sheetOf: (theme: Theme) => T } {
  const built = new Map<Theme, T>();
  const sheetOf = (theme: Theme) => {
    let sheet = built.get(theme);
    if (sheet === undefined) {
      sheet = factory(theme);
      built.set(theme, sheet);
    }
    return sheet;
  };
  return Object.assign(
    function useThemedStyles() {
      return sheetOf(useTheme());
    },
    // For a component that reads the theme itself (a list row): one subscription, not two.
    { sheetOf },
  );
}
