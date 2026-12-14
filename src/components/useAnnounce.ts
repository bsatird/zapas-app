// Reads a status out with VoiceOver when it appears or changes: on iOS a text that appears is
// not read by itself (accessibilityLiveRegion works only on Android). null says nothing.
import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useAnnounce(text: string | null | false | undefined): void {
  useEffect(() => {
    if (text) AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
}
