import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { uk } from '../../i18n/uk';
import { motion, roundedTop, sizes, spacing } from '../../theme';
import { enter, exit } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import type { TrainingModel } from '../../training/model';
import { AppIcon } from '../AppIcon';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { FitText } from '../FitText';
import { RegisterBadge } from '../RegisterBadge';
import { WordText } from '../WordText';
import { ReplayButton } from './ReplayButton';
import { useTraining } from './useTraining';

export function FeedbackPanel({ model }: { model: TrainingModel }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const word = useTraining(model, (s) => s.exercise!.word);
  const result = useTraining(model, (s) => s.result!);
  const speech = useTraining(model, (s) => s.speech);
  const { next, replay } = model.getState();
  const insets = useSafeAreaInsets();
  const title = useRef<React.ComponentRef<typeof View>>(null);
  const verdict = result.correct ? uk.learn.correct : uk.learn.wrong;

  // VoiceOver goes to the verdict and reads it together with the right answer.
  useEffect(() => {
    if (title.current) AccessibilityInfo.sendAccessibilityEvent?.(title.current, 'focus');
  }, []);

  return (
    <Animated.View
      entering={enter.panel()}
      exiting={exit.panel()}
      // Down to the very edge of the screen; the home indicator area is its own padding.
      style={[styles.panel, { paddingBottom: spacing.md + insets.bottom }, result.correct ? styles.right : styles.wrong]}>
      <View
        ref={title}
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${verdict} ${uk.learn.answerIs(word.word, word.translation)}`}
        style={styles.row}>
        <Animated.View entering={result.correct ? enter.pop(motion.stagger) : undefined}>
          <AppIcon
            name={result.correct ? 'checkmark.circle.fill' : 'xmark.circle.fill'}
            tintColor={result.correct ? colors.success : colors.error}
            size={sizes.feedbackIcon}
          />
        </Animated.View>
        <AppText variant="heading">{verdict}</AppText>
      </View>
      <View style={styles.row}>
        <View style={styles.grow}>
          <WordText variant="wordList" english>
            {word.word}
          </WordText>
          <AppText color="textMuted">{word.ipa}</AppText>
          <View style={styles.translation}>
            <FitText variant="lead" style={styles.shrink}>
              {word.translation}
            </FitText>
            <RegisterBadge register={word.register} />
          </View>
        </View>
        {speech && <ReplayButton onPress={replay} />}
      </View>
      {result.deferred && (
        <AppText variant="caption" color="textMuted">
          {uk.learn.deferred}
        </AppText>
      )}
      <Button label={uk.learn.next} variant="primary" onPress={next} />
    </Animated.View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    panel: {
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      ...roundedTop('xl'),
      ...elevation.sheet,
    },
    right: { backgroundColor: colors.successSoft },
    wrong: { backgroundColor: colors.errorSoft },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    grow: { flex: 1 },
    translation: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    shrink: { flexShrink: 1 },
  }),
);
