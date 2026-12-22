// «Перевірити звук» of the journal: one recorded word through Web Audio, then the same file through
// a plain <audio>, to hear which of the two ways is silent on this phone, and to compare how soon each
// begins (docs/19-pwa-speech.md). Safari does not step in here: silence is an answer too.
import { clipFile, clipPlayer } from './clips.web';
import { stop } from './engine.web';
import { log } from './speechLog.web';

export const CHECK_WORD = 'water';
/** Between the two, to tell them apart by ear. */
export const CHECK_PAUSE_MS = 700;
/** How long either way may take for a word that lasts less than a second. */
export const WAY_LIMIT_MS = 3000;

export type CheckWay = 'webAudio' | 'element';
/** «ended» says that the player went through the word, not that the ear heard it. */
export type CheckResult = 'playing' | 'ended' | 'failed';

/** Call it inside a tap. Ends at once if the page is hidden. */
export async function checkSound(onResult: (way: CheckWay, result: CheckResult) => void): Promise<void> {
  const url = clipFile(CHECK_WORD)!;
  const element = new Audio(url);
  element.load(); // inside the tap: Safari then lets this element play after it
  stop();

  let timer: ReturnType<typeof setTimeout> | undefined;
  let gone = false;
  let leave = () => {};
  const left = new Promise<void>((resolve) => (leave = resolve));
  const onChange = () => {
    if (document.visibilityState !== 'hidden') return;
    gone = true;
    clearTimeout(timer);
    element.pause();
    leave();
  };
  document.addEventListener('visibilitychange', onChange);

  const report = (way: CheckWay, result: CheckResult, detail = '') => {
    if (gone) return;
    log(`check ${way}: ${result}`, detail);
    onResult(way, result);
  };
  const startOf = (way: CheckWay) => {
    const asked = Date.now();
    return () => {
      if (!gone) log(`check ${way}: started`, `after ${Date.now() - asked} ms`);
    };
  };

  const throughWebAudio = () =>
    new Promise<void>((resolve) => {
      report('webAudio', 'playing', clipPlayer.about());
      const finish = (result: CheckResult, detail: string) => {
        clearTimeout(timer);
        report('webAudio', result, detail);
        resolve();
      };
      timer = setTimeout(() => finish('failed', 'cut off'), WAY_LIMIT_MS);
      clipPlayer.play(url, {
        onStart: startOf('webAudio'),
        onEnd: () => finish('ended', clipPlayer.about()),
        onFail: (reason) => finish('failed', reason),
      });
    });
  const pause = () => new Promise<void>((resolve) => (timer = setTimeout(resolve, CHECK_PAUSE_MS)));
  const throughElement = () =>
    new Promise<void>((resolve) => {
      if (gone) return resolve();
      const about = () => `t=${element.currentTime.toFixed(3)}`;
      const finish = (result: CheckResult, detail: string) => {
        clearTimeout(timer);
        element.onended = null;
        element.pause();
        report('element', result, detail);
        resolve();
      };
      timer = setTimeout(() => finish('failed', `no end, ${about()}`), WAY_LIMIT_MS);
      report('element', 'playing');
      element.onplaying = startOf('element');
      element.onended = () => finish('ended', about());
      element.play().catch((error: Error) => finish('failed', error.name));
    });

  await Promise.race([left, throughWebAudio().then(pause).then(throughElement)]);
  document.removeEventListener('visibilitychange', onChange);
}
