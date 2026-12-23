// State and actions of the training session screen, without React Native. The learning
// service moves to the next exercise as soon as an answer is saved; this model keeps the
// answered one on screen until "next".
import { createStore } from 'zustand/vanilla';

import type { Achievement } from '../achievements/catalog';
import type { SettingsRepo } from '../db/types';
import { normalizeAnswer } from '../learning/answers';
import type { Answer, Exercise } from '../learning/exercises';
import type { LearningService, LearningSession, SessionSummary } from '../learning/LearningService';
import type { GoalProgress } from '../learning/progress';
import type { Unavailable } from '../learning/session';

export type HapticKind = 'success' | 'error' | 'warning' | 'tap';
export type SoundKind = 'correct' | 'wrong' | 'done';

export type Effects = {
  prepare(english: string): void; // the word will be read soon: its recording, if any, is loaded
  speak(english: string, options?: { afterSound?: boolean; translation?: string }): void;
  speakTranslation(translation: string, options?: { afterSound?: boolean; onDone?: () => void }): void;
  stopSpeech(): void;
  haptic(kind: HapticKind): void;
  sound(kind: SoundKind): void;
};

export type TrainingDeps = {
  learning: LearningService;
  settings: SettingsRepo;
  effects: Effects;
  screenReader: () => Promise<boolean>;
  afterSession?: () => Promise<readonly Achievement[]>; // the session is counted: what it earned
};

export type TrainingState = {
  phase: 'starting' | 'unavailable' | 'error' | 'exercise' | 'feedback' | 'summary';
  reason: Unavailable | null;
  exercise: Exercise | null;
  step: number; // grows with every new exercise: resets inputs and animations
  speech: boolean; // the speech setting: without it there are no speaker buttons
  silentHint: boolean; // "turn the silent mode off" makes sense: the app obeys the switch
  progress: { done: number; total: number };
  chosen: number | null; // option tapped
  placed: number[]; // tile ids in answer order
  text: string;
  almost: boolean; // second try of a near miss
  synonym: string | null; // typed another word with the same translation: asked for this one
  nudge: number; // grows with every near miss or synonym: the screen reacts to each, even a repeat
  saving: boolean;
  saveFailed: boolean;
  result: { correct: boolean; deferred: boolean } | null;
  summary: SessionSummary | null; // null on the summary screen: counting the session failed
  goal: GoalProgress | null;
  earned: readonly Achievement[]; // achievements this session brought, for the summary

  start(): Promise<void>;
  choose(wordId: number): Promise<void>;
  placeTile(tileId: number): void;
  removeTile(tileId: number): void;
  setText(text: string): void;
  check(): Promise<void>; // assembled or typed answer
  giveUp(): Promise<void>; // "do not know" in spelling: an empty answer
  retry(): Promise<void>; // whatever failed last: start, save or finish
  next(): void;
  replay(): void;
  pause(): void; // the app went to the background
  needsConfirm(): boolean; // closing now loses the day for the streak
  close(): Promise<void>; // silence, then wait for the writes under way
};

// The synonym as the database spells it, not as it was typed.
function matchedSynonym(exercise: Exercise, answer: Answer): string | null {
  if (exercise.type !== 'spell' || answer.kind !== 'text') return null;
  const given = normalizeAnswer(answer.text);
  return exercise.synonyms.find((s) => normalizeAnswer(s) === given) ?? given;
}

