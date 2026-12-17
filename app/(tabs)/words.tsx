import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { EmptySegment } from '../../src/components/words/EmptySegment';
import { FilterNotice } from '../../src/components/words/FilterNotice';
import { FilterSheet } from '../../src/components/words/FilterSheet';
import { LearningHeader } from '../../src/components/words/LearningHeader';
import { SearchBar } from '../../src/components/words/SearchBar';
import { SegmentCopy } from '../../src/components/words/SegmentCopy';
import { SEGMENTS, SegmentedTabs, useSegmentDrag } from '../../src/components/words/SegmentedTabs';
import { UndoToast } from '../../src/components/words/UndoToast';
import { WordRow } from '../../src/components/words/WordRow';
import type { RowLook } from '../../src/components/words/WordRowContent';
import { useWords, useWordsState } from '../../src/components/words/WordsProvider';
import type { Word, WordStatus } from '../../src/db/types';
import { uk } from '../../src/i18n/uk';
import { hasTwin } from '../../src/learning/homographs';
import { spacing } from '../../src/theme';
import { themed, useTheme } from '../../src/theme/useTheme';
import { COPY_ROWS, countByStatus, listView, selectWords, statusOf } from '../../src/words/select';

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
  const { width } = useWindowDimensions();

  // Under a finger the switch moves the list aside and shows the start of the segment it goes to
  // (docs/16-stage-12.md, step 5); the segment opens when the finger lets go. Still ONE FlashList: the
  // others are copies of a few rows. As the pages of the tabs, the segments stand side by side in a
  // row that only the UI thread moves; each stands in its slot by a plain style, which changes in the
  // same commit as what it shows.
  const { drag, moving } = useSegmentDrag(tab, setTab);
  const { position } = drag.pill;
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -position.value * width }] }));
  // The segment whose list has drawn its rows: until then its copy lies over it (FlashList shows new
  // rows a frame after it mounts). And the slot the row stood at before a press: the UI thread moves
  // the row a moment after the list has changed, and for that moment a copy stands there too.
  const [loaded, setLoaded] = useState<WordStatus | null>(tab);
  const [rest, setRest] = useState(tab);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setRest(tab));
    return () => cancelAnimationFrame(frame);
  }, [tab]);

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

  const lookOf = useCallback(
    (item: Word): RowLook => {
      const row = rows.get(item.id);
      const step = row?.status === 'learning' ? learning.progressOf(row) : null;
      return {
        word: item,
        status: statusOf(rows, item.id),
        done: step?.done ?? 0,
        total: step?.total ?? 0,
        twin: hasTwin(item, all),
      };
    },
    [rows, learning, all],
  );

  const renderWord = useCallback(
    ({ item }: { item: Word }) => <WordRow {...lookOf(item)} sessionOpen={sessionOpen} onAction={act} onOpen={open} />,
    [lookOf, sessionOpen, act, open],
  );

  // Slot by slot, the segment a copy shows there: every other one while the switch moves, the open one
  // over its list until the list is drawn (an empty list is drawn at once, and never says it has
  // loaded), and the open one where the row still stands after a press.
  const copied = SEGMENTS.map((segment) => {
    if (segment !== tab) return moving ? segment : segment === rest ? tab : null;
    return loaded !== tab && words.length > 0 ? tab : null;
  });
  const shownKey = copied.join(' ');
  const copies = useMemo(() => {
    const filters = { query: deferredQuery, levels, pos };
    const content = new Map<WordStatus, RowLook[]>();
    return (shownKey.split(' ') as (WordStatus | '')[]).flatMap((segment, slot) => {
      if (segment === '') return [];
      if (!content.has(segment)) {
        content.set(segment, selectWords(index, rows, segment, filters, COPY_ROWS).map(lookOf));
      }
      return [{ slot, segment, rows: content.get(segment)! }];
    });
  }, [shownKey, index, rows, deferredQuery, levels, pos, lookOf]);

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

  const header = (segment: WordStatus) =>
    segment === 'learning' ? (
      <LearningHeader
        count={counts.learning}
        summary={summary}
        onAdd={() => setTab('new')}
        onStart={() => router.push('/learn')}
      />
    ) : null;
  const empty = (segment: WordStatus) => (
    <EmptySegment tab={segment} filtering={filtering} onReset={resetFilters} />
  );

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
        <View style={styles.window}>
          <Animated.View style={[styles.row, { width: width * SEGMENTS.length }, row]}>
            <View style={[styles.slot, { left: SEGMENTS.indexOf(tab) * width, width }]}>
              <FlashList
                // A new list per tab: each starts at its top, as its copy does.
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
                ListHeaderComponent={header(tab)}
                ListEmptyComponent={empty(tab)}
                onLoad={() => setLoaded(tab)}
              />
            </View>
            {copies.map(({ slot, segment, rows: look }) => (
              <SegmentCopy
                key={slot}
                style={[styles.slot, { left: slot * width, width }]}
                header={header(segment)}
                rows={look}
                empty={empty(segment)}
              />
            ))}
          </Animated.View>
        </View>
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
    // The list and the copies stand side by side: what is beside the screen is not seen.
    window: { flex: 1, overflow: 'hidden' },
    row: { flex: 1 },
    slot: { position: 'absolute', top: 0, bottom: 0 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: colors.bg },
    // Room for the undo toast under the last row.
    list: { paddingBottom: spacing.xl * 3 },
  }),
);
