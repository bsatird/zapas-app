// When a copy of the progress was last made, for the reminder of the web version (./marks.web.ts).
// The phone keeps no marks: it has no such reminder.
export type Marks = { copiedAt: string | null; dismissedAt: string | null };

export type CopyMarks = {
  read(): Marks;
  copied(at: Date): void;
  dismissed(at: Date): void; // the reminder was closed
  /** Import or reset: an imported file is itself a copy of the data; wiped data has none. */
  dataReplaced(what: 'imported' | 'wiped', at: Date): void;
  forgotten(): void;
};

export const copyMarks: CopyMarks = {
  read: () => ({ copiedAt: null, dismissedAt: null }),
  copied: () => {},
  dismissed: () => {},
  dataReplaced: () => {},
  forgotten: () => {},
};
