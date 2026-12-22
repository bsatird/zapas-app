// The web version of ./unlock.ts. Safari on iOS drops speech that is not started by a tap, until one
// text has been: the automatic reading of an exercise comes after a database read, and was dropped.
// A silent text inside the first tap lifts that for as long as the page lives.
import { isRemoved, log, loggedSpeak, restoreLog } from './speechLog.web';

export function unlockSpeechOnFirstTouch(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  restoreLog();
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
