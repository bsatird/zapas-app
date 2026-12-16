import { createMemoryRepos } from '../db/testing/memoryRepos';
import type { WordProgress } from '../db/types';
import { createRng } from '../srs/random';
import { simple5, type Simple5State } from '../srs/simple5';
import type { Calendar } from './calendar';
import type { Exercise } from './exercises';
import { createLearningService, type LearningSession } from './LearningService';
import { correctAnswer, wrongAnswer } from './testing/answers';
import { zonedCalendar } from './testing/zonedCalendar';
import { testWords } from './testing/words';

// Kyiv is UTC+2 in December: 10:00Z is noon, 21:59Z is 23:59.
function setup(wordCount = 40, start = '2026-12-13T10:00:00Z', words = testWords(wordCount)) {
  const repos = createMemoryRepos(words);
  const env = {
    now: new Date(start),
    zone: zonedCalendar('Europe/Kyiv'),
    audio: true,
  };
  const calendar: Calendar = { dayOf: (d) => env.zone.dayOf(d), minuteOf: (d) => env.zone.minuteOf(d) };
  const service = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar,
    clock: () => env.now,
    rng: createRng(1),
    englishVoiceAvailable: async () => env.audio,
  });
  const at = (iso: string) => {
    env.now = new Date(iso);
  };
  return { ...repos, env, service, at };
}

async function learn(ctx: ReturnType<typeof setup>, ids: number[]) {
  for (const id of ids) await ctx.service.startLearning(id);
}

async function start(ctx: ReturnType<typeof setup>): Promise<LearningSession> {
  const result = await ctx.service.startSession();
  if (!result.ok) throw new Error(`session unavailable: ${result.reason}`);
  return result.session;
}

async function runAllCorrect(session: LearningSession) {
  const order: number[] = [];
  for (let ex = session.current(); ex; ex = session.current()) {
    order.push(ex.word.id);
    await session.submit(correctAnswer(ex));
  }
  return order;
}

const stateOf = (row: WordProgress | null) => row!.schedulerState as Simple5State;

describe('availability', () => {
  it('first day: too few until 5 words are in learning', async () => {
    const ctx = setup();
    expect(await ctx.service.availability()).toEqual({ ok: false, reason: 'too_few' });
    await learn(ctx, [1, 2, 3, 4]);
    expect(await ctx.service.availability()).toEqual({ ok: false, reason: 'too_few' });
    await learn(ctx, [5]);
    expect(await ctx.service.availability()).toEqual({ ok: true });
    expect(await ctx.service.streak()).toBe(0);
    expect(await ctx.service.todayGoal()).toEqual({ goal: 10, done: 0, reached: false });
  });
});

describe('a full session of new words', () => {
  it('takes each word through stages 1–5 into review, interleaved', async () => {
    const ctx = setup();
    await learn(ctx, [1, 2, 3, 4, 5, 6]);
    const session = await start(ctx);
    const order = await runAllCorrect(session);

    expect(order).toHaveLength(25);
    for (let i = 1; i < order.length; i += 1) {
      const othersLeft = new Set(order.slice(i)).size > 1 || order[i] !== order[i - 1];
      if (othersLeft) expect(order[i]).not.toBe(order[i - 1]);
    }
    expect(new Set(order)).toEqual(new Set([1, 2, 3, 4, 5]));

    for (const id of [1, 2, 3, 4, 5]) {
      const row = await ctx.progress.get(id);
      expect(row).toMatchObject({
        status: 'learning',
        dueDate: '2026-12-14',
        correctCount: 5,
        wrongCount: 0,
        firstSeenDate: '2026-12-13',
        lastProgressedDate: '2026-12-13',
      });
      expect(stateOf(row).reviewStep).toBe(1);
    }
    expect(await ctx.progress.get(6)).toMatchObject({ firstSeenDate: null });

    expect(await ctx.stats.getDay('2026-12-13')).toEqual({
      date: '2026-12-13',
      wordsProgressed: 5, // each word counts once toward the goal
      newWordsStarted: 5,
      sessionsCompleted: 0,
      perfectSessions: 0,
    });
    expect(await ctx.service.streak()).toBe(0);

    const summary = await session.finish();
    expect(summary).toMatchObject({ answered: 25, correct: 25, wrong: 0, deferred: [] });
    expect(await ctx.stats.getDay('2026-12-13')).toMatchObject({ sessionsCompleted: 1, perfectSessions: 1 });
    expect(await ctx.service.streak()).toBe(1);
    expect(await ctx.service.todayGoal()).toEqual({ goal: 10, done: 5, reached: false });
  });

  it('refuses to finish before the queue is empty', async () => {
    const ctx = setup();
    await learn(ctx, [1, 2, 3, 4, 5]);
    const session = await start(ctx);
    await expect(session.finish()).rejects.toThrow();
  });
});

