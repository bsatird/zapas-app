import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AchievementToast } from '../../src/components/AchievementToast';
import { PagerTabs } from '../../src/components/navigation/PagerTabs';
import type { TabItem } from '../../src/components/navigation/TabBar';
import { OfflineNotices } from '../../src/components/offline/OfflineNotices';
import { useWordsState } from '../../src/components/words/WordsProvider';
import { useData } from '../../src/db/DataProvider';
import { createEffects } from '../../src/feedback/effects';
import { createTabTick } from '../../src/feedback/tabTick';
import { uk } from '../../src/i18n/uk';

const TABS: readonly TabItem[] = [
  { name: 'words', label: uk.tabs.words, icon: 'book', dragFromEdge: true },
  { name: 'test', label: uk.tabs.test, icon: 'checkmark.circle' },
  { name: 'progress', label: uk.tabs.progress, icon: 'chart.bar' },
  { name: 'profile', label: uk.tabs.profile, icon: 'person.crop.circle' },
];

export default function TabsLayout() {
  // «Слова» opens first and reads the whole base: nothing else is mounted until its list is there.
  const settled = useWordsState((s) => s.status !== 'loading');
  const { settings } = useData();
  const tick = useMemo(() => {
    const effects = createEffects();
    return createTabTick(() => settings.get('haptics'), () => effects.haptic('tap'));
  }, [settings]);
  return (
    <View style={styles.root}>
      <PagerTabs tabs={TABS} settled={settled} tick={tick} />
      {/* Web only. Here, and so under every session and test: they are never interrupted. */}
      {settled && <OfflineNotices />}
      {/* New achievements found on start or return: above every tab, below the modals. */}
      <AchievementToast />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
