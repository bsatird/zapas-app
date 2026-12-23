// The result: score against the record, then the words answered right that are not in
// «Знаю» yet. Nothing changes until the button is pressed.
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useStore } from 'zustand';

import { uk } from '../../i18n/uk';
import type { Outcome } from '../../learning/quiz';
import type { QuizModel } from '../../quiz/run';
import { motion, rounded, sizes, spacing } from '../../theme';
import { enter } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import { AppIcon } from '../AppIcon';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { EarnedCard } from '../EarnedCard';
import { FitText } from '../FitText';
import { useCountUp } from '../learn/useCountUp';
import { PressableScale } from '../PressableScale';
import { useAnnounce } from '../useAnnounce';
import { WordText } from '../WordText';

const at = (index: number) => motion.stagger * index;

function verdict({ kind, record }: Outcome) {
  if (kind === 'below') return uk.quiz.result.below(record!.score, record!.total);
  return uk.quiz.result[kind];
}

function Candidates({ model }: { model: QuizModel }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const score = useStore(model, (s) => s.score);
  const candidates = useStore(model, (s) => s.candidates);
  const checked = useStore(model, (s) => s.checked);
  const marking = useStore(model, (s) => s.marking);
  const marked = useStore(model, (s) => s.marked);
  useAnnounce(marked !== null && uk.quiz.result.marked(marked));
  const markFailed = useStore(model, (s) => s.markFailed);
  const { toggle, markKnown } = model.getState();

  if (candidates.length === 0) {
    return (
      <AppText color="textMuted" style={styles.centered}>
        {score === 0 ? uk.quiz.result.nothingRight : uk.quiz.result.allKnown}
      </AppText>
    );
  }
  const settled = marking || marked !== null;

  return (
    <View style={styles.card}>
      <AppText variant="heading" accessibilityRole="header">
        {uk.quiz.result.candidates}
      </AppText>
      {marked === null && <AppText color="textMuted">{uk.quiz.result.candidatesHint}</AppText>}
      {candidates.map((word) => {
        const ticked = checked.includes(word.id);
        return (
          <PressableScale
            key={word.id}
            scale={false}
            accessibilityRole="checkbox"
            accessibilityLabel={uk.quiz.result.candidate(word.word, word.translation)}
            accessibilityState={{ checked: ticked, disabled: settled }}
            disabled={settled}
            onPress={() => toggle(word.id)}
            style={styles.word}>
            <AppIcon
              name={ticked ? 'checkmark.circle.fill' : 'circle'}
              tintColor={ticked ? colors.primary : colors.textMuted}
              size={sizes.feedbackIcon}
            />
            <View style={styles.grow}>
              <WordText variant="wordSmall">{word.word}</WordText>
              <FitText color="textMuted">{word.translation}</FitText>
            </View>
          </PressableScale>
        );
      })}
      {markFailed && <AppText color="errorText">{uk.quiz.result.markFailed}</AppText>}
      {marked === null ? (
        <Button
          label={uk.quiz.result.mark(checked.length)}
          variant="primary"
          disabled={marking || checked.length === 0}
          onPress={markKnown}
        />
      ) : (
        <AppText variant="heading" color="successText" accessibilityLiveRegion="polite" style={styles.centered}>
          {uk.quiz.result.marked(marked)}
        </AppText>
      )}
    </View>
  );
}

export function QuizResult({ model, onDone }: { model: QuizModel; onDone: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const score = useStore(model, (s) => s.score);
  const total = useStore(model, (s) => s.total);
  const outcome = useStore(model, (s) => s.outcome);
  const save = useStore(model, (s) => s.save);
  const earned = useStore(model, (s) => s.earned);
  const { start, retry } = model.getState();
  const counted = useCountUp(score, 0, at(1));

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Animated.View entering={enter.pop()} style={styles.medal}>
            <AppIcon name="checkmark.seal.fill" tintColor={colors.primary} size={sizes.badgeIcon} />
          </Animated.View>
          <AppText variant="heading" color="textMuted" accessibilityRole="header">
            {uk.quiz.result.title}
          </AppText>
          <AppText variant="score" accessibilityLabel={uk.quiz.result.scoreLabel(score, total)}>
            {uk.quiz.score(counted, total)}
          </AppText>
          {outcome && (
            <Animated.View entering={enter.rise(at(2))}>
              <AppText variant="heading" color={outcome.kind === 'new' ? 'successText' : 'text'}>
                {verdict(outcome)}
              </AppText>
            </Animated.View>
          )}
        </View>

        {save === 'saving' && (
          <View style={styles.status}>
            <ActivityIndicator color={colors.primary} />
            <AppText color="textMuted">{uk.quiz.result.saving}</AppText>
          </View>
        )}
        {save === 'failed' && (
          <View style={styles.status}>
            <AppText color="errorText">{uk.quiz.result.failed}</AppText>
            <Button label={uk.data.retry} onPress={retry} />
          </View>
        )}
        <EarnedCard earned={earned} delay={at(3)} />
        {save === 'saved' && (
          <Animated.View entering={enter.rise(at(3))}>
            <Candidates model={model} />
          </Animated.View>
        )}
      </ScrollView>
      <View style={styles.bottom}>
        <Button label={uk.quiz.result.again} onPress={start} />
        <Button label={uk.quiz.result.done} variant="primary" onPress={onDone} />
      </View>
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    root: { flex: 1 },
    content: { padding: spacing.md, gap: spacing.lg },
    hero: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xl },
    medal: {
      width: sizes.badge,
      height: sizes.badge,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('pill'),
      backgroundColor: colors.primarySoft,
    },
    centered: { textAlign: 'center' },
    status: { alignItems: 'center', gap: spacing.sm },
    card: { gap: spacing.sm, padding: spacing.md, ...rounded('lg'), backgroundColor: colors.surface, ...elevation.card },
    word: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: sizes.touch },
    grow: { flex: 1 },
    bottom: { padding: spacing.md, gap: spacing.sm },
  }),
);
