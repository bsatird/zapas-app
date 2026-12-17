// Rows of the profile: a switch, a choice of a few options, a time, a fixed value, an action.
import DateTimePicker from '@react-native-community/datetimepicker';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { StyleSheet, Switch, View } from 'react-native';

import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing } from '../../theme';
import { themed, useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { PressZone } from '../navigation/PressZone';
import { PressableScale } from '../PressableScale';

type Icon = SymbolViewProps['name'];

export function Label({ icon, title, hint, danger }: { icon: Icon; title: string; hint?: string; danger?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.label}>
      <View style={[styles.tile, danger && styles.dangerTile]}>
        <SymbolView name={icon} tintColor={danger ? colors.error : colors.primary} size={sizes.icon} />
      </View>
      <View style={styles.texts}>
        <AppText color={danger ? 'errorText' : 'text'}>{title}</AppText>
        {hint && (
          <AppText variant="caption" color="textMuted">
            {hint}
          </AppText>
        )}
      </View>
    </View>
  );
}

type SwitchProps = {
  icon: Icon;
  title: string;
  hint?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
};

export function SwitchRow({ icon, title, hint, value, disabled, onChange }: SwitchProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {/* The switch carries the title and hint: VoiceOver reads them once. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.hidden}>
        <Label icon={icon} title={title} hint={hint} />
      </View>
      <PressZone>
        <Switch
          accessibilityLabel={title}
          accessibilityHint={hint}
          value={value}
          disabled={disabled}
          onValueChange={onChange}
          trackColor={{ true: colors.primary, false: colors.borderStrong }}
          ios_backgroundColor={colors.borderStrong}
        />
      </PressZone>
    </View>
  );
}

export type Choice<T> = { value: T; label: string };

type ChoiceProps<T> = {
  icon: Icon;
  title: string;
  options: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
};

export function ChoiceRow<T extends string | number>({ icon, title, options, value, onChange }: ChoiceProps<T>) {
  const styles = useStyles();
  return (
    <View style={styles.choice}>
      <Label icon={icon} title={title} />
      <PressZone style={styles.track}>
        {options.map((option) => (
          <PressableScale
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: option.value === value }}
            accessibilityLabel={uk.profile.choice(title, option.label)}
            onPress={() => onChange(option.value)}
            style={[styles.chip, option.value === value && styles.selected]}>
            <AppText variant="counter" color={option.value === value ? 'onPrimary' : 'textMuted'}>
              {option.label}
            </AppText>
          </PressableScale>
        ))}
      </PressZone>
    </View>
  );
}

type TimeProps = { icon: Icon; title: string; minutes: number; onChange: (minutes: number) => void };

/** The iOS compact time picker: a small pill that opens the wheel. The native picker does not take
 * the label, so VoiceOver reads the title first and then the time. */
export function TimeRow({ icon, title, minutes, onChange }: TimeProps) {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const value = new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
  return (
    <View style={styles.row}>
      <View style={styles.hidden}>
        <Label icon={icon} title={title} />
      </View>
      <PressZone>
        <DateTimePicker
          mode="time"
          display="compact"
          locale="uk-UA"
          value={value}
          themeVariant={scheme}
          accentColor={colors.primary}
          accessibilityLabel={title}
          onValueChange={(_, date) => onChange(date.getHours() * 60 + date.getMinutes())}
        />
      </PressZone>
    </View>
  );
}

export function ValueRow({ icon, title, value }: { icon: Icon; title: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.row} accessible>
      <Label icon={icon} title={title} />
      <AppText color="textMuted">{value}</AppText>
    </View>
  );
}

type ActionProps = {
  icon: Icon;
  title: string;
  hint?: string;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

export function ActionRow({ icon, title, hint, danger, disabled, onPress }: ActionProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      dimmed={disabled}
      scale={false}
      onPress={onPress}
      style={styles.row}>
      <Label icon={icon} title={title} hint={hint} danger={danger} />
      <SymbolView name="chevron.right" tintColor={colors.textMuted} size={sizes.legendDot} />
    </PressableScale>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: sizes.option, paddingVertical: spacing.sm },
    hidden: { flex: 1 },
    label: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    texts: { flex: 1 },
    tile: {
      width: sizes.iconTile,
      height: sizes.iconTile,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('sm'),
      backgroundColor: colors.primarySoft,
    },
    dangerTile: { backgroundColor: colors.errorSoft },
    choice: { gap: spacing.sm, paddingVertical: spacing.md },
    track: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, padding: spacing.xs, ...rounded('md'), backgroundColor: colors.surfaceSunken },
    chip: {
      flexGrow: 1,
      minWidth: sizes.touch,
      minHeight: sizes.touch,
      alignItems: 'center',
      justifyContent: 'center',
      ...rounded('sm'),
    },
    selected: { backgroundColor: colors.primary },
  }),
);
