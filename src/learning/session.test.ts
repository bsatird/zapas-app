import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import type { Card } from '../srs/types';
import { createSessionQueue, planSession, type PlanEntry } from './session';

const TODAY = '2026-12-13';

const phaseA = (stage = 1): Card => ({
  status: 'learning',
  dueDate: null,
  schedulerState: { stage, reviewStep: 0, lapses: 0 },
});
const review = (dueDate: string): Card => ({
  status: 'learning',
  dueDate,
  schedulerState: { stage: 5, reviewStep: 2, lapses: 0 },
});
const known: Card = { status: 'known', dueDate: null, schedulerState: { stage: 5, reviewStep: 5, lapses: 0 } };

let nextId = 1;
const entry = (card: Card, patch: Partial<PlanEntry> = {}): PlanEntry => {
  const wordId = nextId++;
  return {
    wordId,
    card,
    firstSeenDate: card.dueDate || (card.schedulerState as { stage: number }).stage > 1 ? '2026-12-01' : null,
    addedAt: `2026-12-01T10:${String(wordId % 60).padStart(2, '0')}:00.000Z`,
    ...patch,
  };
};
const plan = (entries: PlanEntry[], newAllowance = 10) =>
  planSession(entries, simple5, TODAY, newAllowance);

beforeEach(() => {
  nextId = 1;
});

describe('planSession availability', () => {
  it('first day: nothing learning → too_few', () => {
    expect(plan([])).toEqual({ ok: false, reason: 'too_few' });
  });

  it('needs 5 words in learning; known words do not count', () => {
    const four = [1, 2, 3, 4].map(() => entry(phaseA()));
    expect(plan([...four, entry(known), entry(known)])).toEqual({ ok: false, reason: 'too_few' });
    expect(plan([...four, entry(phaseA())]).ok).toBe(true);
  });

  it('5+ learning but nothing to do → nothing_due', () => {
    const waiting = [1, 2, 3, 4, 5].map(() => entry(review('2026-12-14')));
    expect(plan(waiting)).toEqual({ ok: false, reason: 'nothing_due' });
    const unstarted = [1, 2, 3, 4, 5].map(() => entry(phaseA()));
    expect(plan(unstarted, 0)).toEqual({ ok: false, reason: 'nothing_due' });
  });
});

describe('planSession content', () => {
  it('takes due reviews first (oldest due first), at most 10, overdue included', () => {
    const late = entry(review('2026-11-01'));
    const due = Array.from({ length: 11 }, () => entry(review(TODAY)));
    const notYet = entry(review('2026-12-14'));
    const result = plan([...due, notYet, late]);
    if (!result.ok) throw new Error();
    expect(result.plan.reviews).toHaveLength(10);
    expect(result.plan.reviews[0]).toBe(late.wordId);
    expect(result.plan.reviews).not.toContain(notYet.wordId);
    expect(result.plan.reviews).toEqual([late, ...due.slice(0, 9)].map((e) => e.wordId));
  });

  it('then started phase A words, then new ones, 5 together, by time added', () => {
    const fresh = Array.from({ length: 4 }, () => entry(phaseA()));
    const started = [entry(phaseA(3), { addedAt: '2026-12-05T00:00:00.000Z' }), entry(phaseA(2))];
    const result = plan([...fresh, ...started]);
    if (!result.ok) throw new Error();
    expect(result.plan.acquisition).toEqual([
      started[1].wordId,
      started[0].wordId,
      fresh[0].wordId,
      fresh[1].wordId,
      fresh[2].wordId,
    ]);
  });

  it('a started word with a stage back at 1 is not new', () => {
    const relapsed = entry(phaseA(1), { firstSeenDate: '2026-12-10' });
    const fresh = [1, 2, 3, 4].map(() => entry(phaseA()));
    const result = plan([...fresh, relapsed], 0);
    if (!result.ok) throw new Error();
    expect(result.plan.acquisition).toEqual([relapsed.wordId]);
  });

  it('respects what is left of the daily new-word limit', () => {
    const fresh = Array.from({ length: 8 }, () => entry(phaseA()));
    const result = plan(fresh, 2);
    if (!result.ok) throw new Error();
    expect(result.plan.acquisition).toEqual([fresh[0].wordId, fresh[1].wordId]);
  });

  it('fills both parts: 10 reviews + 5 phase A', () => {
    const entries = [
      ...Array.from({ length: 12 }, () => entry(review(TODAY))),
      ...Array.from({ length: 7 }, () => entry(phaseA())),
    ];
    const result = plan(entries);
    if (!result.ok) throw new Error();
    expect(result.plan.reviews).toHaveLength(10);
    expect(result.plan.acquisition).toHaveLength(5);
  });

  it('never includes known words', () => {
    const k = entry({ ...known, dueDate: '2026-01-01' });
    const result = plan([k, ...[1, 2, 3, 4, 5].map(() => entry(phaseA()))]);
    if (!result.ok) throw new Error();
    expect([...result.plan.reviews, ...result.plan.acquisition]).not.toContain(k.wordId);
  });
});

