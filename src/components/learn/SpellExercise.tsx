// Type 5: type the English word. No autocorrect and no suggestions: they would answer for you.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Keyboard, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { uk } from '../../i18n/uk';
import type { Exercise } from '../../learning/exercises';
import { fontScale, motion, rounded, sizes, spacing, typography } from '../../theme';
import { timing } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import type { TrainingModel } from '../../training/model';
import { AppIcon } from '../AppIcon';
import { AppText } from '../AppText';
import { RegisterBadge } from '../RegisterBadge';
import { WordText } from '../WordText';
import { Question } from './Question';
import { Reaction } from './Reaction';
import { useFitInput } from './useFitInput';
import { useTraining } from './useTraining';

type Spell = Extract<Exercise, { type: 'spell' }>;

export function SpellExercise({ model, exercise }: { model: TrainingModel; exercise: Spell }) {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const text = useTraining(model, (s) => s.text);
  const almost = useTraining(model, (s) => s.almost);
  const synonym = useTraining(model, (s) => s.synonym);
  const nudge = useTraining(model, (s) => s.nudge);
  const result = useTraining(model, (s) => s.result);
  const { setText, check } = model.getState();
  const [focused, setFocused] = useState(false);
  const field = useFitInput(text);

  // Another word with this translation: ask for this one, starting with its first letter.
  const synonymHint = synonym && uk.learn.synonym(synonym, exercise.prompt, [...exercise.word.word][0]);
  const hint = almost ? uk.learn.almost : synonymHint;

  // The frame tells the state: focus, a near miss, right or wrong. It fades between them.
  const tone = result
    ? result.correct
      ? colors.success
      : colors.error
    : hint
      ? colors.warning
      : focused
        ? colors.primary
        : colors.borderStrong;
  const frame = useSharedValue<string>(tone);
  useEffect(() => {
    frame.value = withTiming(tone, timing(motion.duration.base));
  }, [tone, frame]);
  const framed = useAnimatedStyle(() => ({ borderColor: frame.value }));

  // The feedback panel needs the room the keyboard takes.
  useEffect(() => {
    if (result) Keyboard.dismiss();
  }, [result]);
  // Every check that ends in a hint is announced, also the same hint twice.
  useEffect(() => {
    if (hint) AccessibilityInfo.announceForAccessibility(hint);
  }, [hint, nudge]);

  return (
    <View style={styles.root}>
      <Question prompt={uk.learn.prompt.spell}>
        <WordText variant="wordDisplay" lines={3} accessibilityRole="header" style={styles.prompt}>
          {exercise.prompt}
        </WordText>
        <RegisterBadge register={exercise.word.register} />
      </Question>

      {hint && (
        <View style={styles.hint}>
          <AppIcon name="exclamationmark.triangle.fill" tintColor={colors.warning} size={sizes.icon} />
          <AppText color="warning" style={styles.hintText}>
            {hint}
          </AppText>
        </View>
      )}
      {/* A near miss or a synonym shakes too: it asks to look again. */}
      <Reaction kind={result ? (result.correct ? 'right' : 'wrong') : hint ? 'wrong' : null} again={nudge}>
        <Animated.View style={[styles.frame, framed]}>
          <TextInput
            ref={field}
            keyboardAppearance={scheme}
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => check()}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            accessibilityLabel={uk.learn.input}
            editable={result === null}
            autoFocus
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect={false}
            spellCheck={false}
            textContentType="none"
            keyboardType="ascii-capable"
            returnKeyType="done"
            submitBehavior="submit"
            maxFontSizeMultiplier={fontScale.wordMax}
            style={styles.input}
          />
        </Animated.View>
      </Reaction>
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    root: { flex: 1, gap: spacing.md },
    prompt: { alignSelf: 'stretch', textAlign: 'center' },
    hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
    hintText: { flexShrink: 1, textAlign: 'center' },
    frame: {
      ...rounded('lg'),
      borderWidth: sizes.border,
      backgroundColor: colors.surface,
      ...elevation.card,
    },
    input: {
      // No lineHeight: iOS shifts the text inside an input when it is set.
      ...typography.wordInput,
      color: colors.text,
      textAlign: 'center',
      minHeight: sizes.touch,
      padding: spacing.md,
    },
  }),
);
