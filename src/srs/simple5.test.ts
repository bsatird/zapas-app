import { createRng } from './random';
import { REVIEW_INTERVALS, simple5, type Simple5State } from './simple5';
import type { Card, ExerciseType, Moment } from './types';

const TODAY = '2026-12-13';
const at = (today = TODAY): Moment => ({ now: new Date(`${today}T12:00:00Z`), today });

const card = (state: Partial<Simple5State>, patch: Partial<Card> = {}): Card => ({
  status: 'learning',
  dueDate: null,
  schedulerState: { stage: 1, reviewStep: 0, lapses: 0, ...state },
  ...patch,
});
const stateOf = (c: Card) => c.schedulerState as Simple5State;
const answer = (c: Card, correct: boolean, today = TODAY) =>
  simple5.onAnswer(c, { correct, exerciseType: 'chooseTranslation' }, at(today));

describe('simple5 init', () => {
  it('starts at stage 1 in phase A without a due date', () => {
    expect(simple5.init(at())).toEqual(card({}));
    expect(simple5.name).toBe('simple5');
  });
});

describe('simple5 phase A', () => {
  it('moves stages 1 → 5 on correct answers, each a step forward', () => {
    let c = simple5.init(at());
    for (const stage of [2, 3, 4, 5]) {
      const out = answer(c, true);
      expect(out.progressed).toBe(true);
      expect(stateOf(out.card).stage).toBe(stage);
      expect(out.card.dueDate).toBeNull();
      c = out.card;
    }
  });

  it.each([1, 2, 3, 4, 5])('a mistake at stage %i goes one stage back, not below 1', (stage) => {
    const out = answer(card({ stage }), false);
    expect(out.progressed).toBe(false);
    expect(out.card).toEqual(card({ stage: Math.max(1, stage - 1) }));
  });

  it('a correct stage 5 enters phase B: step 1, due tomorrow', () => {
    const out = answer(card({ stage: 5 }), true);
    expect(out.progressed).toBe(true);
    expect(out.card).toEqual(card({ stage: 5, reviewStep: 1 }, { dueDate: '2026-12-14' }));
  });
});

describe('simple5 phase B', () => {
  it('uses all five intervals 1/3/7/14/30 and ends in known', () => {
    expect(REVIEW_INTERVALS).toEqual([1, 3, 7, 14, 30]);
    let out = answer(card({ stage: 5 }), true, '2026-01-01');
    expect(out.card.dueDate).toBe('2026-01-02');
    const expected = [
      ['2026-01-02', '2026-01-05', 2],
      ['2026-01-05', '2026-01-12', 3],
      ['2026-01-12', '2026-01-26', 4],
      ['2026-01-26', '2026-02-25', 5],
    ] as const;
    for (const [day, due, step] of expected) {
      out = answer(out.card, true, day);
      expect(out.progressed).toBe(true);
      expect(out.card.dueDate).toBe(due);
      expect(stateOf(out.card).reviewStep).toBe(step);
      expect(out.card.status).toBe('learning');
    }
    out = answer(out.card, true, '2026-02-25');
    expect(out.progressed).toBe(true);
    expect(out.card.status).toBe('known');
    expect(out.card.dueDate).toBeNull();
  });

  it.each([1, 2, 3, 4, 5])('a mistake at step %i goes one step back, due tomorrow, lapse', (step) => {
    const out = answer(card({ stage: 5, reviewStep: step, lapses: 2 }, { dueDate: TODAY }), false);
    expect(out.progressed).toBe(false);
    expect(out.card).toEqual(
      card({ stage: 5, reviewStep: Math.max(1, step - 1), lapses: 3 }, { dueDate: '2026-12-14' }),
    );
  });

  it('a late review is scheduled from the answer day, not the old due date', () => {
    const out = answer(card({ stage: 5, reviewStep: 1 }, { dueDate: '2026-12-01' }), true);
    expect(out.card.dueDate).toBe('2026-12-16');
  });

  it('refuses to schedule a known word', () => {
    const known = card({ stage: 5, reviewStep: 5 }, { status: 'known' });
    expect(() => answer(known, true)).toThrow();
    expect(() => simple5.nextExercise(known, createRng(1), { audio: true })).toThrow();
  });

  it('refuses a malformed state', () => {
    expect(() => answer({ status: 'learning', dueDate: null, schedulerState: { stage: 9 } }, true)).toThrow();
    expect(() => answer({ status: 'learning', dueDate: null, schedulerState: null }, true)).toThrow();
  });
});

