/* eslint-disable import/no-duplicates -- two files, the phone's and the browser's: the lint resolver takes them for one */
import { keepStorage as phone } from './persist';
import { keepStorage } from './persist.web';

const withStorage = (storage: unknown) =>
  Object.defineProperty(globalThis, 'navigator', { value: { storage }, configurable: true });

it.each([
  ['granted', { persist: async () => true }, true],
  ['refused', { persist: async () => false }, false],
  ['granted before', { persisted: async () => true, persist: async () => Promise.reject(new Error('no')) }, true],
  ['failing', { persist: async () => Promise.reject(new Error('no')) }, false],
  ['unknown to the browser', {}, false],
  ['absent', undefined, false],
])('asks the browser to keep the data: %s', async (_, storage, expected) => {
  withStorage(storage);
  await expect(keepStorage()).resolves.toBe(expected);
});

it('has nothing to ask on the phone', async () => {
  await expect(phone()).resolves.toBe(true);
});
