// Above the tab bar, one at a time: a new version is ready, the address has changed, or how to install the
// app. Also downloads the recordings of the words in «Вивчаю» quietly.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useStore } from 'zustand';

import { uk } from '../../i18n/uk';
import { closeHint, currentHint } from '../../offline/hints.web';
import { movedTo } from '../../offline/moved';
import { updates, voice } from '../../offline/start.web';
import type { Updates } from '../../offline/updates';
import { rounded, sizes, spacing } from '../../theme';
import { enter, exit } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import { AppIcon } from '../AppIcon';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { useBarSpace } from '../navigation/useBarSpace';
import { PressableScale } from '../PressableScale';
import { useAnnounce } from '../useAnnounce';
import { useWordsState } from '../words/WordsProvider';

type NoticeProps = {
  title: string;
  body: string;
  closeLabel: string;
  onClose: () => void;
  action?: { label: string; disabled: boolean; onPress: () => void };
};

function Notice({ title, body, closeLabel, onClose, action }: NoticeProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const bar = useBarSpace();
  useAnnounce(title);
  return (
    <Animated.View
      entering={enter.rise()}
      exiting={exit.fade()}
      style={[styles.card, { bottom: bar.height + spacing.md }]}>
      <View style={styles.head}>
        <AppText variant="heading" style={styles.title}>
          {title}
        </AppText>
        <PressableScale accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose} style={styles.close}>
          <AppIcon name="xmark" tintColor={colors.textMuted} size={sizes.icon} />
        </PressableScale>
      </View>
      <AppText color="textMuted">{body}</AppText>
      {action && <Button variant="primary" {...action} />}
    </Animated.View>
  );
}

function UpdateNotice({ updates }: { updates: Updates }) {
  const updating = useStore(updates.store, (s) => s.updating);
  const { title, body, apply, applying, close } = uk.update;
  return (
    <Notice
      title={title}
      body={body}
      closeLabel={close}
      onClose={updates.dismiss}
      action={{ label: updating ? applying : apply, disabled: updating, onPress: updates.apply }}
    />
  );
}

function InstallNotice() {
  const [hint, setHint] = useState(currentHint);
  const started = useWordsState((s) => s.rows.size > 0);
  if (!hint) return null;
  const { install, openInSafari } = uk;
  const { title, close } = hint === 'install' ? install : openInSafari;
  // An app on the Home Screen has a storage of its own.
  const body = hint === 'safari' ? openInSafari.body : started ? `${install.body}\n\n${install.progress}` : install.body;
  const onClose = () => {
    closeHint(hint);
    setHint(null);
  };
  return <Notice title={title} body={body} closeLabel={close} onClose={onClose} />;
}

const newAddress = typeof window === 'undefined' ? null : movedTo(window.location.hostname);
let movedClosed = false; // until the app is opened again: here is the only place that tells

function HomeNotice() {
  const [closed, setClosed] = useState(movedClosed);
  if (!newAddress) return <InstallNotice />;
  if (closed) return null;
  const onClose = () => {
    movedClosed = true;
    setClosed(true);
  };
  const { title, body, close } = uk.moved;
  return <Notice title={title} body={body(newAddress)} closeLabel={close} onClose={onClose} />;
}

function useLearningWordsKept() {
  const rows = useWordsState((s) => s.rows);
  useEffect(() => {
    const keep = () => {
      if (document.visibilityState !== 'visible') return;
      void voice?.keep([...rows.values()].filter((row) => row.status === 'learning').map((row) => row.wordId));
    };
    keep();
    window.addEventListener('online', keep);
    document.addEventListener('visibilitychange', keep);
    return () => {
      window.removeEventListener('online', keep);
      document.removeEventListener('visibilitychange', keep);
    };
  }, [rows]);
}

export function OfflineNotices() {
  useLearningWordsKept();
  // The «Скасувати» of the words tab is in the same place and gone in a moment.
  const toast = useWordsState((s) => s.undo !== null || s.actionFailed);
  if (toast) return null;
  return updates ? <WithUpdates updates={updates} /> : <HomeNotice />;
}

function WithUpdates({ updates }: { updates: Updates }) {
  const available = useStore(updates.store, (s) => s.available);
  return available ? <UpdateNotice updates={updates} /> : <HomeNotice />;
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    card: {
      position: 'absolute',
      left: spacing.md,
      right: spacing.md,
      padding: spacing.md,
      gap: spacing.sm,
      ...rounded('lg'),
      borderWidth: sizes.hairline,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      ...elevation.float,
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    title: { flex: 1 },
    close: { width: sizes.touch, height: sizes.touch, alignItems: 'center', justifyContent: 'center' },
  }),
);
