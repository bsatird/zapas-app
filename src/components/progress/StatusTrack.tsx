// A bar of known and learning words over the whole group; the rest of the track is "new".
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { rounded, sizes } from '../../theme';
import { spring } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import { STATUS_COLOR } from './shared';

type Props = { known: number; learning: number; total: number };

export function StatusTrack({ known, learning, total }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.track}>
      <Segment share={known / Math.max(1, total)} color={colors[STATUS_COLOR.known]} />
      <Segment share={learning / Math.max(1, total)} color={colors[STATUS_COLOR.learning]} />
    </View>
  );
}

function Segment({ share, color }: { share: number; color: string }) {
  const styles = useStyles();
  const value = useSharedValue(0);
  useEffect(() => {
    value.value = withSpring(share, spring('gentle'));
  }, [share, value]);
  const width = useAnimatedStyle(() => ({ width: `${Math.max(0, value.value) * 100}%` }));
  // A handful of words out of thousands must still be seen.
  return <Animated.View style={[{ backgroundColor: color }, share > 0 && styles.visible, width]} />;
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      height: sizes.progressBar,
      overflow: 'hidden',
      ...rounded('pill'),
      backgroundColor: colors.surfaceSunken,
    },
    visible: { minWidth: sizes.border },
  }),
);
