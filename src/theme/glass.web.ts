// The web version of ./glass.ts: no Liquid Glass in a browser, and react-native-web has no
// AccessibilityInfo.isReduceTransparencyEnabled. Components draw their plain colour.
export function useGlass(): boolean {
  return false;
}
