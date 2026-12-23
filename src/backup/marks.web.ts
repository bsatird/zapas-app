// The web version of ./marks.ts. In localStorage, not in user.db: they belong to this browser and
// must not travel in a backup file.
import type { CopyMarks, Marks } from './marks';

const KEY = 'zapas-backup';
const NONE: Marks = { copiedAt: null, dismissedAt: null };

// Also in memory: where the storage is off (private browsing), they hold until the page is closed.
let memory = NONE;

const text = (value: unknown) => (typeof value === 'string' ? value : null);

function read(): Marks {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === null) return memory;
    const value = JSON.parse(stored) as Partial<Marks>;
    return { copiedAt: text(value.copiedAt), dismissedAt: text(value.dismissedAt) };
  } catch {
    return memory;
  }
}

function write(marks: Marks) {
  memory = marks;
  try {
    localStorage.setItem(KEY, JSON.stringify(marks));
  } catch {}
}

export const copyMarks: CopyMarks = {
  read,
  copied: (at) => write({ ...read(), copiedAt: at.toISOString() }),
  dismissed: (at) => write({ ...read(), dismissedAt: at.toISOString() }),
  dataReplaced: (what, at) => write(what === 'imported' ? { copiedAt: at.toISOString(), dismissedAt: null } : NONE),
  forgotten: () => write(NONE),
};
