// ТИМЧАСОВО, видалити після вибору: the palette picker keeps its choice in a file, not in user.db.
import { choosePalette, restorePalette } from './paletteExperiment';
import { paletteChoice } from './useTheme';

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'documents:' },
  File: class {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    create() {
      mockFiles.set(this.uri, '');
    }
    async write(text: string) {
      mockFiles.set(this.uri, text);
    }
    async text() {
      return mockFiles.get(this.uri) ?? '';
    }
  },
}));

const FILE = 'documents:/palette-experiment.json';

beforeEach(() => {
  mockFiles.clear();
  paletteChoice.setState({ id: 'current' });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

it('switches at once and saves the choice', async () => {
  await choosePalette('forest');
  expect(paletteChoice.getState().id).toBe('forest');
  expect(mockFiles.get(FILE)).toBe('"forest"');
});

it('restores the saved choice at start', async () => {
  mockFiles.set(FILE, '"sea"');
  await restorePalette();
  expect(paletteChoice.getState().id).toBe('sea');
});

it.each([
  ['no file', undefined],
  ['an unknown palette', '"neon"'],
  ['a broken file', '{'],
])('keeps the current palette with %s', async (_, text) => {
  if (text !== undefined) mockFiles.set(FILE, text);
  await expect(restorePalette()).resolves.toBeUndefined();
  expect(paletteChoice.getState().id).toBe('current');
});
