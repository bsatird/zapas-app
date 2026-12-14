// What the "Test" tab needs from the service (stage 7).
import { createMemoryRepos } from '../db/testing/memoryRepos';
import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import { createLearningService } from './LearningService';
import { testWords } from './testing/words';
import { zonedCalendar } from './testing/zonedCalendar';

function setup() {
  const repos = createMemoryRepos(testWords(40));
  const env = { now: new Date('2026-12-14T10:00:00Z') };
  const service = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar: zonedCalendar('Europe/Kyiv'),
    clock: () => env.now,
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  return { ...repos, env, service };
}

describe('startQuiz', () => {
  it('gives 20 translation questions of 4 options, words of any status', async () => {
    const { service } = setup();
    for (let id = 1; id <= 20; id += 1) await service.markKnown(id);
    const questions = await service.startQuiz('all');
    expect(questions).toHaveLength(20);
    for (const q of questions) {
      expect(q.type).toBe('chooseTranslation');
      expect(q.options).toHaveLength(4);
      expect(q.options.some((o) => o.wordId === q.word.id)).toBe(true);
    }
    // Both halves of the dictionary: known words and untouched ones.
    expect(questions.some((q) => q.word.id <= 20)).toBe(true);
    expect(questions.some((q) => q.word.id > 20)).toBe(true);
  });

  it('gives no questions for an empty level', async () => {
    expect(await setup().service.startQuiz('C1')).toEqual([]);
  });
});

describe('saveQuiz', () => {
  it('stores level, score, total and the moment', async () => {
    const { service } = setup();
    await service.saveQuiz({ levelFilter: 'A1', score: 17, total: 20 });
    expect(await service.quizAttempts()).toEqual([
      { id: 1, levelFilter: 'A1', score: 17, total: 20, takenAt: '2026-12-14T10:00:00.000Z' },
    ]);
  });

  it('changes neither word statuses nor the day', async () => {
    const { service, progress, stats } = setup();
    await service.startLearning(1);
    const before = await progress.listAll();
    await service.startQuiz('all');
    await service.saveQuiz({ levelFilter: 'all', score: 20, total: 20 });
    expect(await progress.listAll()).toEqual(before);
    expect(await stats.listDays('0000-01-01', '9999-12-31')).toEqual([]);
  });
});

describe('notKnown', () => {
  it('keeps new and learning words, drops known ones', async () => {
    const { service } = setup();
    await service.startLearning(2);
    await service.markKnown(3);
    expect(await service.notKnown([1, 2, 3])).toEqual([1, 2]);
  });
});
