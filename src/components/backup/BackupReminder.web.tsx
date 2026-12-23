// A quiet card above «Прогрес» when a copy of the progress is due (src/backup/reminder.ts).
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useStore } from 'zustand';

import manifest from '../../../assets/db/words.manifest.json';
import { backupFiles } from '../../backup/files';
import { copyMarks } from '../../backup/marks';
import { createReminderModel } from '../../backup/reminderModel';
import { useData } from '../../db/DataProvider';
import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing } from '../../theme';
import { themed, useTheme } from '../../theme/useTheme';
import { AppIcon } from '../AppIcon';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { useReadOnShow } from '../navigation/useReadOnShow';
import { PressableScale } from '../PressableScale';

export function BackupReminder() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { progress, stats, userData, schemaVersion } = useData();
  const [model] = useState(() =>
    createReminderModel({
      progress,
      stats,
      userData,
      files: backupFiles,
      marks: copyMarks,
      schemaVersion,
      contentVersion: manifest.content_version,
      now: () => new Date(),
    }),
  );
  const due = useStore(model, (s) => s.due);
  const busy = useStore(model, (s) => s.busy);
  const failed = useStore(model, (s) => s.failed);
  const { check, save, dismiss } = model.getState();

  // A copy may have been saved on «Профіль» meanwhile.
  useReadOnShow(check);

  if (!due) return null;
  const text = uk.backupReminder;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <AppText variant="heading" style={styles.title}>
          {text.title}
        </AppText>
        <PressableScale accessibilityRole="button" accessibilityLabel={text.close} onPress={dismiss} style={styles.close}>
          <AppIcon name="xmark" tintColor={colors.textMuted} size={sizes.icon} />
        </PressableScale>
      </View>
      <AppText color="textMuted">{text.body}</AppText>
      <Button label={text.save} disabled={busy} onPress={save} />
      {failed && <AppText color="errorText">{uk.profile.notice.export_failed}</AppText>}
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    card: { padding: spacing.md, gap: spacing.sm, ...rounded('lg'), backgroundColor: colors.surface, ...elevation.card },
    head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    title: { flex: 1 },
    close: { width: sizes.touch, height: sizes.touch, alignItems: 'center', justifyContent: 'center' },
  }),
);
