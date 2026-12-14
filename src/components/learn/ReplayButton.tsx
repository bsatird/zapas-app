import { SymbolView } from 'expo-symbols';
import { StyleSheet } from 'react-native';

import { uk } from '../../i18n/uk';
import { rounded, sizes } from '../../theme';
import { themed, useTheme } from '../../theme/useTheme';
import { PressableScale } from '../PressableScale';

export function ReplayButton({ onPress, big }: { onPress: () => void; big?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={uk.learn.replay}
      onPress={onPress}
      style={[styles.button, big && styles.big]}>
      <SymbolView
        name="speaker.wave.2.fill"
        tintColor={big ? colors.onPrimary : colors.primary}
        size={big ? sizes.speakerIcon : sizes.icon}
      />
    </PressableScale>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    button: {
      width: sizes.touch,
      height: sizes.touch,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('pill'),
      backgroundColor: colors.primarySoft,
    },
    big: { width: sizes.speaker, height: sizes.speaker, backgroundColor: colors.primary, ...elevation.float },
  }),
);
