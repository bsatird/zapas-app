import { ACHIEVEMENTS } from '../achievements/catalog';
import { createMemoryRepos } from '../db/testing/memoryRepos';
import type { Settings } from '../db/types';
import { createLearningService } from '../learning/LearningService';
import { testWords } from '../learning/testing/words';
import { zonedCalendar } from '../learning/testing/zonedCalendar';
import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import { ADVANCE_MS, PREPARE_AHEAD, SPEECH_WAIT_MS, createQuizModel, type QuizModel } from './run';

async function setup(options: { words?: number; settings?: Partial<Settings>; screenReader?: boolean } = {}) {
  const repos = createMemoryRepos(testWords(options.words ?? 40));
  for (const [key, value] of Object.entries(options.settings ?? {})) {
    await repos.settings.set(key as keyof Settings, value);
  }
  const learning = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar: zonedCalendar('Europe/Kyiv'),
    clock: () => new Date('2026-12-14T10:00:00Z'),
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  const log: string[] = [];
  const spoken: (() => void)[] = []; // ends of speech, fired by hand
  const prepared: string[] = [];
  const effects = {
    prepare: (text: string) => prepared.push(text),
    speak: (text: string) => log.push(`speak ${text}`),
    speakTranslation: (text: string, o?: { onDone?: () => void }) => {
      log.push(`translation ${text}`);
      if (o?.onDone) spoken.push(o.onDone);
    },
    stopSpeech: () => log.push('stop'),
    haptic: (kind: string) => log.push(`haptic ${kind}`),
    sound: (kind: string) => log.push(`sound ${kind}`),
  };
  // A timer the test fires by hand.
  const timers: { ms: number; run: () => void }[] = [];
  const later = (ms: number, run: () => void) => {
    const timer = { ms, run };
    timers.push(timer);
    return () => {
      const at = timers.indexOf(timer);
      if (at >= 0) timers.splice(at, 1);
    };
  };
  const model = createQuizModel({
    level: 'all',
    learning,
    settings: repos.settings,
    effects,
    screenReader: async () => options.screenReader ?? false,
    later,
    afterQuiz: async () => {
      log.push('after quiz');
      return ACHIEVEMENTS.filter((a) => a.id === 'test_1');
    },
  });
  return { ...repos, learning, model, log, timers, spoken, prepared };
}

type Setup = Awaited<ReturnType<typeof setup>>;

const s = (model: QuizModel) => model.getState();
const question = (model: QuizModel) => s(model).question!;
const right = (model: QuizModel) => question(model).word.id;
const wrong = (model: QuizModel) => question(model).options.find((o) => o.wordId !== right(model))!.wordId;
const fire = (env: Setup) => env.timers.splice(0).forEach((t) => t.run());

/** Answers every question; the first `mistakes` of them wrong. Ends on the result. */
async function pass(env: Setup, mistakes = 0) {
  const { model } = env;
  for (let i = 0; s(model).phase === 'question'; i += 1) {
    const miss = i < mistakes;
    await s(model).choose(miss ? wrong(model) : right(model));
    if (s(model).manual) await s(model).next();
    else fire(env);
  }
  await s(model).settled();
}

