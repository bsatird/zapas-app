import { useStore } from 'zustand';

import type { TrainingModel, TrainingState } from '../../training/model';

export function useTraining<T>(model: TrainingModel, selector: (state: TrainingState) => T): T {
  return useStore(model, selector);
}
