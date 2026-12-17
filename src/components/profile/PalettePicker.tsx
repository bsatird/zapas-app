// ТИМЧАСОВО, видалити після вибору (гілка theme-experiments): варіанти палітри в «Профілі», щоб
// порівняти їх на iPhone. Показується лише з ENABLE_PALETTE_PICKER (src/theme/paletteExperiment.ts).
// Кожен рядок — назва і чотири кружки його палітри в поточній темі: тло, поверхня, основний, акцент.
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';
import { useStore } from 'zustand';

import { uk } from '../../i18n/uk';
import { PALETTE_IDS, palettes, rounded, sizes, spacing, type ColorName } from '../../theme';
import { choosePalette } from '../../theme/paletteExperiment';
import { paletteChoice, themed, useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { PressZone } from '../navigation/PressZone';
import { PressableScale } from '../PressableScale';
import { Section } from './Section';

const SWATCHES: readonly ColorName[] = ['bg', 'surface', 'primary', 'accent'];

export function PalettePicker() {
  const theme = useTheme();
  const styles = useStyles.sheetOf(theme);
  const chosen = useStore(paletteChoice, (s) => s.id);
  const text = uk.paletteExperiment;
  return (
    <Section title={text.title}>
      <PressZone>
        <AppText variant="caption" color="textMuted" style={styles.hint}>
          {text.hint}
        </AppText>
        {PALETTE_IDS.map((id) => {
          const colors = palettes[id][theme.scheme];
          const selected = id === chosen;
          return (
            <PressableScale
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={uk.profile.choice(text.title, text.names[id])}
              scale={false}
              onPress={() => choosePalette(id)}
              style={[styles.row, styles.divided]}>
              <View style={styles.swatches} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {SWATCHES.map((name) => (
                  <View key={name} style={[styles.swatch, { backgroundColor: colors[name] }]} />
                ))}
              </View>
              <AppText style={styles.name}>{text.names[id]}</AppText>
              {selected && <SymbolView name="checkmark" tintColor={theme.colors.primary} size={sizes.icon} weight="bold" />}
            </PressableScale>
          );
        })}
      </PressZone>
    </Section>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    hint: { paddingVertical: spacing.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.option, paddingVertical: spacing.sm },
    divided: { borderTopWidth: sizes.hairline, borderTopColor: colors.border },
    swatches: { flexDirection: 'row', gap: spacing.xs },
    swatch: {
      width: sizes.icon,
      height: sizes.icon,
      ...rounded('pill'),
      borderWidth: sizes.hairline,
      borderColor: colors.borderStrong,
    },
    name: { flex: 1 },
  }),
);
