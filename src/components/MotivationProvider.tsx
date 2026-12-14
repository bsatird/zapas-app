// Reminders and achievements for the whole app, built once per opened database
// (docs/11-motivation.md). The week of reminders is planned again at start, on every return to the
// app and on leaving it. Achievements are looked at on start, on return, after a session or a test
// and after import or reset; whatever is new gives one message, never one per achievement.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { createStore, type StoreApi } from 'zustand/vanilla';

import type { Achievement } from '../achievements/catalog';
import { collectFacts } from '../achievements/facts';
import { messageOf, type AchievementMessage } from '../achievements/messages';
import { createAchievements, type Achievements } from '../achievements/service';
import { useData } from '../db/DataProvider';
import { configureNotifications, dismissDelivered, notifier } from '../reminders/notifier';
import { createReminders, type Reminders } from '../reminders/service';
import { useWords } from './words/WordsProvider';

export type Toast = AchievementMessage;

type Motivation = {
  reminders: Reminders;
  achievements: Achievements;
  toast: StoreApi<{ toast: Toast | null }>;
  /** A session was counted: what it earned (shown on its summary); the reminders change. */
  afterSession(): Promise<Achievement[]>;
  /** A test was saved: what it earned (shown on its result). */
  afterQuiz(): Promise<Achievement[]>;
  /** Import or reset replaced the data. */
  afterDataReplaced(): Promise<void>;
  /** On the tabs (return to the app, «Прогрес»): anything new shows as a toast. */
  checkAchievements(): Promise<void>;
};

const MotivationContext = createContext<Motivation | null>(null);

export function MotivationProvider({ children }: { children: ReactNode }) {
  const data = useData();
  const { learning } = useWords();
  const [motivation] = useState<Motivation>(() => {
    const reminders = createReminders({ notifier, settings: data.settings, forecast: learning.forecast });
    const achievements = createAchievements({
      facts: () => collectFacts(data),
      repo: data.achievements,
      clock: () => new Date(),
      generation: data.userData.generation,
    });
    const toast = createStore<{ toast: Toast | null }>()(() => ({ toast: null }));
    let shown = 0;
    // A failed look at the achievements costs nothing but the message: the next look finds them.
    const sync = () =>
      achievements.sync().catch((error: unknown) => {
        console.warn(error);
        return [];
      });
    const show = (earned: Achievement[], already: boolean) => {
      const next = messageOf(earned, already, (shown += 1));
      if (next) toast.setState({ toast: next });
    };
    return {
      reminders,
      achievements,
      toast,
      async afterSession() {
        const earned = await sync();
        void reminders.sync(); // never rejects; the summary does not wait for iOS
        return earned;
      },
      afterQuiz: sync,
      async afterDataReplaced() {
        toast.setState({ toast: null });
        await reminders.sync();
        show(await sync(), true);
      },
      async checkAchievements() {
        show(await sync(), false);
      },
    };
  });

  useEffect(() => {
    configureNotifications();
    dismissDelivered();
    motivation.reminders.sync();
    // The first look after the update finds all progress made before achievements existed.
    motivation.achievements
      .sync()
      .then((earned) => {
        const next = messageOf(earned, true, 0);
        if (next) motivation.toast.setState({ toast: next });
      })
      .catch((error: unknown) => console.warn(error));
    // Back in the app: the day may have changed. Leaving it: words may have moved on «Слова».
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active' || state === 'background') motivation.reminders.sync();
      if (state === 'active') {
        dismissDelivered();
        motivation.checkAchievements();
      }
    });
    return () => listener.remove();
  }, [motivation]);

  return <MotivationContext.Provider value={motivation}>{children}</MotivationContext.Provider>;
}

export function useMotivation(): Motivation {
  const motivation = useContext(MotivationContext);
  if (!motivation) throw new Error('useMotivation must be used inside MotivationProvider');
  return motivation;
}
