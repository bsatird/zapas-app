// State of the reminder to save a copy, without React Native.
import { createStore } from 'zustand/vanilla';

import type { ProgressRepo, StatsRepo } from '../db/types';
import { exportBackup, type ExportDeps } from './export';
import type { CopyMarks } from './marks';
import { shouldRemind } from './reminder';

export type ReminderDeps = ExportDeps & { progress: ProgressRepo; stats: StatsRepo; marks: CopyMarks };

export type ReminderState = {
  due: boolean;
  busy: boolean;
  failed: boolean;
  check(): Promise<void>;
  save(): Promise<void>;
  dismiss(): void;
};

export function createReminderModel(deps: ReminderDeps) {
  return createStore<ReminderState>()((set, get) => ({
    due: false,
    busy: false,
    failed: false,

    async check() {
      try {
        const [words, attempts] = await Promise.all([deps.progress.listAll(), deps.stats.listTestAttempts()]);
        const facts = { words, testTimes: attempts.map((a) => a.takenAt), ...deps.marks.read() };
        set({ due: shouldRemind(facts, deps.now()) });
      } catch (error) {
        console.warn(error);
        set({ due: false });
      }
    },

    async save() {
      if (get().busy) return;
      set({ busy: true, failed: false });
      try {
        await exportBackup(deps);
      } catch (error) {
        console.error(error);
        set({ failed: true });
      }
      set({ busy: false });
      await get().check(); // a closed share menu leaves no mark: still due
    },

    dismiss() {
      deps.marks.dismissed(deps.now());
      set({ due: false, failed: false });
    },
  }));
}
