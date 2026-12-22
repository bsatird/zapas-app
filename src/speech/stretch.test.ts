import { SPEECH_RATES } from './voices';
import { stretch } from './stretch';

const RATE = 24000;
const wave = (hz: number, seconds: number) =>
  Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE));

/** How often the wave rises through zero, in a second. */
function pitch(sound: Float32Array): number {
  const middle = sound.subarray(RATE * 0.05, sound.length - RATE * 0.05);
  let rises = 0;
  for (let i = 1; i < middle.length; i += 1) if (middle[i - 1] < 0 && middle[i] >= 0) rises += 1;
  return rises / (middle.length / RATE);
}
const loudness = (sound: Float32Array) => Math.sqrt(sound.reduce((sum, x) => sum + x * x, 0) / sound.length);

describe.each(SPEECH_RATES.filter((rate) => rate !== 1))('at the speed %s', (rate) => {
  it.each([120, 210, 400])('a sound of %i Hz changes its length only: not its pitch, nor its loudness', (hz) => {
    const sound = wave(hz, 0.6);
    const out = stretch(sound, RATE, rate);
    expect(out.length / RATE).toBeCloseTo(0.6 / rate, 2);
    expect(Math.abs(pitch(out) - hz) / hz).toBeLessThan(0.03);
    expect(loudness(out)).toBeCloseTo(loudness(sound), 1);
  });

  it('makes no jumps, which would be heard as clicks', () => {
    const sound = wave(210, 0.6);
    const jump = (x: Float32Array) => x.reduce((most, now, i) => (i === 0 ? 0 : Math.max(most, Math.abs(now - x[i - 1]))), 0);
    expect(jump(stretch(sound, RATE, rate).subarray(0, RATE * 0.4))).toBeLessThan(jump(sound) * 1.3);
  });

  it('keeps silence silent and the order of sounds', () => {
    const out = stretch(Float32Array.of(...wave(200, 0.3), ...new Float32Array(RATE * 0.2), ...wave(400, 0.3)), RATE, rate);
    const at = (seconds: number) => out.subarray((seconds / rate - 0.02) * RATE, (seconds / rate + 0.02) * RATE);
    expect(loudness(at(0.15))).toBeGreaterThan(0.3);
    expect(loudness(at(0.4))).toBeLessThan(0.01);
    expect(loudness(at(0.65))).toBeGreaterThan(0.3);
  });
});

it('the usual speed changes nothing, and a sound too short to cut is left alone', () => {
  const sound = wave(200, 0.3);
  expect(stretch(sound, RATE, 1)).toEqual(sound);
  expect(stretch(wave(200, 0.01), RATE, 0.75)).toHaveLength(RATE * 0.01);
});
