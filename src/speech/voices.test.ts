import { voicesForLanguage, type VoiceInfo } from './voices';

const voice = (
  name: string,
  language: string,
  quality: VoiceInfo['quality'] = 'Default',
): VoiceInfo => ({ identifier: `id.${name}`, name, language, quality });

const names = (voices: VoiceInfo[]) => voices.map((v) => v.name);

describe('voicesForLanguage', () => {
  it('keeps every region of the requested language and nothing else', () => {
    const voices = [voice('Daniel', 'en-GB'), voice('Lesya', 'uk-UA'), voice('Samantha', 'en-US')];

    expect(names(voicesForLanguage(voices, 'en'))).toEqual(['Daniel', 'Samantha']);
    expect(names(voicesForLanguage(voices, 'uk'))).toEqual(['Lesya']);
  });

  it('accepts underscore and upper-case language tags', () => {
    const voices = [voice('A', 'uk_UA'), voice('B', 'UK-ua')];

    expect(names(voicesForLanguage(voices, 'uk'))).toEqual(['A', 'B']);
  });

  it('does not match a language that only shares the first letters', () => {
    expect(voicesForLanguage([voice('X', 'enx-US')], 'en')).toEqual([]);
  });

  it('puts enhanced voices first, then sorts by name', () => {
    const voices = [
      voice('Samantha', 'en-US'),
      voice('Zoe', 'en-US', 'Enhanced'),
      voice('Daniel', 'en-GB'),
      voice('Ava', 'en-US', 'Enhanced'),
    ];

    expect(names(voicesForLanguage(voices, 'en'))).toEqual(['Ava', 'Zoe', 'Daniel', 'Samantha']);
  });

  it('returns an empty list when the device has no such voice', () => {
    expect(voicesForLanguage([voice('Samantha', 'en-US')], 'uk')).toEqual([]);
  });

  it('leaves the input list untouched', () => {
    const voices = [voice('Samantha', 'en-US'), voice('Daniel', 'en-GB')];

    voicesForLanguage(voices, 'en');

    expect(names(voices)).toEqual(['Samantha', 'Daniel']);
  });
});
