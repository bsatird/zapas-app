// The files shipped inside the app: rebuilt by scripts/wordlist/build_all.py.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import manifest from '../../assets/db/words.manifest.json';
import { createContentRepo } from './contentRepo';
import { REGISTERS } from './types';
import { openNodeDatabase } from './testing/nodeDriver';

const root = join(__dirname, '../..');
const open = () => openNodeDatabase(join(root, 'assets/db/words.db'));

test('the bundled database matches its manifest', async () => {
  const content = createContentRepo(open());
  expect((await content.getMeta()).contentVersion).toBe(manifest.content_version);
  expect(await content.list()).toHaveLength(manifest.word_count);
});

// ids.csv keys an entry by its word, and a homograph's second entry by `word#pos` (stage 10b).
test('every bundled word has the id recorded in ids.csv', async () => {
  const csv = readFileSync(join(root, 'scripts/wordlist/curated/ids.csv'), 'utf-8');
  const ids = new Map(
    csv.trim().split(/\r?\n/).slice(1).map((line) => {
      const [id, ...rest] = line.split(',');
      return [rest.join(','), Number(id)];
    }),
  );
  const words = await createContentRepo(open()).list();
  const idOf = (word: string, pos: string) => ids.get(`${word}#${pos}`) ?? ids.get(word);
  expect(words.filter((w) => idOf(w.word.toLowerCase(), w.pos) !== w.id)).toEqual([]);
});

test('the style mark of a translation is a separate field, not part of the text', async () => {
  const words = await createContentRepo(open()).list();
  expect(words.filter((w) => !REGISTERS.includes(w.register))).toEqual([]);
  const marked = / \((розм|груб|вульг|образл|зневажл|жарг|сленг)\.\)$/;
  expect(words.filter((w) => marked.test(w.translation)).map((w) => w.word)).toEqual([]);
  const kid = words.find((w) => w.word === 'kid')!;
  expect([kid.translation, kid.register]).toEqual(['дитина', 'colloq']);
});
