/* eslint-disable import/no-duplicates -- two files, the phone's and the browser's: the lint resolver takes them for one */
import { copyMarks as phone } from './marks';
import { copyMarks } from './marks.web';
import { browser } from './testing/browser';

const AT = new Date('2026-12-20T10:00:00.000Z');

it('remembers in the browser when a copy was made and the reminder closed', () => {
  browser();
  copyMarks.forgotten();
  expect(copyMarks.read()).toEqual({ copiedAt: null, dismissedAt: null });
  copyMarks.dismissed(AT);
  copyMarks.copied(AT);
  expect(copyMarks.read()).toEqual({ copiedAt: AT.toISOString(), dismissedAt: AT.toISOString() });
});

it('an imported file is a copy of the data; wiped data has none', () => {
  browser();
  copyMarks.forgotten();
  copyMarks.dismissed(AT);
  copyMarks.dataReplaced('imported', AT);
  expect(copyMarks.read()).toEqual({ copiedAt: AT.toISOString(), dismissedAt: null });
  copyMarks.dataReplaced('wiped', AT);
  expect(copyMarks.read()).toEqual({ copiedAt: null, dismissedAt: null });
});

it('keeps them for this visit when the storage of the browser is off', () => {
  browser({ storage: 'throws' });
  copyMarks.forgotten();
  copyMarks.dismissed(AT);
  expect(copyMarks.read().dismissedAt).toBe(AT.toISOString());
});

it('the phone keeps no marks: it has no reminder to make a copy', () => {
  phone.copied(AT);
  phone.dismissed(AT);
  phone.dataReplaced('imported', AT);
  expect(phone.read()).toEqual({ copiedAt: null, dismissedAt: null });
});
