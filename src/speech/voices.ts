export type VoiceInfo = {
  identifier: string;
  name: string;
  language: string;
  quality: 'Default' | 'Enhanced' | (string & {});
};

/** Voices whose BCP 47 tag has the given primary language, enhanced first, then by name. */
export function voicesForLanguage<T extends VoiceInfo>(voices: T[], language: string): T[] {
  return voices
    .filter((voice) => voice.language.toLowerCase().split(/[-_]/)[0] === language)
    .sort(
      (a, b) =>
        Number(b.quality === 'Enhanced') - Number(a.quality === 'Enhanced') ||
        a.name.localeCompare(b.name),
    );
}

/** The saved choice «Авто»: the best voice the device has at the moment of speaking. */
export const AUTO_VOICE = 'auto';

/** «Швидкість озвучки»: slow, normal, fast, as a share of the system's normal rate. */
export const SPEECH_RATES = [0.75, 1, 1.2] as const;

/** What «Прослухати зразок» reads. English content to be heard, not interface text, so it is not
 * in uk.ts; kept here so that every voice is compared on the same words. */
export const VOICE_SAMPLE = 'The quick brown fox jumps over the lazy dog.';

// Apple's joke and formant voices (Albert, Bells, Eloquence). They are all tagged en-US and
// «Default», and by name several of them would come before every natural voice.
const ROBOTIC = /^com\.apple\.(speech\.synthesis\.voice|eloquence)\./;

/** expo-speech reports an iOS Premium voice as «Default»: only its identifier tells. */
export const isBetterQuality = (voice: VoiceInfo): boolean =>
  voice.quality === 'Enhanced' || voice.identifier.includes('.premium.');

/** The en-US voices to choose from: the better ones first, then by name. */
export function englishUsVoices<T extends VoiceInfo>(voices: T[]): T[] {
  return voices
    .filter((voice) => voice.language.toLowerCase().replace('_', '-') === 'en-us' && !ROBOTIC.test(voice.identifier))
    .sort((a, b) => Number(isBetterQuality(b)) - Number(isBetterQuality(a)) || a.name.localeCompare(b.name));
}

/** The identifier to speak with: the saved one if the device has it, else the best of the list
 * (`englishUsVoices`), else none, which leaves the choice to the system. */
export function pickVoice(saved: string, list: readonly VoiceInfo[]): string | undefined {
  return (list.find((voice) => voice.identifier === saved) ?? list[0])?.identifier;
}
