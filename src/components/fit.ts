// Shrinks a text of the web version until it fits its box, as adjustsFontSizeToFit does on iOS and
// react-native-web does not. A word is never broken in the middle: the text gets smaller instead.
// Only the DOM is used here, no React Native; the components are WordText.web.tsx and FitText.web.tsx.
import { fontScale } from '../theme';

export type FitBox = Pick<HTMLElement, 'style' | 'scrollWidth' | 'clientWidth' | 'scrollHeight' | 'clientHeight'>;

const STEP = 1;

type Options = {
  /** The smallest share of `base`. */
  least?: number;
  /** The most lines the text may take. Without it the height says nothing: Manrope is taller than its line. */
  lines?: number;
  /** Whether a text of one line is cut off by less than the whole pixels the browser reports. */
  cut?: () => boolean;
};

/** For a text of one line: even half a pixel too much puts three dots in the place of its last letters. */
export function isCut(node: HTMLElement): boolean {
  const range = document.createRange();
  range.selectNodeContents(node);
  return range.getBoundingClientRect().width > node.getBoundingClientRect().width + 0.05;
}

/** `base` is the size the text has when there is room. Returns the size it got. */
export function fitText(node: FitBox, base: number, { least: share = fontScale.minFitWeb, lines, cut }: Options = {}): number {
  const least = base * share;
  const put = (size: number) => {
    const value = `${size}px`;
    if (node.style.fontSize !== value) node.style.fontSize = value;
  };
  const low = () => !lines || node.scrollHeight <= node.clientHeight;
  const fits = () => node.scrollWidth <= node.clientWidth && low() && !cut?.();

  // A word too long for the line must stick out to be noticed, not break.
  if (node.style.overflowWrap !== 'normal') node.style.overflowWrap = 'normal';
  put(base);
  if (fits()) return base;

  // The width tells the size at once; the number of lines has to be tried.
  let size = Math.max(least, Math.min(base - STEP, Math.floor((base * node.clientWidth) / node.scrollWidth)));
  put(size);
  while (!fits() && size > least) {
    size = Math.max(least, size - STEP);
    put(size);
  }
  // Nothing smaller is readable: better a broken word than one that sticks out.
  if (!fits()) node.style.overflowWrap = 'anywhere';
  return size;
}
