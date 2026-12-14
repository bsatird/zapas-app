import { backupFiles } from './files';

const log: string[] = [];
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache:' },
  File: class {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    create(options: { overwrite?: boolean }) {
      log.push(`create ${this.uri} overwrite ${options.overwrite}`);
    }
    async write(text: string) {
      log.push(`write ${text}`);
    }
    async text() {
      return `text of ${this.uri}`;
    }
    delete() {
      log.push(`delete ${this.uri}`);
    }
  },
}));
jest.mock('expo-sharing', () => ({ shareAsync: async (uri: string) => void log.push(`share ${uri}`) }));
const mockPick = jest.fn();
jest.mock('expo-document-picker', () => ({ getDocumentAsync: (options: unknown) => mockPick(options) }));

beforeEach(() => (log.length = 0));

it('writes the backup to the cache, replacing an older one, and opens the share sheet', async () => {
  await backupFiles.share('a.json', '{}');
  expect(log).toEqual(['create cache:/a.json overwrite true', 'write {}', 'share cache:/a.json']);
});

it('reads the chosen file and removes the copy the picker made', async () => {
  mockPick.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'cache:/picked.json' }] });
  expect(await backupFiles.pick()).toBe('text of cache:/picked.json');
  expect(log).toEqual(['delete cache:/picked.json']);
  expect(mockPick).toHaveBeenCalledWith({ type: 'application/json', copyToCacheDirectory: true });
});

it('returns nothing when the picker is closed', async () => {
  mockPick.mockResolvedValueOnce({ canceled: true, assets: null });
  expect(await backupFiles.pick()).toBeNull();
});
