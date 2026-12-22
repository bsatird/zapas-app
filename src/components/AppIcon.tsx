// The app's icons: SF Symbols on iOS, their stand-ins of ./webIcons.ts on the web (./AppIcon.web.tsx).
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import type { IconName } from './webIcons';

export type { IconName };

export type AppIconProps = Omit<SymbolViewProps, 'name'> & { name: IconName };

export function AppIcon(props: AppIconProps) {
  return <SymbolView {...props} />;
}
