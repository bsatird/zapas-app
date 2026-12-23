// The height of the bottom bar, for the bar itself and for what stands right above it.
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { barSpace } from '../../navigation/barSpace';
import { sizes } from '../../theme';
import { barExtras } from './barExtras';

export function useBarSpace() {
  const { bottom } = useSafeAreaInsets();
  return barSpace(bottom, sizes.tabBar, barExtras);
}
