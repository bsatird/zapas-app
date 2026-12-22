// The journal of speech on the screen: two small buttons over the app and a panel with the lines
// and the switches (src/speech/speechLog.web.ts, docs/19-pwa-speech.md).
import { usePathname, useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import { uk } from '../i18n/uk';
import { chooseClips, CLIP_SOURCES, clipChoice } from '../speech/clipChoice.web';
import { checkSound, type CheckResult, type CheckWay } from '../speech/soundCheck.web';
import { clearLog, log, logText, markHeard, remove, resetChecks, speechLog, SUSPECTS, turnLog } from '../speech/speechLog.web';
import { rounded, sizes, spacing } from '../theme';
import { themed } from '../theme/useTheme';
import { AppText } from './AppText';
import { Button } from './Button';
import { PressableScale } from './PressableScale';
import { Section } from './profile/Section';
import { ActionRow, ChoiceRow, SwitchRow } from './profile/rows';

const text = uk.speechLog;
const SOURCES = CLIP_SOURCES.map((source) => ({ value: source, label: text.sources[source] }));
const VOICES = Object.entries(text.clipVoices).map(([value, label]) => ({ value, label }));

function Clips({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const busy = ['/learn', '/test-run'].includes(usePathname());
  const { source, voice } = useStore(clipChoice);
  const choose = (choice: Parameters<typeof chooseClips>[0]) => {
    chooseClips(choice);
    log('CHOICE', Object.values(choice).join(' '));
  };
  const practise = () => {
    onClose();
    router.push('/learn?clips=1');
  };
  return (
    <>
      <Section title={text.clipsTitle}>
        <ChoiceRow icon="speaker.wave.2.fill" title={text.source} options={SOURCES} value={source} onChange={(value) => choose({ source: value })} />
        <ChoiceRow icon="waveform" title={text.clipVoice} options={VOICES} value={voice} onChange={(value) => choose({ voice: value })} />
        <ActionRow icon="target" title={text.practice} hint={busy ? text.practiceBusy : text.practiceHint} disabled={busy} onPress={practise} />
      </Section>
      <AppText variant="caption" color="textMuted">
        {text.clipsHint}
      </AppText>
    </>
  );
}

/** One word through Web Audio, then through <audio>. */
function SoundCheck() {
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Partial<Record<CheckWay, CheckResult>>>({});
  const check = () => {
    setBusy(true);
    setResults({});
    checkSound((way, result) => setResults((known) => ({ ...known, [way]: result }))).finally(() => setBusy(false));
  };
  return (
    <>
      <Section>
        <ActionRow icon="speaker.wave.2.fill" title={text.check} hint={text.checkHint} disabled={busy} onPress={check} />
      </Section>
      {(['webAudio', 'element'] as const).map((way) => {
        const result = results[way];
        return (
          result && (
            <AppText key={way} color={result === 'failed' ? 'errorText' : 'text'}>
              {text.checkResult(text.checkWays[way], text.checkResults[result])}
            </AppText>
          )
        );
      })}
    </>
  );
}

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
        <Button label={text.reset} onPress={resetChecks} />
        <SoundCheck />
        <Clips onClose={onClose} />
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
