// Slower or faster speech at the same pitch (WSOLA): the word is cut into overlapping pieces that are laid
// closer together or further apart, each taken from the place nearby where its wave goes on from the
// piece before. Web Audio itself only plays faster and higher or slower and lower. Pure.

const PIECE_S = 0.03; // two or three waves of a low voice
const SEEK_S = 0.008; // how far a piece may be moved: over one wave of a voice of 125 Hz and higher
const SKIP = 4; // samples compared: one in so many

/** `rate` 0.75 makes the sound a third longer, 1.2 a sixth shorter. */
export function stretch(sound: Float32Array, sampleRate: number, rate: number): Float32Array<ArrayBuffer> {
  const half = Math.round((PIECE_S * sampleRate) / 2);
  const size = half * 2;
  if (rate === 1 || sound.length < size) return Float32Array.from(sound);
  const seek = Math.round(SEEK_S * sampleRate);
  const output = new Float32Array(Math.round(sound.length / rate));
  const input = new Float32Array(sound.length + size * 2); // silence after the end, for the last pieces
  input.set(sound);
  // Two of these, half a piece apart, always add up to one.
  const fade = Float32Array.from({ length: half }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / half));

  /** Where near `near` the wave is most like the one at `like`. */
  const alike = (near: number, like: number): number => {
    let best = near;
    let score = -Infinity;
    for (let at = Math.max(0, near - seek); at <= near + seek; at += 1) {
      let product = 0;
      let energy = 1e-9;
      for (let i = 0; i < half; i += SKIP) {
        product += input[at + i] * input[like + i];
        energy += input[at + i] ** 2;
      }
      const now = product / Math.sqrt(energy);
      if (now > score) [best, score] = [at, now];
    }
    return best;
  };

  output.set(input.subarray(0, half)); // the beginning is kept as it is
  let from = 0; // the piece laid last begins here in the input
  for (let to = half; to < output.length; to += half) {
    const like = from + half; // what would follow it naturally
    const next = alike(Math.round(to * rate), like);
    for (let i = 0; i < half && to + i < output.length; i += 1) {
      output[to + i] = input[like + i] * (1 - fade[i]) + input[next + i] * fade[i];
    }
    from = next;
  }
  return output;
}
