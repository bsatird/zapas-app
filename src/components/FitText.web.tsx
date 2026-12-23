// The web version of ./FitText.tsx.
import { StyleSheet } from 'react-native';

import { AppText } from './AppText';
import { useFit } from './useFit.web';

type Props = Omit<React.ComponentProps<typeof AppText>, 'ref'>;

export function FitText({ style, ...rest }: Props) {
  const ref = useFit(rest.children, rest.variant ?? 'body');
  return <AppText {...rest} ref={ref} style={[style, styles.shrinks]} />;
}

// In a row a browser keeps a text as wide as its longest word, whatever the row has room for.
const styles = StyleSheet.create({ shrinks: { minWidth: 0 } });