describe('daily new-word limit', () => {
  it('allows 10 new words a day, then nothing_due until tomorrow', async () => {
    const ctx = setup();
    await learn(ctx, Array.from({ length: 12 }, (_, i) => i + 1));
    await runAllCorrect(await start(ctx));
    await runAllCorrect(await start(ctx));
    expect(await ctx.service.availability()).toEqual({ ok: false, reason: 'nothing_due' });
    expect((await ctx.stats.getDay('2026-12-13')).newWordsStarted).toBe(10);

    ctx.at('2026-12-14T10:00:00Z');
    const session = await start(ctx);
    const order = await runAllCorrect(session);
    // 10 reviews (one exercise each) + 2 remaining new words (5 stages each)
    expect(order).toHaveLength(10 + 2 * 5);
    expect((await ctx.stats.getDay('2026-12-14')).newWordsStarted).toBe(2);
    expect(await ctx.progress.get(1)).toMatchObject({ dueDate: '2026-12-17' });
  });

  it('follows the newPerDay setting', async () => {
    const ctx = setup();
    await ctx.settings.set('newPerDay', 3);
    await learn(ctx, [1, 2, 3, 4, 5, 6]);
    expect(new Set(await runAllCorrect(await start(ctx))).size).toBe(3);
  });
});

describe('mistakes', () => {
  it('a mistake at stage 1 keeps stage 1; a second defers the word; it returns next session', async () => {
    const ctx = setup();
    await learn(ctx, [1, 2, 3, 4, 5]);
    const session = await start(ctx);
    const victim = session.current()!.word.id;
    let hits = 0;
    for (let ex = session.current(); ex; ex = session.current()) {
      if (ex.word.id === victim) {
        hits += 1;
        const result = await session.submit(wrongAnswer(ex));
        expect(result.verdict).toBe('wrong');
        expect(result.deferred).toBe(hits === 2);
      } else {
        await session.submit(correctAnswer(ex));
      }
    }
    expect(hits).toBe(2);
    const row = await ctx.progress.get(victim);
    expect(row).toMatchObject({ wrongCount: 2, correctCount: 0, lastProgressedDate: null });
    expect(stateOf(row).stage).toBe(1);
    expect((await session.finish()).deferred).toEqual([victim]);
    expect(await ctx.service.todayGoal()).toMatchObject({ done: 4 });

    const next = await start(ctx);
    expect(next.current()!.word.id).toBe(victim);
  });

  it('a wrong review moves one step back, due tomorrow, and leaves the session', async () => {
    const ctx = setup();
    for (const id of [1, 2, 3, 4, 5]) {
      await ctx.progress.save(reviewRow(id, 3, '2026-12-13'));
    }
    const session = await start(ctx);
    let count = 0;
    for (let ex = session.current(); ex; ex = session.current()) {
      count += 1;
      const result = await session.submit(wrongAnswer(ex));
      expect(result).toMatchObject({ verdict: 'wrong', wordDone: true });
    }
    expect(count).toBe(5);
    expect(await ctx.progress.get(1)).toMatchObject({ dueDate: '2026-12-14', wrongCount: 1 });
    expect(stateOf(await ctx.progress.get(1))).toMatchObject({ reviewStep: 2, lapses: 1 });
  });
});

