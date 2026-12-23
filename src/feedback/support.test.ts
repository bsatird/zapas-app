import * as native from './support';

const browser = (navigator: object) => Object.defineProperty(globalThis, 'navigator', { value: navigator, configurable: true });

const web = () => {
  let support!: typeof native;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- read anew for each navigator
    support = require('./support.web');
  });
  return support;
};

describe('what the device can do', () => {
  it('has vibration and downloadable voices on iOS', () => {
    expect(native.canVibrate).toBe(true);
    expect(native.hasVoiceDownloads).toBe(true);
  });

  it('has reminders and the silent mode on iOS, and no recorded words', () => {
    expect(native.hasReminders).toBe(true);
    expect(native.hasSilentMode).toBe(true);
    expect(native.hasRecordedWords).toBe(false);
  });

  it('has no reminders in a browser', () => {
    browser({});
    expect(web().hasReminders).toBe(false);
  });

  it('offers «У беззвучному режимі» only where a page can choose and there is such a mode', () => {
    browser({ audioSession: {}, maxTouchPoints: 5 }); // Safari on an iPhone
    expect(web().hasSilentMode).toBe(true);
    browser({ audioSession: {}, maxTouchPoints: 0 }); // Safari on a Mac
    expect(web().hasSilentMode).toBe(false);
    browser({ maxTouchPoints: 5 }); // Chrome on Android
    expect(web().hasSilentMode).toBe(false);
  });

  it('has no vibration in Safari on an iPhone, but has it where navigator.vibrate exists', () => {
    browser({});
    expect(web().canVibrate).toBe(false);
    browser({ vibrate: () => true });
    expect(web().canVibrate).toBe(true);
  });

  it('offers no downloadable voices in a browser', () => {
    expect(web().hasVoiceDownloads).toBe(false);
  });

  it('does not take every browser for one with a screen reader', async () => {
    // react-native-web always answers "true", which silenced automatic reading (docs/18-pwa.md).
    await expect(web().isScreenReaderOn()).resolves.toBe(false);
  });
});
