// The history of one level as a line: share of right answers, oldest on the left. One
// series, so no legend. A tap on a point names it; the history list below is the table view.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import type { TestAttempt } from '../../db/types';
import { formatMoment, uk } from '../../i18n/uk';
import { fontScale, sizes, spacing } from '../../theme';
import { useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';

const GRID = [1, 0.5, 0];
const INSET = sizes.chartDot + sizes.chartLine; // keeps the end markers inside the plot

const scoreOf = (a: TestAttempt) => uk.quiz.score(a.score, a.total);

export function ResultChart({ series, best }: { series: TestAttempt[]; best: TestAttempt }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const last = series[series.length - 1];
  const shown = series.find((a) => a.id === picked) ?? last;

  const span = Math.max(0, width - INSET * 2);
  const x = (i: number) => INSET + (series.length > 1 ? (span * i) / (series.length - 1) : span / 2);
  const y = (share: number) => INSET + (1 - share) * (sizes.chart - INSET * 2);
  const points = series.map((a, i) => ({ attempt: a, x: x(i), y: y(a.score / a.total) }));

  return (
    <View
      accessible
      accessibilityLabel={uk.quiz.chartLabel(series.length, scoreOf(last), scoreOf(best))}
      style={styles.root}>
      <View style={styles.row}>
        <View style={styles.axis}>
          {GRID.map((share) => (
            <AppText
              key={share}
              variant="caption"
              color="textMuted"
              maxFontSizeMultiplier={fontScale.compactMax}
              numberOfLines={1}
              adjustsFontSizeToFit>
              {uk.quiz.percent(share * 100)}
            </AppText>
          ))}
        </View>
        <View style={styles.plot} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && (
            <>
              <Svg width={width} height={sizes.chart}>
                {GRID.map((share) => (
                  <Line
                    key={share}
                    x1={0}
                    x2={width}
                    y1={y(share)}
                    y2={y(share)}
                    stroke={colors.border}
                    strokeWidth={sizes.hairline}
                  />
                ))}
                <Polyline
                  points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={colors.primary}
                  strokeWidth={sizes.chartLine}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {points.map((p) => (
                  <Circle
                    key={p.attempt.id}
                    cx={p.x}
                    cy={p.y}
                    r={p.attempt.id === shown.id ? sizes.chartDot + sizes.chartLine : sizes.chartDot}
                    fill={colors.primary}
                    stroke={colors.surface}
                    strokeWidth={sizes.chartLine}
                  />
                ))}
              </Svg>
              {/* Full-height strips: easier to hit than the dots. */}
              <View style={styles.hits}>
                {series.map((a) => (
                  <Pressable key={a.id} style={styles.hit} onPress={() => setPicked(a.id)} />
                ))}
              </View>
            </>
          )}
        </View>
      </View>
      <AppText variant="caption" color="textMuted" style={styles.readout}>
        {uk.quiz.point(formatMoment(new Date(shown.takenAt)), scoreOf(shown))}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.xs },
  axis: { width: sizes.chartAxis, height: sizes.chart, justifyContent: 'space-between', alignItems: 'flex-end' },
  plot: { flex: 1, height: sizes.chart },
  hits: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' },
  hit: { flex: 1 },
  readout: { textAlign: 'right' },
});
