import { StyleSheet, View } from 'react-native';

import type { WordStatus } from '../../db/types';
import { uk } from '../../i18n/uk';
import { spacing } from '../../theme';
import { AppText } from '../AppText';
import { Button } from '../Button';

type Props = {
  tab: WordStatus;
  filtering: boolean; // the search or a filter hides the words: say so and offer to clear them
  onReset: () => void;
};

/** A segment without words: in the list, and in its copy while the switch is dragged. */
export function EmptySegment({ tab, filtering, onReset }: Props) {
  return (
    <View style={styles.empty}>
      <AppText color="textMuted" style={styles.text}>
        {filtering ? uk.words.empty.search : uk.words.empty[tab]}
      </AppText>
      {filtering && <Button label={uk.words.clearFilters} accessibilityLabel={uk.words.reset} onPress={onReset} />}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { padding: spacing.lg, gap: spacing.md },
  text: { textAlign: 'center' },
});
