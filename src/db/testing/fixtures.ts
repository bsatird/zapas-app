import type { Database } from '../database';
import type { Level, PartOfSpeech, Word, WordProgress } from '../types';

export function word(id: number, level: Level = 'A1', pos: PartOfSpeech = 'noun'): Word {
  return {
    id,
    word: `word${id}`,
    ipa: '/w/',
    pos,
    level,
    translation: `слово${id}`,
    translationAlt: id % 2 ? null : 'ще; одне',
    register: id % 3 ? 'none' : 'colloq',
    altRegister: 'none',
    exampleEn: `word${id} example`,
    exampleUk: 'приклад',
    freqRank: id * 10,
  };
}

// A known row is `marked` unless the patch says otherwise: the way a test usually gets one.
export function progress(wordId: number, patch: Partial<WordProgress> = {}): WordProgress {
  return {
    knownVia: patch.status === 'known' ? 'marked' : null,
    wordId,
    status: 'learning',
    dueDate: null,
    scheduler: 'simple5',
    schedulerState: { stage: 1, reviewStep: 0, lapses: 0 },
    correctCount: 0,
    wrongCount: 0,
    firstSeenDate: null,
    lastProgressedDate: null,
    addedAt: '2026-12-13T10:00:00.000Z',
    knownAt: null,
    updatedAt: '2026-12-13T10:00:00.000Z',
    ...patch,
  };
}

// The words.db schema the pipeline produces (scripts/wordlist/steps/build.py), or an older one
// that a phone may still have: `stage10a` without `register` (the style mark sat in the
// translation), `stage11a` without `alt_register`.
export type ContentSchema = 'current' | 'stage11a' | 'stage10a';

export async function seedContent(
  db: Database,
  words: Word[],
  contentVersion = 'v1',
  { schema = 'current' }: { schema?: ContentSchema } = {},
) {
  const register = schema !== 'stage10a';
  const altRegister = schema === 'current';
  await db.exec(`
    CREATE TABLE words (id INTEGER PRIMARY KEY, word TEXT, ipa TEXT, pos TEXT, level TEXT,
      translation TEXT, translation_alt TEXT, ${register ? "register TEXT NOT NULL DEFAULT 'none'," : ''}
      ${altRegister ? "alt_register TEXT NOT NULL DEFAULT 'none'," : ''}
      example_en TEXT, example_uk TEXT, freq_rank INTEGER, image TEXT, audio TEXT);
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
  `);
  for (const w of words) {
    const values = [
      ...[w.id, w.word, w.ipa, w.pos, w.level, w.translation, w.translationAlt],
      ...(register ? [w.register] : []),
      ...(altRegister ? [w.altRegister] : []),
      ...[w.exampleEn, w.exampleUk, w.freqRank],
    ];
    await db.run(`INSERT INTO words VALUES (${'?, '.repeat(values.length)}NULL, NULL)`, values);
  }
  const meta = { content_version: contentVersion, built_at: '2026-12-13', source_attribution: 'src' };
  for (const [key, value] of Object.entries(meta)) {
    await db.run('INSERT INTO meta VALUES (?, ?)', [key, value]);
  }
}
