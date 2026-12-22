// Plays recorded words through Web Audio (docs/19-pwa-speech.md). One word at a time: a new one
// fades the old one out and begins when it is silent. Answer sounds ring apart from the words.

/** Cut off at once, a sound clicks; faded over this time it does not. */
export const FADE_S = 0.015;
/** How long a word may take to load, or the context to wake up, before it is given up. */
export const LOAD_LIMIT_MS = 1000;

const KEPT = 100; // decoded files: about 0.1 MB each
const HEARD = 0.005; // of the peak: quieter samples at the start are the silence the decoder adds

type Clip = { buffer: AudioBuffer; from: number }; // from: where the sound begins, in seconds

export type ClipEvents = {
  onStart(): void;
  onEnd(): void; // played to the end; not called for a word that was cut off
  onFail(reason: string): void; // nothing was heard, and nothing will be
};

export type ClipPlayer = ReturnType<typeof createClipPlayer>;

type Deps = { createContext: () => AudioContext; fetchBytes: (url: string) => Promise<ArrayBuffer> };

/** An MP3 decoder leaves some silence at the start (46 ms here), and each browser its own. */
function soundStart(buffer: AudioBuffer): number {
  const samples = buffer.getChannelData(0);
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const first = samples.findIndex((sample) => Math.abs(sample) > peak * HEARD);
  return Math.max(0, first) / buffer.sampleRate;
}

export function createClipPlayer({ createContext, fetchBytes }: Deps) {
  let context: AudioContext | undefined;
  const clips = new Map<string, Promise<Clip>>(); // the one used longest ago comes first
  const decoded = new Map<string, Clip>();
  let turn = 0; // of the word asked for last: an older one's events are ignored
  let limit: ReturnType<typeof setTimeout> | undefined;
  let playing: { source: AudioBufferSourceNode; volume: GainNode } | undefined;
  let silentAt = 0; // when the word cut off last has faded out

  const audio = () => (context ??= createContext());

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
    clearTimeout(limit);
    if (!playing) return;
    const { source, volume } = playing;
    playing = undefined;
    silentAt = audio().currentTime + FADE_S;
    volume.gain.setValueAtTime(1, audio().currentTime);
    volume.gain.linearRampToValueAtTime(0, silentAt);
    source.stop(silentAt);
  }

  function start({ buffer, from }: Clip, at: number) {
    const source = audio().createBufferSource();
    const volume = audio().createGain();
    source.buffer = buffer;
    source.connect(volume);
    volume.connect(audio().destination);
    source.start(at, from);
    return { source, volume };
  }

  return {
    load,
    stop,

    /** Call it inside every tap: Safari lets sound begin only there, and after a call or a while in
     * the background the context has to be woken up again. */
    unlock(): void {
      const first = !context;
      if (audio().state === 'running') return;
      audio().resume().catch(console.warn);
      if (!first) return;
      const source = audio().createBufferSource();
      source.buffer = audio().createBuffer(1, 1, audio().sampleRate || 48000);
      source.connect(audio().destination);
      source.start();
    },

    play(url: string, { onStart, onEnd, onFail }: ClipEvents): void {
      stop();
      const mine = turn;
      const fail = (reason: string) => {
        if (mine !== turn) return;
        turn += 1;
        clearTimeout(limit);
        onFail(reason);
      };
      limit = setTimeout(() => fail(`not ready, context ${context?.state}`), LOAD_LIMIT_MS);
      const awake = audio().state === 'running' ? undefined : audio().resume();
      Promise.all([load(url), awake]).then(
        ([clip]) => {
          if (mine !== turn) return;
          clearTimeout(limit);
          const now = start(clip, Math.max(audio().currentTime, silentAt));
          playing = now;
          now.source.onended = () => {
            if (playing !== now) return;
            playing = undefined;
            onEnd();
          };
          onStart();
        },
        (error: Error) => fail(error.message || error.name),
      );
    },

    /** Plays a loaded sound now, over a word if need be: the time it began, or null if it cannot. */
    ring(url: string): number | null {
      const clip = decoded.get(url);
      if (!clip || audio().state !== 'running') return null;
      const at = audio().currentTime;
      start(clip, at);
      return at;
    },

    now: (): number => audio().currentTime,
  };
}