describe('spelling second try', () => {
  it('a synonym (same translation, another word) changes nothing and keeps the try', async () => {
    // Words 1 and 2 both mean «великий»: the session asks for one of them.
    const words = testWords(40).map((w) => (w.id <= 2 ? { ...w, translation: 'великий' } : w));
    const ctx = setup(40, '2026-12-13T10:00:00Z', words);
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(phaseARow(id, 5));
    const session = await start(ctx);
    let ex = session.current()!;
    while (ex.word.id > 2) {
      await session.submit(correctAnswer(ex));
      ex = session.current()!;
    }
    expect(ex.type).toBe('spell');
    const other = words[ex.word.id === 1 ? 1 : 0].word;
    const before = await ctx.progress.get(ex.word.id);

    // Before stage 11a this answer was a mistake.
    expect(await session.submit({ kind: 'text', text: other })).toMatchObject({ verdict: 'synonym', wordDone: false });
    expect(session.current()).toBe(ex);
    expect(session.attempt()).toBe(1);
    expect(await ctx.progress.get(ex.word.id)).toEqual(before);

    expect(await session.submit({ kind: 'text', text: other })).toMatchObject({ verdict: 'synonym' });
    expect(session.attempt()).toBe(1);
    expect(await session.submit({ kind: 'text', text: ex.word.word })).toMatchObject({ verdict: 'correct' });
    expect(await ctx.progress.get(ex.word.id)).toMatchObject({ correctCount: before!.correctCount + 1 });
  });

  it('a synonym after a slip keeps the second try; a slip after a synonym is the first one', async () => {
    const words = testWords(40).map((w) => (w.id <= 2 ? { ...w, translation: 'великий' } : w));
    const ctx = setup(40, '2026-12-13T10:00:00Z', words);
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(phaseARow(id, 5));
    const session = await start(ctx);
    let ex = session.current()!;
    while (ex.word.id > 2) {
      await session.submit(correctAnswer(ex));
      ex = session.current()!;
    }
    const other = words[ex.word.id === 1 ? 1 : 0].word;
    const slip = ex.word.word.slice(0, -1);

    // synonym, then a slip: the slip still earns its second try
    expect(await session.submit({ kind: 'text', text: other })).toMatchObject({ verdict: 'synonym' });
    expect(await session.submit({ kind: 'text', text: slip })).toMatchObject({ verdict: 'almost' });
    expect(session.attempt()).toBe(2);
    // a synonym on the second try does not give the try back: the next slip is a mistake
    expect(await session.submit({ kind: 'text', text: other })).toMatchObject({ verdict: 'synonym' });
    expect(session.attempt()).toBe(2);
    expect(await session.submit({ kind: 'text', text: slip })).toMatchObject({ verdict: 'wrong' });
    expect(await ctx.progress.get(ex.word.id)).toMatchObject({ wrongCount: 1 });
  });

  it('a one-letter slip changes nothing and repeats the same exercise once', async () => {
    const ctx = setup();
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(phaseARow(id, 5));
    const session = await start(ctx);
    const ex = session.current()!;
    expect(ex.type).toBe('spell');
    const before = await ctx.progress.get(ex.word.id);

    const typo = ex.word.word.slice(0, -1);
    expect(await session.submit({ kind: 'text', text: typo })).toMatchObject({ verdict: 'almost' });
    expect(session.current()).toBe(ex);
    expect(session.attempt()).toBe(2);
    expect(await ctx.progress.get(ex.word.id)).toEqual(before);

    expect(await session.submit({ kind: 'text', text: typo })).toMatchObject({ verdict: 'wrong' });
    expect(stateOf(await ctx.progress.get(ex.word.id)).stage).toBe(4);
    expect(session.attempt()).toBe(1);
  });

  it('the second try can still be correct', async () => {
    const ctx = setup();
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(phaseARow(id, 5));
    const session = await start(ctx);
    const ex = session.current()!;
    await session.submit({ kind: 'text', text: `${ex.word.word}x` });
    expect(await session.submit({ kind: 'text', text: ex.word.word })).toMatchObject({
      verdict: 'correct',
      wordDone: true,
    });
    expect(await ctx.progress.get(ex.word.id)).toMatchObject({ dueDate: '2026-12-14' });
  });
});

