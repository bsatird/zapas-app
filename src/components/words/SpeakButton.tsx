import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { speakEnglish } from '../../speech/speak';
import { rounded, sizes } from '../../theme';
import { themed, useTheme } from '../../theme/useTheme';
import { PressableScale } from '../PressableScale';

/** `voice` is for the voice choice only: elsewhere the saved one reads. */
export function SpeakButton({ text, label, voice }: { text: string; label: string; voice?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => speakEnglish(text, voice)}
      style={styles.button}>
      <SymbolView name="speaker.wave.2.fill" tintColor={colors.primary} size={sizes.icon} />
    </PressableScale>
  );
}

/** The same button as a picture: for a row that only shows (WordRowCopy). */
export function SpeakIcon() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.button}>
      <SymbolView name="speaker.wave.2.fill" tintColor={colors.primary} size={sizes.icon} />
    </View>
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
