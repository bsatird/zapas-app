// Opens both databases once and hands the repositories to the screens.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';

import manifest from '../../assets/db/words.manifest.json';
import { claimApp, OtherTabError } from './appLock';
import { contentFiles, openUserDb } from './expoDriver';
import { openData, type AppData } from './openData';

export type DataState =
  | { status: 'loading' }
  | { status: 'error'; otherTab: boolean }
  | { status: 'ready'; data: AppData };

// Module-level so that a remount or Fast Refresh never opens the databases twice.
let opening: Promise<AppData> | undefined;

function openOnce(): Promise<AppData> {
  opening ??= claimApp()
    .then(() =>
      openData({
        content: contentFiles,
        expectedVersion: manifest.content_version,
        openUserDb,
        now: new Date().toISOString(),
      }),
    )
    .catch((error) => {
      opening = undefined;
      throw error;
    });
  return opening;
}

export function useDataLoader(): { state: DataState; retry: () => void } {
  const [state, setState] = useState<DataState>({ status: 'loading' });

  const load = useCallback(() => {
    openOnce().then(
      (data) => setState({ status: 'ready', data }),
      (error) => {
        console.error(error);
        setState({ status: 'error', otherTab: error instanceof OtherTabError });
      },
    );
  }, []);

  useEffect(load, [load]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    load();
  }, [load]);

  return { state, retry };
}

const DataContext = createContext<AppData | null>(null);

export const DataProvider = DataContext.Provider;

export function useData(): AppData {
  const data = useContext(DataContext);
  if (!data) throw new Error('useData must be used inside DataProvider');
  return data;
}
