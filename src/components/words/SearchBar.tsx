import { SymbolView } from 'expo-symbols';
import { StyleSheet, TextInput, View } from 'react-native';

import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing, typography } from '../../theme';
import { themed, useTheme } from '../../theme/useTheme';
import { PressableScale } from '../PressableScale';

type Props = {
  query: string;
  filtered: boolean; // some level or part of speech is chosen
  onQuery: (query: string) => void;
  onFilters: () => void;
};

export function SearchBar({ query, filtered, onQuery, onFilters }: Props) {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  return (
    <View style={styles.bar}>
      <View style={styles.field}>
        <SymbolView name="magnifyingglass" tintColor={colors.textMuted} size={sizes.icon} />
        <TextInput
          keyboardAppearance={scheme}
          accessibilityLabel={uk.words.search}
          placeholder={uk.words.search}
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={onQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={styles.input}
        />
        {query !== '' && (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={uk.words.clearSearch}
            onPress={() => onQuery('')}
            style={styles.clear}>
            <SymbolView name="xmark.circle.fill" tintColor={colors.textMuted} size={sizes.icon} />
          </PressableScale>
        )}
      </View>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={uk.words.filters}
        accessibilityState={{ selected: filtered }}
        onPress={onFilters}
        style={[styles.filters, filtered && styles.filtersOn]}>
        <SymbolView
          name="line.3.horizontal.decrease"
          tintColor={filtered ? colors.onPrimary : colors.primary}
          size={sizes.icon}
        />
      </PressableScale>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    bar: { flexDirection: 'row', gap: spacing.sm },
    field: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingLeft: spacing.md,
      ...rounded('md'),
      // An input must be seen as one (3:1): the strong edge, not the card hairline.
      borderWidth: sizes.inputBorder,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    // No lineHeight: it shifts the text of a single-line input down on iOS.
    input: { flex: 1, minHeight: sizes.touch, fontSize: typography.body.fontSize, color: colors.text },
    clear: { width: sizes.touch, height: sizes.touch, alignItems: 'center', justifyContent: 'center' },
    filters: {
      width: sizes.touch,
      height: sizes.touch,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('md'),
      backgroundColor: colors.primarySoft,
    },
    filtersOn: { backgroundColor: colors.primary },
  }),
);
