// Design tokens. Components take colours and sizes only from here.
// Palette A «М'ята і корал» (docs/05-decisions.md), light and dark with the same keys.
// Components read colours through useTheme()/themed() (./useTheme.ts), never a palette
// directly. Rules for shape, depth and motion: docs/07-design-polish.md; contrast of every
// pair: docs/10-accessibility.md.
import { StyleSheet } from 'react-native';

const light = {
  primary: '#0E7C6B',
  primarySoft: '#D7F0EA',
  /** Coral for large and decorative things: fills, buttons, big icons. */
  accent: '#FF6B57',
  /** Coral for thin lines and small marks that must be seen (3:1): stage ring, streak icon. */
  accentStrong: '#D9442F',
  /** Text and icons on `accent`. */
  onAccent: '#14201D',
  bg: '#F7F8F6',
  surface: '#FFFFFF',
  /** Wells under a surface: the answer slot, used tiles, the progress track. */
  surfaceSunken: '#EEF2EF',
  /** Hairline edges of cards. Decoration: a card is told apart by its content. */
  border: '#E1E7E4',
  /** The edge of an input field and the track of an off switch, which must be seen (3:1). */
  borderStrong: '#808E89',
  text: '#14201D',
  textMuted: '#5E6B67',
  onPrimary: '#FFFFFF',
  /** Icons and frames of a right answer; text uses `successText`. */
  success: '#1F9D55',
  successText: '#157A41',
  /** Icons and frames of a wrong answer; text uses `errorText`. */
  error: '#D64545',
  errorText: '#B83232',
  /** The yellow hint: a synonym was typed. */
  warning: '#9A6700',
  successSoft: '#E3F4EA',
  errorSoft: '#FBE9E9',
  /** Avatar circles beyond mint and coral (docs/11-motivation.md); `on…` for the letter and icon. */
  avatarSand: '#F4E4C1',
  onAvatarSand: '#6E4A0E',
  avatarSky: '#D8E9F6',
  onAvatarSky: '#1F4F75',
  avatarPlum: '#ECDDF2',
  onAvatarPlum: '#5E2F72',
  /** r, g, b of every shadow: a deep green ink, never pure black. */
  shadow: '20, 32, 29',
} as const;

export type Palette = { readonly [K in keyof typeof light]: string };
export type ColorName = keyof Palette;
export type Scheme = 'light' | 'dark';

// Lighter tints of the same mint and coral for a dark background; text on them turns dark.
const dark: Palette = {
  primary: '#3DBFA3',
  primarySoft: '#163D35',
  accent: '#FF7E6B',
  accentStrong: '#FF7E6B',
  onAccent: '#06231D',
  bg: '#0E1412',
  surface: '#172019',
  surfaceSunken: '#0A0F0D',
  border: '#2B3631',
  borderStrong: '#66756F',
  text: '#E6EEEB',
  textMuted: '#9DAAA5',
  onPrimary: '#06231D',
  success: '#4CC685',
  successText: '#5BD08F',
  error: '#FF7A7A',
  errorText: '#FF8A85',
  warning: '#E2B54A',
  successSoft: '#15301F',
  errorSoft: '#3A1C1C',
  avatarSand: '#3B301A',
  onAvatarSand: '#F2D9A2',
  avatarSky: '#18303F',
  onAvatarSky: '#A8D4F2',
  avatarPlum: '#33223B',
  onAvatarPlum: '#DEC2EA',
  // On a dark page depth comes from the lighter surface; shadows only deepen it a little.
  shadow: '0, 0, 0',
};

export const palette: Record<Scheme, Palette> = { light, dark };

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

/**
 * Corner sizes, each with one job: xs badge, sm tile and chip, md button and input,
 * lg card and answer option, xl sheet and bottom panel. A shape inside another one takes
 * the outer corner minus the padding between them.
 */