describe('time', () => {
  it('a session across midnight counts answers on the day they are given', async () => {
    const ctx = setup(40, '2026-12-13T21:58:00Z'); // 23:58 Kyiv
    await learn(ctx, [1, 2, 3, 4, 5]);
    const session = await start(ctx);
    const first = session.current()!;
    await session.submit(correctAnswer(first));
    ctx.at('2026-12-13T22:01:00Z'); // 00:01 Kyiv, next day
    const second = session.current()!;
    await session.submit(correctAnswer(second));

    expect(await ctx.progress.get(first.word.id)).toMatchObject({ firstSeenDate: '2026-12-13' });
    expect(await ctx.progress.get(second.word.id)).toMatchObject({ firstSeenDate: '2026-12-14' });
    expect(await ctx.stats.getDay('2026-12-13')).toMatchObject({ newWordsStarted: 1, wordsProgressed: 1 });
    expect(await ctx.stats.getDay('2026-12-14')).toMatchObject({ newWordsStarted: 1, wordsProgressed: 1 });

    await runAllCorrect(session);
    await session.finish();
    expect((await ctx.stats.getDay('2026-12-14')).sessionsCompleted).toBe(1);
    expect((await ctx.stats.getDay('2026-12-13')).sessionsCompleted).toBe(0);
    expect(await ctx.progress.get(first.word.id)).toMatchObject({ dueDate: '2026-12-15' });
  });

  it('a review is due at local midnight, and a time zone change moves "today"', async () => {
    const ctx = setup(40, '2026-12-13T21:59:59Z'); // 23:59:59 Kyiv
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(reviewRow(id, 2, '2026-12-14'));
    expect(await ctx.service.availability()).toEqual({ ok: false, reason: 'nothing_due' });
    ctx.at('2026-12-13T22:00:00Z'); // 00:00 Kyiv
    expect(await ctx.service.availability()).toEqual({ ok: true });

    ctx.at('2026-12-14T03:00:00Z'); // 05:00 Kyiv, 22:00 the day before in New York
    ctx.env.zone = zonedCalendar('America/New_York');
    expect(await ctx.service.availability()).toEqual({ ok: false, reason: 'nothing_due' });
    ctx.env.zone = zonedCalendar('Europe/Kyiv');
    expect(await ctx.service.availability()).toEqual({ ok: true });
  });

  it('streak: several sessions a day count once; it survives today until a day is missed', async () => {
    const ctx = setup();
    await learn(ctx, Array.from({ length: 15 }, (_, i) => i + 1));
    for (let i = 0; i < 2; i += 1) {
      const s = await start(ctx);
      await runAllCorrect(s);
      await s.finish();
    }
    expect(await ctx.service.streak()).toBe(1);
    ctx.at('2026-12-14T10:00:00Z');
    expect(await ctx.service.streak()).toBe(1);
    const s = await start(ctx);
    await runAllCorrect(s);
    await s.finish();
    expect(await ctx.service.streak()).toBe(2);
    ctx.at('2026-12-16T10:00:00Z');
    expect(await ctx.service.streak()).toBe(0);
  });

  it('leaving mid-session keeps the answers but does not count the day', async () => {
    const ctx = setup();
    await learn(ctx, [1, 2, 3, 4, 5]);
    const session = await start(ctx);
    for (let i = 0; i < 3; i += 1) await session.submit(correctAnswer(session.current()!));
    const rows = await ctx.progress.listAll();
    expect(rows.filter((r) => stateOf(r).stage === 2)).toHaveLength(3);
    expect(await ctx.service.streak()).toBe(0);
    expect(await ctx.service.todayGoal()).toMatchObject({ done: 3 });
  });
});

