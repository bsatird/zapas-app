// Draws what showAlert() asks on the web. The browser's own confirm() has two answers, and the
// import of a backup needs three.
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useStore } from 'zustand';

import { opacity, rounded, sizes, spacing } from '../theme';
import { themed } from '../theme/useTheme';
import { alerts } from './alert.web';
import type { AlertButton } from './alertState';
import { AppText } from './AppText';
import { Button } from './Button';
import { PressableScale } from './PressableScale';

function Answer({ button }: { button: AlertButton }) {
  const styles = useStyles();
  const press = () => alerts.press(button);
  if (button.style !== 'destructive') {
    return <Button label={button.text} variant={button.style === 'cancel' ? 'soft' : 'primary'} onPress={press} />;
  }
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={button.text} onPress={press} style={styles.danger}>
      <AppText variant="button" color="errorText">
        {button.text}
      </AppText>
    </PressableScale>
  );
}

export function AlertHost() {
  const styles = useStyles();
  const open = useStore(alerts.store, (s) => s.open);
  if (!open) return null;
  return (
    <Modal transparent visible onRequestClose={alerts.dismiss}>
      <View style={styles.root}>
        <Pressable accessible={false} tabIndex={-1} onPress={alerts.dismiss} style={styles.veil} />
        <View role="alertdialog" aria-label={open.title} style={styles.card}>
          <AppText variant="heading">{open.title}</AppText>
          <AppText>{open.message}</AppText>
          {open.buttons.map((button) => (
            <Answer key={button.text} button={button} />
          ))}
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: 'center', padding: spacing.lg },
    veil: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg, opacity: opacity.pressedSoft },
    card: {
      padding: spacing.lg,
      gap: spacing.md,
      backgroundColor: colors.surface,
      borderWidth: sizes.hairline,
      borderColor: colors.border,
      ...rounded('lg'),
      ...elevation.float,
    },
    danger: { minHeight: sizes.button, alignItems: 'center', justifyContent: 'center' },
  }),
);
