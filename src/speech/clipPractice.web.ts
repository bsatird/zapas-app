// A session of the recorded words only, opened from the journal of speech (docs/19-pwa-speech.md).
// Its progress lives in memory: the real one is neither read nor written.
import { createMemoryRepos } from '../db/testing/memoryRepos';
import type { ContentRepo, SettingsRepo } from '../db/types';
import { deviceCalendar, momentAt } from '../learning/calendar';
import { createLearningService, type LearningService } from '../learning/LearningService';
import { createRng, shuffle } from '../srs/random';
import { DEFAULT_SCHEDULER as scheduler } from '../srs/registry';
import clips from './clips.json';

const WORDS = 40; // drawn anew every time: a session takes 15 of them
const NEW_WORDS = 5; // go through every exercise; the rest are due reviews, one exercise each
const LONG_AGO_MS = 60 * 24 * 60 * 60 * 1000;

export function createClipPractice(
  { content, settings }: { content: ContentRepo; settings: SettingsRepo },
  seed: number,
): LearningService {
  const { progress, stats } = createMemoryRepos();
  const rng = createRng(seed);
  const before = momentAt(deviceCalendar, new Date(Date.now() - LONG_AGO_MS));

  const filled = Promise.all(
    shuffle(rng, Object.values(clips.words)).slice(0, WORDS).map((wordId, place) => {
      let card = scheduler.init(before);
      while (place >= NEW_WORDS && scheduler.queue(card, before.today) === 'acquisition') {
        card = scheduler.onAnswer(card, { correct: true, exerciseType: 'spell' }, before).card;
      }
      return progress.save({
        wordId,
        ...card,
        scheduler: scheduler.name,
        correctCount: 0,
        wrongCount: 0,
        firstSeenDate: before.today, // «Нових слів на день» does not count here
        lastProgressedDate: null,
        // The order of the draw: a session takes the first words by this time.
        addedAt: new Date(before.now.getTime() + place).toISOString(),
        knownAt: null,
        knownVia: null,
        updatedAt: before.now.toISOString(),
      });
    }),
  );
  const learning = createLearningService({
    content,
    settings,
    progress,
    stats,
    scheduler,
    calendar: deviceCalendar,
    clock: () => new Date(),
    rng,
    englishVoiceAvailable: async () => true,
  });
  return { ...learning, startSession: () => filled.then(learning.startSession) };
}
