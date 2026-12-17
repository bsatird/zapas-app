// Every foreground/background pair the screens draw, from an audit of src/components and app/
// (stage 11b). A new colour pair in a component belongs here: contrast.test.ts checks each one
// in both themes. Large text on a background is not listed when body text of the same colour
// already is (4.5 covers 3).
import type { ColorName } from './index';
import type { PairKind } from './contrast';

export type Pair = { fg: ColorName; bg: ColorName; kind: PairKind; where: string };

const pair = (fg: ColorName, bg: ColorName, kind: PairKind, where: string): Pair => ({ fg, bg, kind, where });

export const PAIRS: readonly Pair[] = [
  // Text
  pair('text', 'bg', 'text', 'screen text, titles'),
  pair('text', 'surface', 'text', 'cards, options, inputs'),
  pair('text', 'surfaceSunken', 'text', 'selected tab thumb track, sunken chips'),
  pair('text', 'primarySoft', 'text', 'soft button, level badge, test history badge, avatar'),
  pair('text', 'successSoft', 'text', 'right answer option, feedback panel'),
  pair('text', 'errorSoft', 'text', 'wrong answer option, feedback panel'),
  pair('textMuted', 'bg', 'text', 'hints, captions on the page'),
  pair('textMuted', 'surface', 'text', 'captions in cards, placeholders'),
  pair('textMuted', 'surfaceSunken', 'text', 'register badge, unselected chips'),
  pair('textMuted', 'successSoft', 'text', 'IPA and example in the feedback panel'),
  pair('textMuted', 'errorSoft', 'text', 'IPA and example in the feedback panel'),
  pair('primary', 'surface', 'text', 'level card heading, selected level, selected tab'),
  pair('primary', 'bg', 'text', '«Скинути фільтри»'),
  pair('onPrimary', 'primary', 'text', 'primary button, selected chips, swipe «Вчити»'),
  pair('onPrimary', 'textMuted', 'text', 'swipe «Повернути у Словник»'),
  pair('onAccent', 'accent', 'text', 'swipe «Знаю»'),
  pair('successText', 'bg', 'text', '«Ціль досягнуто», saved notice'),
  pair('successText', 'surface', 'text', 'goal card, test result'),
  pair('errorText', 'bg', 'text', 'read and save errors'),
  pair('errorText', 'surface', 'text', '«Скинути прогрес» row'),
  pair('warning', 'bg', 'text', 'synonym hint under «Напиши слово»'),
  pair('onPrimary', 'text', 'text', 'undo toast'),
  pair('primarySoft', 'text', 'text', 'undo toast action'),
  // Icons, lines, fills, control edges
  pair('primary', 'surface', 'ui', 'icons, goal ring, chart line, known squares, switch'),
  pair('primary', 'bg', 'ui', 'filter button, tab bar icon'),
  pair('primary', 'primarySoft', 'ui', 'icon tiles, replay and speak buttons, icon of the open tab on its pill'),
  pair('primary', 'surfaceSunken', 'ui', 'session progress fill'),
  pair('onPrimary', 'primary', 'ui', 'checkmark of a streak day, active filter icon'),
  pair('textMuted', 'surface', 'ui', 'chevrons, inactive tab bar icons'),
  pair('accentStrong', 'surface', 'ui', 'stage ring, streak icon, «today», learning squares'),
  pair('accentStrong', 'surfaceSunken', 'ui', '«Вивчаю» steps'),
  pair('success', 'surfaceSunken', 'ui', 'summary goal bar reached'),
  pair('success', 'surface', 'ui', 'right-answer frame and icon, known seal'),
  pair('success', 'successSoft', 'ui', 'right option frame and icon'),
  pair('error', 'surface', 'ui', 'wrong-answer frame'),
  pair('error', 'errorSoft', 'ui', 'wrong option frame and icon, danger tile'),
  pair('warning', 'surface', 'ui', '«almost» and synonym frame of the input'),
  pair('warning', 'bg', 'ui', 'synonym hint icon'),
  pair('borderStrong', 'surface', 'ui', 'search and «Напиши слово» field edge'),
  pair('borderStrong', 'bg', 'ui', 'the same fields against the page'),
  pair('borderStrong', 'surface', 'ui', 'track of a switch that is off'),
  pair('textMuted', 'surface', 'ui', 'outline of a day to come in the streak week'),
  // Avatars: the letter is large (title, bold), the icon is a mark.
  pair('primary', 'primarySoft', 'large', 'avatar letter on light mint'),
  pair('onPrimary', 'primary', 'large', 'avatar letter on mint'),
  pair('onAccent', 'accent', 'large', 'avatar letter on coral'),
  pair('onAvatarSand', 'avatarSand', 'text', 'avatar letter and icon on sand'),
  pair('onAvatarSky', 'avatarSky', 'text', 'avatar letter and icon on sky'),
  pair('onAvatarPlum', 'avatarPlum', 'text', 'avatar letter and icon on plum'),
  pair('onAccent', 'accent', 'ui', 'avatar icon on coral'),
  pair('textMuted', 'surfaceSunken', 'ui', 'locked achievement and avatar icons'),
  pair('primary', 'primarySoft', 'ui', 'earned achievement medal, avatar icon on light mint'),
];

/**
 * Drawn but not checked, and why: they decorate, and what they stand for is also said in
 * text. A change that makes one of them carry meaning alone moves it to PAIRS.
 */
export const EXEMPT: readonly Pair[] = [
  pair('border', 'surface', 'ui', 'hairline of a card: the card is its content'),
  pair('border', 'surface', 'ui', '«new» squares of the grid: counts are in the legend'),
  pair('surface', 'bg', 'ui', 'a card on the page'),
  pair('surfaceSunken', 'surface', 'ui', 'disc of a missed streak day: told from a day to come by shape'),
  pair('primarySoft', 'surface', 'ui', 'track under the stage ring: the arc carries the stage'),
  pair('accent', 'surface', 'ui', 'large coral fills and buttons, never the only sign'),
];
