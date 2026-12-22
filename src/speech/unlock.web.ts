// The web version of ./unlock.ts. Safari on iOS drops speech that is not started by a tap, until one
// text has been: the automatic reading of an exercise comes after a database read, and was dropped.
// A silent text inside the first tap lifts that for as long as the page lives. The same tap starts
// Web Audio for the recorded words, and every later one wakes it up if iOS has put it to sleep, or
// starts a new one; a return to the page is the other moment when it may need help.
import { restoreClipChoice } from './clipChoice.web';
import { clipPlayer } from './clips.web';
import { isRemoved, log, loggedSpeak, restoreLog } from './speechLog.web';

export function unlockSpeechOnFirstTouch(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  restoreLog();
  restoreClipChoice();
  if (window.AudioContext) {
    window.addEventListener('click', () => clipPlayer.unlock(), { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') clipPlayer.returned();
    });
  }
  window.addEventListener(
    'click',
    () => {
      if (isRemoved('unlock')) return log('silent text left out');
      const silent = new SpeechSynthesisUtterance(' ');
      silent.volume = 0;
      loggedSpeak(silent);
    },
    // Before the press handler of the app, which may cut this text off and read its own.
    { capture: true, once: true },
  );
}
