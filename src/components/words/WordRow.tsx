import { SymbolView } from 'expo-symbols';
import { memo, useLayoutEffect, useRef } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  SwipeDirection,
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import type { Word, WordStatus } from '../../db/types';
import { uk } from '../../i18n/uk';
import { rounded, sizes, spacing, type ColorName } from '../../theme';
import { stableSpring, useReducedMotion } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import { actionsFor, type WordAction } from '../../words/model';
import { AppText } from '../AppText';
import { PressableScale } from '../PressableScale';
import { WordText } from '../WordText';
import { PosTag } from '../PosTag';
import { RegisterBadge } from '../RegisterBadge';
import { LevelBadge } from './LevelBadge';
import { showActions } from './showActions';
import { SpeakButton } from './SpeakButton';
import { StageRing } from './StageRing';

type Props = {
  word: Word;
  status: WordStatus;
  done: number; // training steps, for learning words
  total: number;
  sessionOpen: boolean;
  twin: boolean; // another word has the same spelling: show the part of speech
  onAction: (wordId: number, action: WordAction) => Promise<void>;
  onOpen: (wordId: number) => void;
};

// Which action each swipe runs: `right` is a swipe to the right.
const SWIPES: Record<WordStatus, { right?: WordAction; left?: WordAction }> = {
  new: { right: 'learn', left: 'know' },
  learning: { left: 'forget' },
  known: { left: 'relearn' },
};

const SWIPE_COLORS: Record<WordAction, { background: ColorName; text: ColorName }> = {
  learn: { background: 'primary', text: 'onPrimary' },
  know: { background: 'accent', text: 'onAccent' },
  relearn: { background: 'primary', text: 'onPrimary' },
  forget: { background: 'textMuted', text: 'onPrimary' },
};

function SwipeAction({ action }: { action: WordAction }) {
  const theme = useTheme();
  const styles = useStyles.sheetOf(theme);
  const { colors } = theme;
  const { background, text } = SWIPE_COLORS[action];
  return (
    // Only a picture of the swipe: VoiceOver gets the same actions from the row itself.
    <View accessibilityElementsHidden style={[styles.action, { backgroundColor: colors[background] }]}>
      <AppText variant="button" color={text} style={styles.actionText}>
        {uk.words.actions[action]}
      </AppText>
    </View>
  );
}

export const WordRow = memo(function WordRow(props: Props) {
  const { word, status, done, total, sessionOpen, twin, onAction, onOpen } = props;
  const theme = useTheme();
  const styles = useStyles.sheetOf(theme);
  const { colors } = theme;
  useReducedMotion(); // re-render on a Reduce Motion change: the swipe spring follows it
  const swipe = useRef<SwipeableMethods>(null);
  const actions = actionsFor(status, sessionOpen);
  const allowed = (action?: WordAction) => (action && actions.includes(action) ? action : undefined);
  const right = allowed(SWIPES[status].right);
  const left = allowed(SWIPES[status].left);

  // Set from the first movement until the row is closed again.
  const swiped = useRef(false);
  const closeSwipe = () => {
    if (!swiped.current) return;
    swiped.current = false;
    swipe.current?.reset();
  };

  // The list reuses row views: never show one word with another word's open swipe. A row that was
  // not swiped is left alone: a fling passes thousands of them, and every reset goes to the UI thread.
  useLayoutEffect(closeSwipe, [word.id, status]);

  const run = (action: WordAction) => {
    Keyboard.dismiss(); // the undo button must not stay behind the keyboard
    onAction(word.id, action).finally(closeSwipe);
  };

  return (
    <ReanimatedSwipeable
      ref={swipe}
      dragOffsetFromLeft={sizes.swipeStart}
      dragOffsetFromRight={-sizes.swipeStart}
      leftThreshold={sizes.swipeAction / 2}
      rightThreshold={sizes.swipeAction / 2}
      overshootLeft={false}
      overshootRight={false}
      // A new object here would set up the row's gestures again on every render.
      animationOptions={stableSpring('gentle')}
      // The card shape: the swipe action shows through the same rounded corners.
      containerStyle={styles.card}
      renderLeftActions={right && (() => <SwipeAction action={right} />)}
      renderRightActions={left && (() => <SwipeAction action={left} />)}
      onSwipeableOpenStartDrag={() => {
        swiped.current = true;
      }}
      onSwipeableClose={() => {
        swiped.current = false;
      }}
      onSwipeableOpen={(direction) => {
        const action = direction === SwipeDirection.RIGHT ? right : left;
        if (action) run(action);
      }}>
      <View style={styles.row}>
        {status !== 'new' && <SpeakButton text={word.word} label={uk.words.speak(word.word)} />}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={uk.words.row([
            word.word,
            ...(twin ? [uk.pos[word.pos]] : []),
            ...(word.register === 'none' ? [] : [uk.register.full[word.register]]),
            status === 'new' ? word.level : status === 'learning' ? uk.words.step(done, total) : uk.words.knownMark,
          ])}
          accessibilityHint={uk.words.openCard}
          accessibilityActions={actions.map((name) => ({ name, label: uk.words.actions[name] }))}
          onAccessibilityAction={(event) => run(event.nativeEvent.actionName as WordAction)}
          onPress={() => onOpen(word.id)}
          onLongPress={() => actions.length > 0 && showActions(word.word, actions, run)}
          scale={false}
          style={[styles.main, status === 'new' && styles.mainAlone]}>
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
        </PressableScale>
      </View>
    </ReanimatedSwipeable>
  );
});

const useStyles = themed(({ colors }) =>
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
    action: { width: sizes.swipeAction, alignItems: 'center', justifyContent: 'center', padding: spacing.sm },
    actionText: { textAlign: 'center' },
  }),
);
