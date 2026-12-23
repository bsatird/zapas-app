// The web version of ./LineText.tsx.
import { AppText } from './AppText';
import { useFit } from './useFit.web';

type Props = Omit<React.ComponentProps<typeof AppText>, 'children' | 'numberOfLines' | 'ref'> & { children: string };

export function LineText({ children, ...rest }: Props) {
  const ref = useFit(children, rest.variant ?? 'body', 1);
  return (
    <AppText {...rest} ref={ref} numberOfLines={1}>
      {children}
    </AppText>
  );
}
