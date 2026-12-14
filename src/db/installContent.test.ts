import { installContent, type ContentFiles } from './installContent';
import { seedContent, word } from './testing/fixtures';
import { openNodeDatabase } from './testing/nodeDriver';

// Stands in for the phone's file system: `installed` is the version of the local copy.
function fakeFiles(installed: string | null, bundled = 'v2') {
  const imports: boolean[] = [];
  let local = installed;
  const files: ContentFiles = {
    async import(overwrite) {
      imports.push(overwrite);
      if (local === null || overwrite) local = bundled;
    },
    async open() {
      const db = openNodeDatabase();
      if (local !== 'corrupt') await seedContent(db, [word(1)], local as string);
      return db;
    },
  };
  return { files, imports };
}

async function version(files: ContentFiles, expected: string) {
  const db = await installContent(files, expected);
  return (await db.all<{ value: string }>("SELECT value FROM meta WHERE key = 'content_version'"))[0]
    .value;
}

test('copies the bundled database on the first launch', async () => {
  const { files, imports } = fakeFiles(null);
  expect(await version(files, 'v2')).toBe('v2');
  expect(imports).toEqual([false]);
});

test('keeps an up-to-date copy', async () => {
  const { files, imports } = fakeFiles('v2');
  expect(await version(files, 'v2')).toBe('v2');
  expect(imports).toEqual([false]);
});

test.each(['v1', 'corrupt'])('replaces a %s copy', async (installed) => {
  const { files, imports } = fakeFiles(installed);
  expect(await version(files, 'v2')).toBe('v2');
  expect(imports).toEqual([false, true]);
});

test('fails loudly when the bundled database does not match the manifest', async () => {
  const { files } = fakeFiles(null, 'v1');
  await expect(installContent(files, 'v2')).rejects.toThrow('v2');
});
