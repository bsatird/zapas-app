// State and actions of a test being taken and of its result, without React Native. A right
// answer moves on by itself; after a mistake, and always with VoiceOver, the user presses
// "next" (docs/05-decisions.md). The test never changes word statuses on its own.
import { createStore } from 'zustand/vanilla';

import type { Achievement } from '../achievements/catalog';
import type { LevelFilter, SettingsRepo, TestAttempt, Word } from '../db/types';
import type { LearningService, QuizQuestion } from '../learning/LearningService';
import { compareWithRecord, type Outcome } from '../learning/quiz';
import type { Effects } from '../training/model';

export const ADVANCE_MS = 800;
export const PREPARE_AHEAD = 3; // recordings of the questions to come, loaded during the current one
export const SPEECH_WAIT_MS = 3000; // the longest a test waits for a translation to be read

export type QuizDeps = {
  level: LevelFilter;
  learning: LearningService;
  settings: SettingsRepo;
  effects: Effects;
  screenReader: () => Promise<boolean>;
  later: (ms: number, run: () => void) => () => void; // returns "cancel"
  afterQuiz?: () => Promise<readonly Achievement[]>; // the attempt is saved: what it earned
};

export type QuizState = {
  phase: 'starting' | 'empty' | 'error' | 'question' | 'result';
  question: QuizQuestion | null;
  number: number; // of the question on screen, from 1
  total: number;
  score: number;
  speech: boolean;
  chosen: number | null;
  manual: boolean; // answered, and waiting for "next"

  save: 'saving' | 'saved' | 'failed';
  outcome: Outcome | null;
  earned: readonly Achievement[]; // achievements this attempt brought, for the result
  candidates: Word[]; // answered right and not in "known"
  checked: number[];
  marking: boolean;
  markFailed: boolean;
  marked: number | null; // how many went to "known"; null: the button was not pressed

  start(): Promise<void>; // also "again"
  choose(wordId: number): Promise<void>;
  next(): void;
  toggle(wordId: number): void;
  markKnown(): Promise<void>;
  retry(): Promise<void>; // start or saving, whatever failed
  replay(): void;
  pause(): void; // the app went to the background
  needsConfirm(): boolean; // closing now throws the answers away
  settled(): Promise<void>; // writes under way are done
  close(): Promise<void>;
};