describe('questions', () => {
  it('starts with question 1 of 20 and reads the word', async () => {
    const env = await setup();
    await s(env.model).start();
    expect(s(env.model)).toMatchObject({ phase: 'question', number: 1, total: 20, score: 0, chosen: null });
    expect(env.log).toContain(`speak ${question(env.model).word.word}`);
  });

  it('asks for the recordings of the next words while the current one is on screen', async () => {
    const env = await setup();
    await s(env.model).start();
    expect(env.prepared).toHaveLength(PREPARE_AHEAD);
    await s(env.model).choose(right(env.model));
    fire(env);
    expect(question(env.model).word.word).toBe(env.prepared[0]);
    await pass(env);
    expect(new Set(env.prepared).size).toBe(19); // all but the first, and nothing after the last
  });

  it('moves on by itself 0.8 s after a right answer', async () => {
    const env = await setup();
    await s(env.model).start();
    await s(env.model).choose(right(env.model));
    expect(s(env.model)).toMatchObject({ number: 1, score: 1, manual: false });
    expect(env.timers.map((t) => t.ms)).toEqual([ADVANCE_MS]);
    expect(ADVANCE_MS).toBe(800);
    fire(env);
    expect(s(env.model)).toMatchObject({ number: 2, chosen: null });
  });

  it('waits for "next" after a mistake', async () => {
    const env = await setup();
    await s(env.model).start();
    await s(env.model).choose(wrong(env.model));
    expect(s(env.model)).toMatchObject({ manual: true, score: 0, number: 1 });
    expect(env.timers).toEqual([]);
    await s(env.model).next();
    expect(s(env.model).number).toBe(2);
  });

  it('always waits for "next" with VoiceOver, and does not talk over it', async () => {
    const env = await setup({ screenReader: true });
    await s(env.model).start();
    await s(env.model).choose(right(env.model));
    expect(s(env.model).manual).toBe(true);
    expect(env.timers).toEqual([]);
    expect(env.log.some((line) => line.startsWith('speak'))).toBe(false);
  });

  it('takes one answer per question and ignores "next" before it', async () => {
    const env = await setup();
    await s(env.model).start();
    await s(env.model).next();
    expect(s(env.model).number).toBe(1);
    const first = wrong(env.model);
    await s(env.model).choose(first);
    await s(env.model).choose(right(env.model));
    expect(s(env.model)).toMatchObject({ chosen: first, score: 0 });
  });

  it('respects the sound and vibration settings', async () => {
    const env = await setup({ settings: { sounds: false, haptics: false, speech: false } });
    await s(env.model).start();
    await s(env.model).choose(right(env.model));
    expect(env.log).toEqual([]);
  });

  it('says when the level has no words', async () => {
    const env = await setup({ words: 0 });
    await s(env.model).start();
    expect(s(env.model).phase).toBe('empty');
  });
});

describe('reading the translation', () => {
  const ON = { speakTranslation: true };
  const fireAfter = (env: Setup, ms: number) => env.timers.find((t) => t.ms === ms)!.run();

  it('reads it after the answer, not before', async () => {
    const env = await setup({ settings: ON });
    await s(env.model).start();
    const { translation } = question(env.model).word;
    expect(env.log).not.toContain(`translation ${translation}`);
    await s(env.model).choose(wrong(env.model));
    expect(env.log).toContain(`translation ${translation}`);
  });

  it('does not move on before the translation has been read', async () => {
    const env = await setup({ settings: ON });
    await s(env.model).start();
    await s(env.model).choose(right(env.model));
    fireAfter(env, ADVANCE_MS);
    expect(s(env.model).number).toBe(1);
    env.spoken[0]();
    expect(s(env.model).number).toBe(2);
    expect(env.timers).toEqual([]);
  });

  it('stays at least 0.8 s however short the translation', async () => {
    const env = await setup({ settings: ON });
    await s(env.model).start();
    await s(env.model).choose(right(env.model));
    env.spoken[0]();
    expect(s(env.model).number).toBe(1);
    fireAfter(env, ADVANCE_MS);
    expect(s(env.model).number).toBe(2);
  });

  it('gives up waiting after 3 s', async () => {
    const env = await setup({ settings: ON });
    await s(env.model).start();
    await s(env.model).choose(right(env.model));
    expect(SPEECH_WAIT_MS).toBe(3000);
    fireAfter(env, SPEECH_WAIT_MS);
    expect(s(env.model).number).toBe(2);
  });

  it('ignores the end of speech that belongs to an earlier question', async () => {
    const env = await setup({ settings: ON });
    await s(env.model).start();
    await s(env.model).choose(right(env.model));
    fireAfter(env, SPEECH_WAIT_MS);
    await s(env.model).choose(right(env.model));
    fireAfter(env, ADVANCE_MS);
    env.spoken[0](); // question 1 again
    expect(s(env.model).number).toBe(2);
  });

  it('is silent with VoiceOver', async () => {
    const env = await setup({ settings: ON, screenReader: true });
    await s(env.model).start();
    await s(env.model).choose(right(env.model));
    expect(env.log.some((line) => line.startsWith('translation'))).toBe(false);
  });
});

describe('leaving', () => {
  it('asks only after the first answer and before the last one', async () => {
    const env = await setup();
    await s(env.model).start();
    expect(s(env.model).needsConfirm()).toBe(false);
    await s(env.model).choose(right(env.model));
    expect(s(env.model).needsConfirm()).toBe(true);
  });

  it('saves nothing and stops the timer', async () => {
    const env = await setup();
    await s(env.model).start();
    await s(env.model).choose(right(env.model));
    await s(env.model).close();
    expect(env.timers).toEqual([]);
    expect(await env.stats.listTestAttempts()).toEqual([]);
  });
});

