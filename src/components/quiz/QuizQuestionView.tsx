import { StyleSheet, View } from 'react-native';
import { useStore } from 'zustand';

import { uk } from '../../i18n/uk';
import type { QuizModel } from '../../quiz/run';
import { spacing } from '../../theme';
import { AnswerOption } from '../AnswerOption';
import { Question } from '../learn/Question';
import { ReplayButton } from '../learn/ReplayButton';
import { PosTag } from '../PosTag';
import { WordText } from '../WordText';

export function QuizQuestionView({ model }: { model: QuizModel }) {
  const question = useStore(model, (s) => s.question!);
  const chosen = useStore(model, (s) => s.chosen);
  const speech = useStore(model, (s) => s.speech);
  const { choose, replay } = model.getState();
  const answered = chosen !== null;

  return (
    <View style={styles.root}>
      <Question prompt={uk.learn.prompt.chooseTranslation}>
        <WordText variant="wordDisplay" lines={3} english accessibilityRole="header" style={styles.prompt}>
          {question.prompt}
        </WordText>
        {question.twin && <PosTag pos={question.word.pos} />}
        {speech && <ReplayButton onPress={replay} />}
      </Question>

      <View style={styles.options}>
        {question.options.map((option) => (
          <AnswerOption
            key={option.wordId}
            text={option.text}
            answered={answered}
            right={answered && option.wordId === question.word.id}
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
  prompt: { alignSelf: 'stretch', textAlign: 'center' },
  options: { gap: spacing.sm },
});
