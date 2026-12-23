// Around the whole app. iOS measures the safe area itself; the web version: ./BottomSafeArea.web.tsx.
import type { ReactNode } from 'react';

export function BottomSafeArea({ children }: { children: ReactNode }) {
  return children;
}
