// Choosing the words of a session and the order of their exercises (docs/03-learning.md,
// "Сесія тренування"). Pure: no storage, time comes as `today`, randomness as `rng`.
import { pick, type Rng } from '../srs/random';
import type { Card, LocalDay, Scheduler } from '../srs/types';

export const SESSION_LIMITS = {
  minLearning: 5, // words in learning for a session to be available
  reviews: 10,
  acquisition: 5, // phase A and new words together
  mistakesToDefer: 2,
} as const;

export type PlanEntry = {
  wordId: number;
  card: Card;
  firstSeenDate: LocalDay | null; // null = never had an exercise, a new word
  addedAt: string;
};

export type SessionPlan = { reviews: number[]; acquisition: number[] };
export type Unavailable = 'too_few' | 'nothing_due';
export type PlanResult = { ok: true; plan: SessionPlan } | { ok: false; reason: Unavailable };

// ISO dates and days sort by code point; localeCompare would depend on the engine's locale.
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byAdded = (a: PlanEntry, b: PlanEntry) => compare(a.addedAt, b.addedAt) || a.wordId - b.wordId;
// No due day = already due, so it goes first.
const byDue = (a: PlanEntry, b: PlanEntry) => compare(a.card.dueDate ?? '', b.card.dueDate ?? '') || byAdded(a, b);
const ids = (entries: PlanEntry[]) => entries.map((e) => e.wordId);

// newAllowance: how many words may still have their first exercise today.
export function planSession(
  entries: readonly PlanEntry[],
  scheduler: Scheduler,
  today: LocalDay,
  newAllowance: number,
): PlanResult {
  const learning = entries.filter((e) => e.card.status === 'learning');
  if (learning.length < SESSION_LIMITS.minLearning) return { ok: false, reason: 'too_few' };

  const inQueue = (queue: string) => learning.filter((e) => scheduler.queue(e.card, today) === queue);
  const reviews = inQueue('review').sort(byDue).slice(0, SESSION_LIMITS.reviews);
  const acquiring = inQueue('acquisition');
  const started = acquiring.filter((e) => e.firstSeenDate !== null).sort(byAdded);
  const fresh = acquiring.filter((e) => e.firstSeenDate === null).sort(byAdded);
  const acquisition = started.slice(0, SESSION_LIMITS.acquisition);
  const room = Math.min(SESSION_LIMITS.acquisition - acquisition.length, Math.max(0, newAllowance));
  acquisition.push(...fresh.slice(0, room));

  if (reviews.length + acquisition.length === 0) return { ok: false, reason: 'nothing_due' };
  return { ok: true, plan: { reviews: ids(reviews), acquisition: ids(acquisition) } };
}

export type QueueResult = 'continue' | 'done' | 'deferred';

export type SessionQueue = {
  current(): number | null; // the word waiting for an answer
  next(): number | null; // null = the session is over
  record(wordId: number, result: { correct: boolean; stillAcquiring: boolean }): QueueResult;
  deferred(): number[];
};

type Item = { kind: 'review' | 'acquisition'; mistakes: number; active: boolean };

// A review gets one exercise. A phase A word stays until it leaves phase A or makes
// 2 mistakes (then it waits for the next session). The same word never comes twice in
// a row while there are others.
export function createSessionQueue(plan: SessionPlan, rng: Rng): SessionQueue {
  const items = new Map<number, Item>();
  for (const id of plan.reviews) items.set(id, { kind: 'review', mistakes: 0, active: true });
  for (const id of plan.acquisition) items.set(id, { kind: 'acquisition', mistakes: 0, active: true });
  const deferred: number[] = [];
  let pending: number | null = null;
  let last: number | null = null;

  return {
    current: () => pending,

    next() {
      if (pending !== null) return pending;
      const active = [...items].filter(([, item]) => item.active).map(([id]) => id);
      if (active.length === 0) return null;
      const choices = active.length > 1 ? active.filter((id) => id !== last) : active;
      pending = pick(rng, choices);
      return pending;
    },

    record(wordId, { correct, stillAcquiring }) {
      if (pending === null || wordId !== pending) throw new Error(`Word ${wordId} is not the current one`);
      const item = items.get(wordId)!;
      pending = null;
      last = wordId;
      if (!correct) item.mistakes += 1;
      if (item.kind === 'review' || !stillAcquiring) {
        item.active = false;
        return 'done';
      }
      if (item.mistakes >= SESSION_LIMITS.mistakesToDefer) {
        item.active = false;
        deferred.push(wordId);
        return 'deferred';
      }
      return 'continue';
    },

    deferred: () => [...deferred],
  };
}
