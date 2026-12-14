// Numbers of the progress tab: statuses over the whole base, per level and per part of speech.
import { LEVELS, type Level, type PartOfSpeech, type Word, type WordProgress, type WordStatus } from '../db/types';

export type Counts = Record<WordStatus, number> & { total: number };
export type LevelStats = Counts & { level: Level };
export type PosStats = Counts & { pos: PartOfSpeech };
export type ProgressStats = { overall: Counts; levels: LevelStats[]; parts: PosStats[] };

const noWords = (): Counts => ({ known: 0, learning: 0, new: 0, total: 0 });

// Progress of words that are not in words.db is ignored: they are shown nowhere.
export function progressStats(words: readonly Word[], rows: readonly WordProgress[]): ProgressStats {
  const statuses = new Map(rows.map((row) => [row.wordId, row.status]));
  const overall = noWords();
  const levels = new Map<Level, Counts>();
  const parts = new Map<PartOfSpeech, Counts>();
  const groupOf = <K>(groups: Map<K, Counts>, key: K) => {
    let group = groups.get(key);
    if (!group) groups.set(key, (group = noWords()));
    return group;
  };

  for (const { id, level, pos } of words) {
    const status: WordStatus = statuses.get(id) ?? 'new';
    for (const counts of [overall, groupOf(levels, level), groupOf(parts, pos)]) {
      counts[status] += 1;
      counts.total += 1;
    }
  }

  return {
    overall,
    levels: LEVELS.flatMap((level) => {
      const counts = levels.get(level);
      return counts ? [{ level, ...counts }] : [];
    }),
    parts: [...parts]
      .map(([pos, counts]) => ({ pos, ...counts }))
      .sort((a, b) => b.total - a.total || a.pos.localeCompare(b.pos)),
  };
}

/** Whole percent, rounded down; 'under1' keeps a first known word from reading as 0 %. */
export function percentKnown({ known, total }: { known: number; total: number }): number | 'under1' {
  if (total === 0) return 0;
  const percent = Math.floor((known * 100) / total);
  return percent === 0 && known > 0 ? 'under1' : percent;
}
