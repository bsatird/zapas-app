import { StyleSheet, View } from 'react-native';

import type { WordStatus } from '../../db/types';
import { uk } from '../../i18n/uk';
import type { Counts } from '../../progress/stats';
import { rounded, sizes, spacing } from '../../theme';
import { useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { useCountUp } from '../learn/useCountUp';
import { STATUS_COLOR, useCardStyle } from './shared';
import { StatusTrack } from './StatusTrack';

const STATUSES: readonly WordStatus[] = ['known', 'learning', 'new'];

export function OverallCard({ counts }: { counts: Counts }) {
  const card = useCardStyle();
  const { colors } = useTheme();
  const known = useCountUp(counts.known);
  return (
    <View style={card}>
      <View
        style={styles.headline}
        accessible
        accessibilityLabel={`${counts.known} ${uk.progress.overall.of(counts.total)}`}>
        <AppText variant="score">{known}</AppText>
        <AppText color="textMuted" style={styles.of}>
          {uk.progress.overall.of(counts.total)}
        </AppText>
      </View>
      <StatusTrack known={counts.known} learning={counts.learning} total={counts.total} />
      <View style={styles.legend}>
        {STATUSES.map((status) => (
          <View key={status} style={styles.item}>
            <View style={[styles.dot, { backgroundColor: colors[STATUS_COLOR[status]] }]} />
            <AppText variant="caption" color="textMuted">
              {uk.progress.status[status]} {counts[status]}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm },
  of: { flexShrink: 1 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: sizes.legendDot, height: sizes.legendDot, ...rounded('xs') },
});
