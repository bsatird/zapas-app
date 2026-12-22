// The training session: lifecycle only, the state lives in src/training.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { showAlert } from '../../src/components/alert';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { ActionBar } from '../../src/components/learn/ActionBar';
import { AssembleExercise } from '../../src/components/learn/AssembleExercise';
import { ChoiceExercise } from '../../src/components/learn/ChoiceExercise';
import { FeedbackPanel } from '../../src/components/learn/FeedbackPanel';
import { SessionHeader } from '../../src/components/learn/SessionHeader';
import { SpellExercise } from '../../src/components/learn/SpellExercise';
import { Summary } from '../../src/components/learn/Summary';
import { useTraining } from '../../src/components/learn/useTraining';
import { useWords } from '../../src/components/words/WordsProvider';
import { useMotivation } from '../../src/components/MotivationProvider';
import { useData } from '../../src/db/DataProvider';
import { createEffects } from '../../src/feedback/effects';
import { isScreenReaderOn } from '../../src/feedback/support';
import { uk } from '../../src/i18n/uk';
import { spacing } from '../../src/theme';
import { enter, exit } from '../../src/theme/motion';
import { themed, useTheme } from '../../src/theme/useTheme';
import { createClipPractice } from '../../src/speech/clipPractice';
import { createTrainingModel } from '../../src/training/model';

export default function LearnScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { model: words, learning } = useWords();
  const { content, settings } = useData();
  // ?clips=1, web only: recorded words, and nothing of it is saved (docs/19-pwa-speech.md).
  const { clips } = useLocalSearchParams<{ clips?: string }>();
  const motivation = useMotivation();
  const [model] = useState(() => {
    const practice = clips ? createClipPractice({ content, settings }, Date.now()) : null;
    return createTrainingModel({
      learning: practice ?? learning,
      settings,
      afterSession: practice ? undefined : motivation.afterSession,
      effects: createEffects(),
      screenReader: isScreenReaderOn,
    });
  });
  const phase = useTraining(model, (s) => s.phase);
  const reason = useTraining(model, (s) => s.reason);
  const exercise = useTraining(model, (s) => s.exercise);
  const step = useTraining(model, (s) => s.step);
  const progress = useTraining(model, (s) => s.progress);
  const { start, retry, needsConfirm } = model.getState();
  const insets = useSafeAreaInsets();
  const bottom = { paddingBottom: insets.bottom };

  // While the session is open its words keep their status (words screen, word card).
  useEffect(() => {
    words.getState().setSessionOpen(true);
    start();
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') model.getState().pause();
    });
    return () => {
      listener.remove();
      // Only after the last write: the list must not re-read a half saved answer.
      model
        .getState()
        .close()
        .then(() => {
          words.getState().setSessionOpen(false);
          return words.getState().refresh();
        });
    };
  }, [model, words, start]);

  const close = () => {
    if (!needsConfirm()) {
      router.back();
      return;
    }
    showAlert(uk.learn.exit.title, uk.learn.exit.message, [
      { text: uk.learn.exit.stay, style: 'cancel' },
      { text: uk.learn.exit.leave, style: 'destructive', onPress: () => router.back() },
    ]);
  };

  const inSession = phase === 'exercise' || phase === 'feedback';

  // The feedback panel belongs to the bottom edge of the screen, not to the keyboard: the
  // keyboard is dismissed on answer and simply slides away over it. Avoiding the keyboard
  // then would lift the panel first and drop it after.
  return (
    <KeyboardAvoidingView behavior={phase === 'feedback' ? undefined : 'padding'} style={styles.root}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
        {inSession && exercise ? (
          <>
            <SessionHeader done={progress.done} total={progress.total} onClose={close} />
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
              <Animated.View key={step} entering={enter.exercise()} exiting={exit.exercise()} style={styles.grow}>
                {'options' in exercise && <ChoiceExercise model={model} exercise={exercise} />}
                {exercise.type === 'assemble' && <AssembleExercise model={model} exercise={exercise} />}
                {exercise.type === 'spell' && <SpellExercise model={model} exercise={exercise} />}
              </Animated.View>
            </ScrollView>
            {phase === 'feedback' ? (
              <FeedbackPanel key={step} model={model} />
            ) : (
              <View style={bottom}>
                <ActionBar model={model} />
              </View>
            )}
          </>
        ) : phase === 'summary' ? (
          <View style={[styles.root, bottom]}>
            <Summary model={model} onDone={() => router.back()} />
          </View>
        ) : (
          <View style={[styles.message, bottom]}>
            {phase === 'starting' && (
              <>
                <ActivityIndicator color={colors.primary} />
                <AppText color="textMuted">{uk.learn.loading}</AppText>
              </>
            )}
            {phase === 'unavailable' && <AppText>{uk.learn.unavailable[reason!]}</AppText>}
            {phase === 'error' && (
              <>
                <AppText color="errorText">{uk.learn.startFailed}</AppText>
                <Button label={uk.data.retry} onPress={retry} />
              </>
            )}
            <Button label={uk.learn.close} onPress={close} />
          </View>
        )}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    content: { flexGrow: 1, padding: spacing.md, paddingTop: spacing.lg },
    grow: { flex: 1 },
    message: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  }),
);
