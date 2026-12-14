// The reminders section of the profile: the switch, the time while it is on, and when iOS does
// not allow notifications, why, with the way to iOS Settings. The switch never shows "on" for
// reminders that will not come.
import { Linking, StyleSheet, View } from 'react-native';

import { uk } from '../../i18n/uk';
import { spacing } from '../../theme';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { SwitchRow, TimeRow } from './rows';

type Props = {
  on: boolean;
  blocked: boolean;
  time: number;
  onSwitch: (on: boolean) => void;
  onTime: (minutes: number) => void;
};

export function ReminderRows({ on, blocked, time, onSwitch, onTime }: Props) {
  const text = uk.profile;
  return (
    <>
      <SwitchRow icon="bell.fill" title={text.reminders} hint={text.remindersHint} value={on} onChange={onSwitch} />
      {on && <TimeRow icon="clock.fill" title={text.reminderTime} minutes={time} onChange={onTime} />}
      {blocked && (
        <View style={styles.blocked}>
          <AppText color="textMuted">{text.remindersBlocked}</AppText>
          <Button
            label={text.openSettings}
            variant="soft"
            onPress={() => {
              Linking.openSettings().catch((error: unknown) => console.warn(error));
            }}
          />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({ blocked: { gap: spacing.sm, paddingBottom: spacing.md } });
