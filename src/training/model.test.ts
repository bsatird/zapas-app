import { ACHIEVEMENTS } from '../achievements/catalog';
import { createMemoryRepos } from '../db/testing/memoryRepos';
import type { Settings, Word, WordProgress } from '../db/types';
import { createLearningService } from '../learning/LearningService';
import { correctAnswer, wrongAnswer } from '../learning/testing/answers';
import { testWords } from '../learning/testing/words';
import { zonedCalendar } from '../learning/testing/zonedCalendar';
import { createRng } from '../srs/random';
import { simple5, type Simple5State } from '../srs/simple5';
import { createTrainingModel, type TrainingModel } from './model';

function row(wordId: number, state: Simple5State, dueDate: string | null = null): WordProgress {
  return {
    wordId,
    status: 'learning',
    dueDate,
    scheduler: 'simple5',
    schedulerState: state,
    correctCount: 0,
    wrongCount: 0,
    firstSeenDate: '2026-12-01',
    lastProgressedDate: null,
    addedAt: `2026-12-01T00:00:0${wordId}.000Z`,
    knownAt: null,
    knownVia: null,
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

// Five words waiting at the same phase A stage: every exercise of the session has that type.
type SetupOptions = { stage?: number; settings?: Partial<Settings>; screenReader?: boolean; words?: Word[] };
async function setup(options: SetupOptions = {}) {
  const repos = createMemoryRepos(options.words ?? testWords(40));
  const { stage = 1 } = options;
  for (let id = 1; id <= 5; id += 1) await repos.progress.save(row(id, { stage, reviewStep: 0, lapses: 0 }));
  for (const [key, value] of Object.entries(options.settings ?? {})) {
    await repos.settings.set(key as keyof Settings, value);
  }
  const learning = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar: zonedCalendar('Europe/Kyiv'),
    clock: () => new Date('2026-12-13T10:00:00Z'),
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  const log: string[] = [];
  const prepared: string[] = [];
  const effects = {
    prepare: (text: string) => prepared.push(text),
    speak: (text: string, o?: { translation?: string }) =>
      log.push(o?.translation ? `speak ${text} + ${o.translation}` : `speak ${text}`),
    speakTranslation: (text: string) => log.push(`translation ${text}`),
    stopSpeech: () => log.push('stop'),
    haptic: (kind: string) => log.push(`haptic ${kind}`),
    sound: (kind: string) => log.push(`sound ${kind}`),
  };
  const model = createTrainingModel({
    learning,
    settings: repos.settings,
    effects,
    screenReader: async () => options.screenReader ?? false,
    afterSession: async () => {
      log.push('after session');
      return ACHIEVEMENTS.filter((a) => a.id === 'sessions_1');
    },
  });
  return { ...repos, learning, model, log, prepared };
}

const s = (model: TrainingModel) => model.getState();
const exercise = (model: TrainingModel) => s(model).exercise!;
const word = (model: TrainingModel) => exercise(model).word;

async function answer(model: TrainingModel, correct: boolean) {
  const ex = exercise(model);
  const given = correct ? correctAnswer(ex) : wrongAnswer(ex);
  if (given.kind === 'choice') await s(model).choose(given.wordId);
  else if (given.kind === 'tiles') {
    for (const id of given.tileIds) s(model).placeTile(id);
    await s(model).check();
  } else {
    s(model).setText(given.text);
    await s(model).check();
  }
}

async function runToSummary(model: TrainingModel) {
  while (s(model).phase !== 'summary') {
    await answer(model, true);
    s(model).next();
  }
}

describe('recordings are asked for ahead', () => {
  it('of the word on screen, and of the next one as soon as an answer is saved', async () => {
    const { model, prepared } = await setup({ stage: 2 });
    await s(model).start();
    const first = word(model).word;
    expect(prepared).toEqual([first]); // read after the answer
    await answer(model, true);
    s(model).next();
    const second = word(model).word;
    expect(prepared).toEqual([first, second, second]);
  });

  it('not at all with speech turned off', async () => {
    const { model, prepared } = await setup({ settings: { speech: false } });
    await s(model).start();
    await answer(model, true);
    expect(prepared).toEqual([]);
  });
});

describe('start', () => {
  it('shows the first exercise with empty input and no progress', async () => {
    const { model } = await setup();
    await s(model).start();
    expect(s(model)).toMatchObject({ phase: 'exercise', progress: { done: 0, total: 25 }, text: '', placed: [] });
    expect(exercise(model).type).toBe('chooseTranslation');
  });

  it('says why there is no session', async () => {
    const { model, progress } = await setup();
    await progress.remove(5);
    await s(model).start();
    expect(s(model)).toMatchObject({ phase: 'unavailable', reason: 'too_few' });
  });

  it('can be retried after a read error', async () => {
    const { model, content } = await setup();
    jest.spyOn(content, 'list').mockRejectedValueOnce(new Error('io'));
    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    await s(model).start();
    expect(s(model).phase).toBe('error');
    await s(model).retry();
    expect(s(model).phase).toBe('exercise');
  });
});

describe('choice exercises', () => {
  it.each([1, 2, 3])('stage %i: a tap answers and the exercise stays until "next"', async (stage) => {
    const { model } = await setup({ stage });
    await s(model).start();
    const ex = exercise(model);
    await answer(model, true);
    expect(s(model)).toMatchObject({ phase: 'feedback', chosen: ex.word.id, result: { correct: true, deferred: false } });
    expect(exercise(model)).toBe(ex);
    s(model).next();
    expect(s(model)).toMatchObject({ phase: 'exercise', chosen: null, result: null });
    expect(exercise(model).word.id).not.toBe(ex.word.id);
  });

  it('a wrong tap is marked wrong', async () => {
    const { model, log } = await setup();
    await s(model).start();
    await answer(model, false);
    expect(s(model).result).toEqual({ correct: false, deferred: false });
    expect(log).toEqual(expect.arrayContaining(['haptic error', 'sound wrong']));
  });

  it('a second tap while the first is being saved is ignored', async () => {
    const { model } = await setup();
    await s(model).start();
    const ex = exercise(model);
    const first = s(model).choose(ex.word.id);
    const second = s(model).choose(ex.word.id);
    await Promise.all([first, second]);
    expect(s(model).progress.done).toBe(1);
  });
});

describe('assembling', () => {
  it('tiles go to the answer and back; checking needs all of them', async () => {
    const { model, log } = await setup({ stage: 4 });
    await s(model).start();
    const [a, b] = (correctAnswer(exercise(model)) as { tileIds: number[] }).tileIds;
    s(model).placeTile(b);
    s(model).placeTile(a);
    s(model).placeTile(a);
    expect(s(model).placed).toEqual([b, a]);
    s(model).removeTile(b);
    expect(s(model).placed).toEqual([a]);
    expect(log).toContain('haptic tap');
    await s(model).check();
    expect(s(model).phase).toBe('exercise');
  });

  it('the assembled word is correct', async () => {
    const { model } = await setup({ stage: 4 });
    await s(model).start();
    await answer(model, true);
    expect(s(model).result).toMatchObject({ correct: true });
  });
});

describe('spelling', () => {
  it('a near miss asks once more, keeps the text and saves nothing', async () => {
    const { model, log, progress } = await setup({ stage: 5 });
    await s(model).start();
    const before = await progress.get(word(model).id);
    const typo = word(model).word.slice(0, -1);
    s(model).setText(typo);
    await s(model).check();
    expect(s(model)).toMatchObject({ phase: 'exercise', almost: true, text: typo, result: null });
    expect(log).toContain('haptic warning');
    expect(await progress.get(word(model).id)).toEqual(before);

    await s(model).check();
    expect(s(model)).toMatchObject({ phase: 'feedback', almost: false, result: { correct: false } });
  });

  it('a synonym asks for the other word: no mistake, nothing saved, cleared by the answer', async () => {
    // All five words of the session mean the same: any other one is a synonym.
    const words = testWords(40).map((w) => (w.id <= 5 ? { ...w, translation: 'великий' } : w));
    const { model, log, progress } = await setup({ stage: 5, words });
    await s(model).start();
    const target = word(model);
    const other = words.find((w) => w.id <= 5 && w.id !== target.id)!.word;
    const before = await progress.get(target.id);
    s(model).setText(` ${other.toUpperCase()} `);
    await s(model).check();
    // The hint names the word as the database spells it, not as it was typed.
    expect(s(model)).toMatchObject({ phase: 'exercise', synonym: other, almost: false, result: null });
    expect(log).toContain('haptic warning');
    expect(log).not.toContain('sound wrong');
    expect(await progress.get(target.id)).toEqual(before);

    // The same synonym again: the screen must react again (shake, announcement).
    const nudge = s(model).nudge;
    await s(model).check();
    expect(s(model)).toMatchObject({ synonym: other, nudge: nudge + 1 });

    s(model).setText(target.word);
    await s(model).check();
    expect(s(model)).toMatchObject({ phase: 'feedback', synonym: null, result: { correct: true } });
    s(model).next();
    expect(s(model).synonym).toBeNull();
  });

  it('empty text cannot be checked, "do not know" counts as a mistake', async () => {
    const { model } = await setup({ stage: 5 });
    await s(model).start();
    s(model).setText('   ');
    await s(model).check();
    expect(s(model).phase).toBe('exercise');
    await s(model).giveUp();
    expect(s(model)).toMatchObject({ phase: 'feedback', result: { correct: false } });
  });
});

describe('saving failures', () => {
  it('keeps the exercise and sends the same answer again on retry', async () => {
    const { model, progress } = await setup();
    await s(model).start();
    const id = word(model).id;
    jest.spyOn(progress, 'save').mockRejectedValueOnce(new Error('io'));
    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    await answer(model, true);
    expect(s(model)).toMatchObject({ phase: 'exercise', saveFailed: true, saving: false, chosen: id });
    await s(model).choose(-1); // another answer is not accepted meanwhile
    await s(model).retry();
    expect(s(model)).toMatchObject({ phase: 'feedback', saveFailed: false, result: { correct: true } });
    expect((await progress.get(id))!.correctCount).toBe(1);
  });
});

describe('summary', () => {
  it('counts the session as soon as the last answer is saved, then shows it on "next"', async () => {
    const { model, stats, log } = await setup();
    await s(model).start();
    for (let i = 0; i < 24; i += 1) {
      await answer(model, true);
      s(model).next();
    }
    await answer(model, true);
    expect((await stats.getDay('2026-12-13')).sessionsCompleted).toBe(1);
    expect(s(model).phase).toBe('feedback');
    expect(s(model).needsConfirm()).toBe(false);
    s(model).next();
    expect(s(model)).toMatchObject({
      phase: 'summary',
      summary: { answered: 25, toReview: 5, goalAdded: 5 },
      goal: { done: 5, goal: 10 },
    });
    expect(log).toContain('sound done');
    expect(log.filter((l) => l === 'after session')).toHaveLength(1);
    expect(s(model).earned.map((a) => a.id)).toEqual(['sessions_1']);
  });

  it('can retry a failed finish', async () => {
    const { model, stats } = await setup();
    await s(model).start();
    for (let i = 0; i < 24; i += 1) {
      await answer(model, true);
      s(model).next();
    }
    const add = stats.addToDay.bind(stats);
    jest.spyOn(stats, 'addToDay').mockImplementation(async (date, change) => {
      if (change.sessionsCompleted) throw new Error('io');
      return add(date, change);
    });
    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    await answer(model, true);
    s(model).next();
    expect(s(model)).toMatchObject({ phase: 'summary', summary: null });
    jest.restoreAllMocks();
    await s(model).retry();
    expect(s(model).summary).toMatchObject({ answered: 25 });
    expect((await stats.getDay('2026-12-13')).sessionsCompleted).toBe(1);
  });

  it('runs a whole session to the summary', async () => {
    const { model } = await setup({ stage: 5 });
    await s(model).start();
    await runToSummary(model);
    expect(s(model).summary).toMatchObject({ correct: 5 });
  });
});

describe('leaving', () => {
  it('asks only after an answer has been given', async () => {
    const { model } = await setup();
    await s(model).start();
    expect(s(model).needsConfirm()).toBe(false);
    const saving = answer(model, true);
    expect(s(model).needsConfirm()).toBe(true);
    await saving;
    expect(s(model).needsConfirm()).toBe(true);
  });

  it('waits for the answer being saved and then stays silent', async () => {
    const { model, log, progress } = await setup();
    await s(model).start();
    const id = word(model).id;
    log.length = 0;
    const saving = answer(model, true);
    await s(model).close();
    expect((await progress.get(id))!.correctCount).toBe(1);
    expect(log).toEqual(['stop']);
    await saving;
  });
});

describe('speech, sounds and vibration', () => {
  it('reads the English word when a translation exercise appears and after the answer', async () => {
    const { model, log } = await setup();
    await s(model).start();
    expect(log).toEqual([`speak ${word(model).word}`]);
    log.length = 0;
    await answer(model, true);
    expect(log).toEqual(['haptic success', 'sound correct', `speak ${word(model).word}`]);
  });

  it('reads a listening exercise at once and on demand', async () => {
    const { model, log } = await setup({ stage: 3 });
    await s(model).start();
    s(model).replay();
    expect(log.filter((l) => l === `speak ${word(model).word}`)).toHaveLength(2);
  });

  it.each([2, 4, 5])('stage %i does not give the word away before the answer', async (stage) => {
    const { model, log } = await setup({ stage });
    await s(model).start();
    expect(log).toEqual([]);
    await answer(model, true);
    expect(log).toContain(`speak ${word(model).word}`);
  });

  it('respects the settings', async () => {
    const { model, log } = await setup({ settings: { speech: false, sounds: false, haptics: false } });
    await s(model).start();
    await answer(model, true);
    s(model).replay();
    expect(s(model).speech).toBe(false);
    expect(log).toEqual([]);
  });

  it('does not talk over VoiceOver, but the button still works', async () => {
    const { model, log } = await setup({ stage: 3, screenReader: true });
    await s(model).start();
    await answer(model, true);
    expect(log.filter((l) => l.startsWith('speak'))).toEqual([]);
    s(model).replay();
    expect(log).toContain(`speak ${word(model).word}`);
  });

  it('stops talking when the app goes to the background', async () => {
    const { model, log } = await setup();
    await s(model).start();
    s(model).pause();
    expect(log[log.length - 1]).toBe('stop');
  });

  it('reads the translation after the English word', async () => {
    const { model, log } = await setup({ settings: { speakTranslation: true, sounds: false, haptics: false } });
    await s(model).start();
    log.length = 0;
    await answer(model, true);
    expect(log).toEqual([`speak ${word(model).word} + ${word(model).translation}`]);
  });

  it.each([2, 4, 5])('stage %i reads the translation that is its question', async (stage) => {
    const { model, log } = await setup({ stage, settings: { speakTranslation: true } });
    await s(model).start();
    expect(log).toEqual([`translation ${word(model).translation}`]);
  });

  it.each([1, 3])('stage %i keeps the translation, its answer, until the reply', async (stage) => {
    const { model, log } = await setup({ stage, settings: { speakTranslation: true } });
    await s(model).start();
    expect(log.join(' ')).not.toContain(word(model).translation);
  });

  it('reads the translation alone when English speech is off', async () => {
    const { model, log } = await setup({ settings: { speech: false, speakTranslation: true } });
    await s(model).start();
    await answer(model, true);
    expect(log).toContain(`translation ${word(model).translation}`);
    expect(log.some((line) => line.startsWith('speak'))).toBe(false);
  });

  it('does not read translations over VoiceOver', async () => {
    const { model, log } = await setup({ stage: 2, screenReader: true, settings: { speakTranslation: true } });
    await s(model).start();
    await answer(model, true);
    expect(log.some((line) => line.startsWith('translation') || line.startsWith('speak'))).toBe(false);
  });

  it.each([
    [false, true],
    [true, false],
  ])('playInSilentMode %s: the silent switch hint is shown %s', async (playInSilentMode, hint) => {
    const { model } = await setup({ stage: 3, settings: { playInSilentMode } });
    await s(model).start();
    expect(s(model).silentHint).toBe(hint);
  });
});
