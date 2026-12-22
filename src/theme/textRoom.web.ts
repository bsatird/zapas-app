// The web version of ./textRoom.ts. A browser cuts a text with a line limit at the edge of its line
// box, and iOS does not: the lower part of y, g, j was lost. Padding inside the box, taken back by a
// margin outside, moves that edge without moving anything else.
import { typography } from '.';

// The tallest of the app's fonts (Literata): ascender 1.177 + descender 0.308 of the font size.
const FONT_HEIGHT = 1.49;

export function textRoom(
  variant: keyof typeof typography,
  numberOfLines: number | undefined,
): { paddingVertical: number; marginVertical: number } | null {
  const style: { fontSize: number; lineHeight?: number } = typography[variant];
  if (!numberOfLines || !style.lineHeight) return null;
  const room = Math.ceil((style.fontSize * FONT_HEIGHT - style.lineHeight) / 2);
  return room > 0 ? { paddingVertical: room, marginVertical: -room } : null;
}
