import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import { LEVELS, type Level, type PartOfSpeech } from '../../db/types';
import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing } from '../../theme';
import { useReducedMotion } from '../../theme/motion';
import { themed } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { PressableScale } from '../PressableScale';

const POS = Object.keys(uk.pos) as PartOfSpeech[];

type Props = {
  visible: boolean;
  levels: readonly Level[];
  pos: readonly PartOfSpeech[];
  onLevel: (level: Level) => void;
  onPos: (pos: PartOfSpeech) => void;
  onReset: () => void;
  onClose: () => void;
};

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}>
      <AppText variant="button" color={selected ? 'onPrimary' : 'text'}>
        {label}
      </AppText>
    </PressableScale>
  );
}

export function FilterSheet({ visible, levels, pos, onLevel, onPos, onReset, onClose }: Props) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  return (
    <Modal visible={visible} animationType={reduced ? 'fade' : 'slide'} presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView style={styles.sheet} contentContainerStyle={styles.content}>
        <AppText variant="title" accessibilityRole="header">
          {uk.words.filtersTitle}
        </AppText>
        <AppText variant="heading" accessibilityRole="header">{uk.words.level}</AppText>
        <View style={styles.chips}>
          {LEVELS.map((level) => (
            <Chip key={level} label={level} selected={levels.includes(level)} onPress={() => onLevel(level)} />
          ))}
        </View>
        <AppText variant="heading" accessibilityRole="header">{uk.words.pos}</AppText>
        <View style={styles.chips}>
          {POS.map((item) => (
            <Chip key={item} label={uk.pos[item]} selected={pos.includes(item)} onPress={() => onPos(item)} />
          ))}
        </View>
        <Button label={uk.words.done} variant="primary" onPress={onClose} />
        <Button label={uk.words.reset} onPress={onReset} />
      </ScrollView>
    </Modal>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    sheet: { flex: 1, backgroundColor: colors.bg },
    content: { padding: spacing.lg, gap: spacing.md },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      minHeight: sizes.touch,
      minWidth: sizes.touch,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      ...rounded('pill'),
      borderWidth: sizes.hairline,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  }),
);
