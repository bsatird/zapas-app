// The web version of ./persist.ts. A refusal is an answer like any other: the copy of the progress
// is what protects it then. Never throws.
export async function keepStorage(): Promise<boolean> {
  try {
    const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
    if (!storage?.persist) return false;
    return (await storage.persisted?.()) || (await storage.persist());
  } catch {
    return false;
  }
}
