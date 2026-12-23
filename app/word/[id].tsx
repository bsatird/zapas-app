import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Button';
import { FitText } from '../../src/components/FitText';
import { RegisterBadge } from '../../src/components/RegisterBadge';
import { WordText } from '../../src/components/WordText';
import { LevelBadge } from '../../src/components/words/LevelBadge';
import { SpeakButton } from '../../src/components/words/SpeakButton';
import { UndoToast } from '../../src/components/words/UndoToast';
import { useWordsState } from '../../src/components/words/WordsProvider';
import { uk } from '../../src/i18n/uk';
import { canSpeakWord } from '../../src/learning/homographs';
import { rounded, spacing } from '../../src/theme';
import { themed } from '../../src/theme/useTheme';
import { actionsFor } from '../../src/words/model';
import { statusOf } from '../../src/words/select';

export default function WordCard() {
  const styles = useStyles();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const wordId = Number(id);
  const word = useWordsState((s) => s.index.find((entry) => entry.word.id === wordId)?.word);
  const index = useWordsState((s) => s.index);
  const all = useMemo(() => index.map((entry) => entry.word), [index]);
  const status = useWordsState((s) => statusOf(s.rows, wordId));
  const sessionOpen = useWordsState((s) => s.sessionOpen);
  const act = useWordsState((s) => s.act);

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        {word && (
          <>
            <View style={styles.head}>
              <View style={styles.grow}>
                <WordText variant="wordHero" lines={2} english accessibilityRole="header">
                  {word.word}
                </WordText>
                <AppText variant="lead" color="textMuted">
                  {word.ipa}
                </AppText>
              </View>
              {canSpeakWord(word, all) && <SpeakButton text={word.word} label={uk.words.speak(word.word)} />}
            </View>

            <View style={styles.tags}>
              <LevelBadge level={word.level} />
              <AppText variant="caption" color="textMuted">
                {uk.pos[word.pos]}
              </AppText>
            </View>

            <View style={styles.block}>
              <View style={styles.translation}>
                <FitText variant="title" style={styles.shrink}>
                  {word.translation}
                </FitText>
                <RegisterBadge register={word.register} />
              </View>
              {word.translationAlt && (
                <FitText variant="lead" color="textMuted">
                  {word.translationAlt}
                </FitText>
              )}
            </View>

            <View style={styles.block}>
              <AppText variant="caption" color="textMuted">
                {uk.card.example}
              </AppText>
              <View style={styles.head}>
                <AppText variant="lead" accessibilityLanguage="en-US" style={styles.grow}>
                  {word.exampleEn}
                </AppText>
                <SpeakButton text={word.exampleEn} label={uk.words.speakExample} />
              </View>
              <AppText color="textMuted">{word.exampleUk}</AppText>
            </View>

            <AppText color="textMuted">{uk.card.status[status]}</AppText>
            {actionsFor(status, sessionOpen).map((action, i) => (
              <Button
                key={action}
                label={uk.words.actions[action]}
                variant={i === 0 ? 'primary' : 'soft'}
                onPress={() => act(wordId, action)}
              />
            ))}
          </>
        )}
        <Button label={uk.card.close} onPress={() => router.back()} />
      </ScrollView>
      {/* The words screen underneath already announces the change. */}
      <UndoToast announce={false} />
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    content: { padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.xl * 3, gap: spacing.md },
    head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    grow: { flex: 1 },
    translation: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    shrink: { flexShrink: 1 },
    tags: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    block: { gap: spacing.sm, padding: spacing.lg, ...rounded('lg'), backgroundColor: colors.surface, ...elevation.card },
  }),
);
