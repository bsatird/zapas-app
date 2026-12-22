// The list of recorded words against the database: a recording belongs to a word id for good.
import { openNodeDatabase } from '../db/testing/nodeDriver';
import clips from './clips.json';

it('has every word of the database but homographs, each under its own id', async () => {
  const db = openNodeDatabase('assets/db/words.db');
  const rows = await db.all<{ id: number; word: string }>('SELECT id, word FROM words');
  await db.close();
  const spellings = new Map<string, number>();
  for (const { word } of rows) spellings.set(word.toLowerCase(), (spellings.get(word.toLowerCase()) ?? 0) + 1);
  const single = rows.filter(({ word }) => spellings.get(word.toLowerCase()) === 1);
  expect(new Map(Object.entries(clips.words))).toEqual(new Map(single.map(({ word, id }) => [word, id])));
});
