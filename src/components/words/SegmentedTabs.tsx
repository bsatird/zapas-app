import { StyleSheet } from 'react-native';

import type { WordStatus } from '../../db/types';
import { uk } from '../../i18n/uk';
import { AppText } from '../AppText';
import { SlidingTabs } from '../SlidingTabs';

const TABS: readonly WordStatus[] = ['new', 'learning', 'known'];

type Props = {
  active: WordStatus;
  counts: Record<WordStatus, number>;
  onSelect: (tab: WordStatus) => void;
};

/** The three statuses of the words screen, each with its count. */
export function SegmentedTabs({ active, counts, onSelect }: Props) {
  return (
    <SlidingTabs
      tabs={TABS}
      active={active}
      onSelect={onSelect}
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