describe('audio', () => {
  it('without speech there is no listening exercise; stage 3 becomes type 1', async () => {
    const ctx = setup();
    await ctx.settings.set('speech', false);
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(phaseARow(id, 3));
    const session = await start(ctx);
    expect(session.current()!.type).toBe('chooseTranslation');
  });

  it('without an English voice, the same', async () => {
    const ctx = setup();
    ctx.env.audio = false;
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(phaseARow(id, 3));
    expect((await start(ctx)).current()!.type).toBe('chooseTranslation');
  });

  // record (verb) and record (noun): the system voice says the word one way (decision 104).
  it('no listening for any word whose spelling another word shares, the main one too', async () => {
    const words = testWords(40);
    words[1] = { ...words[1], word: words[0].word, pos: 'verb' };
    const ctx = setup(40, undefined, words);
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(phaseARow(id, 3));
    const types = new Map<number, string>();
    const session = await start(ctx);
    for (let ex = session.current(); ex; ex = session.current()) {
      if (!types.has(ex.word.id)) types.set(ex.word.id, ex.type);
      await session.submit(correctAnswer(ex));
    }
    expect(types.get(1)).toBe('chooseTranslation');
    expect(types.get(2)).toBe('chooseTranslation');
    expect([types.get(3), types.get(4), types.get(5)]).toEqual(['listen', 'listen', 'listen']);
  });
});

describe('status changes', () => {
  it('known words never enter a session and can come back at stage 1', async () => {
    const ctx = setup();
    await learn(ctx, [1, 2, 3, 4, 5, 6]);
    await ctx.service.markKnown(1); // oldest: the session would take it first
    await ctx.service.markKnown(7); // straight from the dictionary
    expect(await ctx.progress.get(7)).toMatchObject({ status: 'known', dueDate: null, knownVia: 'marked' });
    expect(await ctx.progress.get(1)).toMatchObject({ status: 'known', knownAt: expect.any(String), knownVia: 'marked' });

    const order = await runAllCorrect(await start(ctx));
    expect(new Set(order)).toEqual(new Set([2, 3, 4, 5, 6]));

    await ctx.service.returnToLearning(1);
    const back = await ctx.progress.get(1);
    expect(back).toMatchObject({ status: 'learning', dueDate: null, knownAt: null, knownVia: null });
    expect(stateOf(back)).toEqual({ stage: 1, reviewStep: 0, lapses: 0 });

    await ctx.service.returnToDictionary(1);
    expect(await ctx.progress.get(1)).toBeNull();
  });

  it('a word that reaches known through reviews is stamped and leaves the queue', async () => {
    const ctx = setup();
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(reviewRow(id, 5, '2026-12-13'));
    await runAllCorrect(await start(ctx));
    expect(await ctx.progress.get(1)).toMatchObject({
      status: 'known',
      dueDate: null,
      knownAt: '2026-12-13T10:00:00.000Z',
      knownVia: 'learned',
    });
    expect(await ctx.service.availability()).toEqual({ ok: false, reason: 'too_few' });
  });

  it('a learned word sent back to the dictionary and marked again is marked, not learned', async () => {
    const ctx = setup();
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(reviewRow(id, 5, '2026-12-13'));
    await runAllCorrect(await start(ctx));
    expect((await ctx.progress.get(1))!.knownVia).toBe('learned');
    await ctx.service.returnToDictionary(1);
    await ctx.service.markKnown(1);
    expect((await ctx.progress.get(1))!.knownVia).toBe('marked');
    // Marking a known word again changes nothing, the learned one included.
    await ctx.service.markKnown(2);
    expect((await ctx.progress.get(2))!.knownVia).toBe('learned');
  });

  it('starting to learn a word already in progress changes nothing', async () => {
    const ctx = setup();
    await ctx.service.markKnown(1);
    await ctx.service.startLearning(1);
    expect(await ctx.progress.get(1)).toMatchObject({ status: 'known' });
  });
});

