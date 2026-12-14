import { SymbolView } from 'expo-symbols';
import { StyleSheet } from 'react-native';

import { speakEnglish } from '../../speech/speak';
import { rounded, sizes } from '../../theme';
import { themed, useTheme } from '../../theme/useTheme';
import { PressableScale } from '../PressableScale';

export function SpeakButton({ text, label }: { text: string; label: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => speakEnglish(text)}
      style={styles.button}>
      <SymbolView name="speaker.wave.2.fill" tintColor={colors.primary} size={sizes.icon} />
    </PressableScale>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    button: {
      width: sizes.touch,
      height: sizes.touch,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('pill'),
      backgroundColor: colors.primarySoft,
    },
  }),
);
