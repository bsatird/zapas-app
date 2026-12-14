import { StyleSheet } from 'react-native';

import { rounded, sizes, spacing } from '../theme';
import { themed } from '../theme/useTheme';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';

type Props = {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  variant?: 'soft' | 'primary';
  disabled?: boolean;
};

export function Button({ label, onPress, accessibilityLabel, variant = 'soft', disabled }: Props) {
  const styles = useStyles();
  const primary = variant === 'primary';
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      dimmed={disabled}
      onPress={onPress}
      style={[styles.button, primary ? styles.primary : styles.soft, disabled && styles.disabled]}>
      <AppText variant="button" color={primary ? 'onPrimary' : 'text'}>
        {label}
      </AppText>
    </PressableScale>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    button: {
      minHeight: sizes.button,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      ...rounded('md'),
    },
    primary: { backgroundColor: colors.primary, ...elevation.float },
    soft: { backgroundColor: colors.primarySoft },
    // A disabled button lies flat (PressableScale fades it): no shadow under something you cannot press.
    disabled: { boxShadow: [] },
  }),
);
