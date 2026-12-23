// Whether the voice of Safari leaves Web Audio alone (docs/19-pwa-speech.md). On an iPhone it takes the
// sound of the page: while it reads, and for a moment after it was cut off, iOS interrupts the
// AudioContext, and a context made in that moment holds the page up for 0.8 s.

/** From the end of the voice, or from cutting it off, until Web Audio may be used again. */
export const SETTLE_MS = 300;

let quietSince = -Infinity;

/** Call it when a text has ended or was cut off. */
export const safariWentQuiet = (): void => void (quietSince = Date.now());

/** How long Web Audio should wait. Infinity: Safari is reading now. */
export function safariHoldsMs(): number {
  const { speaking, pending } = window.speechSynthesis;
  if (speaking || pending) return Infinity;
  const since = Date.now() - quietSince;
  return since >= 0 && since < SETTLE_MS ? SETTLE_MS - since : 0;
}
