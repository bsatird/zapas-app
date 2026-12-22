import { typography } from '.';
// eslint-disable-next-line import/no-duplicates -- the linter takes it for the web file
import { textRoom } from './textRoom';
// eslint-disable-next-line import/no-duplicates
import { textRoom as webRoom } from './textRoom.web';

describe('room for letters of a cut off line', () => {
  it('covers what Literata draws below and above the line, and takes no space', () => {
    // Literata: ascender 1.177, descender 0.308 of the font size.
    for (const variant of ['wordHero', 'wordDisplay', 'wordList', 'wordTile', 'wordSmall'] as const) {
      const { fontSize, lineHeight } = typography[variant];
      const room = webRoom(variant, 1)!;
      expect(room.paddingVertical).toBeGreaterThanOrEqual((fontSize * 1.485 - lineHeight) / 2);
      expect(room.marginVertical).toBe(-room.paddingVertical);
    }
  });

  it('adds nothing where nothing is cut off, and nothing on iOS', () => {
    expect(webRoom('wordList', undefined)).toBeNull();
    expect(textRoom('wordList', 1)).toBeNull();
  });
});
