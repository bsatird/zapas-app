/// <reference types="node" />
// docs/07-design-polish.md, «Зменшити рух»: every animation outside src/theme is built from
// src/theme/motion.ts, so that each one follows "Reduce Motion". This finds one that is not.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(__dirname, '../..');

const RULES: { name: string; bad: RegExp }[] = [
  // withSpring(value, spring('…')) and withTiming(value, timing(…)): the config is the 2nd argument.
  // The look-ahead stops at the next with…( call, so one call cannot borrow another's config.
  { name: 'withSpring without spring()', bad: /withSpring\((?!(?:(?!with[A-Z])[^;])*?,\s*spring\()/ },
  { name: 'withTiming without timing()', bad: /withTiming\((?!(?:(?!with[A-Z])[^;])*?,\s*timing\()/ },
  { name: 'reduceMotion set by hand', bad: /\breduceMotion\s*[:(]/ },
  { name: 'modal animation that ignores Reduce Motion', bad: /animationType=("(slide|fade)"|\{(?![^}]*\breduced\b))/ },
  { name: 'withDecay or withRepeat', bad: /\bwith(Decay|Repeat)\(/ },
  { name: 'layout transition not from motion.ts', bad: /\blayout=\{(?!\s*settle\(\))/ },
  { name: 'the old Animated or LayoutAnimation', bad: /\b(LayoutAnimation|Animated\.(timing|spring|decay))\b/ },
];

/** Rules `text` breaks, by name. Calls may span lines: they are joined first. */
export function motionViolations(text: string): string[] {
  const flat = text.replace(/\r?\n\s*/g, ' ');
  const found = RULES.filter((rule) => rule.bad.test(flat)).map((rule) => rule.name);
  // entering={…} / exiting={…}: every branch of a condition is from motion.ts or nothing.
  const layoutValues = [...flat.matchAll(/\b(?:entering|exiting)=\{([^}]*)\}/g)].map((m) => m[1]);
  const fromMotion = (branch: string) => /^\s*((enter|exit)\.\w+\(.*\)|undefined)\s*$/.test(branch);
  const bad = layoutValues.some((value) => {
    const branches = value.includes('?') ? value.slice(value.indexOf('?') + 1).split(':') : [value];
    return !branches.every(fromMotion);
  });
  return bad ? [...found, 'layout animation not from motion.ts'] : found;
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('the scanner', () => {
  it.each([
    "value.value = withSpring(1, { duration: 300 });",
    "value.value = withTiming(1);",
    "value.value = withRepeat(withTiming(1, timing(100)), 3);",
    "<Animated.View entering={FadeIn} />",
    "<Animated.View exiting={FadeOut.duration(100)} />",
    "<Animated.View layout={LinearTransition} />",
    "LayoutAnimation.easeInEaseOut();",
    "withSequence(withTiming(a, { duration: 100 }), withTiming(b, timing(100)));",
    "<Animated.View entering={x ? enter.pop() : FadeIn} />",
    "value.value = withSpring(1, { ...spring('press'), reduceMotion: ReduceMotion.Never });",
    '<Modal visible animationType="slide">',
  ])('finds %s', (line) => {
    expect(motionViolations(line)).not.toEqual([]);
  });

  it.each([
    "pressed.value = withSpring(1, spring('press'));",
    "frame.value = withTiming(tone, timing(motion.duration.base));",
    "withSequence(withTiming(motion.pulse, timing(motion.duration.fast)), withSpring(1, spring('playful')))",
    "fill.value = withDelay(at(4), withSpring(share(now), spring('gentle')));",
    "<Animated.View entering={enter.pop()} exiting={exit.fade()} layout={settle()} />",
    "<Animated.View entering={right ? enter.pop() : enter.fade()} />",
    "<Animated.View entering={today ? enter.pop() : undefined} />",
    "<Animated.View entering={result.correct ? enter.pop(motion.stagger) : undefined} />",
    "<Animated.View entering={enter.rise(at(1))} />",
    '<Modal visible animationType={reduced ? "fade" : "slide"}>',
  ])('accepts %s', (line) => {
    expect(motionViolations(line)).toEqual([]);
  });
});

test('every animation outside src/theme comes from motion.ts', () => {
  const found = [...sources(join(root, 'src')), ...sources(join(root, 'app'))]
    .filter((path) => !relative(root, path).startsWith(join('src', 'theme')))
    .flatMap((path) => motionViolations(readFileSync(path, 'utf-8')).map((rule) => `${relative(root, path)}: ${rule}`));
  expect(found).toEqual([]);
});