describe('after review', () => {
  it('a word back from known is not new, even if it never had an exercise', async () => {
    const ctx = setup();
    await ctx.settings.set('newPerDay', 5);
    await learn(ctx, [1, 2, 3, 4, 5]);
    await runAllCorrect(await start(ctx));
    await ctx.service.markKnown(6);
    await ctx.service.returnToLearning(6);
    const order = await runAllCorrect(await start(ctx));
    expect(new Set(order)).toEqual(new Set([6]));
    expect((await ctx.stats.getDay('2026-12-13')).newWordsStarted).toBe(5);
  });

  it.each(['markKnown', 'returnToDictionary'] as const)(
    '%s during a session is not overwritten by the pending answer',
    async (action) => {
      const ctx = setup();
      await learn(ctx, [1, 2, 3, 4, 5]);
      const session = await start(ctx);
      const ex = session.current()!;
      await ctx.service[action](ex.word.id);
      const changed = await ctx.progress.get(ex.word.id);
      expect(await session.submit(correctAnswer(ex))).toMatchObject({ wordDone: true });
      expect(await ctx.progress.get(ex.word.id)).toEqual(changed);
      expect(await ctx.service.todayGoal()).toMatchObject({ done: 0 });
      expect(await runAllCorrect(session)).not.toContain(ex.word.id);
      expect(await session.finish()).toMatchObject({ answered: 20, wordsProgressed: 4 });
    },
  );

  it('flying west does not count the same word twice toward a day', async () => {
    const ctx = setup(40, '2026-12-13T23:30:00Z'); // 12-14 01:30 Kyiv
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(phaseARow(id, 1));
    const session = await start(ctx);
    await runAllCorrect(session); // all five progressed on 12-14
    ctx.env.zone = zonedCalendar('America/New_York'); // 12-13 again
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save({ ...(await ctx.progress.get(id))!, dueDate: '2026-12-13' });
    await runAllCorrect(await start(ctx));
    expect((await ctx.stats.getDay('2026-12-13')).wordsProgressed).toBe(0);
    expect(await ctx.progress.get(1)).toMatchObject({ lastProgressedDate: '2026-12-14' });
  });

  it('a failed word list read is retried, not cached', async () => {
    const ctx = setup();
    await learn(ctx, [1, 2, 3, 4, 5]);
    jest.spyOn(ctx.content, 'list').mockRejectedValueOnce(new Error('io'));
    await expect(ctx.service.availability()).rejects.toThrow('io');
    expect(await ctx.service.availability()).toEqual({ ok: true });
  });

  it('resending an answer after a failed stats write does not advance the word twice', async () => {
    const ctx = setup();
    await learn(ctx, [1, 2, 3, 4, 5]);
    const session = await start(ctx);
    const ex = session.current()!;
    jest.spyOn(ctx.stats, 'addToDay').mockRejectedValueOnce(new Error('io'));
    await expect(session.submit(correctAnswer(ex))).rejects.toThrow('io');
    await session.submit(correctAnswer(ex));
    expect(stateOf(await ctx.progress.get(ex.word.id)).stage).toBe(2);
  });
});

describe('edge cases', () => {
  it('a phase B review waits for local midnight across the DST change', async () => {
    const ctx = setup(40, '2027-03-27T21:59:59Z'); // 23:59:59 Kyiv, clocks jump on 03-28
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(reviewRow(id, 2, '2027-03-29'));
    ctx.at('2027-03-28T20:59:59Z'); // 23:59:59 summer time
    expect(await ctx.service.availability()).toEqual({ ok: false, reason: 'nothing_due' });
    ctx.at('2027-03-28T21:00:00Z'); // 00:00 on 03-29
    expect(await ctx.service.availability()).toEqual({ ok: true });
  });

  it('ignores progress rows of words missing from words.db', async () => {
    const ctx = setup(4);
    for (const id of [1, 2, 3, 4, 99]) await ctx.progress.save(phaseARow(id, 1));
    expect(await ctx.service.availability()).toEqual({ ok: false, reason: 'too_few' });
  });

  it('two mistakes on non-consecutive stages defer the word', async () => {
    const ctx = setup();
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(phaseARow(id, 1));
    const session = await start(ctx);
    const victim = session.current()!.word.id;
    const script = [false, true, false];
    let deferred = false;
    for (let ex = session.current(); ex; ex = session.current()) {
      const ok = ex.word.id === victim ? script.shift()! : true;
      const result = await session.submit(ok ? correctAnswer(ex) : wrongAnswer(ex));
      if (ex.word.id === victim) deferred = result.deferred;
    }
    expect(script).toHaveLength(0);
    expect(deferred).toBe(true);
    expect(stateOf(await ctx.progress.get(victim)).stage).toBe(1);
  });

  it('a near miss works in a spelling review too', async () => {
    const ctx = setup();
    ctx.env.audio = false;
    for (const id of [1, 2, 3, 4, 5]) await ctx.progress.save(reviewRow(id, 2, '2026-12-13'));
    // the type of a review is random: walk sessions until a spelling one comes up
    const session = await start(ctx);
    let seen = false;
    for (let ex = session.current(); ex; ex = session.current()) {
      if (ex.type === 'spell' && !seen) {
        seen = true;
        expect(await session.submit({ kind: 'text', text: ex.word.word.slice(1) })).toMatchObject({ verdict: 'almost' });
      }
      await session.submit(correctAnswer(ex));
    }
    expect(seen).toBe(true);
  });

  it('started phase A words crowd out new ones', async () => {
    const ctx = setup();
    await learn(ctx, [1, 2, 3]);
    for (const id of [4, 5, 6, 7, 8, 9]) await ctx.progress.save(phaseARow(id, 2));
    const order = await runAllCorrect(await start(ctx));
    expect(order.some((id) => id <= 3)).toBe(false);
    expect(new Set(order).size).toBe(5);
  });

  it('the same seed gives the same session', async () => {
    const run = async () => {
      const ctx = setup();
      await learn(ctx, [1, 2, 3, 4, 5]);
      const session = await start(ctx);
      const seen: Exercise[] = [];
      for (let ex = session.current(); ex; ex = session.current()) {
        seen.push(ex);
        await session.submit(correctAnswer(ex));
      }
      return seen;
    };
    expect(await run()).toEqual(await run());
  });
});

