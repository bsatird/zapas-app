import { ACHIEVEMENTS } from '../achievements/catalog';
import { formatMoment, uk } from './uk';

it('writes a moment in local time with the Ukrainian month', () => {
  expect(formatMoment(new Date(2026, 11, 4, 9, 5))).toBe('4 грудня 2026, 09:05');
});

describe('progress texts', () => {
  it('declines the streak days', () => {
    expect([0, 1, 2, 5, 11, 21].map(uk.progress.streak.days)).toEqual(
      ['днів поспіль', 'день поспіль', 'дні поспіль', 'днів поспіль', 'днів поспіль', 'день поспіль'],
    );
  });

  it('declines the words after «з N»', () => {
    expect(uk.progress.overall.of(300)).toBe('з 300 слів у «Знаю»');
    expect(uk.progress.overall.of(1001)).toBe('з 1001 слова у «Знаю»');
    expect(uk.progress.overall.of(5011)).toBe('з 5011 слів у «Знаю»');
  });

  it('writes a share under one percent as such', () => {
    expect(uk.progress.percent('under1')).toBe('<1 %');
    expect(uk.progress.percent(27)).toBe('27 %');
  });
});

describe('word row texts', () => {
  it('marks a known word as «Знаю»: swiped words were not learned here', () => {
    expect(uk.words.knownMark).toBe('Знаю');
  });
});

describe('word card texts', () => {
  it('names the status of a known word the same as its tab', () => {
    expect(uk.card.status.known).toBe(uk.words.tabs.known);
  });
});

describe('profile texts', () => {
  it('declines the learned words', () => {
    expect([1, 2, 5].map(uk.profile.learned)).toEqual(['1 слово у «Знаю»', '2 слова у «Знаю»', '5 слів у «Знаю»']);
  });

  // docs/04-word-db.md: required before publishing.
  it('names every source the licences require', () => {
    const text = Object.values(uk.about.sources).map((source) => `${source.title} ${source.text}`).join(' ');
    for (const name of [
      'wordfreq', 'Robyn Speer', 'CC BY-SA 4.0', 'OpenSubtitles', 'SUBTLEX', 'Brysbaert', 'вільно доступні',
      'Google Books Ngrams', 'Leeds Internet Corpus', 'Wikipedia', 'ParaCrawl', 'NewsCrawl', 'GlobalVoices', 'OSCAR',
      'Twitter', 'Reddit', 'LemmInflect', 'SPECIALIST NLP Tools', '2019',
    ]) {
      expect(text).toContain(name);
    }
  });

  it('names the licence of the code and of the word data', () => {
    expect(uk.about.licences.code.text).toContain('MIT');
    expect(uk.about.licences.data.text).toContain('CC BY-SA 4.0');
  });
});

describe('reminder texts', () => {
  it('says how many words wait, with the verb agreeing', () => {
    const body = (reviews: number) => uk.reminders.text({ kind: 'reviews', reviews }).body;
    expect([1, 3, 12, 21].map(body)).toEqual([
      'На повторення чекає 1 слово.',
      'На повторення чекають 3 слова.',
      'На повторення чекає 12 слів.',
      'На повторення чекає 21 слово.',
    ]);
  });

  it('names started and new words, or the goal when nothing waits', () => {
    const learn = (continuing: number, fresh: number) => uk.reminders.text({ kind: 'learn', continuing, fresh }).body;
    expect(learn(4, 10)).toBe('Розпочато 4 слова, нових на сьогодні: 10.');
    expect(learn(2, 0)).toBe('Розпочато 2 слова. Продовжимо?');
    expect(learn(0, 5)).toBe('Нових слів на сьогодні: 5.');
    expect(uk.reminders.text({ kind: 'start', goal: 10 })).toEqual({
      title: 'Ціль дня — 10 слів',
      body: 'Додайте нові слова зі Словника.',
    });
  });

  it('never presses or shames', () => {
    const all = [
      uk.reminders.text({ kind: 'reviews', reviews: 5 }),
      uk.reminders.text({ kind: 'learn', continuing: 1, fresh: 1 }),
      uk.reminders.text({ kind: 'start', goal: 5 }),
    ].map((t) => `${t.title} ${t.body}`).join(' ');
    expect(all).not.toMatch(/втрат|пропуст|!|серія/i);
  });
});

