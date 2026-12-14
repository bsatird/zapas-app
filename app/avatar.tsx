// The avatar choice, opened by a touch on the avatar in «Профіль»: a preview, the colours and the
// icons. Locked icons are shown with the achievement that opens them. A choice is saved at once.
import { useRouter } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AVATAR_COLORS,
  AVATAR_ICONS,
  avatarOf,
  avatarValue,
  COLOR_IDS,
  isUnlocked,
  type AvatarColor,
  type AvatarIcon,
} from '../src/avatars/catalog';
import { AppText } from '../src/components/AppText';
import { Button } from '../src/components/Button';
import { PressableScale } from '../src/components/PressableScale';
import { Avatar } from '../src/components/profile/Avatar';
import { useData } from '../src/db/DataProvider';
import { uk } from '../src/i18n/uk';
import { rounded, sizes, spacing } from '../src/theme';
import { themed, useTheme } from '../src/theme/useTheme';

const SWATCH = sizes.touch + spacing.sm;

export default function AvatarScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { settings, achievements } = useData();
  const [state, setState] = useState<{ value: string; name: string; earned: ReadonlySet<string> } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    Promise.all([settings.get('avatar'), settings.get('userName'), achievements.list()])
      .then(([value, name, earned]) => setState({ value, name, earned: new Set(earned.map((a) => a.id)) }))
      .catch((error: unknown) => {
        console.error(error);
        setFailed(true);
      });
  }, [settings, achievements]);

  const text = uk.avatar;
  if (!state) {
    return (
      <SafeAreaView style={styles.safe}>
        {failed && <AppText color="errorText">{uk.data.readError}</AppText>}
        <Button label={text.done} onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const current = avatarOf(state.value, state.earned);
  const choose = (icon: AvatarIcon, color: AvatarColor) => {
    const value = avatarValue(icon.id, color);
    setState({ ...state, value });
    setFailed(false);
    settings.set('avatar', value).catch((error: unknown) => {
      console.error(error);
      setFailed(true);
    });
  };

  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="title" accessibilityRole="header">
          {text.title}
        </AppText>
        <View style={styles.preview} accessible accessibilityLabel={text.current(text.icons[current.icon.id], text.colors[current.color])}>
          <Avatar avatar={current} name={state.name} />
        </View>
        {failed && <AppText color="errorText">{uk.profile.notice.save_failed}</AppText>}

        <AppText variant="heading" accessibilityRole="header">
          {text.colorsTitle}
        </AppText>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {COLOR_IDS.map((color) => {
            const selected = color === current.color;
            return (
              <PressableScale
                key={color}
                accessibilityRole="radio"
                accessibilityLabel={text.colors[color]}
                accessibilityState={{ checked: selected }}
                onPress={() => choose(current.icon, color)}
                style={[styles.option, selected && styles.selected]}>
                <View style={[styles.swatch, { backgroundColor: colors[AVATAR_COLORS[color].bg] }]} />
              </PressableScale>
            );
          })}
        </View>

        <AppText variant="heading" accessibilityRole="header">
          {text.iconsTitle}
        </AppText>
        <View style={styles.grid} accessibilityRole="radiogroup">
          {AVATAR_ICONS.map((icon) => {
            const open = isUnlocked(icon, state.earned);
            const selected = icon.id === current.icon.id;
            const lockedBy = icon.unlockedBy && uk.achievements.lockedBy(uk.achievements.names[icon.unlockedBy]);
            return (
              <View key={icon.id} style={styles.cell}>
                <PressableScale
                  accessibilityRole="radio"
                  accessibilityLabel={text.icons[icon.id]}
                  accessibilityHint={open ? undefined : `${text.lockedHint} ${lockedBy}`}
                  accessibilityState={{ checked: selected, disabled: !open }}
                  disabled={!open}
                  onPress={() => choose(icon, current.color)}
                  style={[styles.option, selected && styles.selected]}>
                  {open ? (
                    <Avatar avatar={{ icon, color: current.color }} name={state.name} size={SWATCH} />
                  ) : (
                    <View style={[styles.locked, { width: SWATCH, height: SWATCH }]}>
                      <SymbolView name={icon.symbol as SymbolViewProps['name']} tintColor={colors.textMuted} size={SWATCH / 2} />
                      <View style={styles.lock}>
                        <SymbolView name="lock.fill" tintColor={colors.textMuted} size={sizes.legendDot} />
                      </View>
                    </View>
                  )}
                </PressableScale>
                {!open && (
                  <AppText variant="caption" color="textMuted" style={styles.caption} accessibilityElementsHidden>
                    {lockedBy}
                  </AppText>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View style={styles.bottom}>
        <Button label={text.done} variant="primary" onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    content: { padding: spacing.md, paddingTop: spacing.lg, gap: spacing.md },
    preview: { alignItems: 'center', paddingVertical: spacing.sm },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    cell: { width: SWATCH + spacing.md * 2, alignItems: 'center', gap: spacing.xs },
    option: { padding: spacing.xs, ...rounded('pill'), borderWidth: sizes.inputBorder, borderColor: colors.bg },
    selected: { borderColor: colors.primary },
    swatch: { width: SWATCH, height: SWATCH, ...rounded('pill') },
    locked: { alignItems: 'center', justifyContent: 'center', ...rounded('pill'), backgroundColor: colors.surfaceSunken },
    lock: { position: 'absolute', right: 0, bottom: 0 },
    caption: { textAlign: 'center' },
    bottom: { padding: spacing.md },
  }),
);