function phaseARow(wordId: number, stage: number): WordProgress {
  return baseRow(wordId, { stage, reviewStep: 0, lapses: 0 }, null);
}

function reviewRow(wordId: number, reviewStep: number, dueDate: string): WordProgress {
  return baseRow(wordId, { stage: 5, reviewStep, lapses: 0 }, dueDate);
}

function baseRow(wordId: number, state: Simple5State, dueDate: string | null): WordProgress {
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
    addedAt: `2026-12-01T00:00:0${wordId % 10}.000Z`,
    knownAt: null,
    knownVia: null,
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

describe('day overview of the progress tab', () => {
  it('on the first day: no streak, an empty week and an empty goal', async () => {
    const overview = await setup().service.dayOverview();
    expect(overview.streak).toBe(0);
    expect(overview.goal).toEqual({ goal: 10, done: 0, reached: false });
    expect(overview.week).toHaveLength(7);
    expect(overview.week.some((day) => day.done)).toBe(false);
  });

  it('agrees on streak, week and goal about one "today", several sessions a day', async () => {
    const ctx = setup(); // 2026-12-13 is a Sunday
    await ctx.stats.addToDay('2026-12-12', { sessionsCompleted: 1 });
    await ctx.stats.addToDay('2026-12-13', { sessionsCompleted: 2, wordsProgressed: 14 });
    const overview = await ctx.service.dayOverview();
    expect(overview.streak).toBe(2);
    expect(overview.goal).toEqual({ goal: 10, done: 14, reached: true });
    expect(overview.week.filter((day) => day.done).map((day) => day.date)).toEqual(['2026-12-12', '2026-12-13']);
    expect(overview.week[6]).toEqual({ date: '2026-12-13', done: true, when: 'today' });
  });

  it('a day with answers but no completed session stays unmarked', async () => {
    const ctx = setup();
    await ctx.stats.addToDay('2026-12-13', { wordsProgressed: 3 });
    const overview = await ctx.service.dayOverview();
    expect(overview.streak).toBe(0);
    expect(overview.week[6].done).toBe(false);
  });

  it('follows the clock into the next week', async () => {
    const ctx = setup();
    await ctx.stats.addToDay('2026-12-13', { sessionsCompleted: 1 });
    ctx.at('2026-12-13T22:30:00Z'); // past midnight in Kyiv: Monday the 14th
    const overview = await ctx.service.dayOverview();
    expect(overview.streak).toBe(1);
    expect(overview.week[0]).toEqual({ date: '2026-12-14', done: false, when: 'today' });
  });
});
