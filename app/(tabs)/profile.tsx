// The profile tab: layout only, the state lives in src/profile.
import * as Speech from 'expo-speech';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState } from 'react-native';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { useReadOnShow } from '../../src/components/navigation/useReadOnShow';
import { VoiceDownload } from '../../src/components/offline/VoiceDownload';
import { ProfileHeader } from '../../src/components/profile/ProfileHeader';
import { PalettePicker } from '../../src/components/profile/PalettePicker';
import { askImport, askReset } from '../../src/components/profile/questions';
import { ActionRow, ChoiceRow, SwitchRow, ValueRow } from '../../src/components/profile/rows';
import { Section } from '../../src/components/profile/Section';
import { Screen } from '../../src/components/Screen';
import { useWords } from '../../src/components/words/WordsProvider';
import { useMotivation } from '../../src/components/MotivationProvider';
import { ReminderRows } from '../../src/components/profile/ReminderRows';
import { notifier } from '../../src/reminders/notifier';
import { backupFiles } from '../../src/backup/files';
import { copyMarks } from '../../src/backup/marks';
import { useData } from '../../src/db/DataProvider';
import { applyAudioMode } from '../../src/feedback/audioMode';
import { canVibrate, hasReminders, hasSilentMode } from '../../src/feedback/support';
import { uk } from '../../src/i18n/uk';
import { createProfileModel, DAILY_OPTIONS, remindersBlocked, remindersOn, shownAvatar, THEME_OPTIONS } from '../../src/profile/model';
import { applySpeech } from '../../src/speech/speak';
import { SPEECH_RATES, voicesForLanguage } from '../../src/speech/voices';

import manifest from '../../assets/db/words.manifest.json';
import { applyPalette, applyThemeChoice } from '../../src/theme/appearance';
import { useTheme } from '../../src/theme/useTheme';
import { useAnnounce } from '../../src/components/useAnnounce';

const DAILY = DAILY_OPTIONS.map((n) => ({ value: n, label: String(n) }));
const RATES = SPEECH_RATES.map((rate) => ({ value: rate, label: uk.profile.speechRates[rate] }));
const THEMES = THEME_OPTIONS.map((theme) => ({ value: theme, label: uk.profile.themes[theme] }));

