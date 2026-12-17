// What a word row shows, without its gestures and presses (docs/16-stage-12.md, step 5): WordRow puts
// it into a swipeable card, WordRowCopy into a plain one for the copy of a neighbouring segment. Both
// take their card from here, so the copy lies exactly where the real rows will be.
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import type { Word, WordStatus } from '../../db/types';
import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing } from '../../theme';
import { themed, useTheme, type Theme } from '../../theme/useTheme';
import { PosTag } from '../PosTag';
import { RegisterBadge } from '../RegisterBadge';
import { WordText } from '../WordText';
import { LevelBadge } from './LevelBadge';
import { SpeakIcon } from './SpeakButton';
import { StageRing } from './StageRing';

export type RowLook = {
  word: Word;
  status: WordStatus;
  done: number; // training steps, for learning words
  total: number;
  twin: boolean; // another word has the same spelling: show the part of speech
};

/**
 * The word and its marks: level, training steps or «known». The row gives its theme: no hook here,
 * so a list row keeps one subscription to the theme (stage 10b).
 */
export function WordRowContent({ word, status, done, total, twin, theme }: RowLook & { theme: Theme }) {
  const styles = useRowStyles.sheetOf(theme);
  const { colors } = theme;
  return (
    <>
      <WordText variant="wordList" english style={styles.word}>
        {word.word}
      </WordText>
      {twin && <PosTag pos={word.pos} />}
      <RegisterBadge register={word.register} />
      {status === 'new' && <LevelBadge level={word.level} />}
      {status === 'learning' && <StageRing done={done} total={total} />}
      {status === 'known' && (
        <View accessible accessibilityLabel={uk.words.knownMark}>
          <SymbolView name="checkmark.seal.fill" tintColor={colors.success} size={sizes.icon} />
        </View>
      )}
    </>
  );
}

/** A row that only shows: no swipe, no press, no speaker to tap. */
export function WordRowCopy(look: RowLook) {
  const theme = useTheme();
  const styles = useRowStyles.sheetOf(theme);
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {look.status !== 'new' && <SpeakIcon />}
        <View style={[styles.main, look.status === 'new' && styles.mainAlone]}>
          <WordRowContent {...look} theme={theme} />
        </View>
      </View>
    </View>
  );
}

export const useRowStyles = themed(({ colors }) =>
  StyleSheet.create({
    card: {
      marginHorizontal: spacing.md,
      marginBottom: spacing.sm,
      ...rounded('lg'),
      overflow: 'hidden',
    },
    // No shadow on list rows: thousands of them scroll, and a hairline is enough on the page.
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: sizes.row,
      paddingLeft: spacing.sm,
      backgroundColor: colors.surface,
      borderWidth: sizes.hairline,
      borderColor: colors.border,
      ...rounded('lg'),
    },
    main: {
      flex: 1,
      alignSelf: 'stretch',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.lg,
      paddingLeft: spacing.sm,
      paddingRight: spacing.lg,
    },
    // Without the speaker in front the word keeps the card's inner margin.
    mainAlone: { paddingLeft: spacing.md },
    word: { flex: 1 },
  }),
);
