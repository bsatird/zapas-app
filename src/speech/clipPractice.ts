// A session of the recorded words only is for the web (./clipPractice.web.ts, docs/19-pwa-speech.md).
import type { ContentRepo, SettingsRepo } from '../db/types';
import type { LearningService } from '../learning/LearningService';

export function createClipPractice(
  _repos: { content: ContentRepo; settings: SettingsRepo },
  _seed: number,
): LearningService | null {
  return null;
}
