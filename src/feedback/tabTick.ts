// The light tap felt when the pill of the bottom bar passes from one tab to the next. The setting
// «Вібрація» is read at the start of every drag: it may have just been changed in the profile.
export type TabTick = {
  /** The finger has taken the pill. */
  grab(): void;
  /** The pill has passed a border between two tabs. */
  cross(): void;
};

export function createTabTick(readSetting: () => Promise<boolean>, vibrate: () => void): TabTick {
  let allowed = Promise.resolve(false);
  return {
    grab() {
      allowed = readSetting().catch((error: unknown) => {
        console.warn(error);
        return false;
      });
    },
    cross() {
      allowed.then((on) => {
        if (on) vibrate();
      });
    },
  };
}