describe('session queue', () => {
  const queue = (reviews: number[], acquisition: number[], seed = 1) =>
    createSessionQueue({ reviews, acquisition }, createRng(seed));

  it('never gives the same word twice in a row while others remain', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const q = queue([], [1, 2, 3], seed);
      let last: number | null = null;
      for (let i = 0; i < 9; i += 1) {
        const id = q.next()!;
        expect(id).not.toBe(last);
        q.record(id, { correct: true, stillAcquiring: true });
        last = id;
      }
    }
  });

  it('repeats the last word when it is the only one left', () => {
    const q = queue([], [7]);
    expect(q.next()).toBe(7);
    q.record(7, { correct: true, stillAcquiring: true });
    expect(q.next()).toBe(7);
  });

  it('a review gets one exercise, right or wrong', () => {
    const q = queue([1, 2], []);
    const a = q.next()!;
    expect(q.record(a, { correct: false, stillAcquiring: false })).toBe('done');
    const b = q.next()!;
    expect(b).not.toBe(a);
    expect(q.record(b, { correct: true, stillAcquiring: false })).toBe('done');
    expect(q.next()).toBeNull();
  });

  it('a phase A word stays until it leaves phase A', () => {
    const q = queue([], [1]);
    expect(q.record(q.next()!, { correct: true, stillAcquiring: true })).toBe('continue');
    expect(q.record(q.next()!, { correct: true, stillAcquiring: false })).toBe('done');
    expect(q.next()).toBeNull();
  });

  it('a word with 2 mistakes is deferred; a single mistake is not', () => {
    const q = queue([], [1, 2]);
    const wrong = (id: number) => q.record(id, { correct: false, stillAcquiring: true });
    expect(q.next()).toBeDefined();
    expect(wrong(q.current()!)).toBe('continue');
    q.next();
    q.record(q.current()!, { correct: true, stillAcquiring: true });
    const first = q.next()!;
    expect(wrong(first)).toBe('deferred');
    expect(q.deferred()).toEqual([first]);
    expect(q.next()).not.toBe(first);
  });

  it('refuses an answer for a word that is not current', () => {
    const q = queue([], [1, 2]);
    const id = q.next()!;
    expect(() => q.record(id === 1 ? 2 : 1, { correct: true, stillAcquiring: true })).toThrow();
  });
});

describe('review order', () => {
  it('a review without a due day comes first, then by due day in code point order', () => {
    const late = entry(review('2026-12-13'));
    const early = entry(review('2026-11-30'));
    const lost = entry({ ...review(TODAY), dueDate: null });
    const result = plan([late, early, lost, entry(phaseA()), entry(phaseA())]);
    expect(result.ok && result.plan.reviews).toEqual([lost.wordId, early.wordId, late.wordId]);
  });

  it('ties on the due day go by addedAt in code point order, then id', () => {
    const b = entry(review(TODAY), { addedAt: '2026-12-01T10:00:00.000Z' });
    const a = entry(review(TODAY), { addedAt: '2026-12-01T09:59:59.999Z' });
    const c = entry(review(TODAY), { addedAt: '2026-12-01T10:00:00.000Z' });
    const result = plan([c, b, a, entry(phaseA()), entry(phaseA())]);
    expect(result.ok && result.plan.reviews).toEqual([a.wordId, b.wordId, c.wordId]);
  });
});

describe('input order', () => {
  it('does not change the plan', () => {
    const entries = Array.from({ length: 30 }, (_, i) => ({
      wordId: i + 1,
      card: simple5.init({ now: new Date(0), today: '2026-12-13' }),
      firstSeenDate: i % 2 ? '2026-12-01' : null,
      addedAt: `2026-12-0${(i % 3) + 1}T00:00:00.000Z`,
    }));
    expect(planSession([...entries].reverse(), simple5, '2026-12-13', 10)).toEqual(
      planSession(entries, simple5, '2026-12-13', 10),
    );
  });
});
