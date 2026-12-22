// Plays recorded words through Web Audio (docs/19-pwa-speech.md). One word at a time: a new one
// fades the old one out and begins when it is silent. Answer sounds ring apart from the words.
//
// The state of the context proves nothing in Safari on iOS: after the page has been away it may say
// «running», and resume() may succeed, while the clock stands still and nothing sounds; or resume()
// never answers (WebKit bugs 263627, 276016, 281566). So a sound counts only once currentTime moves.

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
/** How long after a return to the page its clock is looked at. */
export const RETURN_LOOK_MS = 500;

const LOOK_MS = 20; // between two looks at the clock while a word begins
const KEPT = 100; // decoded files: about 0.1 MB each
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

export function createClipPlayer({ createContext, fetchBytes, log = () => undefined }: Deps) {
  let context: AudioContext | undefined;
  let clock = { time: 0, since: 0 }; // what the context showed, and since when (Date.now())
  const clips = new Map<string, Promise<Clip>>(); // the one used longest ago comes first
  const decoded = new Map<string, Clip>();
  let turn = 0; // of the word asked for last: an older one's events are ignored
  let timer: ReturnType<typeof setTimeout> | undefined; // of that word
  let playing: (Sound & { heard: boolean }) | undefined;
  let silentAt = 0; // when the word cut off last has faded out

  const about = () => (context ? `${context.state} t=${context.currentTime.toFixed(3)}` : 'no context');

  function audio(): AudioContext {
    if (context) return context;
    const created = createContext();
    context = created;
    clock = { time: created.currentTime, since: Date.now() };
    silentAt = 0; // by the clock of this context
    created.addEventListener('statechange', () => log('context', created === context ? about() : `(an old one) ${created.state}`));
    log('context created', about());
    return created;
  }

  /** For how long the clock is known to have shown the same time. Each call is a look at it: a word
   * that did not sound counts as one too, so the very next tap may replace the context. */
  function stillFor(): number {
    const time = audio().currentTime;
    if (time !== clock.time) clock = { time, since: Date.now() };
    return Date.now() - clock.since;
  }

  /** Never waited for: it may not answer at all. */
  function resume(why: string): void {
    const asked = Date.now();
    const answer = (result: string) => {
      clearTimeout(silence);
      log(`resume() ${result}`, `(${why}) after ${Date.now() - asked} ms, ${about()}`);
    };
    const silence = setTimeout(() => log('resume() has not answered', `(${why}) ${about()}`), STILL_MS);
    audio()
      .resume()
      .then(
        () => answer('done'),
        (error: Error) => answer(`refused: ${error.name}`),
      );
  }

  function load(url: string): Promise<Clip> {
    const known = clips.get(url);
    const clip =
      known ??
      fetchBytes(url)
        .then((bytes) => audio().decodeAudioData(bytes))
        .then((buffer) => {
          const loaded = { buffer, from: soundStart(buffer) };
          if (clips.has(url)) decoded.set(url, loaded);
          return loaded;
        });
    clips.delete(url);
    clips.set(url, clip);
    // A failure is not kept: the file is asked for again the next time.
    if (!known) clip.catch(() => clips.delete(url));
    if (clips.size > KEPT) {
      const oldest = clips.keys().next().value!;
      clips.delete(oldest);
      decoded.delete(oldest);
    }
    return clip;
  }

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

  function start({ buffer, from }: Clip, at: number): Sound {
    const on = audio();
    stillFor();
    const source = on.createBufferSource();
    const volume = on.createGain();
    source.buffer = buffer;
    source.connect(volume);
    volume.connect(on.destination);
    source.start(at, from);
    return { source, volume, context: on, at };
  }

  return {
    load,
    stop,
    /** For the journal: the state of the context and its clock. */
    about,

    /** Call it inside every tap: Safari lets sound begin only there. Wakes the context up after a call
     * or a while in the background; one that did not wake up is replaced, whatever its state says. */
    unlock(): void {
      if (context && stillFor() >= STILL_MS) {
        log('context replaced', `still for ${stillFor()} ms, ${about()}`);
        const old = context;
        context = undefined;
        old.close().catch(console.warn);
      }
      const fresh = !context;
      if (audio().state === 'running') return;
      resume('tap');
      if (!fresh) return;
      const source = audio().createBufferSource();
      source.buffer = audio().createBuffer(1, 1, audio().sampleRate || 48000);
      source.connect(audio().destination);
      source.start();
    },

    /** Call it when the page is seen again. Outside a tap only the old context can be helped: some
     * wake up by themselves, some after suspend() and resume(). The rest is up to the next tap. */
    returned(): void {
      if (!context) return;
      const old = context;
      const time = old.currentTime;
      clock = { time, since: Date.now() }; // it was right to stand still until now
      log('returned', about());
      if (old.state !== 'running') resume('return');
      setTimeout(() => {
        if (old !== context || old.currentTime !== time) return;
        log('still after the return: suspend()', about());
        const again = () => {
          if (old === context) resume('after suspend');
        };
        old.suspend().then(again, again);
      }, RETURN_LOOK_MS);
    },

    play(url: string, { onStart, onEnd, onFail }: ClipEvents): void {
      stop();
      const mine = turn;
      const fail = (reason: string) => {
        if (mine !== turn) return;
        turn += 1;
        clearTimeout(timer);
        if (playing) drop(playing);
        playing = undefined;
        onFail(`${reason}, ${about()}`);
      };
      timer = setTimeout(() => fail('not loaded'), LOAD_LIMIT_MS);
      if (audio().state !== 'running') resume('word');
      load(url).then(
        (clip) => {
          if (mine !== turn) return;
          clearTimeout(timer);
          const now = { ...start(clip, Math.max(audio().currentTime, silentAt)), heard: false };
          const asked = Date.now();
          const patience = now.context.currentTime > 0 ? START_LIMIT_MS : COLD_START_LIMIT_MS;
          const length = clip.buffer.duration - clip.from;
          playing = now;
          const begin = () => {
            now.heard = true;
            onStart();
          };
          const finish = () => {
            if (playing !== now) return;
            clearTimeout(timer);
            playing = undefined;
            if (!now.heard) begin();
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
              begin();
            } else if (Date.now() - asked >= patience) fail('the clock stands still');
            else timer = setTimeout(look, LOOK_MS);
          };
          look();
        },
        (error: Error) => fail(error.message || error.name),
      );
    },

    /** Plays a loaded sound now, over a word if need be. False: it cannot. If the clock turns out to
     * stand still, `onSilent` is called: the sound was not heard and will not be. */
    ring(url: string, onSilent: () => void): boolean {
      const clip = decoded.get(url);
      if (!clip || audio().state !== 'running') return false;
      const sound = start(clip, audio().currentTime);
      setTimeout(() => {
        if (sound.context.currentTime > sound.at) return;
        drop(sound);
        log('sound not heard', about());
        onSilent();
      }, RING_LIMIT_MS);
      return true;
    },
  };
}
