// One of the four options of a choice exercise, in the training session and in the test.
// After the answer the right one is marked, a wrong pick too, and the others step back.
import { SymbolView } from 'expo-symbols';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { uk } from '../i18n/uk';
import { rounded, sizes, spacing } from '../theme';
import { enter } from '../theme/motion';
import { themed, useTheme } from '../theme/useTheme';
import { AppText } from './AppText';
import { Reaction } from './learn/Reaction';
import { PressableScale } from './PressableScale';
import { WordText } from './WordText';

type Props = {
  text: string;
  english?: boolean; // an English word, not a translation
  answered: boolean;
  right: boolean; // only once answered
  chosen: boolean;
  onPress: () => void;
};

export function AnswerOption({ text, english, answered, right, chosen, onPress }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const wrong = answered && !right && chosen;
  return (
    <Reaction kind={right ? 'right' : wrong ? 'wrong' : null}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={text}
        // The English voice only until the answer adds a Ukrainian note.
        accessibilityLanguage={english && !answered ? 'en-US' : undefined}
        accessibilityValue={
          right ? { text: uk.learn.correctOption } : wrong ? { text: uk.learn.wrongOption } : undefined
        }
        accessibilityState={{ disabled: answered, selected: chosen }}
        disabled={answered}
        dimmed={answered && !right && !wrong}
        onPress={onPress}
        style={[
          styles.option,
          right && styles.right,
          wrong && styles.wrong,
          answered && !right && !wrong && styles.flat,
        ]}>
        {english ? (
          <WordText variant="wordSmall" style={styles.text}>
            {text}
          </WordText>
        ) : (
          <AppText variant="lead" style={styles.text}>
            {text}
          </AppText>
        )}
        {(right || wrong) && (
          <Animated.View entering={right ? enter.pop() : enter.fade()}>
            <SymbolView
              name={right ? 'checkmark.circle.fill' : 'xmark.circle.fill'}
              tintColor={right ? colors.success : colors.error}
              size={sizes.icon}
            />
          </Animated.View>
        )}
      </PressableScale>
    </Reaction>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    option: {
      minHeight: sizes.option,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.md + spacing.xs,
      ...rounded('lg'),
      borderWidth: sizes.border,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      ...elevation.card,
    },
    text: { flex: 1 },
    right: { borderColor: colors.success, backgroundColor: colors.successSoft },
    wrong: { borderColor: colors.error, backgroundColor: colors.errorSoft },
    // The other options step back: dimmed (PressableScale) and flat.
    flat: { boxShadow: [] },
  }),
);
