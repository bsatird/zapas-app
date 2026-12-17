// The start of a segment, seen beside the list while the switch is dragged (docs/16-stage-12.md,
// step 5; decision 122). Not a list: at most COPY_ROWS plain rows, with no gesture, no press and
// nothing VoiceOver reads. It stands in its slot of the row that the switch moves on the UI thread,
// so a moving finger renders nothing.
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { WordRowCopy, type RowLook } from './WordRowContent';

type Props = {
  style: StyleProp<ViewStyle>; // its slot
  header: ReactNode; // as in the list: the training card of «Вивчаю»
  rows: readonly RowLook[];
  empty: ReactNode; // shown when there are no rows
};

export function SegmentCopy({ style, header, rows, empty }: Props) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={style}>
      {header}
      {rows.length > 0 ? rows.map((row) => <WordRowCopy key={row.word.id} {...row} />) : empty}
    </View>
  );
}
