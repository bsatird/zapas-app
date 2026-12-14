import { StyleSheet, View } from 'react-native';

import { uk } from '../../i18n/uk';
import type { GridCell } from '../../progress/grid';
import { percentKnown, type LevelStats } from '../../progress/stats';
import { spacing } from '../../theme';
import { AppText } from '../AppText';
import { LevelBadge } from '../words/LevelBadge';
import { useCardStyle } from './shared';
import { WordGrid } from './WordGrid';

export function LevelCard({ stats, cell }: { stats: LevelStats; cell: GridCell }) {
  const card = useCardStyle();
  const { level, known, learning, total } = stats;
  const name = uk.progress.levelNames[level];
  const percent = uk.progress.percent(percentKnown(stats));
  return (
    // One element for VoiceOver: the numbers say what the colours of the grid show.
    <View
      style={card}
      accessible
      accessibilityLabel={`${uk.progress.groupLabel(`${level} ${name}`, known, learning, stats.new)}, ${percent}`}>
      <View style={styles.header}>
        <LevelBadge level={level} />
        <View style={styles.title}>
          <AppText variant="heading">{name}</AppText>
          <AppText variant="caption" color="textMuted">
            {uk.progress.levelCounts(known, learning, total)}
          </AppText>
        </View>
        <AppText variant="heading" color="primary">
          {percent}
        </AppText>
      </View>
      <WordGrid known={known} learning={learning} fresh={stats.new} cell={cell} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
});
