import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { uk } from '../../i18n/uk';
import type { GoalProgress } from '../../learning/progress';
import { fontScale, sizes, spacing } from '../../theme';
import { spring } from '../../theme/motion';
import { useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { LineText } from '../LineText';
import { useCardStyle } from './shared';

const RADIUS = (sizes.goalRing - sizes.goalStroke) / 2;
const LENGTH = 2 * Math.PI * RADIUS;
const CENTER = sizes.goalRing / 2;

const Arc = Animated.createAnimatedComponent(Circle);

export function GoalCard({ goal: { done, goal, reached } }: { goal: GoalProgress }) {
  const card = useCardStyle();
  const { colors } = useTheme();
  const share = Math.min(1, done / Math.max(1, goal));
  const filled = useSharedValue(0);

  useEffect(() => {
    filled.value = withSpring(share, spring('gentle'));
  }, [share, filled]);

  const arc = useAnimatedProps(() => {
    const at = Math.min(1, Math.max(0, filled.value));
    // A round cap would leave a dot on an empty ring.
    return { strokeDashoffset: LENGTH * (1 - at), strokeOpacity: at > 0.001 ? 1 : 0 };
  });

  return (
    <View style={[card, styles.row]} accessible accessibilityLabel={uk.progress.goal.label(done, goal)}>
      <View style={styles.ring}>
        <Svg width={sizes.goalRing} height={sizes.goalRing} style={styles.fromTop}>
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            stroke={colors.surfaceSunken}
            strokeWidth={sizes.goalStroke}
            fill="none"
          />
          <Arc
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            stroke={reached ? colors.success : colors.primary}
            strokeWidth={sizes.goalStroke}
            strokeLinecap="round"
            strokeDasharray={[LENGTH, LENGTH]}
            animatedProps={arc}
            fill="none"
          />
        </Svg>
        <View style={styles.center}>
          {/* The ring has a fixed size: the number grows a little and shrinks to fit inside it. */}
          <LineText variant="title" maxFontSizeMultiplier={fontScale.compactMax}>
            {uk.progress.goal.count(done, goal)}
          </LineText>
        </View>
      </View>
      <View style={styles.text}>
        <AppText variant="heading">{uk.progress.goal.title}</AppText>
        <AppText color={reached ? 'successText' : 'text'}>
          {reached ? uk.progress.goal.reached : uk.progress.goal.left(goal - done)}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {uk.progress.goal.hint}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ring: { width: sizes.goalRing, height: sizes.goalRing },
  // The arc starts at twelve o'clock.
  fromTop: { transform: [{ rotate: '-90deg' }] },
  center: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', padding: sizes.goalStroke + spacing.xs },
  text: { flex: 1, gap: spacing.xs },
});