export const corners = { xs: 6, sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/** iOS-style smooth corners. Every rounded shape goes through here. */
export const rounded = (size: keyof typeof corners) =>
  ({ borderRadius: corners[size], borderCurve: 'continuous' }) as const;

export const roundedTop = (size: keyof typeof corners) =>
  ({ borderTopLeftRadius: corners[size], borderTopRightRadius: corners[size], borderCurve: 'continuous' }) as const;

export const shadows = (rgb: string) =>
  ({
    /** Resting cards: answer options, tiles, inputs. */
    card: { boxShadow: `0px 1px 2px rgba(${rgb}, 0.06), 0px 4px 12px rgba(${rgb}, 0.05)` },
    /** Things above the page: primary button, big replay, toast. */
    float: { boxShadow: `0px 2px 6px rgba(${rgb}, 0.10), 0px 10px 24px rgba(${rgb}, 0.10)` },
    /** Panels that come up from the bottom edge: the shadow falls upwards. */
    sheet: { boxShadow: `0px -2px 8px rgba(${rgb}, 0.05), 0px -12px 32px rgba(${rgb}, 0.08)` },
  }) as const;

export type Elevation = ReturnType<typeof shadows>;

export const sizes = {
  hairline: StyleSheet.hairlineWidth,
  touch: 44,
  option: 64,
  tile: 52,
  button: 52,
  tabIcon: 24,
  tabBar: 49, // the bottom bar without its safe area, as iOS draws it
  tabPill: 56, // width of the pill behind the icon of the open tab
  icon: 22,
  row: 96, // a word row: one large word with room around it
  swipeAction: 128,
  swipeStart: 20, // horizontal travel before a swipe wins over scrolling
  /** «Слова»: the strip at the right edge that drags the whole screen. No wider than the margin of
   * the word rows, which have swipes of their own; 0 leaves only the pill of the bar there. */
  edgeDrag: spacing.md,
  ring: 32,
  ringStroke: 4,
  border: 2,
  /** The edge of a text field: thin, but never a hairline, so the field reads as one. */
  inputBorder: 1,
  progressBar: 10,
  speaker: 96, // the big replay button of the listening exercise
  speakerIcon: 40,
  feedbackIcon: 28,
  badge: 72, // the summary medal
  badgeIcon: 36,
  avatar: 72,
  iconTile: 32, // the icon of a settings row
  chart: 112, // height of the result history plot
  chartAxis: 44, // room for its percent labels
  chartDot: 4, // radius: an 8 pt marker
  chartLine: 2,
  weekDay: 36, // a day of the streak calendar
  weekDayIcon: 18,
  goalRing: 96,
  goalStroke: 10,
  legendDot: 12,
  /** The word grid: one square per word. Large rounded squares while the base is small; plain
   * small ones for the full base, whose path would otherwise be ≈150 KB per level. */
  grid: { large: { cell: 14, gap: 3, radius: 3 }, small: { cell: 7, gap: 2, radius: 0 }, largeUpTo: 1000 },
} as const;

/**
 * Motion data; the Reanimated side lives in ./motion.ts. Springs use a perceptual duration
 * (ms) and a damping ratio: 1 never overshoots, lower bounces more.
 */
export const motion = {
  duration: { fast: 120, base: 220, slow: 320, count: 700 },
  spring: {
    /** Touch: quick, no overshoot. */
    press: { duration: 160, dampingRatio: 1 },
    /** Things arriving: exercises, panels, progress. A hint of overshoot. */
    gentle: { duration: 420, dampingRatio: 0.82 },
    /** Only right answer, word done, summary. */
    playful: { duration: 480, dampingRatio: 0.5 },
    /** The wrong-answer shake settling back. */
    shake: { duration: 420, dampingRatio: 0.18 },
  },
  pressScale: 0.97,
  pulse: 1.04,
  /** The pill of the bottom bar while a finger holds it. Its lower edge stays, so labels are clear. */
  lift: 1.12,
  shake: 8,
  /** Pause between the summary parts appearing. */
  stagger: 90,
  /** A drag let go faster than this, pt per second, turns the page whatever the distance. */
  fling: 500,
} as const;

export const opacity = { pressedSoft: 0.85, disabled: 0.45 } as const;

/**
 * Manrope for headings, buttons and numbers; Literata (serif) for every English word and
 * exercise prompt; body text stays on the system font.
 */
export const fonts = {
  semibold: 'Manrope_600SemiBold',
  heading: 'Manrope_700Bold',
  word: 'Literata_600SemiBold',
  wordStrong: 'Literata_700Bold',
} as const;

export const typography = {
  /** The word on its own card. */
  wordHero: { fontFamily: fonts.wordStrong, fontSize: 44, lineHeight: 52, letterSpacing: -0.6 },
  /** The word or phrase an exercise asks about. */
  wordDisplay: { fontFamily: fonts.wordStrong, fontSize: 40, lineHeight: 48, letterSpacing: -0.5 },
  /** A word in the list and in the feedback panel. */
  wordList: { fontFamily: fonts.word, fontSize: 34, lineHeight: 42, letterSpacing: -0.4 },
  /** Typed answer: smaller than the prompt so long words fit the field. */
  wordInput: { fontFamily: fonts.word, fontSize: 32 },
  /** Tiles of the assemble exercise. */
  wordTile: { fontFamily: fonts.word, fontSize: 26, lineHeight: 32 },
  /** Words inside a list of something else: summary mistakes, chosen options. */
  wordSmall: { fontFamily: fonts.word, fontSize: 22, lineHeight: 28 },
  /** The score on the test result. */
  score: { fontFamily: fonts.heading, fontSize: 56, lineHeight: 64, fontVariant: ['tabular-nums'] },
  title: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 36, letterSpacing: -0.2 },
  heading: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 24 },
  button: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  /** Counts that change in place: equal-width digits keep them from jumping. */
  counter: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, fontVariant: ['tabular-nums'] },
  /** Answer options and translations: a step above body for reading at arm's length. */
  lead: { fontSize: 19, lineHeight: 26, fontWeight: '500' },
  body: { fontSize: 16, lineHeight: 22 },
  /** Badges and small marks. */
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  /** Tab bar labels, the size of the system ones. */
  tab: { fontFamily: fonts.semibold, fontSize: 10, lineHeight: 13 },
  caption: { fontSize: 13, lineHeight: 18 },
} as const;

/**
 * Dynamic Type stays on everywhere. Words already start large, so they grow at most this much;
 * long ones then shrink to fit their line (WordText) rather than break.
 */
export const fontScale = {
  /** Words start large: they grow at most this much. */
  wordMax: 1.4,
  minFit: 0.5,
  /** Text in a fixed shape: seven calendar columns, the number in the goal ring. */
  compactMax: 1.3,
  /** Every other text grows up to 200% (WCAG 1.4.4); past that the layouts would break. */
  textMax: 2,
} as const;
