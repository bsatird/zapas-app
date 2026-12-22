// The one question open on the web (./AlertHost.web.tsx), without React Native so that it runs in
// tests. Every question ends in exactly one press: closing it without a choice presses "cancel".
import { createStore } from 'zustand/vanilla';

export type AlertButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
export type AlertContent = { title: string; message: string; buttons: readonly AlertButton[] };

export function createAlerts() {
  const store = createStore<{ open: AlertContent | null }>()(() => ({ open: null }));
  /** Closes first: the answer may open the next question. */
  const press = (button: AlertButton | undefined) => {
    if (!store.getState().open) return;
    store.setState({ open: null });
    button?.onPress?.();
  };
  const dismiss = () => press(store.getState().open?.buttons.find((button) => button.style === 'cancel'));
  return {
    store,
    press,
    dismiss,
    show(content: AlertContent) {
      dismiss(); // a question that is replaced must not stay without an answer
      store.setState({ open: content });
    },
  };
}
