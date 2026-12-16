// The only entry point for screens (CLAUDE.md, rule 3). Knows the repositories and the
// Scheduler contract, never a concrete algorithm.
import type {
  ContentRepo,
  LevelFilter,
  NewTestAttempt,
  ProgressRepo,
  SettingsRepo,
  StatsRepo,
  TestAttempt,
  Word,
  WordProgress,
} from '../db/types';
import { canAccessWord } from '../entitlements';
import type { Rng } from '../srs/random';
import type { Card, Moment, Scheduler, StepProgress } from '../srs/types';
import type { Verdict } from './answers';
import { momentAt, type Calendar } from './calendar';
import { buildExercise, evaluate, type Answer, type Exercise } from './exercises';
import { forecastDays, type DayForecast } from './forecast';
import { canSpeakWord } from './homographs';
import { computeStreak, goalProgress, weekOf, type GoalProgress, type WeekDay } from './progress';
import { pickQuizWords } from './quiz';
import { createSessionQueue, planSession, type PlanResult, type SessionPlan, type Unavailable } from './session';

export type LearningDeps = {
  content: ContentRepo;
  progress: ProgressRepo;
  stats: StatsRepo;
  settings: SettingsRepo;
  scheduler: Scheduler;
  calendar: Calendar;
  clock: () => Date;
  rng: Rng;
  englishVoiceAvailable: () => Promise<boolean>;
};

export type Availability = { ok: true } | { ok: false; reason: Unavailable };
export type StartResult = { ok: true; session: LearningSession } | { ok: false; reason: Unavailable };

export type AnswerResult = {
  verdict: Verdict; // 'almost', 'synonym': same exercise again, nothing saved
  wordDone: boolean; // the word has left this session
  deferred: boolean; // …because of 2 mistakes
};

export type SessionSummary = {
  answered: number;
  correct: number;
  wrong: number;
  wordsProgressed: number;
  deferred: number[];
  toReview: number; // left phase A in this session
  known: number; // became known in this session
  mistakes: Word[]; // words with at least one wrong answer
  goalAdded: number; // words this session added to the daily goal
};

export type TrainingSummary = {
  availability: Availability;
  reviews: number; // due today
  continuing: number; // phase A words already started
  fresh: number; // new words today's allowance still lets in
};

// Streak, week and daily goal, all about the same "today".
export type DayOverview = { streak: number; week: WeekDay[]; goal: GoalProgress };

// Today's goal and what waits on each of the coming days, today first (reminders).
// `minute`: minutes after local midnight at the same instant `days[0]` is today.
export type Forecast = { goal: GoalProgress; days: DayForecast[]; minute: number };

// A word's stored progress at one moment; `row: null` = it was in the dictionary.
export type WordSnapshot = { wordId: number; row: WordProgress | null };

export type LearningSession = {
  current(): Exercise | null; // null: every word is done, call finish()
  attempt(): 1 | 2;
  progress(): StepProgress; // in exercises; `done` never goes back
  submit(answer: Answer): Promise<AnswerResult>;
  finish(): Promise<SessionSummary>; // counts the session for the streak
};

export type QuizQuestion = Extract<Exercise, { type: 'chooseTranslation' }>;

export type LearningService = {
  availability(): Promise<Availability>;
  startSession(): Promise<StartResult>;
  todayGoal(): Promise<GoalProgress>;
  streak(): Promise<number>;
  dayOverview(): Promise<DayOverview>;
  startLearning(wordId: number): Promise<void>; // dictionary → learning
  markKnown(wordId: number): Promise<void>; // dictionary or learning → known
  returnToLearning(wordId: number): Promise<void>; // known → learning, stage 1
  returnToDictionary(wordId: number): Promise<void>; // forget all progress
  trainingSummary(): Promise<TrainingSummary>;
  forecast(days: number): Promise<Forecast>;
  progressOf(row: WordProgress): StepProgress;
  snapshot(wordId: number): Promise<WordSnapshot>;
  restore(snapshot: WordSnapshot): Promise<void>; // undo of a status change
  // The "Test" tab. None of these touches word statuses, the daily goal or the streak.
  startQuiz(level: LevelFilter): Promise<QuizQuestion[]>; // empty: the level has no words
  saveQuiz(result: Omit<NewTestAttempt, 'takenAt'>): Promise<TestAttempt>;
  quizAttempts(): Promise<TestAttempt[]>; // every level, newest first
  notKnown(wordIds: readonly number[]): Promise<number[]>;
};

