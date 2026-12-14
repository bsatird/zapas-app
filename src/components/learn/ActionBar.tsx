// The buttons under an exercise that is not answered by a single tap.
import { StyleSheet, View } from 'react-native';

import { uk } from '../../i18n/uk';
import { spacing } from '../../theme';
import type { TrainingModel } from '../../training/model';
import { AppText } from '../AppText';
import { Button } from '../Button';
import { useTraining } from './useTraining';

export function ActionBar({ model }: { model: TrainingModel }) {
  const exercise = useTraining(model, (s) => s.exercise!);
  const placed = useTraining(model, (s) => s.placed);
  const text = useTraining(model, (s) => s.text);
  const saving = useTraining(model, (s) => s.saving);
  const saveFailed = useTraining(model, (s) => s.saveFailed);
  const { check, giveUp, retry } = model.getState();

  if (saveFailed) {
    return (
      <View style={styles.bar}>
        <AppText color="errorText">{uk.learn.saveFailed}</AppText>
        <Button label={uk.data.retry} onPress={retry} />
      </View>
    );
  }
  if (exercise.type !== 'assemble' && exercise.type !== 'spell') return null;
  const ready = exercise.type === 'assemble' ? placed.length === exercise.tiles.length : text.trim() !== '';
  return (
    <View style={styles.bar}>
      <Button label={uk.learn.check} variant="primary" disabled={!ready || saving} onPress={check} />
      {exercise.type === 'spell' && <Button label={uk.learn.dontKnow} disabled={saving} onPress={giveUp} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
});