describe('simple5 isDue and queue', () => {
  const review = (dueDate: string) => card({ stage: 5, reviewStep: 2 }, { dueDate });

  it('is due on and after the due day only', () => {
    expect(simple5.isDue(review('2026-12-13'), '2026-12-12')).toBe(false);
    expect(simple5.isDue(review('2026-12-13'), '2026-12-13')).toBe(true);
    expect(simple5.isDue(review('2026-12-13'), '2027-01-01')).toBe(true);
  });

  it('puts phase A in acquisition, due reviews in review, the rest nowhere', () => {
    expect(simple5.queue(card({ stage: 3 }), TODAY)).toBe('acquisition');
    expect(simple5.isDue(card({ stage: 3 }), TODAY)).toBe(false);
    expect(simple5.queue(review(TODAY), TODAY)).toBe('review');
    expect(simple5.queue(review('2026-12-14'), TODAY)).toBe('none');
    const known = card({ stage: 5, reviewStep: 5 }, { status: 'known' });
    expect(simple5.queue(known, TODAY)).toBe('none');
    expect(simple5.isDue(known, TODAY)).toBe(false);
  });

  it('a phase B word without a due day is already due, not lost', () => {
    const lost = card({ stage: 5, reviewStep: 3 }, { dueDate: null });
    expect(simple5.isDue(lost, TODAY)).toBe(true);
    expect(simple5.queue(lost, TODAY)).toBe('review');
  });
});

describe('simple5 nextExercise', () => {
  const BY_STAGE: ExerciseType[] = ['chooseTranslation', 'chooseWord', 'listen', 'assemble', 'spell'];

  it.each([1, 2, 3, 4, 5])('stage %i has a fixed exercise', (stage) => {
    expect(simple5.nextExercise(card({ stage }), createRng(1), { audio: true })).toBe(
      BY_STAGE[stage - 1],
    );
  });

  it('replaces listening with type 1 when there is no audio', () => {
    expect(simple5.nextExercise(card({ stage: 3 }), createRng(1), { audio: false })).toBe(
      'chooseTranslation',
    );
  });

  it('reviews draw from types 2–5 (2, 4, 5 without audio), deterministically', () => {
    const review = card({ stage: 5, reviewStep: 1 }, { dueDate: TODAY });
    const draw = (seed: number, audio: boolean) => {
      const rng = createRng(seed);
      return Array.from({ length: 200 }, () => simple5.nextExercise(review, rng, { audio }));
    };
    expect(new Set(draw(7, true))).toEqual(new Set(['chooseWord', 'listen', 'assemble', 'spell']));
    expect(new Set(draw(7, false))).toEqual(new Set(['chooseWord', 'assemble', 'spell']));
    expect(draw(7, true)).toEqual(draw(7, true));
  });
});

describe('simple5 remaining', () => {
  const card = (stage: number, reviewStep: number): Card => ({
    status: 'learning',
    dueDate: reviewStep ? '2026-12-13' : null,
    schedulerState: { stage, reviewStep, lapses: 0 },
  });

  it('is the stages left in phase A', () => {
    expect([1, 2, 3, 4, 5].map((s) => simple5.remaining(card(s, 0)))).toEqual([5, 4, 3, 2, 1]);
  });

  it('is one exercise for a review', () => {
    expect([1, 5].map((step) => simple5.remaining(card(5, step)))).toEqual([1, 1]);
  });
});

describe('isValid', () => {
  const card = (schedulerState: unknown, status: 'learning' | 'known' = 'learning') => ({
    status,
    dueDate: null,
    schedulerState,
  });

  it('accepts its own states, learning and known', () => {
    expect(simple5.isValid(card({ stage: 1, reviewStep: 0, lapses: 0 }))).toBe(true);
    expect(simple5.isValid(card({ stage: 5, reviewStep: 5, lapses: 2 }, 'known'))).toBe(true);
  });

  it('refuses a state it could not work with', () => {
    for (const state of [null, 'x', {}, { stage: 6, reviewStep: 0, lapses: 0 }, { stage: 1, reviewStep: 0, lapses: -1 }]) {
      expect(simple5.isValid(card(state))).toBe(false);
    }
  });
});
