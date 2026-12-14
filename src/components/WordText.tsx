// A word or prompt in one of the large word styles. A single word never breaks in the middle:
// it stays on one line and shrinks if the line is too narrow (extraordinary on a small phone).
// A phrase may wrap between its words, up to `lines`, and shrinks only past that.
import type { Text } from 'react-native';

import { fontScale } from '../theme';
import { AppText } from './AppText';

type Props = Omit<React.ComponentProps<typeof AppText>, 'children' | 'numberOfLines'> & {
  children: string;
  variant: 'wordHero' | 'wordDisplay' | 'wordList' | 'wordTile' | 'wordSmall';
  /** Lines a phrase may take; a single word always takes one. */
  lines?: number;
  english?: boolean;
  ref?: React.Ref<Text>;
};

export function WordText({ children, lines = 1, english, ...rest }: Props) {
  const single = !/\s/.test(children.trim());
  return (
    <AppText
      accessibilityLanguage={english ? 'en-US' : undefined}
      {...rest}
      numberOfLines={single ? 1 : lines}
      adjustsFontSizeToFit
      minimumFontScale={fontScale.minFit}>
      {children}
    </AppText>
  );
}
