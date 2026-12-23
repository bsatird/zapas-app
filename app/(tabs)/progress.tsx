// The "Progress" tab: streak and daily goal, then the statistics or the achievements.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { useStore } from 'zustand';

import { AppText } from '../../src/components/AppText';
import { BackupReminder } from '../../src/components/backup/BackupReminder';
import { Button } from '../../src/components/Button';
import { useReadOnShow } from '../../src/components/navigation/useReadOnShow';
import { AchievementsList } from '../../src/components/progress/AchievementsList';
import { GoalCard } from '../../src/components/progress/GoalCard';
import { LevelCard } from '../../src/components/progress/LevelCard';
import { OverallCard } from '../../src/components/progress/OverallCard';
import { PosList } from '../../src/components/progress/PosList';
import { StreakCard } from '../../src/components/progress/StreakCard';
import { Screen } from '../../src/components/Screen';
import { SlidingTabs } from '../../src/components/SlidingTabs';
import { useWords } from '../../src/components/words/WordsProvider';
import { useData } from '../../src/db/DataProvider';
import { uk } from '../../src/i18n/uk';
import { gridCell } from '../../src/progress/grid';
import { createProgressModel, type ProgressTab } from '../../src/progress/model';
import { sizes, spacing } from '../../src/theme';
import { themed, useTheme } from '../../src/theme/useTheme';

const TABS: readonly ProgressTab[] = ['stats', 'achievements'];

export default function ProgressScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { learning } = useWords();
  const { content, progress } = useData();
  const [model] = useState(() => createProgressModel({ learning, content, progress }));
  const status = useStore(model, (s) => s.status);
  const day = useStore(model, (s) => s.day);
  const stats = useStore(model, (s) => s.stats);
  const tab = useStore(model, (s) => s.tab);
  const { load, setTab } = model.getState();

  // Progress and "today" may have changed while the screen was away.
  useReadOnShow(load);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    return () => listener.remove();
  }, [load]);

  if (status !== 'ready' || !day || !stats) {
    return (
      <View style={styles.center}>
        {status === 'error' ? (
          <>
            <AppText color="errorText">{uk.data.readError}</AppText>
            <Button label={uk.data.retry} onPress={load} />
          </>
        ) : (
          <>
            <ActivityIndicator color={colors.primary} />
            <AppText color="textMuted">{uk.progress.loading}</AppText>
          </>
        )}
      </View>
    );
  }

  const cell = gridCell(stats.overall.total, sizes.grid);
  const untouched = stats.overall.known + stats.overall.learning === 0;

  return (
    <Screen title={uk.tabs.progress}>
      <BackupReminder />
      <StreakCard streak={day.streak} week={day.week} />
      <GoalCard goal={day.goal} />
      <SlidingTabs
        tabs={TABS}
        active={tab}
        onSelect={setTab}
        label={(item) => uk.progress.tabs[item]}
        renderTab={(item, selected) => (
          <AppText variant="button" color={selected ? 'text' : 'textMuted'} numberOfLines={1}>
            {uk.progress.tabs[item]}
          </AppText>
        )}
      />
      {tab === 'achievements' ? (
        <AchievementsList />
      ) : (
        <>
          <OverallCard counts={stats.overall} />
          {untouched && (
            <View style={styles.hint}>
              <AppText color="textMuted">{uk.progress.emptyHint}</AppText>
              <Button label={uk.progress.toWords} onPress={() => router.navigate('/words')} />
            </View>
          )}
          {stats.levels.map((level) => (
            <LevelCard key={level.level} stats={level} cell={cell} />
          ))}
          <PosList parts={stats.parts} />
        </>
      )}
    </Screen>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: colors.bg },
    hint: { gap: spacing.sm },
  }),
);
