// A drawn avatar: a coloured circle with the first letter of the name or an icon. Without a name the
// letter avatar shows a person.
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { AVATAR_COLORS, type Avatar as AvatarValue } from '../../avatars/catalog';
import { fontScale, rounded, sizes } from '../../theme';
import { useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';

type Props = { avatar: AvatarValue; name: string; size?: number };

export function Avatar({ avatar, name, size = sizes.avatar }: Props) {
  const { colors } = useTheme();
  const { bg, fg } = AVATAR_COLORS[avatar.color];
  const initial = Array.from(name)[0]?.toLocaleUpperCase('uk-UA');
  const symbol = avatar.icon.symbol ?? (initial ? null : 'person.fill');
  return (
    <View style={[styles.circle, { width: size, height: size, backgroundColor: colors[bg] }]}>
      {symbol ? (
        <SymbolView name={symbol as SymbolViewProps['name']} tintColor={colors[fg]} size={size / 2} />
      ) : (
        <AppText variant="title" color={fg} maxFontSizeMultiplier={fontScale.compactMax}>
          {initial}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', ...rounded('pill') },
});
