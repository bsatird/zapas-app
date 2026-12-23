// Asks to keep the data for good. On the phone there is nothing to ask; a browser may otherwise
// delete it (./persist.web.ts, docs/18-pwa.md).
export const keepStorage = (): Promise<boolean> => Promise.resolve(true);
