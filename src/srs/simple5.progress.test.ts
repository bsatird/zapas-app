import { simple5 } from './simple5';
import type { Card } from './types';

const card = (stage: number, reviewStep: number, status: Card['status'] = 'learning'): Card => ({
  status,
  dueDate: null,
  schedulerState: { stage, reviewStep, lapses: 0 },
});

describe('simple5.progressOf', () => {
  it.each([
    ['a new word', card(1, 0), 0],
    ['the last stage not yet passed', card(5, 0), 4],
    ['all stages passed, first review ahead', card(5, 1), 5],
    ['the last review ahead', card(5, 5), 9],
  ])('counts %s', (_name, input, done) => {
    expect(simple5.progressOf(input)).toEqual({ done, total: 10 });
  });

  it('is full for a known word, whatever its state says', () => {
    expect(simple5.progressOf(card(1, 0, 'known'))).toEqual({ done: 10, total: 10 });
  });
});
