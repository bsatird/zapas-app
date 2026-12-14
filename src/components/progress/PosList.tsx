import { StyleSheet, View } from 'react-native';

import { uk } from '../../i18n/uk';
import type { PosStats } from '../../progress/stats';
import { spacing } from '../../theme';
import { AppText } from '../AppText';
import { useCardStyle } from './shared';
import { StatusTrack } from './StatusTrack';

export function PosList({ parts }: { parts: PosStats[] }) {
  const card = useCardStyle();
  return (
    <View style={[card, styles.list]}>
      <AppText variant="heading" accessibilityRole="header">
        {uk.progress.parts}
      </AppText>
      {parts.map((part) => (
        <View
          key={part.pos}
          style={styles.part}
          accessible
          accessibilityLabel={uk.progress.groupLabel(uk.pos[part.pos], part.known, part.learning, part.new)}>
          <View style={styles.row}>
            <AppText style={styles.name}>{uk.pos[part.pos]}</AppText>
            <AppText variant="counter" color="textMuted">
              {uk.progress.partCount(part.known, part.total)}
            </AppText>
          </View>
          <StatusTrack known={part.known} learning={part.learning} total={part.total} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  part: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm },
  name: { flex: 1 },
});
