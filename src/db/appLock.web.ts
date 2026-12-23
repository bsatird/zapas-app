// The web version of ./appLock.ts. The database files are locked by the tab that opened them, so a
// second tab could only fail with "cannot open". It asks first, and says why (docs/18-pwa.md).
export class OtherTabError extends Error {}

const LOCK = 'zapas';

type Locks = {
  request(name: string, options: { ifAvailable: boolean }, callback: (lock: unknown) => unknown): Promise<unknown>;
};

export function createClaim(locks: () => Locks | undefined): () => Promise<void> {
  let held: Promise<void> | undefined;
  return () => {
    held ??= new Promise<void>((resolve, reject) => {
      const manager = locks();
      if (!manager) return resolve();
      manager
        .request(LOCK, { ifAvailable: true }, (lock) => {
          if (!lock) return reject(new OtherTabError());
          resolve();
          return new Promise(() => {}); // held until the tab is closed
        })
        // Where locks fail, opening the database says what is wrong.
        .catch(() => resolve());
    }).catch((error: unknown) => {
      held = undefined; // the other tab may be closed by the next try
      throw error;
    });
    return held;
  };
}

export const claimApp = createClaim(() => (typeof navigator === 'undefined' ? undefined : navigator.locks));
