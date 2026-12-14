import { createReducedMotion, modeFor } from './reducedMotionState';

function fakeSystem(initial: boolean) {
  let listener: (on: boolean) => void = () => undefined;
  let answer: (on: boolean) => void = () => undefined;
  return {
    source: {
      isReduceMotionEnabled: () => new Promise<boolean>((resolve) => (answer = resolve)),
      addEventListener: (_: 'reduceMotionChanged', l: (on: boolean) => void) => (listener = l),
    },
    answer: () => answer(initial),
    change: (on: boolean) => listener(on),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('Reduce Motion, followed while the app runs', () => {
  it('is unknown until the system answers, then takes its answer', async () => {
    const system = fakeSystem(true);
    const store = createReducedMotion(system.source);
    expect(store.getState().reduced).toBeNull();
    system.answer();
    await flush();
    expect(store.getState().reduced).toBe(true);
  });

  it('follows a change made in Settings', async () => {
    const system = fakeSystem(false);
    const store = createReducedMotion(system.source);
    system.answer();
    await flush();
    system.change(true);
    expect(store.getState().reduced).toBe(true);
    system.change(false);
    expect(store.getState().reduced).toBe(false);
  });

  it('a change that comes before the first answer is not overwritten by it', async () => {
    const system = fakeSystem(false);
    const store = createReducedMotion(system.source);
    system.change(true);
    system.answer();
    await flush();
    expect(store.getState().reduced).toBe(true);
  });

  it('turns the setting into the mode of the next animation', () => {
    expect(modeFor(null)).toBe('system');
    expect(modeFor(true)).toBe('always');
    expect(modeFor(false)).toBe('never');
  });
});