export default function ProfileScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { model: words } = useWords();
  const { settings, userData, vocabulary, schemaVersion, achievements } = useData();
  const motivation = useMotivation();
  const [model] = useState(() =>
    createProfileModel({
      notifications: notifier,
      onRemindersChanged: motivation.reminders.sync,
      earnedAchievements: async () => (await achievements.list()).map((a) => a.id),
      settings,
      userData,
      vocabulary,
      files: backupFiles,
      schemaVersion,
      contentVersion: manifest.content_version,
      now: () => new Date(),
      ukrainianVoice: async () => voicesForLanguage(await Speech.getAvailableVoicesAsync(), 'uk').length > 0,
      applyAudioMode,
      applyTheme: applyThemeChoice,
      applyPalette,
      applySpeech,
      onDataChanged: async (what) => {
        copyMarks.dataReplaced(what, new Date());
        // Reminders and achievements follow the new data even if the word lists fail to refresh.
        try {
          await words.getState().dataReplaced();
        } finally {
          await motivation.afterDataReplaced();
        }
      },
    }),
  );
  const status = useStore(model, (s) => s.status);
  const stored = useStore(model, (s) => s.settings);
  const known = useStore(model, (s) => s.known);
  const hasVoice = useStore(model, (s) => s.hasUkrainianVoice);
  const busy = useStore(model, (s) => s.busy);
  const notice = useStore(model, (s) => s.notice);
  const reminders = useStore(model, remindersOn);
  const blocked = useStore(model, remindersBlocked);
  // A new object on every read: compared by its icon and colour.
  const avatar = useStore(model, useShallow(shownAvatar));
  const { load, set, setName, exportData, importData, reset, setReminders, checkNotifications } = model.getState();

  // The number of learned words may have changed on another tab.
  useReadOnShow(load);

  // Notifications may have been allowed or taken away in iOS Settings meanwhile.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkNotifications();
    });
    return () => listener.remove();
  }, [checkNotifications]);

  const text = uk.profile;
  const failed = notice !== null && notice !== 'imported' && notice !== 'wiped';
  useAnnounce(notice && text.notice[notice]);

  return (
    <Screen title={uk.tabs.profile}>
      {status === 'loading' && (
        <>
          <ActivityIndicator color={colors.primary} />
          <AppText color="textMuted">{text.loading}</AppText>
        </>
      )}
      {status === 'error' && (
        <>
          <AppText color="errorText">{uk.data.readError}</AppText>
          <Button label={uk.data.retry} onPress={load} />
        </>
      )}
      {status === 'ready' && stored && (
        <>
          <ProfileHeader
            name={stored.userName}
            known={known}
            avatar={avatar}
            onName={setName}
            onAvatar={() => router.push('/avatar')}
          />

          <Section title={text.settingsTitle}>
            <SwitchRow icon="speaker.wave.2.fill" title={text.sounds} value={stored.sounds} onChange={(v) => set('sounds', v)} />
            <SwitchRow
              icon="text.bubble.fill"
              title={text.speakTranslation}
              hint={hasVoice ? undefined : text.noUkrainianVoice}
              value={hasVoice && stored.speakTranslation}
              disabled={!hasVoice}
              onChange={(v) => set('speakTranslation', v)}
            />
            <ActionRow icon="waveform" title={uk.voice.title} onPress={() => router.push('/voice')} />
            <ChoiceRow<number>
              icon="speedometer"
              title={text.speechRate}
              options={RATES}
              value={stored.speechRate}
              onChange={(v) => set('speechRate', v)}
            />
            {canVibrate && (
              <SwitchRow icon="iphone.radiowaves.left.and.right" title={text.haptics} value={stored.haptics} onChange={(v) => set('haptics', v)} />
            )}
            {hasSilentMode && (
              <SwitchRow
                icon="bell.slash.fill"
                title={text.silent}
                hint={text.silentHint}
                value={stored.playInSilentMode}
                onChange={(v) => set('playInSilentMode', v)}
              />
            )}
            <ChoiceRow
              icon="plus.circle.fill"
              title={text.newPerDay}
              options={DAILY}
              value={stored.newPerDay}
              onChange={(v) => set('newPerDay', v)}
            />
            <ChoiceRow
              icon="target"
              title={text.dailyGoal}
              options={DAILY}
              value={stored.dailyGoal}
              onChange={(v) => set('dailyGoal', v)}
            />
            <ChoiceRow
              icon="circle.lefthalf.filled"
              title={text.theme}
              options={THEMES}
              value={stored.theme}
              onChange={(v) => set('theme', v)}
            />
            <PalettePicker value={stored.palette} onChange={(id) => set('palette', id)} />
            <ValueRow icon="globe" title={text.language} value={text.languageUk} />
          </Section>

          <VoiceDownload />

          {hasReminders && (
            <Section title={text.remindersTitle}>
              <ReminderRows
                on={reminders}
                blocked={blocked}
                time={stored.reminderTime}
                onSwitch={setReminders}
                onTime={(minutes) => set('reminderTime', minutes)}
              />
            </Section>
          )}

          <Section title={text.dataTitle}>
            <ActionRow icon="square.and.arrow.up" title={text.export} disabled={busy} onPress={exportData} />
            <ActionRow icon="square.and.arrow.down" title={text.import} disabled={busy} onPress={() => importData(askImport)} />
            <ActionRow icon="trash.fill" title={text.reset} danger disabled={busy} onPress={() => reset(askReset)} />
          </Section>
          {busy && <AppText color="textMuted">{text.working}</AppText>}
          {notice && (
            <AppText color={failed ? 'errorText' : 'successText'} accessibilityLiveRegion="polite">
              {text.notice[notice]}
            </AppText>
          )}

          <Section>
            <ActionRow icon="info.circle.fill" title={text.about} onPress={() => router.push('/about')} />
          </Section>
        </>
      )}
    </Screen>
  );
}
