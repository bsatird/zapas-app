// «Перевірити звук» of the journal: one recorded word through Web Audio, then the same file through
// a plain <audio>, to hear which of the two ways is silent on this phone (docs/19-pwa-speech.md).
// Safari does not step in here: silence is an answer too.
import { clipFile, clipPlayer } from './clips.web';
import { stop } from './engine.web';
import { log } from './speechLog.web';

export const CHECK_WORD = 'water';
/** Between the two, to tell them apart by ear. */
export const CHECK_PAUSE_MS = 700;
/** How long <audio> may take for a word that lasts less than a second. */
export const ELEMENT_LIMIT_MS = 3000;

export type CheckWay = 'webAudio' | 'element';
/** «ended» says that the player went through the word, not that the ear heard it. */
export type CheckResult = 'playing' | 'ended' | 'failed';

/** Call it inside a tap. */
export async function checkSound(onResult: (way: CheckWay, result: CheckResult) => void): Promise<void> {
  const url = clipFile(CHECK_WORD)!;
  const element = new Audio(url);
  element.load(); // inside the tap: Safari then lets this element play after it
  stop();

  const report = (way: CheckWay, result: CheckResult, detail = '') => {
    log(`check ${way}: ${result}`, detail);
    onResult(way, result);
  };

  await new Promise<void>((done) => {
    report('webAudio', 'playing', clipPlayer.about());
    clipPlayer.play(url, {
      onStart: () => undefined,
      onEnd: () => done(report('webAudio', 'ended', clipPlayer.about())),
      onFail: (reason) => done(report('webAudio', 'failed', reason)),
    });
  });
  await new Promise((resolve) => setTimeout(resolve, CHECK_PAUSE_MS));
  await new Promise<void>((resolve) => {
    const about = () => `t=${element.currentTime.toFixed(3)}`;
    const finish = (result: CheckResult, detail: string) => {
      clearTimeout(limit);
      element.onended = null;
      element.pause();
      report('element', result, detail);
      resolve();
    };
    const limit = setTimeout(() => finish('failed', `no end, ${about()}`), ELEMENT_LIMIT_MS);
    report('element', 'playing');
    element.onended = () => finish('ended', about());
    element.play().catch((error: Error) => finish('failed', error.name));
  });
}
