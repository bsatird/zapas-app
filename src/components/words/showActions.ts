// The long-press menu: the same actions as the swipes.
import { ActionSheetIOS, Alert, Platform } from 'react-native';

import { uk } from '../../i18n/uk';
import type { WordAction } from '../../words/model';

export function showActions(word: string, actions: WordAction[], run: (action: WordAction) => void) {
  const labels = actions.map((action) => uk.words.actions[action]);
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: word, options: [...labels, uk.words.cancel], cancelButtonIndex: labels.length },
      (index) => {
        if (index < actions.length) run(actions[index]);
      },
    );
    return;
  }
  Alert.alert(word, uk.words.menuTitle, [
    ...actions.map((action, i) => ({ text: labels[i], onPress: () => run(action) })),
    { text: uk.words.cancel, style: 'cancel' as const },
  ]);
}
