import { ACHIEVEMENT_IDS } from '../achievements/catalog';
import { uk } from '../i18n/uk';
import { palette } from '../theme';
import { AVATAR_COLORS, AVATAR_ICONS, avatarOf, COLOR_IDS, DEFAULT_AVATAR, isAvatar, isUnlocked } from './catalog';

test('six colours and the letter with six icons are open from the start, ten come with achievements', () => {
  expect(COLOR_IDS).toHaveLength(6);
  expect(AVATAR_ICONS.filter((i) => i.unlockedBy === null).map((i) => i.id)).toEqual([
    'letter',
    'leaf',
    'sun',
    'moon',
    'paw',
    'bird',
    'fish',
  ]);
  expect(AVATAR_ICONS.filter((i) => i.unlockedBy !== null)).toHaveLength(10);
});

test('every locked icon names an achievement that exists, each a different one', () => {
  const locks = AVATAR_ICONS.flatMap((i) => (i.unlockedBy ? [i.unlockedBy] : []));
  for (const id of locks) expect(ACHIEVEMENT_IDS.has(id)).toBe(true);
  expect(new Set(locks).size).toBe(locks.length);
});

test('every colour is a pair of tokens of both themes, every avatar has a name', () => {
  for (const { bg, fg } of Object.values(AVATAR_COLORS)) {
    for (const scheme of ['light', 'dark'] as const) {
      expect(palette[scheme][bg]).toMatch(/^#/);
      expect(palette[scheme][fg]).toMatch(/^#/);
    }
  }
  for (const id of COLOR_IDS) expect(uk.avatar.colors[id]).toEqual(expect.any(String));
  for (const icon of AVATAR_ICONS) expect(uk.avatar.icons[icon.id]).toEqual(expect.any(String));
});

test('a stored value is checked against the catalog', () => {
  expect(isAvatar(DEFAULT_AVATAR)).toBe(true);
  expect(isAvatar('crown.plum')).toBe(true);
  for (const bad of ['crown', 'crown.pink', 'dragon.mint', 'leaf.mint.x', 'letter.toString', 'letter.constructor', 'letter.__proto__', '', 5, null]) expect(isAvatar(bad)).toBe(false);
});

test('a locked icon shows as the letter, in the chosen colour; an unknown value as the default', () => {
  const none = new Set<string>();
  expect(avatarOf('crown.sky', none)).toMatchObject({ icon: { id: 'letter' }, color: 'sky' });
  expect(avatarOf('crown.sky', new Set(['known_1000']))).toMatchObject({ icon: { id: 'crown' }, color: 'sky' });
  expect(avatarOf('leaf.coral', none)).toMatchObject({ icon: { id: 'leaf' }, color: 'coral' });
  expect(avatarOf('nonsense', none)).toMatchObject({ icon: { id: 'letter' }, color: 'mintSoft' });
  expect(isUnlocked(AVATAR_ICONS.find((i) => i.id === 'flame')!, new Set(['streak_7']))).toBe(true);
});
