import { StyleSheet, View } from 'react-native';

import { uk } from '../i18n/uk';
import { spacing } from '../theme';
import { themed } from '../theme/useTheme';
import { AppText } from './AppText';
import { Button } from './Button';
import { OpenInSafari } from './offline/OpenInSafari';

export function DataError({ otherTab, onRetry }: { otherTab: boolean; onRetry: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.root}>
      <AppText color="errorText">{otherTab ? uk.data.otherTab : uk.data.openError}</AppText>
      <Button label={uk.data.retry} onPress={onRetry} />
      <OpenInSafari />
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.lg,
      gap: spacing.md,
      backgroundColor: colors.bg,
    },
  }),
);
