/** The web app may run in one tab only (./appLock.web.ts); on iOS there is always one. */
export class OtherTabError extends Error {}

export const claimApp = (): Promise<void> => Promise.resolve();
