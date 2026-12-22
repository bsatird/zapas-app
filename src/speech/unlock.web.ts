// The web version of ./unlock.ts. Safari on iOS drops speech that is not started by a tap, until one
// text has been: the automatic reading of an exercise comes after a database read, and was dropped.
// A silent text inside the first tap lifts that for as long as the page lives. The same tap starts
// Web Audio for the recorded words. When the page is hidden (another app, the lock screen), and only then,
// everything is silenced and closed; the next tap starts afresh.
import { restoreClipChoice } from './clipChoice.web';
import { clipPlayer } from './clips.web';
import { safariWentQuiet } from './safariVoice.web';
import { stopSpeaking } from './speak';
import { isRemoved, log, loggedSpeak, restoreLog } from './speechLog.web';

export function unlockSpeechOnFirstTouch(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  restoreLog();
  restoreClipChoice();
  if (window.AudioContext) {
    window.addEventListener('click', () => clipPlayer.unlock(), { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'hidden') return;
      stopSpeaking();
      clipPlayer.close('page hidden');
    });
  }
  window.addEventListener(
    'click',
    () => {
      if (isRemoved('unlock')) return log('silent text left out');
      const silent = new SpeechSynthesisUtterance(' ');
      silent.volume = 0;
      silent.onend = safariWentQuiet;
      loggedSpeak(silent);
    },
    // Before the press handler of the app, which may cut this text off and read its own.
    { capture: true, once: true },
  );
}
