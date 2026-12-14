// simple5 (docs/03-learning.md): phase A — stages 1…5, phase B — reviews after 1/3/7/14/30 days.
import { addDays } from './days';
import { pick } from './random';
import type { Card, ExerciseType, Scheduler } from './types';

export type Simple5State = {
  stage: number; // 1…5
  reviewStep: number; // 0 = phase A, 1…5 = phase B
  lapses: number; // mistakes in phase B
};

export const REVIEW_INTERVALS = [1, 3, 7, 14, 30] as const;
const LAST = 5;

const BY_STAGE: readonly ExerciseType[] = ['chooseTranslation', 'chooseWord', 'listen', 'assemble', 'spell'];
const REVIEW_TYPES: readonly ExerciseType[] = ['chooseWord', 'listen', 'assemble', 'spell'];

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

function read(card: Card): Simple5State {
  const s = card.schedulerState as Partial<Simple5State> | null;
  if (
    !s ||
    typeof s !== 'object' ||
    !isInt(s.stage, 1, LAST) ||
    !isInt(s.reviewStep, 0, LAST) ||
    !isInt(s.lapses, 0, Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error(`simple5: malformed state ${JSON.stringify(card.schedulerState)}`);
  }
  return { stage: s.stage, reviewStep: s.reviewStep, lapses: s.lapses };
}

function readLearning(card: Card): Simple5State {
  if (card.status !== 'learning') throw new Error('simple5: the word is not in learning');
  return read(card);
}

const learning = (state: Simple5State, dueDate: string | null): Card => ({
  status: 'learning',
  dueDate,
  schedulerState: state,
});

export const simple5: Scheduler = {
  name: 'simple5',

  init: () => learning({ stage: 1, reviewStep: 0, lapses: 0 }, null),

  isValid(card) {
    try {
      read(card);
      return true;
    } catch {
      return false;
    }
  },

  onAnswer(card, { correct }, { today }) {
    const s = readLearning(card);
    if (s.reviewStep === 0) {
      if (!correct) return { card: learning({ ...s, stage: Math.max(1, s.stage - 1) }, null), progressed: false };
      if (s.stage < LAST) return { card: learning({ ...s, stage: s.stage + 1 }, null), progressed: true };
      return { card: learning({ ...s, reviewStep: 1 }, addDays(today, REVIEW_INTERVALS[0])), progressed: true };
    }
    if (!correct) {
      const next = { ...s, reviewStep: Math.max(1, s.reviewStep - 1), lapses: s.lapses + 1 };
      return { card: learning(next, addDays(today, 1)), progressed: false };
    }
    if (s.reviewStep < LAST) {
      const step = s.reviewStep + 1;
      return { card: learning({ ...s, reviewStep: step }, addDays(today, REVIEW_INTERVALS[step - 1])), progressed: true };
    }
    return { card: { status: 'known', dueDate: null, schedulerState: s }, progressed: true };
  },

  // A phase B word without a due day (damaged data) is due rather than lost.
  isDue(card, today) {
    if (card.status !== 'learning') return false;
    if (card.dueDate === null) return read(card).reviewStep > 0;
    return card.dueDate <= today;
  },

  queue(card, today) {
    if (card.status !== 'learning') return 'none';
    if (read(card).reviewStep === 0) return 'acquisition';
    return simple5.isDue(card, today) ? 'review' : 'none';
  },

  // 5 stages and 5 reviews.
  progressOf(card) {
    const total = LAST + REVIEW_INTERVALS.length;
    if (card.status === 'known') return { done: total, total };
    const { stage, reviewStep } = read(card);
    return { done: reviewStep === 0 ? stage - 1 : LAST + reviewStep - 1, total };
  },

  remaining(card) {
    const { stage, reviewStep } = readLearning(card);
    return reviewStep === 0 ? LAST - stage + 1 : 1;
  },

  nextExercise(card, rng, { audio }) {
    const s = readLearning(card);
    if (s.reviewStep === 0) {
      const type = BY_STAGE[s.stage - 1];
      return type === 'listen' && !audio ? 'chooseTranslation' : type;
    }
    return pick(rng, audio ? REVIEW_TYPES : REVIEW_TYPES.filter((t) => t !== 'listen'));
  },
};
