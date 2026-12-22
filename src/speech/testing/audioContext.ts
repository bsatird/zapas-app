// A Web Audio context for tests: time moves by hand, and what is heard is written down.
type Param = { value: number; ramps: [number, number][] };

class FakeSource {
  buffer: FakeBuffer | null = null;
  onended: (() => void) | null = null;
  gain: Param | null = null;
  startedAt: number | null = null;
  offset = 0;
  stoppedAt: number | null = null;
  constructor(private context: FakeAudioContext) {}
  connect(node: { gain: Param }) {
    this.gain = node.gain;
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

export type FakeBuffer = { name: string; duration: number; sampleRate: number; getChannelData(): Float32Array };

export class FakeAudioContext {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  sources: FakeSource[] = [];
  resumes = 0;
  /** What Safari does outside a tap: resume() neither works nor fails. */
  stuck = false;
  /** Silence at the start of every decoded file, in seconds. */
  silence = 0;

  resume() {
    this.resumes += 1;
    if (this.stuck) return new Promise<void>(() => undefined);
    this.state = 'running';
    return Promise.resolve();
  }
  createBufferSource() {
    return new FakeSource(this);
  }
  createBuffer() {
    return { name: 'silence', duration: 0, sampleRate: 48000, getChannelData: () => new Float32Array(1) };
  }
  createGain() {
    const gain: Param & Record<string, unknown> = {
      value: 1,
      ramps: [],
      setValueAtTime: () => undefined,
      linearRampToValueAtTime: (value: number, at: number) => void gain.ramps.push([value, at]),
    };
    return { gain, connect: () => undefined };
  }
  /** The bytes are the name of the file; «broken» is not a sound, as the index.html that
   * Cloudflare Pages sends for a missing file. */
  async decodeAudioData(bytes: ArrayBuffer): Promise<FakeBuffer> {
    const name = String.fromCharCode(...new Uint8Array(bytes));
    if (name.includes('broken')) throw new Error('EncodingError');
    const samples = new Float32Array(48000).fill(0.5, Math.round(this.silence * 48000));
    return { name, duration: 1, sampleRate: 48000, getChannelData: () => samples };
  }

  /** Moves the clock and ends what is over. */
  pass(seconds: number) {
    this.currentTime += seconds;
    for (const source of this.sources) {
      if (source.startedAt === null || source.endsAt > this.currentTime || !source.onended) continue;
      const ended = source.onended;
      source.onended = null;
      ended();
    }
  }
  /** The files sounding at a moment. */
  heardAt(time: number) {
    return this.sources
      .filter((source) => source.buffer!.name !== 'silence' && source.startedAt! <= time && time < source.endsAt)
      .map((source) => source.buffer!.name);
  }
}

export const bytesOf = (name: string): ArrayBuffer => new Uint8Array([...name].map((ch) => ch.charCodeAt(0))).buffer;

/** Lets loading and decoding, which are chains of promises, go through. */
export async function settle() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}
