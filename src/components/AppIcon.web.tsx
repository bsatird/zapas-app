// The web version of ./AppIcon.tsx: the same icons, drawn from the Material Symbols font that
// expo-symbols brings (outlined only, also where iOS has a filled one).
import { SymbolView } from 'expo-symbols';

import type { AppIconProps } from './AppIcon';
import { WEB_ICONS, type IconName } from './webIcons';

export type { AppIconProps, IconName };

export function AppIcon({ name, ...props }: AppIconProps) {
  return <SymbolView {...props} name={{ web: WEB_ICONS[name] }} />;
}
