import { createClaim, OtherTabError } from './appLock.web';

type Callback = (lock: object | null) => unknown;

/** Web Locks with one lock that stays held while its callback's promise is pending. */
function fakeLocks() {
  let taken = false;
  return {
    hold: () => {
      taken = true;
    },
    release: () => {
      taken = false;
    },
    request: jest.fn(async (_name: string, _options: object, callback: Callback) => {
      if (taken) return callback(null);
      taken = true;
      return callback({});
    }),
  };
}

describe('one tab of the web app', () => {
  it('lets the first tab in, and takes the lock only once', async () => {
    const locks = fakeLocks();
    const claim = createClaim(() => locks);
    await expect(claim()).resolves.toBeUndefined();
    await expect(claim()).resolves.toBeUndefined();
    expect(locks.request).toHaveBeenCalledTimes(1);
  });

  it('turns a tab away while another holds the lock, and lets it in afterwards', async () => {
    const locks = fakeLocks();
    locks.hold();
    const claim = createClaim(() => locks);
    await expect(claim()).rejects.toBeInstanceOf(OtherTabError);
    locks.release();
    await expect(claim()).resolves.toBeUndefined();
  });

  it('does not block a browser without Web Locks', async () => {
    await expect(createClaim(() => undefined)()).resolves.toBeUndefined();
  });
});
