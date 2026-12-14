// The "shown N of M" line and the filtered empty state of the words screen.
import { createMemoryRepos } from '../db/testing/memoryRepos';
import { uk } from '../i18n/uk';
import { createLearningService } from '../learning/LearningService';
import { testWord } from '../learning/testing/words';
import { zonedCalendar } from '../learning/testing/zonedCalendar';
import { createRng } from '../srs/random';
import { simple5 } from '../srs/simple5';
import { createWordsModel } from './model';
import { listView } from './select';

const WORDS = [
  testWord(1, { word: 'apple', level: 'A1' }),
  testWord(2, { word: 'apply', level: 'B1', pos: 'verb' }),
  testWord(3, { word: 'bread', level: 'A1' }),
  testWord(4, { word: 'house', level: 'A2' }),
  testWord(5, { word: 'river', level: 'A2' }),
];

async function setup() {
  const repos = createMemoryRepos(WORDS);
  const learning = createLearningService({
    ...repos,
    scheduler: simple5,
    calendar: zonedCalendar('Europe/Kyiv'),
    clock: () => new Date('2026-12-14T10:00:00Z'),
    rng: createRng(1),
    englishVoiceAvailable: async () => true,
  });
  const model = createWordsModel({ content: repos.content, progress: repos.progress, learning });
  await model.getState().load();
  const state = () => model.getState();
  const view = () => {
    const { index, rows, tab, query, levels, pos } = state();
    const { words, total, filtering } = listView(index, rows, tab, { query, levels, pos });
    return { shown: words.length, total, filtering };
  };
  return { state, view };
}

it('with nothing set there is no filtering', async () => {
  const { state, view } = await setup();
  expect(view()).toEqual({ shown: 5, total: 5, filtering: false });
  state().setQuery('   ');
  expect(view().filtering).toBe(false);
});

it.each(['new', 'learning', 'known'] as const)('counts shown and total within the %s tab', async (tab) => {
  const { state, view } = await setup();
  if (tab !== 'new') {
    // apple, apply and bread move to the tab; the other two stay in the dictionary
    for (const id of [1, 2, 3]) await state().act(id, tab === 'learning' ? 'learn' : 'know');
  }
  state().setTab(tab);
  const total = tab === 'new' ? 5 : 3;
  state().setQuery('appl');
  expect(view()).toEqual({ shown: 2, total, filtering: true });
  state().toggleLevel('B1');
  expect(view()).toEqual({ shown: 1, total, filtering: true });
});

it('a filter alone counts too, and reset removes the query and both filters', async () => {
  const { state, view } = await setup();
  state().togglePos('verb');
  expect(view()).toEqual({ shown: 1, total: 5, filtering: true });
  state().setQuery('app');
  state().toggleLevel('B1');
  state().resetFilters();
  expect(view()).toEqual({ shown: 5, total: 5, filtering: false });
  expect(state()).toMatchObject({ query: '', levels: [], pos: [] });
});

it('nothing found, also in an empty tab, is the filtered empty state', async () => {
  const { state, view } = await setup();
  state().setQuery('zzz');
  expect(view()).toEqual({ shown: 0, total: 5, filtering: true });
  state().setTab('known');
  expect(view()).toEqual({ shown: 0, total: 0, filtering: true });
  state().resetFilters();
  // an empty tab without filters is the tab's own empty state
  expect(view()).toEqual({ shown: 0, total: 0, filtering: false });
});

it('writes the line and its spoken form', () => {
  expect(uk.words.shown(3, 12)).toBe('Показано 3 з 12');
  expect(uk.words.shownLabel(3, 12)).toBe('Показано слів: 3 з 12');
  expect(uk.words.clearFilters).toBe('Скинути фільтри');
});
