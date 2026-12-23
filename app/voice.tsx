// «Голос озвучки», opened from «Профіль»: «Авто» and the device's en-US voices, each with a
// sample. A choice is saved at once. The list follows voices downloaded in iOS Settings.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '../src/components/AppIcon';
import { AppText } from '../src/components/AppText';
import { Button } from '../src/components/Button';
import { PressableScale } from '../src/components/PressableScale';
import { Section } from '../src/components/profile/Section';
import { SpeakButton } from '../src/components/words/SpeakButton';
import { useData } from '../src/db/DataProvider';
import { hasRecordedWords, hasVoiceDownloads } from '../src/feedback/support';
import { uk } from '../src/i18n/uk';
import { applySpeech, loadVoices, stopSpeaking } from '../src/speech/speak';
import { AUTO_VOICE, isBetterQuality, VOICE_SAMPLE, type VoiceInfo } from '../src/speech/voices';
import { sizes, spacing } from '../src/theme';
import { themed, useTheme } from '../src/theme/useTheme';

export default function VoiceScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { settings } = useData();
  const [saved, setSaved] = useState(AUTO_VOICE);
  const [voices, setVoices] = useState<VoiceInfo[]>([]);
  const [failed, setFailed] = useState<'read' | 'save' | null>(null);

  useEffect(() => {
    settings.get('speechVoice').then(setSaved, (error: unknown) => {
      console.error(error);
      setFailed('read');
    });
    const read = () => loadVoices().then(setVoices);
    read();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    return () => {
      listener.remove();
      stopSpeaking();
    };
  }, [settings]);

  const choose = async (id: string) => {
    try {
      await settings.set('speechVoice', id);
      applySpeech(await settings.getAll());
      setSaved(id);
      setFailed(null);
    } catch (error) {
      console.error(error);
      setFailed('save');
    }
  };

  const text = uk.voice;
  // A saved voice this device does not have reads as «Авто», so «Авто» is what is marked.
  const checked = voices.some((voice) => voice.identifier === saved) ? saved : AUTO_VOICE;
  const options = [
    { id: AUTO_VOICE, name: text.auto, mark: undefined },
    ...voices.map((voice) => ({ id: voice.identifier, name: voice.name, mark: isBetterQuality(voice) ? text.enhanced : undefined })),
  ];

  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="title" accessibilityRole="header">
          {text.title}
        </AppText>
        {failed && <AppText color="errorText">{failed === 'read' ? uk.data.readError : uk.profile.notice.save_failed}</AppText>}
        <Section>
          {options.map(({ id, name, mark }) => (
            <View key={id} style={styles.row}>
              <PressableScale
                accessibilityRole="radio"
                accessibilityState={{ checked: id === checked }}
                accessibilityLabel={mark ? `${name}, ${mark}` : name}
                scale={false}
                onPress={() => choose(id)}
                style={styles.option}>
                <View style={styles.check}>
                  {id === checked && <AppIcon name="checkmark" tintColor={colors.primary} size={sizes.icon} weight="bold" />}
                </View>
                <View style={styles.texts}>
                  <AppText>{name}</AppText>
                  {mark && (
                    <AppText variant="caption" color="textMuted">
                      {mark}
                    </AppText>
                  )}
                </View>
              </PressableScale>
              <SpeakButton text={VOICE_SAMPLE} voice={id} label={text.sample(name)} />
            </View>
          ))}
        </Section>
        {hasRecordedWords && (
          <AppText variant="caption" color="textMuted">
            {text.recorded}
          </AppText>
        )}
        {hasVoiceDownloads && (
          <AppText variant="caption" color="textMuted">
            {text.hint}
          </AppText>
        )}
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
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    option: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.option, paddingVertical: spacing.sm },
    check: { width: sizes.icon, alignItems: 'center' },
    texts: { flex: 1 },
    bottom: { padding: spacing.md },
  }),
);
