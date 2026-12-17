import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { FilterNotice } from '../../src/components/words/FilterNotice';
import { FilterSheet } from '../../src/components/words/FilterSheet';
import { LearningHeader } from '../../src/components/words/LearningHeader';
import { SearchBar } from '../../src/components/words/SearchBar';
import { SegmentedTabs, useSegmentDrag } from '../../src/components/words/SegmentedTabs';
import { UndoToast } from '../../src/components/words/UndoToast';
import { WordRow } from '../../src/components/words/WordRow';
import { useWords, useWordsState } from '../../src/components/words/WordsProvider';
import type { Word } from '../../src/db/types';
import { uk } from '../../src/i18n/uk';
import { hasTwin } from '../../src/learning/homographs';
import { spacing } from '../../src/theme';
import { themed, useTheme } from '../../src/theme/useTheme';
import { countByStatus, listView, statusOf } from '../../src/words/select';

export default function WordsScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { model, learning } = useWords();
  const status = useWordsState((s) => s.status);
  const index = useWordsState((s) => s.index);
  const rows = useWordsState((s) => s.rows);
  const tab = useWordsState((s) => s.tab);
  const query = useWordsState((s) => s.query);
  const levels = useWordsState((s) => s.levels);
  const pos = useWordsState((s) => s.pos);
  const summary = useWordsState((s) => s.summary);
  const sessionOpen = useWordsState((s) => s.sessionOpen);
  const { load, refresh, setTab, setQuery, toggleLevel, togglePos, resetFilters, act } = model.getState();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const list = useRef<FlashListRef<Word>>(null);
  // Under a finger the switch keeps the list as it is: the segment opens when the finger lets go.
  const { drag } = useSegmentDrag(tab, setTab);

  // Progress and "today" may have changed while the screen was away.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => listener.remove();
  }, [refresh]);

  // Typing stays responsive: the list catches up a moment later.
  const deferredQuery = useDeferredValue(query);
  const { words, total, filtering } = useMemo(
    () => listView(index, rows, tab, { query: deferredQuery, levels, pos }),
    [index, rows, tab, deferredQuery, levels, pos],
  );
  const counts = useMemo(() => countByStatus(index, rows), [index, rows]);
  const all = useMemo(() => index.map((entry) => entry.word), [index]);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [deferredQuery, levels, pos]);

  const open = useCallback(
    (wordId: number) => router.push({ pathname: '/word/[id]', params: { id: String(wordId) } }),
    [router],
  );

  const renderWord = useCallback(
    ({ item }: { item: Word }) => {
      const row = rows.get(item.id);
      const step = row?.status === 'learning' ? learning.progressOf(row) : null;
      return (
        <WordRow
          word={item}
          status={statusOf(rows, item.id)}
          done={step?.done ?? 0}
          total={step?.total ?? 0}
          sessionOpen={sessionOpen}
          twin={hasTwin(item, all)}
          onAction={act}
          onOpen={open}
        />
      );
    },
    [rows, learning, sessionOpen, all, act, open],
  );

  if (status !== 'ready') {
    return (
      <View style={styles.center}>
        {status === 'loading' ? (
          <>
            <ActivityIndicator color={colors.primary} />
            <AppText color="textMuted">{uk.words.loading}</AppText>
          </>
        ) : (
          <>
            <AppText color="errorText">{uk.data.readError}</AppText>
            <Button label={uk.data.retry} onPress={load} />
          </>
        )}
      </View>
    );
  }

  const filtered = levels.length > 0 || pos.length > 0;
  const filterSummary = filtered
    ? [levels.join(', '), pos.map((item) => uk.pos[item]).join(', ')].filter(Boolean).join(' · ')
    : uk.words.allFilters;

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <View style={styles.top}>
        <SegmentedTabs active={tab} counts={counts} onSelect={setTab} drag={drag} />
        <SearchBar query={query} filtered={filtered} onQuery={setQuery} onFilters={() => setFiltersOpen(true)} />
        <AppText variant="caption" color="textMuted" numberOfLines={1}>
          {filterSummary}
        </AppText>
        {filtering && <FilterNotice shown={words.length} total={total} onReset={resetFilters} />}
      </View>

      <View style={styles.body}>
        <FlashList
          // A new list per tab: each starts at its top.
          key={tab}
          ref={list}
          data={words}
          renderItem={renderWord}
          keyExtractor={(word) => String(word.id)}
          maintainVisibleContentPosition={{ disabled: true }}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            tab === 'learning' ? (
              <LearningHeader
                count={counts.learning}
                summary={summary}
                onAdd={() => setTab('new')}
                onStart={() => router.push('/learn')}
              />
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <AppText color="textMuted" style={styles.emptyText}>
                {filtering ? uk.words.empty.search : uk.words.empty[tab]}
              </AppText>
              {filtering && (
                <Button label={uk.words.clearFilters} accessibilityLabel={uk.words.reset} onPress={resetFilters} />
              )}
            </View>
          }
        />
        <UndoToast />
      </View>

      <FilterSheet
        visible={filtersOpen}
        levels={levels}
        pos={pos}
        onLevel={toggleLevel}
        onPos={togglePos}
        onReset={resetFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </SafeAreaView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    top: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.md, gap: spacing.sm },
    body: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: colors.bg },
    // Room for the undo toast under the last row.
    list: { paddingBottom: spacing.xl * 3 },
    empty: { padding: spacing.lg, gap: spacing.md },
    emptyText: { textAlign: 'center' },
  }),
);
