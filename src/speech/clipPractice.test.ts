// The practice of the recorded words: a real session that leaves no trace in the progress.
import { createMemoryRepos } from '../db/testing/memoryRepos';
import { testWord, testWords } from '../learning/testing/words';
import { correctAnswer } from '../learning/testing/answers';
import clips from './clips.json';
import { createClipPractice } from './clipPractice.web';

const recorded = Object.entries(clips.words).map(([word, id]) => testWord(id, { word, translation: `п ${word}`, freqRank: id }));

it('trains only recorded words, and saves nothing in the real progress', async () => {
  const others = testWords(100).filter(({ id }) => !recorded.some((word) => word.id === id));
  const { content, settings, progress, stats } = createMemoryRepos([...recorded, ...others]);
  await settings.set('newPerDay', 0);
  const spies = [jest.spyOn(progress, 'save'), jest.spyOn(stats, 'addToDay'), jest.spyOn(settings, 'set')];

  const learning = createClipPractice({ content, settings }, 1);
  const started = await learning.startSession();
  if (!started.ok) throw new Error(started.reason);
  const seen = new Set<number>();
  for (let exercise = started.session.current(); exercise; exercise = started.session.current()) {
    seen.add(exercise.word.id);
    await started.session.submit(correctAnswer(exercise));
  }
  await started.session.finish();

  expect(seen.size).toBe(15); // ten reviews and five new words
  expect([...seen].every((id) => recorded.some((word) => word.id === id))).toBe(true);
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  expect(await progress.listAll()).toEqual([]);
});

it('takes other words the next time', async () => {
  const { content, settings } = createMemoryRepos([...recorded, ...testWords(20).map((w) => ({ ...w, id: w.id + 90000 }))]);
  const first = async (seed: number) => {
    const started = await createClipPractice({ content, settings }, seed).startSession();
    return started.ok && started.session.current()!.word.id;
  };
  const words = new Set([await first(1), await first(2), await first(3), await first(4), await first(5)]);
  expect(words.size).toBeGreaterThan(1);
});
