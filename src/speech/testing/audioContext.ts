// A Web Audio context for tests: time moves by hand, and what is heard is written down.
type Param = { value: number; ramps: [number, number][] };
type Volume = { gain: Param; cut: boolean };

class FakeSource {
  buffer: FakeBuffer | null = null;
  onended: (() => void) | null = null;
  volume: Volume | null = null;
  startedAt: number | null = null;
  offset = 0;
  stoppedAt: number | null = null;
  constructor(private context: FakeAudioContext) {}
  get gain() {
    return this.volume?.gain ?? null;
  }
  connect(node: Volume) {
    this.volume = node;
    return node;
  }
  start(at = 0, offset = 0) {
    this.startedAt = Math.max(at, this.context.currentTime);
    this.offset = offset;
    this.context.sources.push(this);
  }
  stop(at = 0) {
    this.stoppedAt = Math.max(at, this.context.currentTime);
  }
  get endsAt() {
    return Math.min(this.stoppedAt ?? Infinity, this.startedAt! + this.buffer!.duration - this.offset);
  }
}

export type FakeBuffer = {
  name: string;
  duration: number;
  sampleRate: number;
  getChannelData(): Float32Array;
  copyToChannel?(samples: Float32Array): void;
};

export class FakeAudioContext extends EventTarget {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  sources: FakeSource[] = [];
  resumes = 0;
  /** The files decoded by this context, in the order asked for. */
  decoded: string[] = [];
  /** What Safari does outside a tap and after the background: resume() neither works nor fails. */
  stuck = false;
  /** WebKit bugs 263627 and 276016: the state may well be «running», but the clock stands still. */
  frozen = false;
  /** Silence at the start of every decoded file, in seconds. */
  silence = 0;

  become(state: string) {
    if (state === this.state) return;
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
  resume() {
    this.resumes += 1;
    if (this.stuck) return new Promise<void>(() => undefined);
    this.become('running');
    return Promise.resolve();
  }
  close() {
    this.become('closed');
    return Promise.resolve();
  }
  createBufferSource() {
    return new FakeSource(this);
  }
  /** One sample is the silence of the first tap; anything longer was made out of a file. */
  createBuffer(_: number, length: number, sampleRate: number): FakeBuffer {
    const samples = new Float32Array(length);
    const [name, duration] = length === 1 ? ['silence', 0] : ['made', length / sampleRate];
    return { name, duration, sampleRate, getChannelData: () => samples, copyToChannel: (from) => samples.set(from) };
  }
  createGain() {
    const gain: Param & Record<string, unknown> = {
      value: 1,
      ramps: [],
      setValueAtTime: () => undefined,
      linearRampToValueAtTime: (value: number, at: number) => void gain.ramps.push([value, at]),
    };
    const node = { gain, cut: false, connect: () => undefined, disconnect: () => void (node.cut = true) };
    return node;
  }
  /** The bytes are the name of the file; «broken» is not a sound, as the index.html that
   * Cloudflare Pages sends for a missing file. */
  async decodeAudioData(bytes: ArrayBuffer): Promise<FakeBuffer> {
    const name = String.fromCharCode(...new Uint8Array(bytes));
    this.decoded.push(name);
    if (name.includes('broken')) throw new Error('EncodingError');
    const samples = new Float32Array(48000).fill(0.5, Math.round(this.silence * 48000));
    return { name, duration: 1, sampleRate: 48000, getChannelData: () => samples };
  }

  /** Moves the clock of the page (the fake timers of Jest) and, unless it stands still, that of the
   * context, and ends what is over. */
  pass(seconds: number) {
    for (let step = 0; step < Math.round(seconds * 100); step += 1) {
      if (this.state === 'running' && !this.frozen) this.currentTime = Math.round(this.currentTime * 1000 + 10) / 1000;
      for (const source of this.sources) {
        if (source.startedAt === null || source.endsAt > this.currentTime || !source.onended) continue;
        const ended = source.onended;
        source.onended = null;
        ended();
      }
      jest.advanceTimersByTime(10);
    }
  }
  /** The files sounding at a moment. */
  heardAt(time: number) {
    return this.sources
      .filter((source) => source.buffer!.name !== 'silence' && !source.volume?.cut)
      .filter((source) => source.startedAt! <= time && time < source.endsAt)
      .map((source) => source.buffer!.name);
  }
}

export const bytesOf = (name: string): ArrayBuffer => new Uint8Array([...name].map((ch) => ch.charCodeAt(0))).buffer;

/** Lets loading and decoding, which are chains of promises, go through. */
export async function settle() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}