// A session without a mistake counts for the «Без помилок» achievements only from this size on:
// one review answered right is not a clean session yet.
export const PERFECT_MIN_ANSWERS = 5;

const toCard = (row: WordProgress): Card => ({
  status: row.status,
  dueDate: row.dueDate,
  schedulerState: row.schedulerState,
});

export function createLearningService(deps: LearningDeps): LearningService {
  const { content, progress, stats, settings, scheduler, calendar, clock, rng } = deps;
  const moment = (): Moment => momentAt(calendar, clock());
  let words: Promise<Word[]> | null = null;
  // A failed read is not cached.
  const pool = () =>
    (words ??= content.list().catch((error: unknown) => {
      words = null;
      throw error;
    }));

  function cardOf(row: WordProgress): Card {
    if (row.scheduler !== scheduler.name) {
      throw new Error(`Word ${row.wordId} is scheduled by ${row.scheduler}, not ${scheduler.name}`);
    }
    return toCard(row);
  }

  function freshRow(wordId: number, card: Card, at: Moment): WordProgress {
    const stamp = at.now.toISOString();
    return {
      wordId,
      ...card,
      scheduler: scheduler.name,
      correctCount: 0,
      wrongCount: 0,
      firstSeenDate: null,
      lastProgressedDate: null,
      addedAt: stamp,
      knownAt: card.status === 'known' ? stamp : null,
      knownVia: card.status === 'known' ? 'marked' : null,
      updatedAt: stamp,
    };
  }

  // Learning words that still exist in words.db (orphans are not shown anywhere).
  async function plan(
    at: Moment,
  ): Promise<{ result: PlanResult; rows: Map<number, WordProgress>; newAllowance: number }> {
    const [all, rows, day, newPerDay] = await Promise.all([
      pool(),
      progress.listByStatus('learning'),
      stats.getDay(at.today),
      settings.get('newPerDay'),
    ]);
    const present = new Set(all.map((w) => w.id));
    const live = rows.filter((row) => present.has(row.wordId));
    const entries = live.map((row) => ({
      wordId: row.wordId,
      card: cardOf(row),
      firstSeenDate: row.firstSeenDate,
      addedAt: row.addedAt,
    }));
    const newAllowance = Math.max(0, newPerDay - day.newWordsStarted);
    const result = planSession(entries, scheduler, at.today, newAllowance);
    return { result, rows: new Map(live.map((row) => [row.wordId, row])), newAllowance };
  }

  async function completedDays() {
    const days = await stats.listDays('0000-01-01', '9999-12-31');
    return days.filter((d) => d.sessionsCompleted > 0).map((d) => d.date);
  }

  async function goalOn(today: string) {
    const [day, goal] = await Promise.all([stats.getDay(today), settings.get('dailyGoal')]);
    return goalProgress(day.wordsProgressed, goal);
  }

  async function audioAvailable() {
    return (await settings.get('speech')) && (await deps.englishVoiceAvailable());
  }

  function openSession(sessionPlan: SessionPlan, rows: Map<number, WordProgress>, all: Word[], audio: boolean) {
    const byId = new Map(all.map((w) => [w.id, w]));
    const queue = createSessionQueue(sessionPlan, rng);
    const progressed = new Set<number>();
    const tally = { answered: 0, correct: 0, wrong: 0, toReview: 0, known: 0, goalAdded: 0 };
    const mistakes = new Set<number>();
    // Progress: every word weighs the exercises it needed when the session started.
    const weight = new Map(
      [...sessionPlan.reviews, ...sessionPlan.acquisition].map((id) => [id, scheduler.remaining(cardOf(rows.get(id)!))]),
    );
    const passed = new Map<number, number>();
    const pass = (id: number, left: boolean) => {
      const full = weight.get(id)!;
      const now = left ? full : full - scheduler.remaining(cardOf(rows.get(id)!));
      passed.set(id, Math.max(passed.get(id) ?? 0, now));
    };
    const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0);
    let exercise: Exercise | null = null;
    let attempt: 1 | 2 = 1;
    let busy = false;
    let finished = false;

    const advance = () => {
      const id = queue.next();
      attempt = 1;
      if (id === null) {
        exercise = null;
        return;
      }
      const word = byId.get(id)!;
      // A spelling with two words (record: verb and noun) has one system voice: no listening.
      const type = scheduler.nextExercise(cardOf(rows.get(id)!), rng, { audio: audio && canSpeakWord(word, all) });
      exercise = buildExercise(type, word, all, rng);
    };

    async function record(current: Exercise, correct: boolean) {
      const at = moment();
      const id = current.word.id;
      const row = rows.get(id)!;
      // The word was changed outside this session (status buttons, another session, a
      // resend after a failed write): the answer is dropped and the word leaves.
      if (JSON.stringify(await progress.get(id)) !== JSON.stringify(row)) return null;
      const outcome = scheduler.onAnswer(cardOf(row), { correct, exerciseType: current.type }, at);
      const isNew = row.firstSeenDate === null;
      // A day later than today (the time zone moved back) counts as today.
      const countedToday = row.lastProgressedDate !== null && row.lastProgressedDate >= at.today;
      const countsForGoal = outcome.progressed && !countedToday;
      const becameKnown = outcome.card.status === 'known' && row.status !== 'known';
      const next: WordProgress = {
        ...row,
        ...outcome.card,
        correctCount: row.correctCount + (correct ? 1 : 0),
        wrongCount: row.wrongCount + (correct ? 0 : 1),
        firstSeenDate: row.firstSeenDate ?? at.today,
        lastProgressedDate: outcome.progressed && !countedToday ? at.today : row.lastProgressedDate,
        knownAt: becameKnown ? at.now.toISOString() : row.knownAt,
        knownVia: becameKnown ? 'learned' : row.knownVia,
        updatedAt: at.now.toISOString(),
      };
      await progress.save(next);
      if (isNew || countsForGoal) {
        await stats.addToDay(at.today, {
          newWordsStarted: isNew ? 1 : 0,
          wordsProgressed: countsForGoal ? 1 : 0,
        });
      }
      // Only now: if a write above failed, the stored row differs and a resend is dropped.
      rows.set(id, (await progress.get(id))!);
      if (outcome.progressed) progressed.add(id);
      const stillAcquiring = scheduler.queue(outcome.card, at.today) === 'acquisition';
      if (countsForGoal) tally.goalAdded += 1;
      if (becameKnown) tally.known += 1;
      else if (!stillAcquiring && scheduler.queue(cardOf(row), at.today) === 'acquisition') tally.toReview += 1;
      return stillAcquiring;
    }

    advance();

    const session: LearningSession = {
      current: () => exercise,
      attempt: () => attempt,
      progress: () => ({ done: sum(passed.values()), total: sum(weight.values()) }),

      async submit(answer) {
        const current = exercise;
        if (!current) throw new Error('The session has no exercise left');
        if (busy) throw new Error('The previous answer is still being saved');
        const verdict = evaluate(current, answer, attempt);
        if (verdict === 'almost' || verdict === 'synonym') {
          if (verdict === 'almost') attempt = 2; // a synonym keeps the try
          return { verdict, wordDone: false, deferred: false };
        }
        busy = true;
        try {
          const correct = verdict === 'correct';
          const stillAcquiring = await record(current, correct);
          const dropped = stillAcquiring === null;
          const result = queue.record(current.word.id, { correct, stillAcquiring: stillAcquiring ?? false });
          if (!dropped) {
            tally.answered += 1;
            tally[correct ? 'correct' : 'wrong'] += 1;
            if (!correct) mistakes.add(current.word.id);
          }
          pass(current.word.id, result !== 'continue');
          advance();
          return { verdict, wordDone: result !== 'continue', deferred: result === 'deferred' };
        } finally {
          busy = false;
        }
      },

      async finish() {
        if (exercise) throw new Error('The session is not over yet');
        if (finished) throw new Error('The session is already finished');
        finished = true;
        const perfect = tally.wrong === 0 && tally.answered >= PERFECT_MIN_ANSWERS;
        try {
          await stats.addToDay(moment().today, { sessionsCompleted: 1, perfectSessions: perfect ? 1 : 0 });
        } catch (error) {
          finished = false; // nothing was counted: the screen may try again
          throw error;
        }
        return {
          ...tally,
          wordsProgressed: progressed.size,
          deferred: queue.deferred(),
          mistakes: [...mistakes].map((id) => byId.get(id)!),
        };
      },
    };
    return session;
  }

  return {
    async availability() {
      const { result } = await plan(moment());
      return result.ok ? { ok: true } : result;
    },

    async startSession() {
      const { result, rows } = await plan(moment());
      if (!result.ok) return result;
      const [all, audio] = await Promise.all([pool(), audioAvailable()]);
      return { ok: true, session: openSession(result.plan, rows, all, audio) };
    },

    todayGoal: () => goalOn(moment().today),

    async streak() {
      return computeStreak(await completedDays(), moment().today);
    },

    async dayOverview() {
      const { today } = moment();
      const [completed, goal] = await Promise.all([completedDays(), goalOn(today)]);
      return { streak: computeStreak(completed, today), week: weekOf(completed, today), goal };
    },

    async startLearning(wordId) {
      if (await progress.get(wordId)) return;
      const at = moment();
      await progress.save(freshRow(wordId, scheduler.init(at), at));
    },

    async markKnown(wordId) {
      const at = moment();
      const row = await progress.get(wordId);
      if (row?.status === 'known') return;
      const stamp = at.now.toISOString();
      const base = row ?? freshRow(wordId, scheduler.init(at), at);
      await progress.save({ ...base, status: 'known', dueDate: null, knownAt: stamp, knownVia: 'marked', updatedAt: stamp });
    },

    async returnToLearning(wordId) {
      const row = await progress.get(wordId);
      if (row?.status !== 'known') return;
      const at = moment();
      await progress.save({
        ...row,
        ...scheduler.init(at),
        scheduler: scheduler.name,
        firstSeenDate: row.firstSeenDate ?? at.today, // back from known: not a new word
        knownAt: null,
        knownVia: null,
        updatedAt: at.now.toISOString(),
      });
    },

    returnToDictionary: (wordId) => progress.remove(wordId),

    async trainingSummary() {
      const at = moment();
      const { result, rows, newAllowance } = await plan(at);
      let reviews = 0;
      let continuing = 0;
      let unseen = 0;
      for (const row of rows.values()) {
        const queue = scheduler.queue(cardOf(row), at.today);
        if (queue === 'review') reviews += 1;
        else if (queue === 'acquisition') {
          if (row.firstSeenDate === null) unseen += 1;
          else continuing += 1;
        }
      }
      return {
        availability: result.ok ? { ok: true } : result,
        reviews,
        continuing,
        fresh: Math.min(unseen, newAllowance),
      };
    },

    async forecast(days) {
      const at = moment();
      const [{ rows, newAllowance }, perDay, goal] = await Promise.all([
        plan(at),
        settings.get('newPerDay'),
        goalOn(at.today),
      ]);
      const entries = [...rows.values()].map((row) => ({ card: cardOf(row), firstSeenDate: row.firstSeenDate }));
      return {
        goal,
        days: forecastDays(entries, scheduler, at.today, days, { today: newAllowance, perDay }),
        minute: calendar.minuteOf(at.now),
      };
    },

    progressOf: (row) => scheduler.progressOf(cardOf(row)),

    async snapshot(wordId) {
      return { wordId, row: await progress.get(wordId) };
    },

    async restore({ wordId, row }) {
      if (row) await progress.save(row);
      else await progress.remove(wordId);
    },

    async startQuiz(level) {
      const all = await pool();
      const open = all.filter((w) => canAccessWord(w.id));
      return pickQuizWords(open, level, rng).map(
        (word) => buildExercise('chooseTranslation', word, all, rng) as QuizQuestion,
      );
    },

    saveQuiz: (result) => stats.addTestAttempt({ ...result, takenAt: clock().toISOString() }),

    quizAttempts: () => stats.listTestAttempts(),

    async notKnown(wordIds) {
      const known = new Set((await progress.listByStatus('known')).map((row) => row.wordId));
      return wordIds.filter((id) => !known.has(id));
    },
  };
}
