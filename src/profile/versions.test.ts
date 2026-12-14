// The two versions on the "About" screen: the app and the bundled word database.
import { join } from 'node:path';

import manifest from '../../assets/db/words.manifest.json';
import { createContentRepo } from '../db/contentRepo';
import { openNodeDatabase } from '../db/testing/nodeDriver';
import { uk } from '../i18n/uk';
import { loadVersions } from './versions';

const bundled = () => createContentRepo(openNodeDatabase(join(__dirname, '../../assets/db/words.db')));

test('gives the app version and the content_version of the word database', async () => {
  expect(await loadVersions(bundled(), '1.0.0')).toEqual({ app: '1.0.0', content: manifest.content_version });
});

test('an app version missing from the config is an empty line, not "undefined"', async () => {
  expect((await loadVersions(bundled(), undefined)).app).toBe('');
});

test('each version has its own labelled line', () => {
  expect(uk.about.appVersion('1.0.0')).toBe('Версія застосунку: 1.0.0');
  expect(uk.about.contentVersion('0.3.0')).toBe('Версія бази слів: 0.3.0');
});
