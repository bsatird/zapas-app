/// <reference types="node" />
// `npm run bench`: speed of the data paths on a 5000-word base (docs/09-performance.md).
// Not part of `npm test`. Node's V8 is several times faster than Hermes on a phone, so the
// budgets are relative: they catch a path that got slower, not what the phone feels.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

import { createContentRepo } from '../../src/db/contentRepo';
import type { Database } from '../../src/db/database';
import { createProgressRepo } from '../../src/db/progressRepo';
import { createSettingsRepo } from '../../src/db/settingsRepo';
import { createStatsRepo } from '../../src/db/statsRepo';
import { openNodeDatabase } from '../../src/db/testing/nodeDriver';
import type { Word, WordProgress } from '../../src/db/types';
import { createVocabulary } from '../../src/db/vocabulary';
import { pickDistractors, type DistractorMode } from '../../src/learning/distractors';
import { createLearningService, type LearningService } from '../../src/learning/LearningService';
import { synonymsOf } from '../../src/learning/synonyms';
import { correctAnswer } from '../../src/learning/testing/answers';
import { createProgressModel } from '../../src/progress/model';
import { createQuizHomeModel } from '../../src/quiz/home';
import { createWordsModel } from '../../src/words/model';
import { gridCell, gridLayout } from '../../src/progress/grid';
import { progressStats } from '../../src/progress/stats';
import { createRng } from '../../src/srs/random';
import { simple5 } from '../../src/srs/simple5';
import {
  COPY_ROWS,
  countByStatus,
  indexWords,
  listView,
  selectWords,
  type Filters,
  type IndexedWord,
  type Rows,
} from '../../src/words/select';
import { sizes } from '../../src/theme';
import { collectFacts } from '../../src/achievements/facts';
import { shareWordList } from '../../src/db/openData';
import { BENCH_SIZE, BENCH_TODAY, buildBenchFiles } from './benchData';

jest.setTimeout(120_000);

// Median budgets, ms, on the reference PC. Per keystroke or tap: must leave most of a frame to
// rendering on a phone.
const TAP = 4;
// Once per screen or session.
const ONCE = 50;

