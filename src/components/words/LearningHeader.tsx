// Above the learning list: "add more words" below five, the training card from five.
import { StyleSheet, View } from 'react-native';

import { uk } from '../../i18n/uk';
import type { TrainingSummary } from '../../learning/LearningService';
import { SESSION_LIMITS } from '../../learning/session';
import { rounded, spacing } from '../../theme';
import { themed } from '../../theme/useTheme';
import { wordsNeeded } from '../../words/model';
import { AppText } from '../AppText';
import { Button } from '../Button';

type Props = {
  count: number; // words in learning
  summary: TrainingSummary | null;
  onAdd: () => void;
  onStart: () => void;
};

export function LearningHeader({ count, summary, onAdd, onStart }: Props) {
  const styles = useStyles();
  const needed = wordsNeeded(count);

  if (needed > 0) {
    const min = SESSION_LIMITS.minLearning;
    return (
      <View style={styles.card}>
        <AppText variant="heading">{uk.words.needMore(needed)}</AppText>
        <AppText color="textMuted">{uk.words.needMoreHint(min)}</AppText>
        <View style={styles.steps}>
          {Array.from({ length: min }, (_, i) => (
            <View key={i} style={[styles.step, i < count && styles.stepDone]} />
          ))}
        </View>
        <AppText variant="caption" color="textMuted">
          {uk.words.progressOf(count, min)}
        </AppText>
        <Button label={uk.words.addFromDictionary} variant="primary" onPress={onAdd} />
      </View>
    );
  }

  if (!summary) return null;
  const { availability, reviews, continuing, fresh } = summary;
  return (
    <View style={styles.card}>
      <AppText variant="title" accessibilityRole="header">{uk.words.training.title}</AppText>
      {availability.ok ? (
        <>
          <AppText>{uk.words.training.reviews(reviews)}</AppText>
          {continuing > 0 && <AppText>{uk.words.training.continuing(continuing)}</AppText>}
          <AppText>{uk.words.training.fresh(fresh)}</AppText>
        </>
      ) : (
        <AppText color="textMuted">{uk.words.training.nothingDue}</AppText>
      )}
      <Button
        label={uk.words.training.start}
        variant="primary"
        disabled={!availability.ok}
        onPress={onStart}
      />
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    card: {
      gap: spacing.sm,
      marginHorizontal: spacing.md,
      marginTop: spacing.xs,
      marginBottom: spacing.md,
      padding: spacing.lg,
      ...rounded('lg'),
      backgroundColor: colors.surface,
      ...elevation.float,
    },
    steps: { flexDirection: 'row', gap: spacing.xs },
    step: { flex: 1, height: spacing.sm, ...rounded('pill'), backgroundColor: colors.surfaceSunken },
    stepDone: { backgroundColor: colors.accentStrong },
  }),
);
