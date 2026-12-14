// The two states of the name in the profile, without React Native: shown as text, or edited.
import { createStore } from 'zustand/vanilla';

export type NameEditorDeps = {
  save(name: string): Promise<boolean>; // false: not stored, the failure is already reported
  announce(): void;
};

export type NameEditorState = {
  editing: boolean;
  previous: string;
  draft: string;
  start(current: string): void;
  change(text: string): void;
  /** ✓ on the keyboard or a touch outside; both may arrive for one edit. */
  finish(): Promise<void>;
};

export function createNameEditor(deps: NameEditorDeps) {
  return createStore<NameEditorState>()((set, get) => ({
    editing: false,
    previous: '',
    draft: '',

    start: (current) => set({ editing: true, previous: current, draft: current }),
    change: (draft) => set({ draft }),

    async finish() {
      const { editing, previous, draft } = get();
      if (!editing) return;
      set({ editing: false });
      const name = draft.trim();
      // An empty name means "never mind": the previous one stays.
      if (name === '' || name === previous) return;
      if (await deps.save(name)) deps.announce();
    },
  }));
}