export function createTrainingModel(deps: TrainingDeps) {
  const { learning, settings, effects, screenReader } = deps;
  let session: LearningSession | null = null;
  let options = { speech: true, sounds: true, haptics: true, speakTranslation: false, playInSilentMode: false };
  let reader = false;
  let answered = false;
  let closed = false;
  let failedAnswer: Answer | null = null;
  let finishing = false;
  let tail: Promise<unknown> = Promise.resolve();

  const track = (work: Promise<void>) => {
    tail = Promise.all([tail, work.catch(() => undefined)]);
    return work;
  };

  const speak = (text: string) => {
    if (!closed && options.speech) effects.speak(text);
  };
  const prepare = (exercise: Exercise | null) => {
    if (exercise && options.speech) effects.prepare(exercise.word.word);
  };
  // Automatic reading would talk over VoiceOver; the speaker button stays.
  const autoSpeak = (text: string) => {
    if (!reader) speak(text);
  };
  // After an answer: the word, then its translation, each if its setting is on.
  const readAnswer = ({ word, translation }: Exercise['word']) => {
    if (closed || reader) return;
    const when = { afterSound: options.sounds };
    const spoken = options.speakTranslation ? { ...when, translation } : when;
    if (options.speech) effects.speak(word, spoken);
    else if (options.speakTranslation) effects.speakTranslation(translation, when);
  };
  const haptic = (kind: HapticKind) => {
    if (!closed && options.haptics) effects.haptic(kind);
  };
  const sound = (kind: SoundKind) => {
    if (!closed && options.sounds) effects.sound(kind);
  };

  return createStore<TrainingState>()((set, get) => {
    const show = () => {
      const exercise = session!.current()!;
      set((state) => ({
        phase: 'exercise',
        exercise,
        step: state.step + 1,
        chosen: null,
        placed: [],
        text: '',
        almost: false,
        synonym: null,
        result: null,
      }));
      prepare(exercise);
      // Only where the English word is the question: elsewhere it is the answer.
      if (exercise.type === 'chooseTranslation' || exercise.type === 'listen') autoSpeak(exercise.word.word);
      // And the translation only where it is the question.
      else if (options.speakTranslation && !reader && !closed) effects.speakTranslation(exercise.word.translation);
    };

    async function begin() {
      // Also after close(): a development reload mounts the screen again.
      closed = false;
      answered = false;
      failedAnswer = null;
      set({ phase: 'starting', reason: null, saving: false, saveFailed: false, summary: null, goal: null, earned: [] });
      try {
        const [stored, screenReaderOn] = await Promise.all([settings.getAll(), screenReader()]);
        options = stored;
        reader = screenReaderOn;
        const started = await learning.startSession();
        if (!started.ok) {
          set({ phase: 'unavailable', reason: started.reason });
          return;
        }
        session = started.session;
        set({ speech: options.speech, silentHint: !options.playInSilentMode, progress: session.progress() });
        show();
      } catch (error) {
        console.error(error);
        set({ phase: 'error' });
      }
    }

    // The day counts for the streak as soon as there is nothing left to answer.
    async function finish() {
      finishing = true;
      try {
        const summary = await session!.finish();
        const earned = await (deps.afterSession?.() ?? Promise.resolve([])).catch((error: unknown) => {
          console.warn(error);
          return [];
        });
        const goal = await learning.todayGoal().catch((error: unknown) => {
          console.error(error);
          return null;
        });
        set({ summary, goal, earned });
      } catch (error) {
        console.error(error);
      } finally {
        finishing = false;
      }
    }

    function toSummary() {
      if (get().phase !== 'feedback' || closed) return;
      set({ phase: 'summary' });
      sound('done');
    }

    async function submit(answer: Answer) {
      const exercise = get().exercise!;
      set({ saving: true, saveFailed: false });
      try {
        const { verdict, deferred } = await session!.submit(answer);
        failedAnswer = null;
        if (verdict === 'almost' || verdict === 'synonym') {
          set((state) => ({
            saving: false,
            almost: verdict === 'almost',
            synonym: verdict === 'synonym' ? matchedSynonym(exercise, answer) : null,
            nudge: state.nudge + 1,
          }));
          haptic('warning');
          return;
        }
        const correct = verdict === 'correct';
        answered = true;
        set({
          saving: false,
          almost: false,
          synonym: null,
          phase: 'feedback',
          result: { correct, deferred },
          progress: session!.progress(),
        });
        haptic(correct ? 'success' : 'error');
        sound(correct ? 'correct' : 'wrong');
        readAnswer(exercise.word);
        prepare(session!.current());
        if (!session!.current()) await finish();
      } catch (error) {
        console.error(error);
        failedAnswer = answer;
        set({ saving: false, saveFailed: true });
      }
    }

    // One answer at a time; after a failed write only the same answer goes again.
    const accepts = () => {
      const { phase, saving, saveFailed } = get();
      return phase === 'exercise' && !saving && !saveFailed && !closed;
    };

    return {
      phase: 'starting',
      reason: null,
      exercise: null,
      step: 0,
      speech: true,
      silentHint: true,
      progress: { done: 0, total: 0 },
      chosen: null,
      placed: [],
      text: '',
      almost: false,
      synonym: null,
      nudge: 0,
      saving: false,
      saveFailed: false,
      result: null,
      summary: null,
      goal: null,
      earned: [],

      start: () => track(begin()),

      choose(wordId) {
        if (!accepts()) return Promise.resolve();
        set({ chosen: wordId });
        return track(submit({ kind: 'choice', wordId }));
      },

      placeTile(tileId) {
        const { placed } = get();
        if (!accepts() || placed.includes(tileId)) return;
        set({ placed: [...placed, tileId] });
        haptic('tap');
      },

      removeTile(tileId) {
        if (!accepts()) return;
        set({ placed: get().placed.filter((id) => id !== tileId) });
        haptic('tap');
      },

      setText(text) {
        if (accepts()) set({ text });
      },

      check() {
        const { exercise, placed, text } = get();
        if (!accepts()) return Promise.resolve();
        if (exercise?.type === 'assemble' && placed.length === exercise.tiles.length) {
          return track(submit({ kind: 'tiles', tileIds: placed }));
        }
        if (exercise?.type === 'spell' && text.trim() !== '') return track(submit({ kind: 'text', text }));
        return Promise.resolve();
      },

      giveUp() {
        if (!accepts() || get().exercise?.type !== 'spell') return Promise.resolve();
        set({ text: '' });
        return track(submit({ kind: 'text', text: '' }));
      },

      retry() {
        const { phase, saveFailed, saving, summary } = get();
        if (phase === 'error') return track(begin());
        if (phase === 'exercise' && saveFailed && !saving) return track(submit(failedAnswer!));
        if (phase === 'summary' && !summary) return track(finish());
        return Promise.resolve();
      },

      next() {
        if (get().phase !== 'feedback' || closed) return;
        effects.stopSpeech();
        if (session!.current()) {
          show();
          return;
        }
        // The last answer: the summary waits until the session has been counted.
        if (finishing) void tail.then(toSummary);
        else toSummary();
      },

      replay() {
        const { exercise } = get();
        if (exercise) speak(exercise.word.word);
      },

      pause: () => effects.stopSpeech(),

      needsConfirm() {
        const { phase, saving, summary } = get();
        return (phase === 'exercise' || phase === 'feedback') && (answered || saving) && !summary;
      },

      async close() {
        closed = true;
        effects.stopSpeech();
        await tail;
      },
    };
  });
}

export type TrainingModel = ReturnType<typeof createTrainingModel>;
