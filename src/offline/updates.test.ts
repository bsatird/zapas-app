// When the page says that a new version is ready, and when it reloads.
import { Container, Worker } from './testing/registration';
import { CHECK_EVERY_MS, createUpdates, GIVE_UP_MS } from './updates';

function setup({ running = true } = {}) {
  const container = new Container();
  if (running) container.controller = container.registration.active = new Worker();
  const reload = jest.fn();
  const updates = createUpdates({ container: container as never, reload });
  const state = () => updates.store.getState();
  return { container, registration: container.registration, reload, updates, state };
}

beforeEach(() => jest.useFakeTimers({ now: 0 }));
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('registers the worker past the browser cache, so that an old one cannot stay', async () => {
  const { container, updates } = setup();
  await updates.start();
  expect(container.register).toHaveBeenCalledWith('/sw.js', { updateViaCache: 'none' });
});

it('says nothing on the first visit, when the worker is only being set up', async () => {
  const { container, registration, updates, state, reload } = setup({ running: false });
  await updates.start();
  const worker = registration.install();
  registration.waiting = null;
  container.controller = registration.active = worker;
  worker.emit('statechange');
  container.emit('controllerchange');
  expect(state().available).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});

it('offers a version found while the app is open, and does not reload by itself', async () => {
  const { registration, updates, state, reload } = setup();
  await updates.start();
  const worker = registration.install();
  jest.advanceTimersByTime(24 * 60 * 60 * 1000);
  expect(state().available).toBe(true);
  expect(worker.messages).toEqual([]);
  expect(reload).not.toHaveBeenCalled();
});

it('offers a version that was already waiting, or still downloading, at the start', async () => {
  const early = setup();
  early.registration.waiting = new Worker();
  await early.updates.start();
  expect(early.state().available).toBe(true);

  const late = setup();
  const worker = (late.registration.installing = new Worker());
  await late.updates.start();
  expect(late.state().available).toBe(false);
  late.registration.waiting = worker;
  worker.emit('statechange');
  expect(late.state().available).toBe(true);
});

it('on «Оновити» switches to the new version and reloads once', async () => {
  const { container, registration, updates, state, reload } = setup();
  await updates.start();
  const worker = registration.install();
  updates.apply();
  updates.apply();
  expect(worker.messages).toEqual([{ type: 'activate' }]);
  expect(state().updating).toBe(true);
  expect(reload).not.toHaveBeenCalled();
  container.emit('controllerchange');
  jest.advanceTimersByTime(GIVE_UP_MS);
  expect(reload).toHaveBeenCalledTimes(1);
});

it('takes the newest when two versions came one after another', async () => {
  const { registration, updates } = setup();
  await updates.start();
  const older = registration.install();
  const newer = registration.install();
  updates.apply();
  expect([older.messages, newer.messages]).toEqual([[], [{ type: 'activate' }]]);
});

it('reloads anyway when the browser does not answer', async () => {
  const { registration, updates, reload } = setup();
  await updates.start();
  registration.install();
  updates.apply();
  jest.advanceTimersByTime(GIVE_UP_MS);
  expect(reload).toHaveBeenCalledTimes(1);
});

it('offers a reload when another page has switched the version, and does not cut in', async () => {
  const { container, updates, state, reload } = setup();
  await updates.start();
  container.emit('controllerchange');
  expect(state().available).toBe(true);
  expect(reload).not.toHaveBeenCalled();
  updates.apply();
  expect(reload).toHaveBeenCalledTimes(1);
});

it('once closed stays closed until a newer version', async () => {
  const { registration, updates, state } = setup();
  await updates.start();
  registration.install();
  updates.dismiss();
  expect(state().available).toBe(false);
  registration.install();
  expect(state().available).toBe(true);
});

it('looks for a new version at every launch: registering a known worker does not', async () => {
  const known = setup();
  await known.updates.start();
  expect(known.registration.update).toHaveBeenCalledTimes(1);
  const first = setup({ running: false });
  await first.updates.start();
  expect(first.registration.update).not.toHaveBeenCalled();
});

it('looks for a new version on return, not more often than allowed', async () => {
  const { registration, updates } = setup();
  await updates.start();
  registration.update.mockClear();
  await updates.check();
  expect(registration.update).not.toHaveBeenCalled();
  jest.setSystemTime(CHECK_EVERY_MS);
  await updates.check();
  await updates.check();
  expect(registration.update).toHaveBeenCalledTimes(1);
});

it('survives a failed look and a failed start, and tries again', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const { container, registration, updates, state } = setup();
  container.register.mockRejectedValueOnce(new Error('offline'));
  await updates.start();
  await updates.check();
  expect(container.register).toHaveBeenCalledTimes(2);
  registration.update.mockRejectedValueOnce(new Error('offline'));
  jest.setSystemTime(CHECK_EVERY_MS);
  await updates.check();
  registration.install();
  expect(state().available).toBe(true);
});
