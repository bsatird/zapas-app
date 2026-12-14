import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { uk } from '../../i18n/uk';
import { sizes } from '../../theme';
import { useTheme } from '../../theme/useTheme';

const RADIUS = (sizes.ring - sizes.ringStroke) / 2;
const LENGTH = 2 * Math.PI * RADIUS;
const CENTER = sizes.ring / 2;

export function StageRing({ done, total }: { done: number; total: number }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityLabel={uk.words.step(done, total)}>
      <Svg width={sizes.ring} height={sizes.ring}>
        <Circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          stroke={colors.primarySoft}
          strokeWidth={sizes.ringStroke}
          fill="none"
        />
        {done > 0 && (
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            stroke={colors.accentStrong}
            strokeWidth={sizes.ringStroke}
            strokeLinecap="round"
            strokeDasharray={[(LENGTH * done) / total, LENGTH]}
            // Start at twelve o'clock.
            transform={`rotate(-90 ${CENTER} ${CENTER})`}
            fill="none"
          />
        )}
      </Svg>
    </View>
  );
}
