// A test being taken: lifecycle only, the state lives in src/quiz.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import { showAlert } from '../../src/components/alert';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { SessionHeader } from '../../src/components/learn/SessionHeader';
import { QuizQuestionView } from '../../src/components/quiz/QuizQuestionView';
import { QuizResult } from '../../src/components/quiz/QuizResult';
import { useWords } from '../../src/components/words/WordsProvider';
import { useMotivation } from '../../src/components/MotivationProvider';
import { useData } from '../../src/db/DataProvider';
import { LEVELS } from '../../src/db/types';
import { createEffects } from '../../src/feedback/effects';
import { isScreenReaderOn } from '../../src/feedback/support';
import { uk } from '../../src/i18n/uk';
import { createQuizModel } from '../../src/quiz/run';
import { sizes, spacing } from '../../src/theme';
import { enter, exit } from '../../src/theme/motion';
import { themed, useTheme } from '../../src/theme/useTheme';

export default function TestRunScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ level?: string }>();
  const { model: words, learning } = useWords();
  const { settings } = useData();
  const motivation = useMotivation();
  const [model] = useState(() =>
    createQuizModel({
      afterQuiz: motivation.afterQuiz,
      level: LEVELS.find((level) => level === params.level) ?? 'all',
      learning,
      settings,
      effects: createEffects(),
      screenReader: isScreenReaderOn,
      later: (ms, run) => {
        const timer = setTimeout(run, ms);
        return () => clearTimeout(timer);
      },
    }),
  );
  const phase = useStore(model, (s) => s.phase);
  const number = useStore(model, (s) => s.number);
  const total = useStore(model, (s) => s.total);
  const chosen = useStore(model, (s) => s.chosen);
  const manual = useStore(model, (s) => s.manual);
  const { start, next, retry, needsConfirm } = model.getState();
  const insets = useSafeAreaInsets();
  const bottom = { paddingBottom: insets.bottom };

  useEffect(() => {
    start();
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') model.getState().pause();
    });
    return () => {
      listener.remove();
      // Words marked as known must show in the words tab.
      model
        .getState()
        .close()
        .then(() => words.getState().refresh());
    };
  }, [model, words, start]);

  // The marks on the options are silent: VoiceOver hears the verdict.
  useEffect(() => {
    const question = model.getState().question;
    if (chosen === null || !question) return;
    const { word } = question;
    AccessibilityInfo.announceForAccessibility(
      chosen === word.id ? uk.learn.correct : `${uk.learn.wrong} ${uk.learn.answerIs(word.word, word.translation)}`,
    );
  }, [chosen, model]);

  const close = () => {
    if (!needsConfirm()) {
      router.back();
      return;
    }
    showAlert(uk.quiz.exit.title, uk.quiz.exit.message, [
      { text: uk.quiz.exit.stay, style: 'cancel' },
      { text: uk.quiz.exit.leave, style: 'destructive', onPress: () => router.back() },
    ]);
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.root}>
      {phase === 'question' ? (
        <>
          <SessionHeader
            done={chosen === null ? number - 1 : number}
            total={total}
            counter={uk.quiz.score(number, total)}
            closeLabel={uk.quiz.closeRun}
            onClose={close}
          />
          <ScrollView contentContainerStyle={styles.content}>
            <Animated.View key={number} entering={enter.exercise()} exiting={exit.exercise()} style={styles.grow}>
              <QuizQuestionView model={model} />
            </Animated.View>
          </ScrollView>
          {/* The height is kept while there is no button, so the options do not jump. */}
          <View style={bottom}>
            <View style={styles.bar}>
              {manual && <Button label={uk.learn.next} variant="primary" onPress={next} />}
            </View>
          </View>
        </>
      ) : phase === 'result' ? (
        <View style={[styles.root, bottom]}>
          <QuizResult model={model} onDone={() => router.back()} />
        </View>
      ) : (
        <View style={[styles.message, bottom]}>
          {phase === 'starting' && (
            <>
              <ActivityIndicator color={colors.primary} />
              <AppText color="textMuted">{uk.quiz.loading}</AppText>
            </>
          )}
          {phase === 'empty' && <AppText>{uk.quiz.noWords}</AppText>}
          {phase === 'error' && (
            <>
              <AppText color="errorText">{uk.quiz.startFailed}</AppText>
              <Button label={uk.data.retry} onPress={retry} />
            </>
          )}
          <Button label={uk.learn.close} onPress={close} />
        </View>
      )}
    </SafeAreaView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    content: { flexGrow: 1, padding: spacing.md, paddingTop: spacing.lg },
    grow: { flex: 1 },
    bar: { minHeight: sizes.button + spacing.sm * 2, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    message: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  }),
);
