// The palette choice in «Профіль», under the theme. Each row: four circles of that palette in the
// current scheme (page, card, main colour, accent), its name and a check on the chosen one.
// VoiceOver reads each row as a radio button, "Палітра: <name>", selected or not.
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { uk } from '../../i18n/uk';
import { PALETTE_IDS, palettes, rounded, sizes, spacing, type ColorName, type PaletteId } from '../../theme';
import { themed, useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { PressZone } from '../navigation/PressZone';
import { PressableScale } from '../PressableScale';
import { Label } from './rows';

const SWATCHES: readonly ColorName[] = ['bg', 'surface', 'primary', 'accent'];

type Props = { value: PaletteId; onChange: (id: PaletteId) => void };

export function PalettePicker({ value, onChange }: Props) {
  const theme = useTheme();
  const styles = useStyles.sheetOf(theme);
  const title = uk.profile.palette;
  return (
    <View style={styles.root}>
      <Label icon="paintpalette.fill" title={title} />
      <PressZone>
        {PALETTE_IDS.map((id, index) => {
          const colors = palettes[id][theme.scheme];
          const selected = id === value;
          const name = uk.palettes[id];
          return (
            <PressableScale
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={uk.profile.choice(title, name)}
              scale={false}
              onPress={() => onChange(id)}
              style={[styles.row, index > 0 && styles.divided]}>
              <View style={styles.swatches} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {SWATCHES.map((color) => (
                  <View key={color} style={[styles.swatch, { backgroundColor: colors[color] }]} />
                ))}
              </View>
              <AppText style={styles.name}>{name}</AppText>
              <View style={styles.mark}>
                {selected && <SymbolView name="checkmark" tintColor={theme.colors.primary} size={sizes.icon} weight="bold" />}
              </View>
            </PressableScale>
          );
        })}
      </PressZone>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: { paddingTop: spacing.md, gap: spacing.sm },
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
    mark: { width: sizes.icon, alignItems: 'center' },
  }),
);
