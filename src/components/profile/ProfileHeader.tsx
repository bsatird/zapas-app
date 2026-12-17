// The avatar (a touch opens the choice), the optional name and how many words are in «Знаю». The
// name is plain text with a pencil; a touch turns it into a field until ✓ or a touch outside.
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useStore } from 'zustand';

import type { Avatar as AvatarValue } from '../../avatars/catalog';
import { MAX_NAME_LENGTH } from '../../backup/format';
import { uk } from '../../i18n/uk';
import { createNameEditor } from '../../profile/nameEditor';
import { fontScale, rounded, sizes, spacing, typography } from '../../theme';
import { enter } from '../../theme/motion';
import { themed, useTheme } from '../../theme/useTheme';
import { AppText } from '../AppText';
import { PressZone } from '../navigation/PressZone';
import { PressableScale } from '../PressableScale';
import { Avatar } from './Avatar';

type Props = {
  name: string;
  known: number;
  avatar: AvatarValue;
  onName: (name: string) => Promise<boolean>;
  onAvatar: () => void;
};

export function ProfileHeader({ name, known, avatar, onName, onAvatar }: Props) {
  const styles = useStyles();
  const { colors, scheme } = useTheme();
  const [editor] = useState(() =>
    createNameEditor({
      save: onName,
      announce: () => AccessibilityInfo.announceForAccessibility(uk.profile.nameSaved),
    }),
  );
  const { editing, start, change, finish } = useStore(editor);
  // The first appearance of the screen is not a change of state: nothing fades in then.
  const [edited, setEdited] = useState(false);
  const edit = () => {
    setEdited(true);
    start(name);
  };
  return (
    <View style={styles.root}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={uk.avatar.change}
        accessibilityValue={{ text: uk.avatar.current(uk.avatar.icons[avatar.icon.id], uk.avatar.colors[avatar.color]) }}
        onPress={onAvatar}
        style={styles.avatar}>
        <Avatar avatar={avatar} name={name} />
      </PressableScale>
      <View style={styles.texts}>
        {editing ? (
          <Animated.View key="field" entering={enter.fade()}>
            <PressZone>
              <TextInput
                keyboardAppearance={scheme}
                autoFocus
                selectTextOnFocus
                defaultValue={name}
                onChangeText={change}
                accessibilityLabel={uk.profile.name}
                placeholder={uk.profile.namePlaceholder}
                placeholderTextColor={colors.textMuted}
                maxLength={MAX_NAME_LENGTH}
                maxFontSizeMultiplier={fontScale.textMax}
                returnKeyType="done"
                onSubmitEditing={finish}
                onBlur={finish}
                style={styles.input}
              />
            </PressZone>
          </Animated.View>
        ) : (
          <Animated.View key="shown" entering={edited ? enter.fade() : undefined}>
            {/* One button for the name and the pencil: VoiceOver meets it once. */}
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={uk.profile.editName}
              accessibilityValue={{ text: name || uk.profile.namePlaceholder }}
              onPress={edit}
              style={styles.shown}>
              <AppText variant="title" color={name ? 'text' : 'textMuted'} numberOfLines={1} style={styles.name}>
                {name || uk.profile.namePlaceholder}
              </AppText>
              <SymbolView name="pencil" tintColor={colors.primary} size={sizes.icon} />
            </PressableScale>
          </Animated.View>
        )}
        <AppText color="textMuted">{uk.profile.learned(known)}</AppText>
      </View>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    avatar: { ...rounded('pill') },
    texts: { flex: 1 },
    shown: { minHeight: sizes.touch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    name: { flexShrink: 1 },
    // No lineHeight: it shifts the text of a single-line input down on iOS.
    // An input must look like one: the strong edge (3:1). The negative margin keeps the text
    // where the shown name was, so only the frame appears.
    input: {
      minHeight: sizes.touch,
      marginHorizontal: -(spacing.sm + sizes.inputBorder),
      paddingHorizontal: spacing.sm,
      ...rounded('md'),
      borderWidth: sizes.inputBorder,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      fontFamily: typography.title.fontFamily,
      fontSize: typography.title.fontSize,
      color: colors.text,
    },
  }),
);
