import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { uk } from '../../i18n/uk';
import { motion, rounded, sizes, spacing } from '../../theme';
import { enter, spring } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import type { TrainingModel } from '../../training/model';
import { AppIcon } from '../AppIcon';
import { AppText } from '../AppText';
import { EarnedCard } from '../EarnedCard';
import { Button } from '../Button';
import { FitText } from '../FitText';
import { WordText } from '../WordText';
import { useCountUp } from './useCountUp';
import { useTraining } from './useTraining';

// The one lively moment of the app: the medal pops, the parts rise one after another,
// the numbers run up. Everything stands still with "Reduce Motion" on.
const at = (index: number) => motion.stagger * index;

/** The daily goal bar grows from where it was before this session to where it is now. */
function GoalBar({ before, now, goal, reached }: { before: number; now: number; goal: number; reached: boolean }) {
  const styles = useStyles();
  const share = (n: number) => (goal > 0 ? Math.min(1, n / goal) : 1);
  const fill = useSharedValue(share(before));
  useEffect(() => {
    fill.value = withDelay(at(4), withSpring(share(now), spring('gentle')));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, on the summary's arrival
  }, []);
  const width = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, reached && styles.fillReached, width]} />
    </View>
  );
}

export function Summary({ model, onDone }: { model: TrainingModel; onDone: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const summary = useTraining(model, (s) => s.summary);
  const goal = useTraining(model, (s) => s.goal);
  const earned = useTraining(model, (s) => s.earned);
  const { retry } = model.getState();
  const progressed = useCountUp(summary?.wordsProgressed ?? 0, 0, at(2));
  const goalBefore = goal && summary ? Math.max(0, goal.done - summary.goalAdded) : 0;
  const goalDone = useCountUp(goal?.done ?? 0, goalBefore, at(4));

  if (!summary) {
    return (
      <View style={styles.failed}>
        <AppText color="errorText">{uk.learn.summary.failed}</AppText>
        <Button label={uk.data.retry} variant="primary" onPress={retry} />
        <Button label={uk.learn.close} onPress={onDone} />
      </View>
    );
  }

  const deferred = new Set(summary.deferred);
  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Animated.View entering={enter.pop()} style={styles.medal}>
            <AppIcon name="checkmark.seal.fill" tintColor={colors.primary} size={sizes.badgeIcon} />
          </Animated.View>
          <Animated.View entering={enter.rise(at(1))}>
            <AppText variant="title" accessibilityRole="header" style={styles.centered}>
              {uk.learn.summary.title}
            </AppText>
          </Animated.View>
        </View>

        <Animated.View entering={enter.rise(at(2))} style={styles.card}>
          <AppText variant="heading" accessibilityLabel={uk.learn.summary.progressed(summary.wordsProgressed)}>
            {uk.learn.summary.progressed(progressed)}
          </AppText>
          {summary.toReview > 0 && <AppText>{uk.learn.summary.toReview(summary.toReview)}</AppText>}
          {summary.known > 0 && <AppText>{uk.learn.summary.known(summary.known)}</AppText>}
          <AppText color="textMuted">{uk.learn.summary.answers(summary.correct, summary.wrong)}</AppText>
        </Animated.View>

        {goal && (
          <Animated.View entering={enter.rise(at(3))} style={styles.card}>
            <View style={styles.row}>
              {goal.reached && (
                <Animated.View entering={enter.pop(at(6))}>
                  <AppIcon name="checkmark.circle.fill" tintColor={colors.success} size={sizes.feedbackIcon} />
                </Animated.View>
              )}
              <AppText variant="heading" accessibilityLabel={uk.learn.summary.goal(goal.done, goal.goal)}>
                {uk.learn.summary.goal(goalDone, goal.goal)}
              </AppText>
            </View>
            <GoalBar before={goalBefore} now={goal.done} goal={goal.goal} reached={goal.reached} />
            <AppText color="textMuted">{uk.learn.summary.goalAdded(summary.goalAdded)}</AppText>
            {goal.reached && <AppText color="successText">{uk.learn.summary.goalReached}</AppText>}
          </Animated.View>
        )}

        <EarnedCard earned={earned} delay={at(4)} />

        {summary.mistakes.length > 0 && (
          <Animated.View entering={enter.rise(at(4))} style={styles.card}>
            <AppText variant="heading" accessibilityRole="header">
              {uk.learn.summary.mistakes}
            </AppText>
            {summary.mistakes.map((word) => (
              <View key={word.id} accessible style={styles.row}>
                <View style={styles.grow}>
                  <WordText variant="wordSmall" english>
                    {word.word}
                  </WordText>
                  <FitText color="textMuted">{word.translation}</FitText>
                </View>
                {deferred.has(word.id) && (
                  <AppText variant="caption" color="textMuted">
                    {uk.learn.summary.deferred}
                  </AppText>
                )}
              </View>
            ))}
          </Animated.View>
        )}
      </ScrollView>
      <View style={styles.bottom}>
        <Button label={uk.learn.summary.done} variant="primary" onPress={onDone} />
      </View>
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    root: { flex: 1 },
    content: { padding: spacing.md, gap: spacing.md },
    hero: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl, paddingBottom: spacing.sm },
    medal: {
      width: sizes.badge,
      height: sizes.badge,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('pill'),
      backgroundColor: colors.primarySoft,
    },
    centered: { textAlign: 'center' },
    card: { gap: spacing.sm, padding: spacing.md, ...rounded('lg'), backgroundColor: colors.surface, ...elevation.card },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    grow: { flex: 1 },
    track: { height: sizes.progressBar, ...rounded('pill'), backgroundColor: colors.surfaceSunken, overflow: 'hidden' },
    fill: { height: '100%', ...rounded('pill'), backgroundColor: colors.primary },
    fillReached: { backgroundColor: colors.success },
    bottom: { padding: spacing.md },
    failed: { flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  }),
);
