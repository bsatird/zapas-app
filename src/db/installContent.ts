// Puts the bundled words.db on the device and replaces the copy when content_version changes.
import type { Database } from './database';

export type ContentFiles = {
  // Copies the bundled database; without `overwrite` an existing copy is left as is.
  import(overwrite: boolean): Promise<void>;
  open(): Promise<Database>;
};

async function openVersion(files: ContentFiles, expected: string): Promise<Database | null> {
  let db: Database | undefined;
  try {
    db = await files.open();
    const [row] = await db.all<{ value: string }>(
      "SELECT value FROM meta WHERE key = 'content_version'",
    );
    if (row?.value === expected) return db;
  } catch {
    // A damaged or half-copied file is replaced, the same as an old one.
  }
  await db?.close().catch(() => undefined);
  return null;
}

export async function installContent(files: ContentFiles, expected: string): Promise<Database> {
  await files.import(false);
  const current = await openVersion(files, expected);
  if (current) return current;

  await files.import(true);
  const replaced = await openVersion(files, expected);
  if (replaced) return replaced;
  throw new Error(`Bundled words.db does not match version ${expected}`);
}
