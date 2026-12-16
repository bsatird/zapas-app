// The part of speech next to a word that shares its spelling with another one (record: verb and
// noun, decision 104): without it the word alone does not say which of them is meant.
import { StyleSheet } from 'react-native';

import type { PartOfSpeech } from '../db/types';
import { uk } from '../i18n/uk';
import { AppText } from './AppText';

export function PosTag({ pos }: { pos: PartOfSpeech }) {
  return (
    <AppText variant="label" color="textMuted" accessibilityLabel={uk.pos[pos]} style={styles.tag}>
      {uk.posShort[pos]}
    </AppText>
  );
}

const styles = StyleSheet.create({ tag: { alignSelf: 'center' } });
