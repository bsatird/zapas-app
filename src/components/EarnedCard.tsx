// What a session or a test earned, on its summary: one card, however many achievements. The
// medal pops like the summary's (07-design-polish: a moment of achievement); with «Зменшити рух»
// it simply stands there. VoiceOver hears it once.
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Achievement } from '../achievements/catalog';
import { achievementNames } from '../achievements/messages';
import { uk } from '../i18n/uk';
import { rounded, sizes, spacing } from '../theme';
import { enter } from '../theme/motion';
import { themed, useTheme } from '../theme/useTheme';
import { AppText } from './AppText';
import { useAnnounce } from './useAnnounce';

export function EarnedCard({ earned, delay = 0 }: { earned: readonly Achievement[]; delay?: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const names = achievementNames(earned);
  const title = earned.length === 1 ? uk.achievements.newOne : uk.achievements.newMany(earned.length);
  useAnnounce(earned.length > 0 && uk.achievements.announce(title, names));
  if (earned.length === 0) return null;
  return (
    <Animated.View entering={enter.rise(delay)} style={styles.card} accessible accessibilityLabel={uk.achievements.announce(title, names)}>
      <Animated.View entering={enter.pop(delay)} style={styles.medal}>
        <SymbolView name="medal.fill" tintColor={colors.primary} size={sizes.feedbackIcon} />
      </Animated.View>
      <View style={styles.texts}>
        <AppText variant="heading">{title}</AppText>
        {names.map((name) => (
          <AppText key={name}>{name}</AppText>
        ))}
      </View>
    </Animated.View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      ...rounded('lg'),
      backgroundColor: colors.surface,
      ...elevation.card,
    },
    medal: {
      width: sizes.iconTile + spacing.md,
      height: sizes.iconTile + spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('pill'),
      backgroundColor: colors.primarySoft,
    },
    texts: { flex: 1, gap: spacing.xxs },
  }),
);
