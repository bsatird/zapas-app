// State of the "Test" tab: the chosen level and the stored attempts. No React Native.
import { createStore } from 'zustand/vanilla';

import { LEVELS, type ContentRepo, type LevelFilter, type TestAttempt } from '../db/types';
import type { LearningService } from '../learning/LearningService';

export type QuizHomeDeps = {
  learning: Pick<LearningService, 'quizAttempts'>;
  content: ContentRepo;
};

export type QuizHomeState = {
  status: 'loading' | 'error' | 'ready';
  level: LevelFilter;
  attempts: TestAttempt[]; // every level, newest first
  counts: Record<LevelFilter, number>; // words to ask about

  load(): Promise<void>; // also after a test: a ready screen stays on while it re-reads
  setLevel(level: LevelFilter): void;
};

export function createQuizHomeModel({ learning, content }: QuizHomeDeps) {
  return createStore<QuizHomeState>()((set, get) => ({
    status: 'loading',
    level: 'all',
    attempts: [],
    counts: { all: 0, A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 },

    async load() {
      if (get().status === 'error') set({ status: 'loading' });
      try {
        const [attempts, byLevel] = await Promise.all([learning.quizAttempts(), content.countByLevel()]);
        const all = LEVELS.reduce((sum, level) => sum + byLevel[level], 0);
        set({ status: 'ready', attempts, counts: { all, ...byLevel } });
      } catch (error) {
        console.error(error);
        set({ status: 'error' });
      }
    },

    setLevel: (level) => set({ level }),
  }));
}

export type QuizHomeModel = ReturnType<typeof createQuizHomeModel>;
