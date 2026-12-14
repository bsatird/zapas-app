// Schedulers by the name stored in word_progress.scheduler. FSRS joins here with a migration.
import { simple5 } from './simple5';
import type { Scheduler } from './types';

const SCHEDULERS: Record<string, Scheduler> = { [simple5.name]: simple5 };

export const DEFAULT_SCHEDULER = simple5;

export function getScheduler(name: string): Scheduler {
  const scheduler = SCHEDULERS[name];
  if (!scheduler) throw new Error(`Unknown scheduler: ${name}`);
  return scheduler;
}