describe('VoiceOver labels (docs/10-accessibility.md)', () => {
  it('reads a word row as the word and its marks', () => {
    expect(uk.words.row(['house', 'A1'])).toBe('house, A1');
    expect(uk.words.row(['kid', uk.register.full.colloq, uk.words.step(2, 5)])).toBe(
      `kid, ${uk.register.full.colloq}, Крок 2 з 5`,
    );
  });

  it('names a test word to mark as known with its translation', () => {
    expect(uk.quiz.result.candidate('house', 'будинок')).toBe('house — будинок');
  });

  it('reads a choice of the profile with its option', () => {
    expect(uk.profile.choice(uk.profile.theme, uk.profile.themes.dark)).toBe('Оформлення: Темна');
    expect(uk.profile.choice(uk.profile.dailyGoal, '10')).toBe('Щоденна ціль: 10');
  });

  it('offers the three themes', () => {
    expect(uk.profile.themes).toEqual({ system: 'Як у системі', light: 'Світла', dark: 'Темна' });
  });
});

describe('achievement texts', () => {
  it('names every achievement and states each condition', () => {
    for (const a of ACHIEVEMENTS) {
      expect(uk.achievements.names[a.id]).toEqual(expect.any(String));
      expect(uk.achievements.condition(a.metric, a.target)).toEqual(expect.any(String));
    }
    expect(new Set(ACHIEVEMENTS.map((a) => uk.achievements.names[a.id])).size).toBe(ACHIEVEMENTS.length);
  });

  it('declines the conditions', () => {
    expect(uk.achievements.condition('learned', 1)).toBe('Вивчити в застосунку 1 слово');
    expect(uk.achievements.condition('learned', 250)).toBe('Вивчити в застосунку 250 слів');
    expect(uk.achievements.condition('bestStreak', 3)).toBe('Займатися 3 дні поспіль');
    expect(uk.achievements.condition('bestStreak', 30)).toBe('Займатися 30 днів поспіль');
    expect(uk.achievements.condition('sessions', 1)).toBe('Завершити першу сесію');
    expect(uk.achievements.condition('sessions', 50)).toBe('Завершити 50 сесій');
    expect(uk.achievements.condition({ level: 'B2' }, 50)).toBe('Вивчити в застосунку половину слів рівня B2');
    expect([1, 2, 5].map(uk.achievements.already)).toEqual([
      'Ваш прогрес уже приніс 1 досягнення',
      'Ваш прогрес уже приніс 2 досягнення',
      'Ваш прогрес уже приніс 5 досягнень',
    ]);
  });

  it('praise only: no loss, no pressure', () => {
    const all = [
      ...ACHIEVEMENTS.map((a) => `${uk.achievements.names[a.id]} ${uk.achievements.condition(a.metric, a.target)}`),
      uk.achievements.newOne,
      uk.achievements.already(3),
      uk.achievements.seeAll,
      uk.achievements.learnedNote,
    ].join(' ');
    expect(all).not.toMatch(/втрат|пропуст|не встигн|згор|!/i);
  });

  it('reads a card as one label for VoiceOver', () => {
    expect(uk.achievements.label('Півсотні', 'Вивчити в застосунку 50 слів', false, 34, 50)).toBe(
      'Півсотні, ще не отримано. Вивчити в застосунку 50 слів. 34 з 50',
    );
    expect(uk.achievements.label('Чисто', 'Сесія без жодної помилки', true, 1, 1)).toBe('Чисто, отримано. Сесія без жодної помилки');
  });
});

describe('offline texts', () => {
  it('writes the size of the recordings with a comma', () => {
    const { size, partly, loading } = uk.voiceDownload;
    expect(size(20_567_952)).toContain('20,6 МБ');
    expect(partly(1240, 5020, 15_490_000)).toBe('Є 1240 з 5020 слів, лишилося 15,5 МБ.');
    expect(loading(5, 5020, 20_000, 20_567_952)).toContain('5 з 5020 слів, 0,0 МБ з 20,6 МБ');
  });
});
