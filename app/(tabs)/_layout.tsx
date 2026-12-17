import { StyleSheet, View } from 'react-native';

import { AchievementToast } from '../../src/components/AchievementToast';
import { PagerTabs } from '../../src/components/navigation/PagerTabs';
import type { TabItem } from '../../src/components/navigation/TabBar';
import { useWordsState } from '../../src/components/words/WordsProvider';
import { uk } from '../../src/i18n/uk';

const TABS: readonly TabItem[] = [
  { name: 'words', label: uk.tabs.words, icon: 'book' },
  { name: 'test', label: uk.tabs.test, icon: 'checkmark.circle' },
  { name: 'progress', label: uk.tabs.progress, icon: 'chart.bar' },
  { name: 'profile', label: uk.tabs.profile, icon: 'person.crop.circle' },
];

export default function TabsLayout() {
  // «Слова» opens first and reads the whole base: nothing else is mounted until its list is there.
  const settled = useWordsState((s) => s.status !== 'loading');
  return (
    <View style={styles.root}>
      <PagerTabs tabs={TABS} settled={settled} />
      {/* New achievements found on start or return: above every tab, below the modals. */}
      <AchievementToast />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
