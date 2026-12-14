// The scheduler contract (docs/03-learning.md, "Модульна межа"). LearningService and screens
// see only this: simple5 today, FSRS later, with no change outside src/srs/.
import type { StoredStatus } from '../db/types';
import type { LocalDay } from './days';
import type { Rng } from './random';

export type { LocalDay } from './days';

// `today` is the local calendar day of `now`, computed once by the caller's calendar.
export type Moment = { now: Date; today: LocalDay };

export type ExerciseType = 'chooseTranslation' | 'chooseWord' | 'listen' | 'assemble' | 'spell';

export type Card = {
  status: StoredStatus;
  dueDate: LocalDay | null;
  schedulerState: unknown; // opaque, owned by the scheduler, stored as JSON
};

export type AnswerOutcome = {
  card: Card;
  progressed: boolean; // a step forward, for the daily goal
};

export type Queue = 'review' | 'acquisition' | 'none';

export type StepProgress = { done: number; total: number };

export type Scheduler = {
  readonly name: string;
  init(at: Moment): Card;
  isValid(card: Card): boolean; // a stored or imported state this scheduler can work with
  onAnswer(card: Card, answer: { correct: boolean; exerciseType: ExerciseType }, at: Moment): AnswerOutcome;
  isDue(card: Card, today: LocalDay): boolean;
  queue(card: Card, today: LocalDay): Queue;
  progressOf(card: Card): StepProgress; // how far the word is on its way to `known`
  remaining(card: Card): number; // correct answers until the word leaves today's session
  nextExercise(card: Card, rng: Rng, options: { audio: boolean }): ExerciseType;
};
