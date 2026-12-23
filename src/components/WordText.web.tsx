// The web version of ./WordText.tsx: react-native-web ignores adjustsFontSizeToFit and cut a long word
// off with three dots, so the size is found in ./fit.ts.
import { useImperativeHandle } from 'react';
import type { Text } from 'react-native';

import { AppText } from './AppText';
import { useFit } from './useFit.web';

type Props = Omit<React.ComponentProps<typeof AppText>, 'children' | 'numberOfLines'> & {
  children: string;
  variant: 'wordHero' | 'wordDisplay' | 'wordList' | 'wordTile' | 'wordSmall';
  /** Lines a phrase may take; a single word always takes one. */
  lines?: number;
  english?: boolean;
  ref?: React.Ref<React.ComponentRef<typeof Text>>;
};

export function WordText({ children, lines = 1, english, ref, ...rest }: Props) {
  const most = /\s/.test(children.trim()) ? lines : 1;
  const fitted = useFit(children, rest.variant, most);
  useImperativeHandle(ref, () => fitted.current!, [fitted]);
  return (
    <AppText accessibilityLanguage={english ? 'en-US' : undefined} {...rest} ref={fitted} numberOfLines={most}>
      {children}
    </AppText>
  );
}
