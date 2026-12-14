import { Tabs } from 'expo-router/js-tabs';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { StyleSheet, Text, View, type ColorValue } from 'react-native';

import { AchievementToast } from '../../src/components/AchievementToast';

import { uk } from '../../src/i18n/uk';
import { fontScale, sizes, typography } from '../../src/theme';
import { useTheme } from '../../src/theme/useTheme';

// The bar keeps its height: labels grow with Dynamic Type, but only so far (not switched off).
function TabLabel({ color, children }: { color: ColorValue; children: string }) {
  return (
    <Text style={[typography.tab, { color }]} maxFontSizeMultiplier={fontScale.compactMax} numberOfLines={1}>
      {children}
    </Text>
  );
}

const icon = (name: SymbolViewProps['name']) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <SymbolView name={name} tintColor={color} size={sizes.tabIcon} />;
  };

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
          tabBarLabel: TabLabel,
        }}>
        <Tabs.Screen name="words" options={{ title: uk.tabs.words, tabBarIcon: icon('book') }} />
        <Tabs.Screen
          name="test"
          options={{ title: uk.tabs.test, tabBarIcon: icon('checkmark.circle') }}
        />
        <Tabs.Screen
          name="progress"
          options={{ title: uk.tabs.progress, tabBarIcon: icon('chart.bar') }}
        />
        <Tabs.Screen
          name="profile"
          options={{ title: uk.tabs.profile, tabBarIcon: icon('person.crop.circle') }}
        />
      </Tabs>
      {/* New achievements found on start or return: above every tab, below the modals. */}
      <AchievementToast />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
