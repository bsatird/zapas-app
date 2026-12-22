// The journal of speech on the screen: two small buttons over the app and a panel with the lines
// and the switches (src/speech/speechLog.web.ts, docs/19-pwa-speech.md).
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import { uk } from '../i18n/uk';
import { clearLog, logText, markHeard, remove, speechLog, SUSPECTS, turnLog } from '../speech/speechLog.web';
import { rounded, sizes, spacing } from '../theme';
import { themed } from '../theme/useTheme';
import { AppText } from './AppText';
import { Button } from './Button';
import { PressableScale } from './PressableScale';
import { Section } from './profile/Section';
import { SwitchRow } from './profile/rows';

const text = uk.speechLog;

/** On its own: every tap adds a line, and a switch drawn anew in the middle of its tap loses it. */
function Lines() {
  const lines = useStore(speechLog, (s) => s.lines);
  return (
    <AppText variant="caption" color="textMuted" selectable>
      {lines.join('\n') || text.empty}
    </AppText>
  );
}

function Panel({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const removed = useStore(speechLog, (s) => s.removed);
  const [copied, setCopied] = useState<boolean | null>(null);

  // Asked for inside the tap itself: Safari allows the clipboard only then.
  const copy = () => navigator.clipboard.writeText(logText()).then(() => setCopied(true), () => setCopied(false));

  return (
    <Modal visible onRequestClose={onClose}>
      <ScrollView
        style={styles.panel}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }]}>
        <AppText variant="title" accessibilityRole="header">
          {text.title}
        </AppText>
        <Button label={text.copy} variant="primary" onPress={copy} />
        {copied !== null && <AppText color={copied ? 'successText' : 'errorText'}>{copied ? text.copied : text.copyFailed}</AppText>}
        <Button label={text.close} onPress={onClose} />
        <Section title={text.switchesTitle}>
          {SUSPECTS.map((suspect) => (
            <SwitchRow
              key={suspect}
              icon="waveform"
              title={text.without[suspect].title}
              hint={text.without[suspect].hint}
              value={removed.includes(suspect)}
              onChange={(value) => remove(suspect, value)}
            />
          ))}
        </Section>
        <Button label={text.restart} onPress={() => window.location.reload()} />
        <Button label={text.clear} onPress={clearLog} />
        <Lines />
      </ScrollView>
    </Modal>
  );
}

export function SpeechLogHost() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const on = useStore(speechLog, (s) => s.on);
  const [open, setOpen] = useState(false);
  if (!on) return null;
  if (open) return <Panel onClose={() => setOpen(false)} />;
  return (
    <View pointerEvents="box-none" style={[styles.bar, { top: insets.top + sizes.button + spacing.lg }]}>
      <PressableScale accessibilityRole="button" accessibilityLabel={text.open} onPress={() => setOpen(true)} style={styles.pill}>
        <AppText variant="caption">{text.open}</AppText>
      </PressableScale>
      <PressableScale accessibilityRole="button" accessibilityLabel={text.heard} onPress={markHeard} style={styles.pill}>
        <AppText variant="caption">{text.heard}</AppText>
      </PressableScale>
    </View>
  );
}

/** The switch in «Профіль»: an app on the Home Screen has no address to add ?speechlog=1 to. */
export function SpeechLogSection() {
  const on = useStore(speechLog, (s) => s.on);
  return (
    <Section>
      <SwitchRow icon="waveform" title={text.title} hint={text.hint} value={on} onChange={turnLog} />
    </Section>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    bar: { position: 'absolute', left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
    pill: {
      minHeight: sizes.touch,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      ...rounded('pill'),
      borderWidth: sizes.hairline,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      ...elevation.card,
    },
    panel: { flex: 1, backgroundColor: colors.bg },
    content: { padding: spacing.md, gap: spacing.md },
  }),
);
