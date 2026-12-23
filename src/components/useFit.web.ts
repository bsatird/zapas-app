// Keeps a text of the web version fitted (./fit.ts): on every change of the text and of its width.
import { useLayoutEffect, useRef } from 'react';
import { Text } from 'react-native';

import { typography } from '../theme';
import { fitText, isCut } from './fit';

// One for all texts: a list row must not pay for an observer of its own.
const refits = new WeakMap<Element, () => void>();
let shared: ResizeObserver | undefined;
const observer = () =>
  (shared ??= new ResizeObserver((entries) => {
    for (const { target } of entries) refits.get(target)?.();
  }));

export function useFit(text: React.ReactNode, variant: keyof typeof typography, lines?: number) {
  const ref = useRef<React.ComponentRef<typeof Text>>(null);

  // Before the paint: the large text is never seen.
  useLayoutEffect(() => {
    const node = ref.current as unknown as HTMLElement | null;
    if (!node) return;
    let width = -1;
    const refit = () => {
      if (node.clientWidth === width || node.clientWidth === 0) return;
      fitText(node, typography[variant].fontSize, { lines, cut: lines === 1 ? () => isCut(node) : undefined });
      width = node.clientWidth;
    };
    refit();
    refits.set(node, refit);
    observer().observe(node);
    return () => {
      observer().unobserve(node);
      refits.delete(node);
    };
  }, [text, variant, lines]);

  return ref;
}
