// What "About" shows: the app's version and the content_version of the word database in use.
import type { ContentRepo } from '../db/types';

export type Versions = { app: string; content: string };

export async function loadVersions(content: ContentRepo, appVersion: string | undefined): Promise<Versions> {
  return { app: appVersion ?? '', content: (await content.getMeta()).contentVersion };
}
