// Version, licences, the attribution the data licences require (docs/04-word-db.md) and the policy.
import Constants from 'expo-constants';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '../src/components/AppText';
import { ActionRow } from '../src/components/profile/rows';
import { Section } from '../src/components/profile/Section';
import { CC_BY_SA_URL, PRIVACY_URL, REPO_URL, WORDFREQ_URL } from '../src/config';
import { useData } from '../src/db/DataProvider';
import { formatMoment, uk } from '../src/i18n/uk';
import { builtAt } from '../src/offline/build';
import { loadVersions, type Versions } from '../src/profile/versions';
import { spacing } from '../src/theme';
import { themed, useTheme } from '../src/theme/useTheme';

const open = (url: string) => void Linking.openURL(url).catch(console.warn);

export default function AboutScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { about } = uk;
  const { content } = useData();
  const [versions, setVersions] = useState<Versions | null>(null);

  useEffect(() => {
    loadVersions(content, Constants.expoConfig?.version).then(setVersions).catch(console.warn);
  }, [content]);

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: about.title,
          headerBackTitle: about.back,
          headerTintColor: colors.primary,
          headerStyle: { backgroundColor: colors.bg },
          headerTitleStyle: { color: colors.text },
          headerShadowVisible: false,
        }}
      />
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        {versions && (
          <View style={styles.versions}>
            <AppText color="textMuted">{about.appVersion(versions.app)}</AppText>
            {builtAt && <AppText color="textMuted">{about.builtAt(formatMoment(builtAt))}</AppText>}
            <AppText color="textMuted" selectable>
              {about.contentVersion(versions.content)}
            </AppText>
          </View>
        )}

        <Section title={about.licencesTitle}>
          {Object.values(about.licences).map((licence) => (
            <View key={licence.title} style={styles.source}>
              <AppText variant="heading">{licence.title}</AppText>
              <AppText color="textMuted" selectable>
                {licence.text}
              </AppText>
            </View>
          ))}
        </Section>

        <Section title={about.sourcesTitle}>
          {Object.values(about.sources).map((source) => (
            <View key={source.title} style={styles.source}>
              <AppText variant="heading">{source.title}</AppText>
              <AppText color="textMuted" selectable>
                {source.text}
              </AppText>
            </View>
          ))}
        </Section>

        <Section>
          {!!REPO_URL && (
            <ActionRow
              icon="chevron.left.forwardslash.chevron.right"
              title={about.links.repository}
              onPress={() => open(REPO_URL)}
            />
          )}
          <ActionRow icon="link" title={about.links.wordfreq} onPress={() => open(WORDFREQ_URL)} />
          <ActionRow icon="doc.text.fill" title={about.links.license} onPress={() => open(CC_BY_SA_URL)} />
          {!!PRIVACY_URL && (
            <ActionRow icon="hand.raised.fill" title={about.links.privacy} onPress={() => open(PRIVACY_URL)} />
          )}
        </Section>
      </ScrollView>
    </>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: { backgroundColor: colors.bg },
    content: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.lg },
    source: { gap: spacing.xs, paddingVertical: spacing.md },
    versions: { gap: spacing.xs },
  }),
);
