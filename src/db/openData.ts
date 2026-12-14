// Start-up order: install words.db, open user.db, migrate it, build the repositories.
import { createAchievementsRepo } from './achievementsRepo';
import { createContentRepo } from './contentRepo';
import type { Database } from './database';
import { installContent, type ContentFiles } from './installContent';
import { migrate } from './migrations';
import { createProgressRepo } from './progressRepo';
import { createSettingsRepo } from './settingsRepo';
import { createStatsRepo } from './statsRepo';
import { createUserDataRepo } from './userData';
import type { AchievementsRepo, ContentRepo, ProgressRepo, SettingsRepo, StatsRepo, UserDataRepo, Word } from './types';
import { createVocabulary, type Vocabulary } from './vocabulary';

export type AppData = {
  content: ContentRepo;
  progress: ProgressRepo;
  stats: StatsRepo;
  settings: SettingsRepo;
  userData: UserDataRepo;
  achievements: AchievementsRepo;
  vocabulary: Vocabulary;
  schemaVersion: number;
  close(): Promise<void>;
};

export type DataSources = {
  content: ContentFiles;
  expectedVersion: string;
  openUserDb(): Promise<Database>;
  now: string;
};

// words.db does not change while the app runs: the words tab, sessions, «Прогрес» and the profile
// share one read of all 5000 words instead of four copies (docs/09-performance.md). Frozen, so no
// screen can reorder it under the others; a failed read is not kept.
export function shareWordList(repo: ContentRepo): ContentRepo {
  let all: Promise<Word[]> | undefined;
  return {
    ...repo,
    list(filter) {
      if (filter && Object.values(filter).some((v) => v !== undefined)) return repo.list(filter);
      return (all ??= repo.list().then(
        (words) => Object.freeze(words) as Word[],
        (error: unknown) => {
          all = undefined;
          throw error;
        },
      ));
    },
  };
}

export async function openData(sources: DataSources): Promise<AppData> {
  const contentDb = await installContent(sources.content, sources.expectedVersion);
  let userDb: Database | undefined;
  try {
    userDb = await sources.openUserDb();
    const schemaVersion = await migrate(userDb, sources.now);
    const content = shareWordList(createContentRepo(contentDb));
    const progress = createProgressRepo(userDb);
    const opened = userDb;
    return {
      content,
      progress,
      stats: createStatsRepo(userDb),
      settings: createSettingsRepo(userDb),
      userData: createUserDataRepo(userDb),
      achievements: createAchievementsRepo(userDb),
      vocabulary: createVocabulary(content, progress),
      schemaVersion,
      async close() {
        await opened.close();
        await contentDb.close();
      },
    };
  } catch (error) {
    await userDb?.close().catch(() => undefined);
    await contentDb.close().catch(() => undefined);
    throw error;
  }
}
