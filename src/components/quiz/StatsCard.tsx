import { StyleSheet, View } from 'react-native';

import type { TestAttempt } from '../../db/types';
import { uk } from '../../i18n/uk';
import type { QuizStats } from '../../learning/quiz';
import { rounded, spacing } from '../../theme';
import { themed } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { ResultChart } from './ResultChart';

function Figure({ label, value, spoken }: { label: string; value: string; spoken: string }) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel={`${label}: ${spoken}`} style={styles.figure}>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      <AppText variant="title">{value}</AppText>
    </View>
  );
}

export function StatsCard({ stats }: { stats: QuizStats }) {
  const styles = useStyles();
  const figure = (label: string, attempt: TestAttempt | null) => {
    const score = attempt && uk.quiz.score(attempt.score, attempt.total);
    return <Figure label={label} value={score ?? uk.quiz.none} spoken={score ?? uk.quiz.noResult} />;
  };

  return (
    <View style={styles.card}>
      <View style={styles.figures}>
        {figure(uk.quiz.best, stats.best)}
        {figure(uk.quiz.last, stats.last)}
        <Figure label={uk.quiz.count} value={String(stats.count)} spoken={String(stats.count)} />
      </View>
      {stats.best ? (
        // A new chart per history: the picked point must not outlive its level.
        <ResultChart key={stats.last!.levelFilter} series={stats.series} best={stats.best} />
      ) : (
        <AppText color="textMuted">{uk.quiz.chartEmpty}</AppText>
      )}
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    card: { gap: spacing.md, padding: spacing.md, ...rounded('lg'), backgroundColor: colors.surface, ...elevation.card },
    figures: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
    figure: { flexGrow: 1 },
  }),
);
