// State of the progress tab: today's numbers, the statistics and the chosen sub-tab.
// No React Native.
import { createStore } from 'zustand/vanilla';

import type { ContentRepo, ProgressRepo, Word } from '../db/types';
import type { DayOverview, LearningService } from '../learning/LearningService';
import { progressStats, type ProgressStats } from './stats';

export type ProgressTab = 'stats' | 'achievements';

export type ProgressDeps = {
  learning: Pick<LearningService, 'dayOverview'>;
  content: ContentRepo;
  progress: ProgressRepo;
};

export type ProgressState = {
  status: 'loading' | 'error' | 'ready';
  day: DayOverview | null;
  stats: ProgressStats | null;
  tab: ProgressTab;

  load(): Promise<void>; // also on return to the tab: a ready screen stays on while it re-reads
  setTab(tab: ProgressTab): void;
};

export function createProgressModel({ learning, content, progress }: ProgressDeps) {
  // words.db does not change while the app runs. A failed read is not cached.
  let words: Promise<Word[]> | null = null;
  const allWords = () =>
    (words ??= content.list().catch((error: unknown) => {
      words = null;
      throw error;
    }));
  let latest = 0;

  return createStore<ProgressState>()((set, get) => ({
    status: 'loading',
    day: null,
    stats: null,
    tab: 'stats',

    async load() {
      const run = ++latest;
      if (get().status === 'error') set({ status: 'loading' });
      try {
        const [day, list, rows] = await Promise.all([learning.dayOverview(), allWords(), progress.listAll()]);
        if (run !== latest) return;
        set({ status: 'ready', day, stats: progressStats(list, rows) });
      } catch (error) {
        console.error(error);
        if (run === latest) set({ status: 'error' });
      }
    },

    setTab: (tab) => set({ tab }),
  }));
}

export type ProgressModel = ReturnType<typeof createProgressModel>;
