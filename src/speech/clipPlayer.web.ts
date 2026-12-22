// Plays recorded words through Web Audio (docs/19-pwa-speech.md). One word at a time: a new one
// fades the old one out and begins when it is silent. Answer sounds ring apart from the words.
//
// The state of the context proves nothing in Safari on iOS: after the page has been away it may say
// «running», and resume() may succeed, while the clock stands still and nothing sounds; or resume()
// never answers (WebKit bugs 263627, 276016, 281566); or the clock goes on and nothing sounds, which a
// page cannot notice (276687). So no context outlives a stay in the background: the page closes it when
// hidden, and the first tap after the return makes a new one. And a sound counts only once currentTime
// moves.
//
// The voice of Safari takes the sound away too: iOS interrupts the context 0.75 s after it begins to read.
// So an interruption stops nothing by itself. While Safari reads, the context is neither made nor woken:
// that is done before the next file, by the tap, or without one by the file itself.

import { SETTLE_MS } from './safariVoice.web';
import { stretch } from './stretch';

/** Cut off at once, a sound clicks; faded over this time it does not. */
export const FADE_S = 0.015;
/** How long a word may take to load before it is given up. */
export const LOAD_LIMIT_MS = 1000;
/** How long the clock of the context may stand still under a word before the word is given up. */
export const START_LIMIT_MS = 400;
/** The same for a context whose clock has never moved: the first sound takes a while to get going. */
export const COLD_START_LIMIT_MS = 1000;
/** The same for an answer sound: later than this it would no longer belong to the answer. */
export const RING_LIMIT_MS = 150;
/** How much later than expected a word may end. */
export const END_LIMIT_MS = 500;
/** A context whose clock has stood still this long is replaced at the next tap. */
export const STILL_MS = 1500;

const LOOK_MS = 20; // between two looks at the clock while a word begins
const KEPT = 40; // files, decoded anew for every context: about 0.1 MB each
const HEARD = 0.005; // of the peak: quieter samples at the start are the silence the decoder adds

type Clip = { buffer: AudioBuffer; from: number }; // from: where the sound begins, in seconds

export type ClipEvents = {
  onStart(): void; // the clock of the context has moved past the beginning of the word
  onEnd(): void; // played to the end; not called for a word that was cut off
  onFail(reason: string): void; // the word was not heard, or not to the end, and will not be
};

export type ClipPlayer = ReturnType<typeof createClipPlayer>;

type Deps = {
  createContext: () => AudioContext;
  fetchBytes: (url: string) => Promise<ArrayBuffer>;
  /** How long to leave Web Audio alone, in ms. Infinity: another voice is reading. */
  heldFor?: () => number;
  log?: (what: string, detail: string) => void;
};

type Sound = { source: AudioBufferSourceNode; volume: GainNode; context: AudioContext; at: number };

/** An MP3 decoder leaves some silence at the start (46 ms here), and each browser its own. */
function soundStart(buffer: AudioBuffer): number {
  const samples = buffer.getChannelData(0);
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const first = samples.findIndex((sample) => Math.abs(sample) > peak * HEARD);
  return Math.max(0, first) / buffer.sampleRate;
}

/** Silences a sound for good: in a context that stands still it would sound once the clock moves. */
function drop({ source, volume }: Sound): void {
  source.onended = null;
  source.stop();
  volume.disconnect();
}

