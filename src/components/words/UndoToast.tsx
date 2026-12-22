import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { isScreenReaderOn } from '../../feedback/support';
import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing } from '../../theme';
import { enter, exit } from '../../theme/motion';
import { themed } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { PressableScale } from '../PressableScale';
import { useAnnounce } from '../useAnnounce';
import { useWordsState } from './WordsProvider';

const SHOWN_MS = 4000;

/** "Undo" for the last status change, and the message when a change could not be saved. */
export function UndoToast({ announce = true }: { announce?: boolean }) {
  const styles = useStyles();
  const undo = useWordsState((s) => s.undo);
  const failed = useWordsState((s) => s.actionFailed);
  const undoLast = useWordsState((s) => s.undoLast);
  const dismissUndo = useWordsState((s) => s.dismissUndo);
  const dismissError = useWordsState((s) => s.dismissError);
  useAnnounce(announce && failed && uk.words.actionFailed);

  useEffect(() => {
    if (!undo) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    if (announce) AccessibilityInfo.announceForAccessibility(uk.words.undone[undo.kind](undo.word));
    // With VoiceOver the button stays until the next action: 4 s is too short to reach it.
    isScreenReaderOn().then((reader) => {
      if (!cancelled && !reader) timer = setTimeout(dismissUndo, SHOWN_MS);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [undo, dismissUndo, announce]);

  if (!undo && !failed) return null;
  return (
    <Animated.View entering={enter.rise()} exiting={exit.fade()} style={styles.toast}>
      <AppText color="onPrimary" style={styles.text}>
        {failed ? uk.words.actionFailed : undo && uk.words.undone[undo.kind](undo.word)}
      </AppText>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={failed ? uk.words.dismiss : uk.words.undo}
        onPress={failed ? dismissError : undoLast}
        style={styles.button}>
        <AppText variant="button" color="primarySoft">
          {failed ? uk.words.dismiss : uk.words.undo}
        </AppText>
      </PressableScale>
    </Animated.View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    toast: {
      position: 'absolute',
      left: spacing.md,
      right: spacing.md,
      bottom: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingLeft: spacing.md + spacing.xs,
      ...rounded('lg'),
      backgroundColor: colors.text,
      ...elevation.float,
    },
    text: { flex: 1, paddingVertical: spacing.md },
    button: { minHeight: sizes.touch, justifyContent: 'center', paddingHorizontal: spacing.md },
  }),
);
