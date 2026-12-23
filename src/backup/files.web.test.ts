import { backupFiles } from './files.web';
import { copyMarks } from './marks.web';
import { browser } from './testing/browser';

// The download link of a file is given back a minute later.
beforeEach(() => {
  browser(); // before the timers: faking them reads every global, and Node warns about its own localStorage
  jest.useFakeTimers();
  copyMarks.forgotten();
});
afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

describe('saving a copy in the browser', () => {
  it('opens the share menu with a named JSON file and remembers the copy', async () => {
    const page = browser();
    await backupFiles.share('a.json', '{"x":"ї"}');
    expect(page.shared.map((file) => [file.name, file.type])).toEqual([['a.json', 'application/json']]);
    expect(await page.shared[0].text()).toBe('{"x":"ї"}');
    expect(page.downloads).toEqual([]);
    expect(copyMarks.read().copiedAt).not.toBeNull();
  });

  it.each(['none', 'refuses'] as const)('downloads the file when the share menu is: %s', async (share) => {
    const page = browser({ share });
    await backupFiles.share('a.json', '{}');
    expect(page.downloads.map((d) => d.name)).toEqual(['a.json']);
    expect(await page.downloads[0].file.text()).toBe('{}');
    expect(page.attached.size).toBe(0);
    expect(copyMarks.read().copiedAt).not.toBeNull();
  });

  it('a closed share menu saves nothing: no download, no copy remembered', async () => {
    const page = browser({ closed: true });
    await backupFiles.share('a.json', '{}');
    expect(page.downloads).toEqual([]);
    expect(copyMarks.read().copiedAt).toBeNull();
  });
});

describe('choosing a file in the browser', () => {
  it('asks for JSON and reads the chosen file', async () => {
    const page = browser();
    const picked = backupFiles.pick();
    expect([page.input().type, page.input().accept]).toEqual(['file', '.json,application/json']);
    page.choose('text of the file');
    expect(await picked).toBe('text of the file');
    expect(page.attached.size).toBe(0);
  });

  it('returns nothing when the choice is closed', async () => {
    const page = browser();
    const picked = backupFiles.pick();
    page.close();
    expect(await picked).toBeNull();
    expect(page.attached.size).toBe(0);
  });
});
