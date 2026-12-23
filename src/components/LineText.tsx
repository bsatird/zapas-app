// A short text in a fixed shape (the number in the goal ring, a label of a chart axis): one line
// that shrinks to fit. A browser does not do that, so the web version is ./LineText.web.tsx.
import { AppText } from './AppText';

type Props = Omit<React.ComponentProps<typeof AppText>, 'children' | 'numberOfLines' | 'ref'> & { children: string };

export function LineText(props: Props) {
  return <AppText {...props} numberOfLines={1} adjustsFontSizeToFit />;
}