describe('result', () => {
  it('saves the attempt on the last answer, before "next"', async () => {
    const env = await setup();
    await s(env.model).start();
    for (let i = 0; i < 20; i += 1) {
      await s(env.model).choose(i === 19 ? wrong(env.model) : right(env.model));
      if (i < 19) fire(env);
    }
    await s(env.model).settled();
    expect(await env.stats.listTestAttempts()).toMatchObject([{ levelFilter: 'all', score: 19, total: 20 }]);
    expect(s(env.model).needsConfirm()).toBe(false);
    expect(s(env.model).phase).toBe('question'); // the mistake is still on screen
  });

  it('shows the score and compares it with the earlier record', async () => {
    const env = await setup();
    await env.stats.addTestAttempt({ levelFilter: 'all', score: 15, total: 20, takenAt: '2026-12-01T00:00:00.000Z' });
    await s(env.model).start();
    await pass(env, 2);
    expect(s(env.model)).toMatchObject({ phase: 'result', score: 18, total: 20, save: 'saved' });
    expect(s(env.model).outcome).toMatchObject({ kind: 'new', record: { score: 15 } });
    expect(env.log).toContain('sound done');
    // Asked once, after the attempt is stored; what it earned waits on the result.
    expect(env.log.filter((l) => l === 'after quiz')).toHaveLength(1);
    expect(s(env.model).earned.map((a) => a.id)).toEqual(['test_1']);
  });

  it('offers the right answers that are not known yet, all ticked', async () => {
    const env = await setup({ words: 20 });
    for (let id = 1; id <= 5; id += 1) await env.learning.markKnown(id);
    await s(env.model).start();
    await pass(env);
    const ids = s(env.model).candidates.map((w) => w.id).sort((a, b) => a - b);
    expect(ids).toEqual(Array.from({ length: 15 }, (_, i) => i + 6));
    expect(s(env.model).checked).toHaveLength(15);
    expect(s(env.model).marked).toBeNull();
  });

  it('changes statuses only on "mark as known", only for ticked words, only once', async () => {
    const env = await setup();
    await s(env.model).start();
    await pass(env);
    expect(await env.progress.listAll()).toEqual([]);
    const skipped = s(env.model).candidates[0].id;
    s(env.model).toggle(skipped);
    await Promise.all([s(env.model).markKnown(), s(env.model).markKnown()]);
    const rows = await env.progress.listByStatus('known');
    expect(rows).toHaveLength(19);
    expect(rows.some((r) => r.wordId === skipped)).toBe(false);
    expect(s(env.model).marked).toBe(19);
    s(env.model).toggle(skipped); // the list is settled
    await s(env.model).markKnown();
    expect(await env.progress.listByStatus('known')).toHaveLength(19);
  });

  it('does nothing when every tick is taken off', async () => {
    const env = await setup({ words: 2 });
    await s(env.model).start();
    await pass(env);
    for (const word of s(env.model).candidates) s(env.model).toggle(word.id);
    await s(env.model).markKnown();
    expect(s(env.model).marked).toBeNull();
    expect(await env.progress.listAll()).toEqual([]);
  });

  it('reports a failed mark and lets the user try again', async () => {
    const env = await setup();
    await s(env.model).start();
    await pass(env);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(env.progress, 'save').mockRejectedValueOnce(new Error('disk'));
    await s(env.model).markKnown();
    expect(s(env.model)).toMatchObject({ markFailed: true, marked: null });
    await s(env.model).markKnown();
    expect(s(env.model)).toMatchObject({ markFailed: false, marked: 20 });
    jest.restoreAllMocks();
  });

  it('retries a failed save without writing the attempt twice', async () => {
    const env = await setup();
    await s(env.model).start();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(env.stats, 'addTestAttempt').mockRejectedValueOnce(new Error('disk'));
    await pass(env);
    expect(s(env.model)).toMatchObject({ phase: 'result', save: 'failed', outcome: null });
    await s(env.model).retry();
    await s(env.model).retry();
    expect(s(env.model).save).toBe('saved');
    expect(await env.stats.listTestAttempts()).toHaveLength(1);
    jest.restoreAllMocks();
  });

  it('starts a new test on "again"', async () => {
    const env = await setup();
    await s(env.model).start();
    await pass(env);
    await s(env.model).start();
    expect(s(env.model)).toMatchObject({ phase: 'question', number: 1, score: 0, marked: null, outcome: null });
    await pass(env);
    expect(await env.stats.listTestAttempts()).toHaveLength(2);
  });
});
