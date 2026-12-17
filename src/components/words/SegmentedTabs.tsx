import { useCallback, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';

import type { WordStatus } from '../../db/types';
import { uk } from '../../i18n/uk';
import { AppText } from '../AppText';
import { usePillDrag, useDrags } from '../navigation/usePillDrag';
import { SlidingTabs, TRACK_PAD, type TabsDrag } from '../SlidingTabs';

/** The three statuses, in the order of the switch. */
export const SEGMENTS: readonly WordStatus[] = ['new', 'learning', 'known'];

/**
 * The thumb of the switch that a finger drags (docs/16-stage-12.md, step 5), as the pill of the bottom
 * bar: the same position on the UI thread, and the segment opens when the finger lets go. A press
 * opens it at once, and only the thumb slides. `moving` is true from the touch until all is at rest.
 */
export function useSegmentDrag(tab: WordStatus, onSelect: (tab: WordStatus) => void) {
  const { lock, tick } = useDrags();
  const [width, setWidth] = useState(0);
  const onOpen = useCallback((page: number) => onSelect(SEGMENTS[page]), [onSelect]);
  const { pill, moving } = usePillDrag({
    active: SEGMENTS.indexOf(tab),
    count: SEGMENTS.length,
    width,
    pad: TRACK_PAD,
    tick,
    lock,
    onOpen,
  });
  const drag = useMemo<TabsDrag>(() => ({ pill, onWidth: setWidth }), [pill]);
  return { drag, moving };
}

type Props = {
  active: WordStatus;
  counts: Record<WordStatus, number>;
  onSelect: (tab: WordStatus) => void;
  drag?: TabsDrag;
};

/** The three statuses of the words screen, each with its count. */
export function SegmentedTabs({ active, counts, onSelect, drag }: Props) {
  return (
    <SlidingTabs
      tabs={SEGMENTS}
      active={active}
      onSelect={onSelect}
      drag={drag}
      label={(tab) => uk.words.tab(uk.words.tabs[tab], counts[tab])}
      renderTab={(tab, selected) => (
        <>
          <AppText variant="label" color={selected ? 'primary' : 'textMuted'} numberOfLines={1}>
            {uk.words.tabs[tab]}
          </AppText>
          <AppText variant="heading" color={selected ? 'text' : 'textMuted'} style={styles.count}>
            {counts[tab]}
          </AppText>
        </>
      )}
    />
  );
}

const styles = StyleSheet.create({
  count: { fontVariant: ['tabular-nums'] },
});
