// The «Досягнення» tab of «Прогрес»: all of them by group, the earned first in their group's order,
// the rest with how far they are. One VoiceOver element per achievement.
import { useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { GROUPS } from '../../achievements/catalog';
import type { AchievementView } from '../../achievements/service';
import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing } from '../../theme';
import { themed, useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { useMotivation } from '../MotivationProvider';
import { useCardStyle } from './shared';

function Item({ view }: { view: AchievementView }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { achievement, earned, current, target } = view;
  const text = uk.achievements;
  const name = text.names[achievement.id];
  const condition = text.condition(achievement.metric, achievement.target);
  const shown = Math.min(current, target);
  const measurable = Number.isFinite(target);
  return (
    <View
      accessible
      accessibilityLabel={text.label(name, condition, earned, shown, measurable ? target : 0)}
      style={styles.item}>
      <View style={[styles.medal, earned ? styles.earned : styles.locked]}>
        <SymbolView
          name={earned ? 'medal.fill' : 'medal'}
          tintColor={earned ? colors.primary : colors.textMuted}
          size={sizes.icon}
        />
      </View>
      <View style={styles.texts}>
        <AppText variant="button" color={earned ? 'text' : 'textMuted'}>
          {name}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {condition}
        </AppText>
        {!earned && measurable && (
          <View style={styles.row}>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${(shown / target) * 100}%` }]} />
            </View>
            <AppText variant="caption" color="textMuted">
              {text.progress(shown, target)}
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}

export function AchievementsList() {
  const card = useCardStyle();
  const styles = useStyles();
  const { colors } = useTheme();
  const motivation = useMotivation();
  const [views, setViews] = useState<AchievementView[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      await motivation.checkAchievements(); // anything new still shows as the toast
      setViews(await motivation.achievements.overview());
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
  }, [motivation]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (failed) {
    return (
      <View style={styles.center}>
        <AppText color="errorText">{uk.data.readError}</AppText>
        <Button label={uk.data.retry} onPress={load} />
      </View>
    );
  }
  if (!views) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
        <AppText color="textMuted">{uk.achievements.loading}</AppText>
      </View>
    );
  }

  const earned = views.filter((v) => v.earned).length;
  return (
    <>
      <View style={card}>
        <AppText variant="heading">{uk.achievements.earnedCount(earned, views.length)}</AppText>
        <AppText variant="caption" color="textMuted">
          {uk.achievements.learnedNote}
        </AppText>
      </View>
      {GROUPS.map((group) => {
        const items = views.filter((v) => v.achievement.group === group);
        return (
          <View key={group} style={card}>
            <AppText variant="heading" accessibilityRole="header">
              {uk.achievements.groups[group]}
            </AppText>
            {[...items.filter((v) => v.earned), ...items.filter((v) => !v.earned)].map((view) => (
              <Item key={view.achievement.id} view={view} />
            ))}
          </View>
        );
      })}
    </>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    center: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
    item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.touch, paddingVertical: spacing.xs },
    medal: {
      width: sizes.iconTile + spacing.sm,
      height: sizes.iconTile + spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('pill'),
    },
    earned: { backgroundColor: colors.primarySoft },
    locked: { backgroundColor: colors.surfaceSunken },
    texts: { flex: 1, gap: spacing.xxs },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    track: { flex: 1, height: sizes.progressBar / 2, ...rounded('pill'), backgroundColor: colors.surfaceSunken, overflow: 'hidden' },
    fill: { height: '100%', ...rounded('pill'), backgroundColor: colors.primary },
  }),
);