export function createClipPlayer({ createContext, fetchBytes, heldFor = () => 0, log = () => undefined }: Deps) {
  let context: AudioContext | undefined;
  let clock = { time: 0, since: 0 }; // what the context showed, and since when (Date.now())
  const files = new Map<string, Promise<ArrayBuffer>>(); // the one used longest ago comes first
  let clips = new Map<string, Promise<Clip>>(); // decoded by this context, as the next one
  let decoded = new Map<string, Clip>();
  let turn = 0; // of the word asked for last: an older one's events are ignored
  let timer: ReturnType<typeof setTimeout> | undefined; // of that word
  let later: ReturnType<typeof setTimeout> | undefined; // a tap that came while Web Audio was held
  let playing: (Sound & { heard: boolean; fail: (reason: string) => void }) | undefined;
  let silentAt = 0; // when the word cut off last has faded out

  const about = () => (context ? `${context.state} t=${context.currentTime.toFixed(3)}` : 'no context');

  /** Inside a tap only. What was loaded before is decoded again, so that the next word is ready. */
  function open(): AudioContext {
    const created = createContext();
    context = created;
    clock = { time: created.currentTime, since: Date.now() };
    silentAt = 0; // by the clock of this context
    clips = new Map();
    decoded = new Map();
    created.addEventListener('statechange', () => {
      if (created !== context) return;
      log('context', about());
      if ((created.state as string) === 'interrupted' && playing?.heard) playing.fail('interrupted');
    });
    log('context created', about());
    const urls = [...files.keys()];
    const asked = Date.now();
    if (urls.length > 0) {
      Promise.allSettled(urls.map(decode)).then(() => {
        if (created === context) log('files decoded anew', `${urls.length}, after ${Date.now() - asked} ms`);
      });
    }
    return created;
  }

  /** Silences everything at once and for good. Nothing of it is reported: whoever closes the context
   * has stopped the word first. */
  function close(why: string): void {
    turn += 1;
    clearTimeout(timer);
    clearTimeout(later);
    if (playing) drop(playing);
    playing = undefined;
    discard(why);
  }

  /** Only the context: a word that waits or loads goes on in the next one. */
  function discard(why: string): void {
    if (!context) return;
    log('context closed', `(${why}) ${about()}`);
    const old = context;
    context = undefined;
    old.close().catch(console.warn);
  }

  /** For how long the clock is known to have shown the same time. Each call is a look at it: a word
   * that did not sound counts as one too, so the very next tap may replace the context. */
  function stillFor(on: AudioContext): number {
    const time = on.currentTime;
    if (time !== clock.time) clock = { time, since: Date.now() };
    return Date.now() - clock.since;
  }

  /** Never waited for: it may not answer at all. */
  function resume(on: AudioContext): void {
    const asked = Date.now();
    const answer = (result: string) => {
      clearTimeout(silence);
      if (on === context) log(`resume() ${result}`, `after ${Date.now() - asked} ms, ${about()}`);
    };
    const silence = setTimeout(() => {
      if (on === context) log('resume() has not answered', about());
    }, STILL_MS);
    on.resume().then(
      () => answer('done'),
      (error: Error) => answer(`refused: ${error.name}`),
    );
  }

  function file(url: string): Promise<ArrayBuffer> {
    const known = files.get(url);
    const bytes = known ?? fetchBytes(url);
    files.delete(url);
    files.set(url, bytes);
    // A failure is not kept: the file is asked for again the next time.
    if (!known) bytes.catch(() => files.delete(url));
    if (files.size > KEPT) {
      const oldest = files.keys().next().value!;
      for (const kept of [files, clips, decoded]) kept.delete(oldest);
    }
    return bytes;
  }

  function decode(url: string): Promise<Clip> {
    const on = context!;
    const [mine, ready] = [clips, decoded];
    const bytes = file(url);
    const known = mine.get(url);
    if (known) return known;
    const clip = bytes
      .then((data) => on.decodeAudioData(data.slice(0))) // the decoder takes its bytes away for good
      .then((buffer) => {
        const loaded = { buffer, from: soundStart(buffer) };
        if (mine.has(url)) ready.set(url, loaded);
        return loaded;
      });
    mine.set(url, clip);
    clip.catch(() => {
      mine.delete(url);
      if (on === context) files.delete(url);
    });
    return clip;
  }

  /** Before the first tap, and after a return until a tap, a file is only fetched. */
  const load = (url: string): Promise<unknown> => (context ? decode(url) : file(url));

  function stop(): void {
    turn += 1;
    clearTimeout(timer);
    if (!playing) return;
    const sound = playing;
    playing = undefined;
    if (!sound.heard || sound.context !== context) return drop(sound);
    const now = sound.context.currentTime;
    silentAt = now + FADE_S;
    sound.volume.gain.setValueAtTime(1, now);
    sound.volume.gain.linearRampToValueAtTime(0, silentAt);
    sound.source.stop(silentAt);
  }

  /** Inside a tap, or in a timer it has set: Safari lets that one begin a sound too. */
  function wake(): void {
    if (context) {
      const stopped = context.state !== 'running' && context.currentTime > 0 && !playing;
      const still = stillFor(context);
      if (stopped || still >= STILL_MS) {
        playing?.fail('the context stands still');
        discard(`${context.state}, still for ${still} ms`);
      }
    }
    const fresh = !context;
    const on = context ?? open();
    if (on.state === 'running') return;
    resume(on);
    if (!fresh) return;
    const source = on.createBufferSource();
    source.buffer = on.createBuffer(1, 1, on.sampleRate || 48000);
    source.connect(on.destination);
    source.start();
  }

  function start(on: AudioContext, { buffer, from }: Clip, at: number): Sound {
    stillFor(on);
    const source = on.createBufferSource();
    const volume = on.createGain();
    source.buffer = buffer;
    source.connect(volume);
    volume.connect(on.destination);
    source.start(at, from);
    return { source, volume, context: on, at };
  }

  /** The same sound slower or faster, at the same pitch. The silence of the decoder is left out. */
  function atRate(on: AudioContext, clip: Clip, rate: number): Clip {
    if (rate === 1) return clip;
    const { sampleRate } = clip.buffer;
    const samples = stretch(clip.buffer.getChannelData(0).subarray(Math.floor(clip.from * sampleRate)), sampleRate, rate);
    const buffer = on.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(samples, 0);
    return { buffer, from: 0 };
  }

  /** The word asked for by turn `mine`, now that Web Audio may be used. */
  function begin(url: string, mine: number, rate: number, { onStart, onEnd, onFail }: ClipEvents): void {
    const on = context;
    if (!on) return onFail('no context until a tap');
    if ((on.state as string) === 'interrupted') resume(on);
    const fail = (reason: string) => {
      if (mine !== turn) return;
      turn += 1;
      clearTimeout(timer);
      if (playing) drop(playing);
      playing = undefined;
      onFail(`${reason}, ${about()}`);
    };
    timer = setTimeout(() => fail('not loaded'), LOAD_LIMIT_MS);
    decode(url).then(
      (loaded) => {
        if (mine !== turn) return;
        clearTimeout(timer);
        if (on !== context) return begin(url, mine, rate, { onStart, onEnd, onFail }); // a tap has made a new one
        const clip = atRate(on, loaded, rate);
        const now = { ...start(on, clip, Math.max(on.currentTime, silentAt)), heard: false, fail };
        const asked = Date.now();
        const patience = now.context.currentTime > 0 ? START_LIMIT_MS : COLD_START_LIMIT_MS;
        const length = clip.buffer.duration - clip.from;
        playing = now;
        const heard = () => {
          now.heard = true;
          onStart();
        };
        const finish = () => {
          if (playing !== now) return;
          clearTimeout(timer);
          playing = undefined;
          if (!now.heard) heard();
          onEnd();
        };
        now.source.onended = finish;
        const look = () => {
          if (now.context.currentTime > now.at) {
            // The clock may stop in the middle of a word too, and then nothing tells of its end.
            timer = setTimeout(
              () => (now.context.currentTime >= now.at + length ? finish() : fail('stopped in the middle')),
              length * 1000 + END_LIMIT_MS,
            );
            heard();
          } else if (Date.now() - asked >= patience) fail('the clock stands still');
          else timer = setTimeout(look, LOOK_MS);
        };
        look();
      },
      (error: Error) => fail(error.message || error.name),
    );
  }

  return {
    load,
    stop,
    /** For the journal: the state of the context and its clock. */
    about,

    close,

    /** Call it inside every tap: Safari lets sound begin only there. Makes the context if there is none,
     * and a new one instead of one that has stopped; the old one is not woken up. While another voice
     * reads, only looks a moment later whether this very tap has cut it off. */
    unlock(): void {
      const held = heldFor();
      if (held === 0) return wake();
      clearTimeout(later);
      later = setTimeout(() => {
        if (heldFor() !== Infinity) wake();
      }, Math.min(held, SETTLE_MS));
    },

    play(url: string, events: ClipEvents, rate = 1): void {
      stop();
      const mine = turn;
      const held = heldFor();
      if (held === Infinity) return events.onFail('another voice is reading');
      if (held > 0) {
        load(url).catch(() => undefined); // asked for again below
        timer = setTimeout(() => begin(url, mine, rate, events), held);
      } else begin(url, mine, rate, events);
    },

    /** Plays a loaded sound now, over a word if need be. False: it cannot, or not yet, as in the tap
     * that has just made the context. If the clock turns out to stand still, `onSilent` is called: the
     * sound was not heard and will not be. */
    ring(url: string, onSilent: () => void): boolean {
      const clip = decoded.get(url);
      if (!context || !clip || context.state !== 'running' || context.currentTime === 0) return false;
      file(url); // used now: not the first to be let go
      const sound = start(context, clip, context.currentTime);
      setTimeout(() => {
        if (sound.context !== context || sound.context.currentTime > sound.at) return;
        drop(sound);
        log('sound not heard', about());
        onSilent();
      }, RING_LIMIT_MS);
      return true;
    },
  };
}
