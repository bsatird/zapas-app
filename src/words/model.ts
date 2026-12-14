// State and actions of the words screen, without React Native. Statuses change only
// through LearningService; memory is updated after the write, one word at a time.
import { createStore } from 'zustand/vanilla';

import type { ContentRepo, Level, PartOfSpeech, ProgressRepo, Word, WordProgress, WordStatus } from '../db/types';
import type { LearningService, TrainingSummary, WordSnapshot } from '../learning/LearningService';
import { SESSION_LIMITS } from '../learning/session';
import { indexWords, statusOf, type IndexedWord, type Rows } from './select';

export type WordAction = 'learn' | 'know' | 'relearn' | 'forget';

export type Undo = { kind: WordAction; wordId: number; word: string; snapshot: WordSnapshot };

export type WordsState = {
  status: 'loading' | 'error' | 'ready';
  index: readonly IndexedWord[];
  rows: Rows;
  tab: WordStatus;
  query: string;
  levels: readonly Level[];
  pos: readonly PartOfSpeech[];
  summary: TrainingSummary | null;
  undo: Undo | null;
  actionFailed: boolean;
  sessionOpen: boolean;

  load(): Promise<void>;
  refresh(): Promise<void>; // progress changed outside this screen
  dataReplaced(): Promise<void>; // reset or import: nothing earlier can be undone
  setTab(tab: WordStatus): void;
  setQuery(query: string): void;
  toggleLevel(level: Level): void;
  togglePos(pos: PartOfSpeech): void;
  resetFilters(): void;
  act(wordId: number, kind: WordAction): Promise<void>;
  undoLast(): Promise<void>;
  dismissUndo(): void;
  dismissError(): void;
  setSessionOpen(open: boolean): void;
};

export type WordsDeps = {
  content: ContentRepo;
  progress: ProgressRepo;
  learning: LearningService;
};

/** Actions a word allows; the first one is the main one (swipe). */
export function actionsFor(status: WordStatus, sessionOpen: boolean): WordAction[] {
  if (status === 'new') return ['learn', 'know'];
  if (status === 'known') return ['relearn'];
  // A word in an open session keeps its status (stage 4 review, finding 2).
  return sessionOpen ? [] : ['forget', 'know'];
}

export const wordsNeeded = (learningCount: number) =>
  Math.max(0, SESSION_LIMITS.minLearning - learningCount);

const toggled = <T>(list: readonly T[], item: T) =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item];

export function createWordsModel({ content, progress, learning }: WordsDeps) {
  const run: Record<WordAction, (wordId: number) => Promise<void>> = {
    learn: learning.startLearning,
    know: learning.markKnown,
    relearn: learning.returnToLearning,
    forget: learning.returnToDictionary,
  };

  // Writes and re-reads go one after another, in the order they were asked for.
  let tail: Promise<unknown> = Promise.resolve();
  const inOrder = <T>(task: () => Promise<T>): Promise<T> => {
    const result = tail.then(task, task);
    tail = result.catch(() => undefined);
    return result;
  };

  return createStore<WordsState>()((set, get) => {
    const byWordId = (list: readonly WordProgress[]) => new Map(list.map((row) => [row.wordId, row]));

    const put = (wordId: number, row: WordProgress | null) => {
      const rows = new Map(get().rows);
      if (row) rows.set(wordId, row);
      else rows.delete(wordId);
      set({ rows });
    };

    const readSummary = async () => {
      try {
        set({ summary: await learning.trainingSummary() });
      } catch (error) {
        console.error(error);
        set({ summary: null });
      }
    };

    const reread = async () => {
      set({ rows: byWordId(await progress.listAll()) });
      await readSummary();
    };

    // A failed write: show what the database really holds.
    const failed = async (error: unknown) => {
      console.error(error);
      set({ actionFailed: true, undo: null });
      await reread().catch((again) => console.error(again));
    };

    return {
      status: 'loading',
      index: [],
      rows: new Map(),
      tab: 'new',
      query: '',
      levels: [],
      pos: [],
      summary: null,
      undo: null,
      actionFailed: false,
      sessionOpen: false,

      load: () =>
        inOrder(async () => {
          set({ status: 'loading' });
          try {
            const [words, rows] = await Promise.all([content.list(), progress.listAll()]);
            set({ index: indexWords(words), rows: byWordId(rows) });
            await readSummary();
            set({ status: 'ready' });
          } catch (error) {
            console.error(error);
            set({ status: 'error' });
          }
        }),

      refresh: () =>
        inOrder(async () => {
          if (get().status !== 'ready') return;
          await reread().catch(failed);
        }),

      dataReplaced: () => {
        set({ undo: null, actionFailed: false });
        return get().refresh();
      },

      setTab: (tab) => set({ tab }),
      setQuery: (query) => set({ query }),
      toggleLevel: (level) => set({ levels: toggled(get().levels, level) }),
      togglePos: (pos) => set({ pos: toggled(get().pos, pos) }),
      resetFilters: () => set({ query: '', levels: [], pos: [] }),

      act: (wordId, kind) =>
        inOrder(async () => {
          const { rows, sessionOpen, index } = get();
          if (!actionsFor(statusOf(rows, wordId), sessionOpen).includes(kind)) return;
          const word: Word | undefined = index.find((entry) => entry.word.id === wordId)?.word;
          if (!word) return;
          try {
            const before = await learning.snapshot(wordId);
            await run[kind](wordId);
            put(wordId, (await learning.snapshot(wordId)).row);
            set({ undo: { kind, wordId, word: word.word, snapshot: before }, actionFailed: false });
          } catch (error) {
            await failed(error);
            return;
          }
          await readSummary();
        }),

      undoLast: () =>
        inOrder(async () => {
          const { undo, sessionOpen } = get();
          if (!undo || sessionOpen) return;
          set({ undo: null });
          try {
            await learning.restore(undo.snapshot);
            put(undo.wordId, undo.snapshot.row);
          } catch (error) {
            await failed(error);
            return;
          }
          await readSummary();
        }),

      dismissUndo: () => set({ undo: null }),
      dismissError: () => set({ actionFailed: false }),

      setSessionOpen(open) {
        set(open ? { sessionOpen: true, undo: null } : { sessionOpen: false });
      },
    };
  });
}

export type WordsModel = ReturnType<typeof createWordsModel>;
