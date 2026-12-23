// Avatars instead of a photo (docs/11-motivation.md): a circle colour and a letter or an icon. No
// files, no permissions: one setting, "<icon>.<colour>". The colours are open from the start, as
// are the letter and six icons; ten more come with achievements. Without React Native.
import type { IconName } from '../components/webIcons';
import type { ColorName } from '../theme';

export const AVATAR_COLORS = {
  mintSoft: { bg: 'primarySoft', fg: 'primary' },
  mint: { bg: 'primary', fg: 'onPrimary' },
  coral: { bg: 'accent', fg: 'onAccent' },
  sand: { bg: 'avatarSand', fg: 'onAvatarSand' },
  sky: { bg: 'avatarSky', fg: 'onAvatarSky' },
  plum: { bg: 'avatarPlum', fg: 'onAvatarPlum' },
} as const satisfies Record<string, { bg: ColorName; fg: ColorName }>;

export type AvatarColor = keyof typeof AVATAR_COLORS;

/** `symbol`: an icon of the app; the letter has none. `unlockedBy`: an achievement id. */
export type AvatarIcon = { id: string; symbol: IconName | null; unlockedBy: string | null };

const open = (id: string, symbol: IconName | null): AvatarIcon => ({ id, symbol, unlockedBy: null });
const earned = (id: string, symbol: IconName, unlockedBy: string): AvatarIcon => ({ id, symbol, unlockedBy });

export const AVATAR_ICONS: readonly AvatarIcon[] = [
  open('letter', null),
  open('leaf', 'leaf.fill'),
  open('sun', 'sun.max.fill'),
  open('moon', 'moon.fill'),
  open('paw', 'pawprint.fill'),
  open('bird', 'bird.fill'),
  open('fish', 'fish.fill'),
  earned('bolt', 'bolt.fill', 'perfect_1'),
  earned('flame', 'flame.fill', 'streak_7'),
  earned('star', 'star.fill', 'known_50'),
  earned('medal', 'medal.fill', 'known_250'),
  earned('sparkles', 'sparkles', 'perfect_10'),
  earned('mountain', 'mountain.2.fill', 'streak_30'),
  earned('trophy', 'trophy.fill', 'test_100'),
  earned('books', 'books.vertical.fill', 'sessions_50'),
  earned('cap', 'graduationcap.fill', 'level_C1'),
  earned('crown', 'crown.fill', 'known_1000'),
];

export const COLOR_IDS = Object.keys(AVATAR_COLORS) as AvatarColor[];

export type Avatar = { icon: AvatarIcon; color: AvatarColor };

export const DEFAULT_AVATAR = 'letter.mintSoft';

const iconById = new Map(AVATAR_ICONS.map((icon) => [icon.id, icon]));

export function isAvatar(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const [icon, color, ...rest] = value.split('.');
  // Own keys only: `in` would also take `toString`, `constructor`… from Object.prototype.
  return rest.length === 0 && iconById.has(icon) && Object.prototype.hasOwnProperty.call(AVATAR_COLORS, color);
}

export const avatarValue = (icon: string, color: AvatarColor) => `${icon}.${color}`;

export const isUnlocked = (icon: AvatarIcon, earnedIds: ReadonlySet<string>) =>
  icon.unlockedBy === null || earnedIds.has(icon.unlockedBy);

/** What to draw: an unknown value is the default; a locked icon falls back to the letter. */
export function avatarOf(value: string, earnedIds: ReadonlySet<string>): Avatar {
  const [iconId, color] = (isAvatar(value) ? value : DEFAULT_AVATAR).split('.') as [string, AvatarColor];
  const icon = iconById.get(iconId)!;
  return { icon: isUnlocked(icon, earnedIds) ? icon : iconById.get('letter')!, color };
}
