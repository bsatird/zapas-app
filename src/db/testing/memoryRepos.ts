// In-memory fakes for testing learning logic and screens without a database.
// repos.test.ts runs the same contract against these and the SQL implementations.
import { emptyLevelCounts } from '../contentRepo';
import { DEFAULT_SETTINGS } from '../settingsRepo';
import { emptyDay } from '../statsRepo';
import type {
  AchievementsRepo,
  ContentRepo,
  EarnedAchievement,
  DailyActivity,
  ProgressRepo,
  SettingsRepo,
  StatsRepo,
  TestAttempt,
  Word,
  WordProgress,
} from '../types';

export function createMemoryRepos(words: readonly Word[] = [], contentVersion = 'v1') {
  const sorted = [...words].sort((a, b) => a.freqRank - b.freqRank || a.id - b.id);
  const rows = new Map<number, WordProgress>();
  const days = new Map<string, DailyActivity>();
  const attempts: TestAttempt[] = [];
  const settingsValues = { ...DEFAULT_SETTINGS };
  const allRows = () => structuredClone([...rows.values()].sort((a, b) => a.wordId - b.wordId));

  const content: ContentRepo = {
    async getByIds(ids) {
      return sorted.filter((w) => ids.includes(w.id));
    },
    async list({ level, pos } = {}) {
      return sorted.filter((w) => (!level || w.level === level) && (!pos || w.pos === pos));
    },
    async countByLevel() {
      const counts = emptyLevelCounts();
      for (const w of sorted) counts[w.level] += 1;
      return counts;
    },
    async getMeta() {
      return { contentVersion, builtAt: '2026-12-13', sourceAttribution: 'src' };
    },
  };

  const progress: ProgressRepo = {
    async get(wordId) {
      return structuredClone(rows.get(wordId) ?? null);
    },
    async listAll() {
      return allRows();
    },
    async listByStatus(status) {
      return allRows().filter((row) => row.status === status);
    },
    async save(row) {
      // The same CHECK as user.db (migration 2).
      if (![null, 'learned', 'marked'].includes(row.knownVia)) throw new Error(`knownVia: ${row.knownVia}`);
      rows.set(row.wordId, structuredClone(row));
    },
    async remove(wordId) {
      rows.delete(wordId);
    },
  };

  const stats: StatsRepo = {
    async getDay(date) {
      return { ...(days.get(date) ?? emptyDay(date)) };
    },
    async listDays(from, to) {
      return [...days.values()]
        .filter((day) => day.date >= from && day.date <= to)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((day) => ({ ...day }));
    },
    async addToDay(date, delta) {
      const day = days.get(date) ?? emptyDay(date);
      days.set(date, {
        date,
        wordsProgressed: day.wordsProgressed + (delta.wordsProgressed ?? 0),
        newWordsStarted: day.newWordsStarted + (delta.newWordsStarted ?? 0),
        sessionsCompleted: day.sessionsCompleted + (delta.sessionsCompleted ?? 0),
        perfectSessions: day.perfectSessions + (delta.perfectSessions ?? 0),
      });
    },
    async addTestAttempt(attempt) {
      const saved = { ...attempt, id: attempts.length + 1 };
      attempts.push(saved);
      return { ...saved };
    },
    async listTestAttempts(levelFilter) {
      return attempts
        .filter((a) => !levelFilter || a.levelFilter === levelFilter)
        .sort((a, b) => b.takenAt.localeCompare(a.takenAt) || b.id - a.id);
    },
  };

  const earned: EarnedAchievement[] = [];
  const achievements: AchievementsRepo = {
    async list() {
      return earned
        .map((a) => ({ ...a }))
        .sort((a, b) => a.earnedAt.localeCompare(b.earnedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    },
    async add(ids, earnedAt) {
      for (const id of ids) if (!earned.some((a) => a.id === id)) earned.push({ id, earnedAt });
    },
  };

  const settings: SettingsRepo = {
    async get(key) {
      return settingsValues[key];
    },
    async getAll() {
      return { ...settingsValues };
    },
    async set(key, value) {
      settingsValues[key] = value;
    },
  };

  return { content, progress, stats, settings, achievements };
}
