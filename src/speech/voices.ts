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
