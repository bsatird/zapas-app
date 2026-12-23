// The "Test" tab: level, its record and chart, the start button and every past attempt.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import { showAlert } from '../../src/components/alert';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { useReadOnShow } from '../../src/components/navigation/useReadOnShow';
import { HistoryRow } from '../../src/components/quiz/HistoryRow';
import { LevelPicker } from '../../src/components/quiz/LevelPicker';
import { StatsCard } from '../../src/components/quiz/StatsCard';
import { useWords } from '../../src/components/words/WordsProvider';
import { useData } from '../../src/db/DataProvider';
import { canUseFeature } from '../../src/entitlements';
import { uk } from '../../src/i18n/uk';
import { QUIZ_SIZE, quizStats } from '../../src/learning/quiz';
import { createQuizHomeModel } from '../../src/quiz/home';
import { spacing } from '../../src/theme';
import { themed, useTheme } from '../../src/theme/useTheme';

export default function TestScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { learning } = useWords();
  const { content } = useData();
  const [model] = useState(() => createQuizHomeModel({ learning, content }));
  const status = useStore(model, (s) => s.status);
  const level = useStore(model, (s) => s.level);
  const attempts = useStore(model, (s) => s.attempts);
  const counts = useStore(model, (s) => s.counts);
  const { load, setLevel } = model.getState();

  // Also the way back from a test: it brings the new attempt.
  useReadOnShow(load);

  if (status !== 'ready') {
    return (
      <View style={styles.center}>
        {status === 'loading' ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <>
            <AppText color="errorText">{uk.data.readError}</AppText>
            <Button label={uk.data.retry} onPress={load} />
          </>
        )}
      </View>
    );
  }

  const empty = counts[level] === 0;
  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <AppText variant="title" accessibilityRole="header">
          {uk.tabs.test}
        </AppText>
        <Button
          label={uk.quiz.howTitle}
          onPress={() => showAlert(uk.quiz.howTitle, uk.quiz.how(QUIZ_SIZE), [{ text: uk.quiz.understood }])}
        />
      </View>
      <LevelPicker level={level} onSelect={setLevel} />
      <StatsCard stats={quizStats(attempts, level)} />
      {empty && <AppText color="textMuted">{uk.quiz.noWords}</AppText>}
      <Button
        label={uk.quiz.start}
        variant="primary"
        disabled={empty || !canUseFeature('test')}
        onPress={() => router.push({ pathname: '/test-run', params: { level } })}
      />
      <AppText variant="heading" accessibilityRole="header">
        {uk.quiz.history}
      </AppText>
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <FlatList
        data={attempts}
        keyExtractor={(attempt) => String(attempt.id)}
        renderItem={({ item }) => <HistoryRow attempt={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={<AppText color="textMuted">{uk.quiz.historyEmpty}</AppText>}
        contentContainerStyle={styles.content}
      />
    </SafeAreaView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    content: { padding: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm },
    header: { gap: spacing.md, paddingBottom: spacing.xs },
    titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: colors.bg },
  }),
);
