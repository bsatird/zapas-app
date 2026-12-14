// Above the list while the search or a filter is set: how much of the tab is shown, and a way out.
import { StyleSheet, View } from 'react-native';

import { uk } from '../../i18n/uk';
import { sizes, spacing } from '../../theme';
import { AppText } from '../AppText';
import { PressableScale } from '../PressableScale';

type Props = { shown: number; total: number; onReset: () => void };

export function FilterNotice({ shown, total, onReset }: Props) {
  return (
    <View style={styles.row}>
      <AppText variant="label" accessibilityLabel={uk.words.shownLabel(shown, total)} style={styles.text}>
        {uk.words.shown(shown, total)} ·
      </AppText>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={uk.words.reset}
        onPress={onReset}
        style={styles.button}>
        <AppText variant="button" color="primary">
          {uk.words.clearFilters}
        </AppText>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.xs },
  text: { flexShrink: 1 },
  button: { minHeight: sizes.touch, minWidth: sizes.touch, justifyContent: 'center' },
});