// A slower machine is not a slower app: a fixed piece of work is timed first, and every budget
// grows by how much slower than the reference PC it ran (never shrinks).
const CALIBRATION_REFERENCE_MS = 100; // Node 26 under Jest on the PC of docs/09
let speed = 1;
function calibrate() {
  const rng = createRng(1);
  const numbers = Array.from({ length: 200_000 }, () => rng());
  const times: number[] = [];
  for (let i = 0; i < 7; i += 1) {
    const start = performance.now();
    [...numbers].sort((a, b) => a - b);
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return times[3];
}

type Result = { name: string; median: number; p95: number; budget: number; runs: number };
const results: Result[] = [];

async function measure(name: string, budget: number, run: (i: number) => unknown, runs = 30, warmup = 5) {
  for (let i = 0; i < warmup; i += 1) await run(i);
  const times: number[] = [];
  for (let i = 0; i < runs; i += 1) {
    const start = performance.now();
    await run(i);
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const result = {
    name,
    median: times[Math.floor(runs / 2)],
    p95: times[Math.min(runs - 1, Math.ceil(runs * 0.95) - 1)],
    budget,
    runs,
  };
  results.push(result);
  return result;
}

// A failure says by how much, to tell a real slowdown from noise.
function withinBudget({ name, median, budget: base }: Result) {
  const budget = base * speed;
  if (median > budget) {
    const over = median - budget;
    throw new Error(
      `${name}: median ${median.toFixed(2)} ms is over the ${budget.toFixed(1)} ms budget ` +
        `(${base} ms × machine ${speed.toFixed(2)}) by ${over.toFixed(2)} ms (+${((over / budget) * 100).toFixed(0)}%)`,
    );
  }
}

const ms = (value: number) => value.toFixed(2);

let dir: string;
let contentDb: Database;
let userDb: Database;
let words: Word[];
let rows: WordProgress[];
let index: IndexedWord[];
let rowMap: Rows;
let service: LearningService;

const repos = () => {
  const content = createContentRepo(contentDb);
  const progress = createProgressRepo(userDb);
  return { content, progress, stats: createStatsRepo(userDb), settings: createSettingsRepo(userDb) };
};

const newService = () =>
  createLearningService({
    ...repos(),
    scheduler: simple5,
    calendar: { dayOf: () => BENCH_TODAY, minuteOf: () => 12 * 60 },
    clock: () => new Date(`${BENCH_TODAY}T12:00:00.000Z`),
    rng: createRng(5),
    englishVoiceAvailable: async () => true,
  });

beforeAll(async () => {
  const calibration = calibrate();
  speed = Math.max(1, calibration / CALIBRATION_REFERENCE_MS);
  dir = mkdtempSync(join(tmpdir(), 'zapas-bench-'));
  const files = await buildBenchFiles(dir);
  contentDb = openNodeDatabase(files.content);
  userDb = openNodeDatabase(files.user);
  const { content, progress } = repos();
  [words, rows] = await Promise.all([content.list(), progress.listAll()]);
  index = indexWords(words);
  rowMap = new Map(rows.map((row) => [row.wordId, row]));
  service = newService();
});

afterAll(async () => {
  await contentDb?.close();
  await userDb?.close();
  rmSync(dir, { recursive: true, force: true });
  const lines = [
    `Bench: ${words?.length ?? 0} words, ${rows?.length ?? 0} progress rows, Node ${process.version}, ` +
      `budgets × ${speed.toFixed(2)} (machine speed)`,
    '',
    '| Operation | Median, ms | p95, ms | Budget, ms |',
    '|---|---:|---:|---:|',
    ...results.map((r) => `| ${r.name} | ${ms(r.median)} | ${ms(r.p95)} | ${r.budget} |`),
  ];
  // Jest may drop console output of afterAll: the table goes to stdout and to a file.
  const table = `${lines.join('\n')}\n`;
  writeFileSync(join(__dirname, 'last-run.md'), table);
  process.stdout.write(`\n${table}`);
});

const none: Filters = { query: '', levels: [], pos: [] };

// Since 10b the real base (5104 entries) is already larger than BENCH_SIZE: nothing is synthesized.
test('the bench base has at least 5000 words', () => {
  expect(words.length).toBeGreaterThanOrEqual(BENCH_SIZE);
  expect(countByStatus(index, rowMap)).toEqual({ new: words.length - 2100, learning: 600, known: 1500 });
});

describe('data', () => {
  test('read all words and progress (SQLite)', async () => {
    const { content, progress } = repos();
    withinBudget(await measure('read words + progress (SQLite)', ONCE, () => Promise.all([content.list(), progress.listAll()])));
  });

  test('prepare search keys', async () => {
    withinBudget(await measure('indexWords', ONCE, () => indexWords(words)));
  });

  test('profile counts', async () => {
    const vocabulary = createVocabulary(createContentRepo(contentDb), createProgressRepo(userDb));
    withinBudget(await measure('vocabulary.counts (profile)', ONCE, () => vocabulary.counts()));
  });
});

describe('words screen', () => {
  const view = (tab: 'new' | 'learning' | 'known', filters: Partial<Filters>) => () =>
    listView(index, rowMap, tab, { ...none, ...filters });

  test.each([
    ['search "a"', 'a'],
    ['search "ab"', 'ab'],
    ['search "hou"', 'hou'],
    ['search "дім"', 'дім'],
    ['search, no match', 'qzxj'],
  ])('%s', async (name, query) => {
    withinBudget(await measure(`Dictionary: ${name}`, TAP, view('new', { query }), 50));
  });

  test('filters', async () => {
    withinBudget(await measure('Dictionary: level B2', TAP, view('new', { levels: ['B2'] }), 50));
    withinBudget(await measure('Dictionary: noun', TAP, view('new', { pos: ['noun'] }), 50));
    withinBudget(await measure('Dictionary: B1+B2 nouns', TAP, view('new', { levels: ['B1', 'B2'], pos: ['noun'] }), 50));
  });

  // Coming back to the tab re-reads progress (stage 10b, deferred from 11b).
  test('refresh on return to the tab', async () => {
    const model = createWordsModel({ ...repos(), learning: service });
    await model.getState().load();
    withinBudget(await measure('Dictionary: refresh on return', ONCE, () => model.getState().refresh(), 15));
  });

  // Reading (its own ONCE line above) plus indexing and the first list.
  test('open the screen: read, index, first list', async () => {
    withinBudget(
      await measure('Dictionary: full open', 2 * ONCE, async () => {
        const model = createWordsModel({ ...repos(), learning: service });
        await model.getState().load();
        const { index: built, rows: read } = model.getState();
        return listView(built, read, 'new', none);
      }, 15),
    );
  });

  test('tab counters and switching', async () => {
    withinBudget(await measure('tab counters', TAP, () => countByStatus(index, rowMap), 50));
    withinBudget(await measure('tab: Learning (newest first)', TAP, view('learning', {}), 50));
    withinBudget(await measure('tab: Known (newest first)', TAP, view('known', {}), 50));
  });

  // The pill of the switch is taken: the start of the two other segments, for their copies (stage 12).
  test('copies of the two other segments', async () => {
    const copies = (tabs: readonly ('new' | 'learning' | 'known')[], filters: Partial<Filters>) => () =>
      tabs.map((tab) => selectWords(index, rowMap, tab, { ...none, ...filters }, COPY_ROWS));
    withinBudget(await measure('switch copies: Learning + Known', TAP, copies(['learning', 'known'], {}), 50));
    withinBudget(await measure('switch copies: Dictionary + Known', TAP, copies(['new', 'known'], {}), 50));
    withinBudget(
      await measure('switch copies: Dictionary + Known, search "a"', TAP, copies(['new', 'known'], { query: 'a' }), 50),
    );
  });
});

describe('learning', () => {
  test('start a session', async () => {
    withinBudget(await measure('start session, cold (reads words)', ONCE, () => newService().startSession(), 15));
    withinBudget(await measure('start session, warm', ONCE, () => service.startSession(), 15));
  });

  // Every return to the app and every leaving plans the week of reminders (docs/11-motivation).
  test('reminder forecast, 7 days', async () => {
    withinBudget(await measure('reminders: forecast of 7 days', ONCE, () => service.forecast(7), 15));
  });

  test.each<DistractorMode>(['translation', 'word', 'audio'])('distractors: %s', async (mode) => {
    const rng = createRng(3);
    withinBudget(
      await measure(`distractors (${mode}), one exercise`, TAP, (i) => pickDistractors(words[(i * 37) % words.length], words, mode, rng), 100),
    );
  });

  test('distractors, first exercise of a session (pool not prepared yet)', async () => {
    const rng = createRng(4);
    withinBudget(
      await measure('distractors, first exercise (cold pool)', ONCE, (i) => pickDistractors(words[(i * 37) % words.length], [...words], 'translation', rng), 30),
    );
  });

  test('distractors, one exercise of every kind on a fresh pool (first test after launch)', async () => {
    const kinds = [...new Map(words.map((w) => [`${w.pos}|${w.level}`, w])).values()];
    const rng = createRng(6);
    withinBudget(
      await measure(`distractors, all ${kinds.length} kinds, fresh pool`, ONCE, () => {
        const pool = [...words];
        for (const target of kinds) pickDistractors(target, pool, 'translation', rng);
      }, 15),
    );
  });

  // One answer: the exercise is checked and progress, the day and the counters are written.
  test('record an answer', async () => {
    let session: Awaited<ReturnType<LearningService['startSession']>> | null = null;
    const current = async () => {
      if (!session?.ok || !session.session.current()) session = await service.startSession();
      if (!session.ok) throw new Error(`no session: ${session.reason}`);
      return session.session;
    };
    withinBudget(
      await measure('answer: check and write', ONCE, async () => {
        const live = await current();
        return live.submit(correctAnswer(live.current()!));
      }, 30),
    );
  });

  test('synonyms', async () => {
    withinBudget(await measure('synonymsOf, one exercise', TAP, (i) => synonymsOf(words[(i * 41) % words.length], words), 100));
  });

  test('start a test', async () => {
    withinBudget(await measure('start test, cold (new service, reads words)', ONCE, () => newService().startQuiz('all'), 15));
    withinBudget(await measure('start test, warm (20 questions)', ONCE, () => service.startQuiz('all'), 15));
  });
});

describe('achievements', () => {
  // On start, on return, after each session and test, and on the «Досягнення» tab.
  test('facts from the history', async () => {
    const shared = { ...repos(), content: shareWordList(createContentRepo(contentDb)) };
    withinBudget(await measure('achievements: facts', ONCE, () => collectFacts(shared), 15));
  });
});

// Since stage 12 the «Тест» tab is mounted ahead of time, right after «Слова» shows its list: this
// is what it reads then. That it waits for the list is checked in PagerTabs.test.ts; how long the
// first screen really takes is seen only on the phone (docs/16-stage-12.md).
test('the neighbour of the first tab reads its data', async () => {
  withinBudget(
    await measure('Test: read ahead, after the first list', ONCE, () => {
      const model = createQuizHomeModel({ ...repos(), learning: service });
      return model.getState().load();
    }, 15),
  );
});

describe('progress tab', () => {
  test('open the tab: day, words, progress, statistics', async () => {
    withinBudget(
      await measure('Progress: full open', ONCE, () => {
        const model = createProgressModel({ ...repos(), learning: service });
        return model.getState().load();
      }, 15),
    );
  });

  // The grid is one SVG path per status and level: its text is what react-native-svg parses.
  test('grid paths stay small for the full base', () => {
    const stats = progressStats(words, rows);
    const cell = gridCell(words.length, sizes.grid);
    const length = stats.levels
      .map((counts) => gridLayout(counts, 343, cell))
      .reduce((sum, layout) => sum + Object.values(layout.paths).join('').length, 0);
    process.stdout.write(`grid paths of all levels: ${(length / 1024).toFixed(0)} KB\n`);
    expect(length).toBeLessThan(400_000);
  });

  test('statistics and grid', async () => {
    const cell = gridCell(words.length, sizes.grid);
    withinBudget(
      await measure('progressStats + grid', ONCE, () => {
        const stats = progressStats(words, rows);
        return gridLayout(stats.overall, 343, cell);
      }),
    );
  });
});