export function createQuizModel(deps: QuizDeps) {
  const { level, learning, settings, effects, screenReader, later } = deps;
  let questions: QuizQuestion[] = [];
  let correct: number[] = [];
  let attempt: TestAttempt | null = null;
  let options = { speech: true, sounds: true, haptics: true, speakTranslation: false };
  let reader = false;
  let closed = false;
  let finishing = false;
  let cancelTimer = () => {};
  let tail: Promise<unknown> = Promise.resolve();

  const track = (work: Promise<void>) => {
    tail = Promise.all([tail, work.catch(() => undefined)]);
    return work;
  };

  return createStore<QuizState>()((set, get) => {
    const answered = () => {
      const { number, chosen } = get();
      return chosen === null ? number - 1 : number;
    };

    function show(number: number) {
      const question = questions[number - 1];
      set({ phase: 'question', question, number, chosen: null, manual: false });
      // Automatic reading would talk over VoiceOver; the speaker button stays.
      if (options.speech && !reader && !closed) effects.speak(question.word.word);
      if (options.speech) for (const { word } of questions.slice(number, number + PREPARE_AHEAD)) effects.prepare(word.word);
    }

    // Reads the translation and, after a right answer, moves on: after 0.8 s, but not before
    // the translation has been read, and never later than 3 s.
    function readAndAdvance(translation: string, advance: boolean) {
      const asked = get().number;
      let elapsed = false;
      let spoken = false;
      const go = () => {
        const { phase, number } = get();
        if (elapsed && spoken && phase === 'question' && number === asked) next();
      };
      if (advance) {
        const least = later(ADVANCE_MS, () => {
          elapsed = true;
          go();
        });
        const most = later(SPEECH_WAIT_MS, next);
        cancelTimer = () => {
          least();
          most();
        };
      }
      effects.speakTranslation(translation, {
        afterSound: options.sounds,
        onDone: advance
          ? () => {
              spoken = true;
              go();
            }
          : undefined,
      });
    }

    async function begin() {
      // Also after close(): a development reload mounts the screen again.
      closed = false;
      cancelTimer();
      set({ phase: 'starting', question: null, number: 0, chosen: null, manual: false });
      await tail;
      correct = [];
      attempt = null;
      set({ score: 0, save: 'saving', outcome: null, earned: [], candidates: [], checked: [], marked: null, markFailed: false });
      try {
        const [stored, screenReaderOn] = await Promise.all([settings.getAll(), screenReader()]);
        options = stored;
        reader = screenReaderOn;
        questions = await learning.startQuiz(level);
        set({ speech: options.speech, total: questions.length });
        if (questions.length === 0) set({ phase: 'empty' });
        else show(1);
      } catch (error) {
        console.error(error);
        set({ phase: 'error' });
      }
    }

    // The attempt is stored on the last answer. A retry repeats only what is still missing.
    async function finish() {
      if (finishing) return;
      finishing = true;
      set({ save: 'saving' });
      try {
        if (!attempt) {
          const earlier = await learning.quizAttempts();
          attempt = await learning.saveQuiz({ levelFilter: level, score: correct.length, total: questions.length });
          set({ outcome: compareWithRecord(earlier, attempt) });
          const earned = await (deps.afterQuiz?.() ?? Promise.resolve([])).catch((error: unknown) => {
            console.warn(error);
            return [];
          });
          set({ earned });
        }
        const open = new Set(await learning.notKnown(correct));
        const candidates = questions.map((q) => q.word).filter((word) => open.has(word.id));
        set({ candidates, checked: candidates.map((word) => word.id), save: 'saved' });
      } catch (error) {
        console.error(error);
        set({ save: 'failed' });
      } finally {
        finishing = false;
      }
    }

    function next() {
      const { phase, chosen, number } = get();
      if (phase !== 'question' || chosen === null || closed) return;
      cancelTimer();
      effects.stopSpeech();
      if (number < questions.length) {
        show(number + 1);
        return;
      }
      set({ phase: 'result' });
      if (options.sounds) effects.sound('done');
    }

    async function markTicked() {
      set({ marking: true, markFailed: false });
      const ids = get().checked;
      try {
        for (const id of ids) await learning.markKnown(id);
        set({ marked: ids.length });
        if (options.haptics && !closed) effects.haptic('success');
      } catch (error) {
        console.error(error);
        set({ markFailed: true });
      } finally {
        set({ marking: false });
      }
    }

    const listIsOpen = () => {
      const { phase, save, marking, marked } = get();
      return phase === 'result' && save === 'saved' && !marking && marked === null;
    };

    return {
      phase: 'starting',
      question: null,
      number: 0,
      total: 0,
      score: 0,
      speech: true,
      chosen: null,
      manual: false,
      save: 'saving',
      outcome: null,
      earned: [],
      candidates: [],
      checked: [],
      marking: false,
      markFailed: false,
      marked: null,

      start: () => begin(),

      choose(wordId) {
        const { phase, chosen, question, number } = get();
        if (phase !== 'question' || chosen !== null || closed) return Promise.resolve();
        const right = wordId === question!.word.id;
        if (right) correct.push(wordId);
        const manual = !right || reader;
        set({ chosen: wordId, score: correct.length, manual });
        if (options.haptics) effects.haptic(right ? 'success' : 'error');
        if (options.sounds) effects.sound(right ? 'correct' : 'wrong');
        if (options.speakTranslation && !reader) readAndAdvance(question!.word.translation, !manual);
        else if (!manual) cancelTimer = later(ADVANCE_MS, next);
        return number === questions.length ? track(finish()) : Promise.resolve();
      },

      next,

      toggle(wordId) {
        if (!listIsOpen()) return;
        const { checked } = get();
        set({ checked: checked.includes(wordId) ? checked.filter((id) => id !== wordId) : [...checked, wordId] });
      },

      markKnown() {
        if (!listIsOpen() || get().checked.length === 0) return Promise.resolve();
        return track(markTicked());
      },

      retry() {
        const { phase, save } = get();
        if (phase === 'error') return begin();
        if (save === 'failed') return track(finish());
        return Promise.resolve();
      },

      replay() {
        const { question } = get();
        if (question && options.speech && !closed) effects.speak(question.word.word);
      },

      pause: () => effects.stopSpeech(),

      needsConfirm: () => get().phase === 'question' && answered() > 0 && answered() < questions.length,

      async settled() {
        await tail;
      },

      async close() {
        closed = true;
        cancelTimer();
        effects.stopSpeech();
        await tail;
      },
    };
  });
}

export type QuizModel = ReturnType<typeof createQuizModel>;
