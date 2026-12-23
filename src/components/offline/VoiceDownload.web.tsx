// «Профіль»: downloads every recorded word, with the size before and the progress during it.
import { StyleSheet, View } from 'react-native';
import { useStore } from 'zustand';

import { uk } from '../../i18n/uk';
import { voice } from '../../offline/start.web';
import type { Voice } from '../../offline/voice';
import clips from '../../speech/clips.json';
import { rounded, sizes, spacing } from '../../theme';
import { themed } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { useReadOnShow } from '../navigation/useReadOnShow';
import { ActionRow, Label } from '../profile/rows';
import { Section } from '../profile/Section';
import { useAnnounce } from '../useAnnounce';

export function VoiceDownload() {
  return voice && <Download voice={voice} />;
}

function Download({ voice }: { voice: Voice }) {
  const styles = useStyles();
  const { status, saved, total } = useStore(voice.store);
  const text = uk.voiceDownload;

  // Words heard meanwhile were kept too.
  useReadOnShow(voice.refresh);

  const count = saved ?? 0;
  const done = (clips.bytes * count) / total; // the files are nearly alike
  const loading = status === 'loading';
  const failed = status === 'failed';
  const complete = count === total;
  useAnnounce(failed ? text.failed : complete && text.done);

  if (complete) {
    return (
      <Section title={text.title}>
        <View accessible style={styles.done}>
          <Label icon="checkmark.circle.fill" title={text.done} />
        </View>
      </Section>
    );
  }
  return (
    <Section title={text.title}>
      <View>
        <ActionRow
          icon={loading ? 'xmark' : 'square.and.arrow.down'}
          title={loading ? text.stop : count > 0 ? text.rest : text.all}
          hint={
            loading
              ? text.loading(count, total, done, clips.bytes)
              : count > 0
                ? text.partly(count, total, clips.bytes - done)
                : text.size(clips.bytes)
          }
          onPress={loading ? voice.stop : voice.downloadAll}
        />
        {loading && (
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(100 * count) / total}%` }]} />
          </View>
        )}
        {failed && (
          <AppText color="errorText" style={styles.failed}>
            {text.failed}
          </AppText>
        )}
      </View>
    </Section>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    done: { minHeight: sizes.option, justifyContent: 'center' },
    track: {
      height: sizes.progressBar,
      marginBottom: spacing.md,
      ...rounded('pill'),
      backgroundColor: colors.surfaceSunken,
      overflow: 'hidden',
    },
    fill: { height: '100%', ...rounded('pill'), backgroundColor: colors.primary },
    failed: { paddingBottom: spacing.md },
  }),
);
