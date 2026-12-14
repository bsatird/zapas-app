import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { uk } from '../../i18n/uk';
import type { WeekDay } from '../../learning/progress';
import { fontScale, rounded, sizes, spacing } from '../../theme';
import { enter } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { dayShapes } from './dayShapes';
import { useCardStyle } from './shared';

export function StreakCard({ streak, week }: { streak: number; week: WeekDay[] }) {
  const card = useCardStyle();
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={card}>
      <View style={styles.count} accessible accessibilityLabel={`${streak} ${uk.progress.streak.days(streak)}`}>
        <SymbolView
          name="flame.fill"
          tintColor={streak > 0 ? colors.accentStrong : colors.textMuted}
          size={sizes.feedbackIcon}
        />
        <AppText variant="score">{streak}</AppText>
        <AppText variant="heading" style={styles.days}>
          {uk.progress.streak.days(streak)}
        </AppText>
      </View>
      <View style={styles.week}>
        {week.map((day, index) => (
          <Day key={day.date} day={day} index={index} />
        ))}
      </View>
      {streak === 0 && <AppText color="textMuted">{uk.progress.streak.start}</AppText>}
    </View>
  );
}

// The week starts on Monday, so the position in it is the weekday.
function Day({ day: { done, when }, index }: { day: WeekDay; index: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const today = when === 'today';
  return (
    <View
      style={styles.day}
      accessible
      accessibilityLabel={uk.progress.streak.day(uk.progress.streak.weekdayNames[index], done, when)}>
      <View
        style={[
          styles.circle,
          when === 'past' && styles.missed,
          when === 'future' && styles.future,
          today && styles.today,
          done && styles.done,
        ]}>
        {done && (
          <Animated.View entering={today ? enter.pop() : undefined}>
            <SymbolView name="checkmark" tintColor={colors.onPrimary} size={sizes.weekDayIcon} weight="bold" />
          </Animated.View>
        )}
      </View>
      <AppText
        variant={today ? 'label' : 'caption'}
        color={today ? 'text' : 'textMuted'}
        maxFontSizeMultiplier={fontScale.compactMax}
        numberOfLines={1}>
        {uk.progress.streak.weekdays[index]}
      </AppText>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    count: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm },
    days: { flexShrink: 1 },
    week: { flexDirection: 'row' },
    day: { flex: 1, alignItems: 'center', gap: spacing.xs },
    circle: {
      width: sizes.weekDay,
      height: sizes.weekDay,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('pill'),
      borderWidth: sizes.border,
      borderColor: 'transparent',
    },
    ...dayShapes(colors),
  }),
);
