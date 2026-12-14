// Builds the learning service and the words model once per opened database.
import * as Speech from 'expo-speech';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useStore } from 'zustand';

import { useData } from '../../db/DataProvider';
import type { AppData } from '../../db/openData';
import { deviceCalendar } from '../../learning/calendar';
import { createLearningService, type LearningService } from '../../learning/LearningService';
import { voicesForLanguage } from '../../speech/voices';
import { createRng } from '../../srs/random';
import { DEFAULT_SCHEDULER } from '../../srs/registry';
import { createWordsModel, type WordsModel, type WordsState } from '../../words/model';

type Words = { model: WordsModel; learning: LearningService };

function createWords({ content, progress, stats, settings }: AppData): Words {
  const learning = createLearningService({
    content,
    progress,
    stats,
    settings,
    scheduler: DEFAULT_SCHEDULER,
    calendar: deviceCalendar,
    clock: () => new Date(),
    rng: createRng(Date.now()),
    englishVoiceAvailable: async () =>
      voicesForLanguage(await Speech.getAvailableVoicesAsync(), 'en').length > 0,
  });
  return { learning, model: createWordsModel({ content, progress, learning }) };
}

const WordsContext = createContext<Words | null>(null);

export function WordsProvider({ children }: { children: ReactNode }) {
  const data = useData();
  const [words] = useState(() => createWords(data));

  useEffect(() => {
    words.model.getState().load();
  }, [words]);

  return <WordsContext.Provider value={words}>{children}</WordsContext.Provider>;
}

export function useWords(): Words {
  const words = useContext(WordsContext);
  if (!words) throw new Error('useWords must be used inside WordsProvider');
  return words;
}

export function useWordsState<T>(selector: (state: WordsState) => T): T {
  return useStore(useWords().model, selector);
}
