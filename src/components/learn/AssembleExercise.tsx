// Type 4: tap a tile to add it to the answer, tap it in the answer to take it back.
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { uk } from '../../i18n/uk';
import type { Tile } from '../../learning/answers';
import type { Exercise } from '../../learning/exercises';
import { rounded, sizes, spacing } from '../../theme';
import { enter, settle } from '../../theme/motion';
import { themed } from '../../theme/useTheme';
import type { TrainingModel } from '../../training/model';
import { AppText } from '../AppText';
import { PressableScale } from '../PressableScale';
import { RegisterBadge } from '../RegisterBadge';
import { WordText } from '../WordText';
import { Question } from './Question';
import { Reaction } from './Reaction';
import { useTraining } from './useTraining';

type Assemble = Extract<Exercise, { type: 'assemble' }>;

const shown = (text: string) => (text === ' ' ? uk.learn.tiles.spaceMark : text);
const spoken = (text: string) =>
  text === ' ' ? uk.learn.tiles.space : text === '-' ? uk.learn.tiles.hyphen : uk.learn.tiles.letter(text);

type TileProps = { tile: Tile; onPress: () => void; disabled: boolean; hint?: string };

function TileButton({ tile, onPress, disabled, hint }: TileProps) {
  const styles = useStyles();
  return (
    <Animated.View entering={enter.fade()} layout={settle()}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={spoken(tile.text)}
        accessibilityHint={hint}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={styles.tile}>
        <AppText variant="wordTile">{shown(tile.text)}</AppText>
      </PressableScale>
    </Animated.View>
  );
}

export function AssembleExercise({ model, exercise }: { model: TrainingModel; exercise: Assemble }) {
  const styles = useStyles();
  const placed = useTraining(model, (s) => s.placed);
  const result = useTraining(model, (s) => s.result);
  const { placeTile, removeTile } = model.getState();
  const byId = new Map(exercise.tiles.map((tile) => [tile.id, tile]));
  const answer = placed.map((id) => byId.get(id)!);

  return (
    <View style={styles.root}>
      <Question prompt={uk.learn.prompt.assemble}>
        <WordText variant="wordDisplay" lines={3} accessibilityRole="header" style={styles.prompt}>
          {exercise.prompt}
        </WordText>
        <RegisterBadge register={exercise.word.register} />
      </Question>

      <Reaction
        kind={result ? (result.correct ? 'right' : 'wrong') : null}
        style={[styles.answer, result && (result.correct ? styles.right : styles.wrong)]}>
        <View
          accessible
          accessibilityLabel={uk.learn.tiles.assembled(answer.map((tile) => tile.text).join(''))}
          style={styles.reader}
        />
        {answer.map((tile) => (
          <TileButton
            key={tile.id}
            tile={tile}
            hint={uk.learn.tiles.removeHint}
            disabled={result !== null}
            onPress={() => removeTile(tile.id)}
          />
        ))}
      </Reaction>

      <View style={styles.pool}>
        {exercise.tiles.map((tile) =>
          placed.includes(tile.id) ? (
            // The empty place keeps the other tiles from moving under the finger.
            <View key={tile.id} style={[styles.tile, styles.used]}>
              <AppText variant="wordTile" style={styles.hidden} accessibilityElementsHidden>
                {shown(tile.text)}
              </AppText>
            </View>
          ) : (
            <TileButton key={tile.id} tile={tile} disabled={result !== null} onPress={() => placeTile(tile.id)} />
          ),
        )}
      </View>
    </View>
  );
}

const useStyles = themed(({ colors, elevation }) =>
  StyleSheet.create({
    root: { flex: 1, gap: spacing.lg },
    prompt: { alignSelf: 'stretch', textAlign: 'center' },
    answer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: spacing.xs,
      minHeight: sizes.tile + spacing.md,
      padding: spacing.sm,
      ...rounded('lg'),
      borderWidth: sizes.border,
      borderColor: colors.surfaceSunken,
      backgroundColor: colors.surfaceSunken,
    },
    right: { borderColor: colors.success, backgroundColor: colors.successSoft },
    wrong: { borderColor: colors.error, backgroundColor: colors.errorSoft },
    // Reads the whole answer for VoiceOver without taking any space.
    reader: { position: 'absolute', width: sizes.touch, height: sizes.touch, left: 0, top: 0 },
    pool: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
    tile: {
      minWidth: sizes.tile,
      minHeight: sizes.tile,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
      ...rounded('sm'),
      borderWidth: sizes.hairline,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      ...elevation.card,
    },
    // The place a tile left: a flat dent of the same size.
    used: { backgroundColor: colors.surfaceSunken, borderColor: colors.surfaceSunken, boxShadow: [] },
    hidden: { opacity: 0 },
  }),
);
