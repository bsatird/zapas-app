// Joins words.db and user.db in TypeScript, so each stays replaceable and testable on its own.
import type {
  ContentRepo,
  ProgressRepo,
  Word,
  WordFilter,
  WordProgress,
  WordStatus,
} from './types';

export type VocabularyEntry = { word: Word; status: WordStatus; progress: WordProgress | null };

export type VocabularyFilter = WordFilter & { status?: WordStatus };

export type Vocabulary = {
  list(filter?: VocabularyFilter): Promise<VocabularyEntry[]>; // most frequent first
  counts(filter?: WordFilter): Promise<Record<WordStatus, number>>;
};

export function createVocabulary(
  content: ContentRepo,
  progress: ProgressRepo,
  log: (message: string) => void = console.warn,
): Vocabulary {
  const reported = new Set<number>();
  // words.db does not change while the app runs: read it once. A failed read is not kept.
  let words: Promise<Word[]> | null = null;
  const allWords = () =>
    (words ??= content.list().catch((error: unknown) => {
      words = null;
      throw error;
    }));

  async function list({ status, level, pos }: VocabularyFilter = {}) {
    const [all, rows] = await Promise.all([allWords(), progress.listAll()]);
    const byId = new Map(rows.map((row) => [row.wordId, row]));

    // Progress of words that left words.db is kept: the word may come back with the same id.
    const known = new Set(all.map((word) => word.id));
    const orphans = rows.map((r) => r.wordId).filter((id) => !known.has(id) && !reported.has(id));
    if (orphans.length > 0) {
      orphans.forEach((id) => reported.add(id));
      log(`Progress for words missing from words.db: ${orphans.join(', ')}`);
    }

    return all
      .filter((word) => (!level || word.level === level) && (!pos || word.pos === pos))
      .map((word): VocabularyEntry => {
        const row = byId.get(word.id) ?? null;
        return { word, status: row?.status ?? 'new', progress: row };
      })
      .filter((entry) => !status || entry.status === status);
  }

  return {
    list,
    async counts(filter) {
      const counts: Record<WordStatus, number> = { new: 0, learning: 0, known: 0 };
      for (const entry of await list(filter)) counts[entry.status] += 1;
      return counts;
    },
  };
}
