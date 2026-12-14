// What the session screen needs from a session: progress, the summary, a repeatable finish.
import { createMemoryRepos } from '../db/testing/memoryRepos';
import type { WordProgress } from '../db/types';
import { createRng } from '../srs/random';
import { simple5, type Simple5State } from '../srs/simple5';
import { createLearningService, type LearningSession } from './LearningService';
import { correctAnswer, wrongAnswer } from './testing/answers';
import { zonedCalendar } from './testing/zonedCalendar';
import { testWords } from './testing/words';

function setup() {
  const repos = createMemoryRepos(testWords(40));
  const service = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar: zonedCalendar('Europe/Kyiv'),
    clock: () => new Date('2026-12-13T10:00:00Z'),
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  return { ...repos, service };
}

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

const stage = (wordId: number, n: number) => row(wordId, { stage: n, reviewStep: 0, lapses: 0 });
const review = (wordId: number, step: number) =>
  row(wordId, { stage: 5, reviewStep: step, lapses: 0 }, '2026-12-13');

async function start(ctx: ReturnType<typeof setup>): Promise<LearningSession> {
  const result = await ctx.service.startSession();
  if (!result.ok) throw new Error(result.reason);
  return result.session;
}

describe('session progress', () => {
  it('counts the exercises each word still needs: 1 for a review, the stages left in phase A', async () => {
    const ctx = setup();
    for (const r of [stage(1, 1), stage(2, 4), review(3, 1), review(4, 1), review(5, 1)]) {
      await ctx.progress.save(r);
    }
    const session = await start(ctx);
    expect(session.progress()).toEqual({ done: 0, total: 5 + 2 + 3 });
    for (let ex = session.current(); ex; ex = session.current()) {
      await session.submit(correctAnswer(ex));
    }
    expect(session.progress()).toEqual({ done: 10, total: 10 });
  });

  it('never goes back after a mistake and fills up when a word is deferred', async () => {
    const ctx = setup();
    for (let id = 1; id <= 5; id += 1) await ctx.progress.save(stage(id, 3));
    const session = await start(ctx);
    let seen = 0;
    for (let ex = session.current(); ex; ex = session.current()) {
      await session.submit(wrongAnswer(ex));
      const { done } = session.progress();
      expect(done).toBeGreaterThanOrEqual(seen);
      seen = done;
    }
    expect(session.progress()).toEqual({ done: 15, total: 15 });
  });
});

describe('session summary', () => {
  it('tells what moved to review, what became known, the mistakes and the goal share', async () => {
    const ctx = setup();
    for (const r of [stage(1, 5), stage(2, 5), review(3, 5), review(4, 2), review(5, 2)]) {
      await ctx.progress.save(r);
    }
    const session = await start(ctx);
    for (let ex = session.current(); ex; ex = session.current()) {
      const fail = ex.word.id === 2 || ex.word.id === 4;
      await session.submit(fail ? wrongAnswer(ex) : correctAnswer(ex));
    }
    const summary = await session.finish();
    expect(summary.toReview).toBe(1); // word 1; word 2 fails and is deferred
    expect(summary.known).toBe(1); // word 3
    expect(summary.mistakes.map((w) => w.id).sort()).toEqual([2, 4]);
    expect(summary.deferred).toEqual([2]);
    expect(summary.goalAdded).toBe(3); // words 1, 3, 5
  });

  it('finish can be retried after a failed write and counts the session once', async () => {
    const ctx = setup();
    for (let id = 1; id <= 5; id += 1) await ctx.progress.save(review(id, 1));
    const session = await start(ctx);
    for (let ex = session.current(); ex; ex = session.current()) await session.submit(correctAnswer(ex));
    jest.spyOn(ctx.stats, 'addToDay').mockRejectedValueOnce(new Error('io'));
    await expect(session.finish()).rejects.toThrow('io');
    await expect(session.finish()).resolves.toMatchObject({ correct: 5 });
    await expect(session.finish()).rejects.toThrow();
    expect(await ctx.stats.getDay('2026-12-13')).toMatchObject({ sessionsCompleted: 1, perfectSessions: 1 });
  });
});

describe('clean sessions (achievements)', () => {
  async function run(reviews: number, failWord: number | null) {
    const ctx = setup();
    for (let id = 1; id <= Math.max(reviews, 5); id += 1) {
      await ctx.progress.save(id <= reviews ? review(id, 1) : stage(id, 1));
    }
    const session = await start(ctx);
    for (let ex = session.current(); ex; ex = session.current()) {
      await session.submit(ex.word.id === failWord ? wrongAnswer(ex) : correctAnswer(ex));
    }
    await session.finish();
    return (await ctx.stats.getDay('2026-12-13')).perfectSessions;
  }

  it('counts a session of at least 5 answers without a mistake', async () => {
    expect(await run(5, null)).toBe(1);
  });

  it('one review answered right is not a clean session yet', async () => {
    const ctx = setup();
    await ctx.progress.save(review(1, 1));
    for (let id = 2; id <= 5; id += 1) await ctx.progress.save(row(id, { stage: 5, reviewStep: 1, lapses: 0 }, '2026-12-20'));
    const session = await start(ctx);
    await session.submit(correctAnswer(session.current()!));
    expect(session.current()).toBeNull();
    await session.finish();
    expect(await ctx.stats.getDay('2026-12-13')).toMatchObject({ sessionsCompleted: 1, perfectSessions: 0 });
  });

  it('a single mistake makes it not clean', async () => {
    expect(await run(5, 3)).toBe(0);
  });

  it('a typo fixed on the second try is not a mistake', async () => {
    const ctx = setup();
    for (let id = 1; id <= 5; id += 1) await ctx.progress.save(stage(id, 5)); // stage 5: write the word
    const session = await start(ctx);
    let typo = false;
    for (let ex = session.current(); ex; ex = session.current()) {
      if (!typo && ex.type === 'spell') {
        typo = true;
        const word = ex.word.word;
        const almost = await session.submit({ kind: 'text', text: word.slice(0, -1) + (word.endsWith('x') ? 'y' : 'x') });
        expect(almost.verdict).toBe('almost');
      }
      await session.submit(correctAnswer(session.current()!));
    }
    expect(typo).toBe(true);
    const summary = await session.finish();
    expect(summary.wrong).toBe(0);
    expect((await ctx.stats.getDay('2026-12-13')).perfectSessions).toBe(1);
  });
});
