import { Text } from 'react-native';

import { fontScale, typography, type ColorName } from '../theme';
import { textRoom } from '../theme/textRoom';
import { useTheme } from '../theme/useTheme';

type Props = React.ComponentProps<typeof Text> & {
  variant?: keyof typeof typography;
  color?: ColorName;
};

export function AppText({ variant = 'body', color = 'text', style, ...rest }: Props) {
  const { colors } = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={variant.startsWith('word') ? fontScale.wordMax : fontScale.textMax}
      {...rest}
      style={[typography[variant], { color: colors[color] }, textRoom(variant, rest.numberOfLines), style]}
    />
  );
}
