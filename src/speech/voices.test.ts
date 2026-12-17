import { AUTO_VOICE, englishUsVoices, isBetterQuality, pickVoice, voicesForLanguage, type VoiceInfo } from './voices';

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

describe('englishUsVoices', () => {
  it('keeps en-US in either spelling and nothing else', () => {
    const voices = [voice('B', 'en_US'), voice('A', 'en-US'), voice('Daniel', 'en-GB'), voice('Lesya', 'uk-UA')];

    expect(names(englishUsVoices(voices))).toEqual(['A', 'B']);
  });

  it('puts enhanced voices first, then sorts by name', () => {
    const voices = [voice('Samantha', 'en-US'), voice('Zoe', 'en-US', 'Enhanced'), voice('Aaron', 'en-US'), voice('Evan', 'en-US', 'Enhanced')];

    expect(names(englishUsVoices(voices))).toEqual(['Evan', 'Zoe', 'Aaron', 'Samantha']);
  });

  it('counts a premium voice, which expo-speech reports as Default, as better', () => {
    const premium = { ...voice('Zoe', 'en-US'), identifier: 'com.apple.voice.premium.en-US.Zoe' };

    expect(isBetterQuality(premium)).toBe(true);
    expect(names(englishUsVoices([voice('Aaron', 'en-US'), premium]))).toEqual(['Zoe', 'Aaron']);
  });

  it('leaves out the joke and formant voices of iOS', () => {
    const voices = [
      { ...voice('Albert', 'en-US'), identifier: 'com.apple.speech.synthesis.voice.Albert' },
      { ...voice('Eddy', 'en-US'), identifier: 'com.apple.eloquence.en-US.Eddy' },
      voice('Samantha', 'en-US'),
    ];

    expect(names(englishUsVoices(voices))).toEqual(['Samantha']);
  });
});

describe('pickVoice', () => {
  const list = englishUsVoices([voice('Samantha', 'en-US'), voice('Ava', 'en-US', 'Enhanced')]);

  it('takes the saved voice when the device has it', () => {
    expect(pickVoice('id.Samantha', list)).toBe('id.Samantha');
  });

  it.each([['auto', AUTO_VOICE], ['a voice of another device', 'id.Gone'], ['an empty value', '']])(
    '%s takes the best one',
    (_, saved) => expect(pickVoice(saved, list)).toBe('id.Ava'),
  );

  it('takes none when the device has no en-US voice', () => {
    expect(pickVoice('id.Samantha', [])).toBeUndefined();
  });
});
