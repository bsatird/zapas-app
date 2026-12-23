// Types 1–3: choose the translation, choose the word, listen.
import { StyleSheet, View } from 'react-native';

import { hasSilentMode } from '../../feedback/support';
import { uk } from '../../i18n/uk';
import type { Exercise } from '../../learning/exercises';
import { spacing } from '../../theme';
import type { TrainingModel } from '../../training/model';
import { AnswerOption } from '../AnswerOption';
import { AppText } from '../AppText';
import { PosTag } from '../PosTag';
import { RegisterBadge } from '../RegisterBadge';
import { WordText } from '../WordText';
import { Question } from './Question';
import { ReplayButton } from './ReplayButton';
import { useTraining } from './useTraining';

type Choice = Extract<Exercise, { options: unknown }>;

export function ChoiceExercise({ model, exercise }: { model: TrainingModel; exercise: Choice }) {
  const chosen = useTraining(model, (s) => s.chosen);
  const answered = useTraining(model, (s) => s.result !== null);
  const speech = useTraining(model, (s) => s.speech);
  const silentHint = useTraining(model, (s) => s.silentHint);
  const { choose, replay } = model.getState();
  const english = exercise.type === 'chooseWord';

  return (
    <View style={styles.root}>
      <Question prompt={uk.learn.prompt[exercise.type]}>
        {exercise.type === 'listen' ? (
          <>
            <ReplayButton big onPress={replay} />
            {silentHint && hasSilentMode && (
              <AppText variant="caption" color="textMuted" style={styles.centered}>
                {uk.learn.silentHint}
              </AppText>
            )}
          </>
        ) : (
          <>
            <WordText
              variant="wordDisplay"
              lines={3}
              english={!english}
              accessibilityRole="header"
              style={styles.prompt}>
              {exercise.prompt}
            </WordText>
            {/* Only where the translation is the question: on an option it would give a hint. */}
            {english && <RegisterBadge register={exercise.word.register} />}
            {exercise.type === 'chooseTranslation' && exercise.twin && <PosTag pos={exercise.word.pos} />}
            {exercise.type === 'chooseTranslation' && speech && <ReplayButton onPress={replay} />}
          </>
        )}
      </Question>

      <View style={styles.options}>
        {exercise.options.map((option) => (
          <AnswerOption
            key={option.wordId}
            text={option.text}
            english={english}
            answered={answered}
            right={answered && option.wordId === exercise.word.id}
            chosen={option.wordId === chosen}
            onPress={() => choose(option.wordId)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'space-between', gap: spacing.lg },
  centered: { textAlign: 'center' },
  prompt: { alignSelf: 'stretch', textAlign: 'center' },
  options: { gap: spacing.sm },
});
