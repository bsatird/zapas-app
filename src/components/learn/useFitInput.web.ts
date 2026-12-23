// The web version of ./useFitInput.ts: the whole typed word stays in sight. Never under 16 pt: Safari
// zooms the page into a field with smaller letters.
import { useLayoutEffect, useRef } from 'react';
import type { TextInput } from 'react-native';

import { fontScale, typography } from '../../theme';
import { fitText } from '../fit';

export function useFitInput(text: string): React.Ref<React.ComponentRef<typeof TextInput>> | undefined {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  useLayoutEffect(() => {
    const node = ref.current as unknown as HTMLElement | null;
    if (node) fitText(node, typography.wordInput.fontSize, { least: fontScale.minFit });
  }, [text]);
  return ref;
}
