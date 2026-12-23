// Every user-facing string of the app. Components must not contain literals.
import type { AchievementGroup, Metric } from '../achievements/catalog';
import type { ReminderMessage } from '../reminders/plan';

// 1 слово, 2 слова, 5 слів.
export function plural(n: number, one: string, few: string, many: string): string {
  const tens = n % 100;
  const units = n % 10;
  if (tens >= 11 && tens <= 14) return many;
  if (units === 1) return one;
  return units >= 2 && units <= 4 ? few : many;
}

const wordsOf = (n: number) => `${n} ${plural(n, 'слово', 'слова', 'слів')}`;

/** «20,6 МБ» */
const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1).replace('.', ',')} МБ`;

const MONTHS = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const twoDigits = (n: number) => String(n).padStart(2, '0');

/** «4 грудня 2026, 09:05» in the phone's local time. */
export function formatMoment(at: Date): string {
  return `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}, ${twoDigits(at.getHours())}:${twoDigits(at.getMinutes())}`;
}

export const uk = {
  tabs: { words: 'Слова', test: 'Тест', progress: 'Прогрес', profile: 'Профіль' },
  data: {
    openError: 'Не вдалося відкрити базу слів.',
    otherTab: 'Застосунок уже відкритий в іншій вкладці. Закрийте її й спробуйте ще раз.',
    retry: 'Спробувати ще раз',
    readError: 'Не вдалося прочитати або записати дані.',
  },
  words: {
    tabs: { new: 'Словник', learning: 'Вивчаю', known: 'Знаю' },
    tab: (name: string, count: number) => `${name}: ${wordsOf(count)}`,
    search: 'Пошук англійською або українською',
    clearSearch: 'Очистити пошук',
    filters: 'Фільтри',
    filtersTitle: 'Фільтри',
    allFilters: 'Усі рівні та частини мови',
    level: 'Рівень',
    pos: 'Частина мови',
    reset: 'Скинути пошук і фільтри',
    done: 'Готово',
    shown: (n: number, total: number) => `Показано ${n} з ${total}`,
    shownLabel: (n: number, total: number) => `Показано слів: ${n} з ${total}`,
    clearFilters: 'Скинути фільтри',
    actions: {
      learn: 'Вивчати',
      know: 'Вже знаю',
      relearn: 'Повернути у вивчення',
      forget: 'Повернути у Словник',
    },
    undone: {
      learn: (word: string) => `«${word}» додано у вивчення`,
      know: (word: string) => `«${word}» тепер у «Знаю»`,
      relearn: (word: string) => `«${word}» знову вивчається`,
      forget: (word: string) => `«${word}» повернено у Словник`,
    },
    undo: 'Скасувати',
    actionFailed: 'Не вдалося зберегти зміну.',
    dismiss: 'Зрозуміло',
    menuTitle: 'Дії зі словом',
    cancel: 'Закрити',
    openCard: 'Відкриває картку слова',
    /** VoiceOver label of a word row: the word, then its marks (level, style, stage). */
    row: (parts: readonly string[]) => parts.join(', '),
    speak: (word: string) => `Прослухати: ${word}`,
    speakExample: 'Прослухати приклад',
    knownMark: 'Знаю',
    step: (done: number, total: number) => `Крок ${done} з ${total}`,
    empty: {
      new: 'У словнику не лишилося нових слів. Слова зі «Знаю» можна повернути у вивчення.',
      learning: 'Тут поки порожньо. Додайте слова зі Словника: свайпніть слово вправо.',
      known: 'Тут з’являться вивчені слова. Уже знайоме слово свайпніть у Словнику вліво.',
      search: 'За цим пошуком і фільтрами слів тут немає.',
    },
    needMore: (n: number) => `Додайте ще ${wordsOf(n)}`,
    needMoreHint: (min: number) => `Для тренування потрібно щонайменше ${wordsOf(min)}.`,
    progressOf: (k: number, n: number) => `${k} з ${n}`,
    addFromDictionary: 'Додати зі Словника',
    training: {
      title: 'Тренування',
      reviews: (n: number) => `На повторення сьогодні: ${n}`,
      continuing: (n: number) => `Розпочатих слів: ${n}`,
      fresh: (n: number) => `Нових доступно: ${n}`,
      nothingDue: 'На сьогодні все. Поверніться завтра.',
      start: 'Почати',
    },
    loading: 'Завантажуємо слова…',
  },
  card: {
    close: 'Закрити',
    example: 'Приклад',
    status: { new: 'У Словнику', learning: 'Вивчається', known: 'Знаю' },
  },
  quiz: {
    howTitle: 'Як це працює',
    how: (size: number) =>
      `${size} випадкових слів обраного рівня, для кожного 4 варіанти перекладу. Після помилки видно правильну відповідь. Тест не змінює статуси слів: правильно відгадані можна позначити як «Знаю» на екрані результату.`,
    understood: 'Зрозуміло',
    all: 'Усі',
    levelLabel: (name: string) => `Рівень: ${name}`,
    allWords: 'усі слова',
    best: 'Рекорд',
    last: 'Останній',
    count: 'Спроб',
    none: '—',
    noResult: 'ще немає',
    score: (score: number, total: number) => `${score}/${total}`,
    percent: (n: number) => `${n} %`,
    chartEmpty: 'Тут з’явиться графік після першого тесту.',
    chartLabel: (count: number, last: string, best: string) =>
      `Графік результатів, спроб на ньому: ${count}. Останній ${last}, найкращий ${best}.`,
    point: (when: string, score: string) => `${when} · ${score}`,
    start: 'Пройти тест',
    noWords: 'У цьому рівні поки немає слів.',
    history: 'Історія',
    historyEmpty: 'Тут з’являться ваші результати.',
    historyRow: (level: string, when: string, score: number, total: number) =>
      `${level}, ${when}: ${score} з ${total}`,
    loading: 'Готуємо тест…',
    closeRun: 'Вийти з тесту',
    startFailed: 'Не вдалося почати тест.',
    exit: {
      title: 'Вийти з тесту?',
      message: 'Незавершений тест не зберігається.',
      stay: 'Продовжити',
      leave: 'Вийти',
    },
    result: {
      title: 'Результат',
      candidate: (word: string, translation: string) => `${word} — ${translation}`,
      scoreLabel: (score: number, total: number) => `Правильних відповідей: ${score} з ${total}`,
      first: 'Перший результат',
      new: 'Новий рекорд!',
      equal: 'Рекорд повторено',
      below: (score: number, total: number) => `Рекорд: ${score}/${total}`,
      saving: 'Зберігаємо результат…',
      failed: 'Не вдалося зберегти або прочитати результат.',
      candidates: 'Відгадані слова',
      candidatesHint: 'Зніміть галочку зі слів, які ще хочете вчити.',
      nothingRight: 'Цього разу немає правильних відповідей.',
      allKnown: 'Усі відгадані слова вже в «Знаю».',
      mark: (n: number) => `Позначити як Знаю (${n})`,
      marked: (n: number) => `Позначено як «Знаю»: ${n}`,
      markFailed: 'Не вдалося позначити слова. Спробуйте ще раз.',
      again: 'Ще раз',
      done: 'Готово',
    },
  },
  progress: {
    loading: 'Рахуємо прогрес…',
    tabs: { stats: 'Статистика', achievements: 'Досягнення' },
    streak: {
      days: (n: number) => `${plural(n, 'день', 'дні', 'днів')} поспіль`,
      start: 'Завершіть тренування, щоб почати серію.',
      weekdays: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'],
      weekdayNames: ['Понеділок', 'Вівторок', 'Середа', 'Четвер', 'П’ятниця', 'Субота', 'Неділя'],
      day: (name: string, done: boolean, when: 'past' | 'today' | 'future') => {
        const state = done ? 'зараховано' : when === 'future' ? 'ще попереду' : 'без тренування';
        return `${name}${when === 'today' ? ', сьогодні' : ''}: ${state}`;
      },
    },
    goal: {
      title: 'Ціль дня',
      count: (done: number, goal: number) => `${done}/${goal}`,
      left: (n: number) => `Ще ${wordsOf(n)} до цілі`,
      reached: 'Ціль дня виконано!',
      hint: 'Рахуються слова, що сьогодні просунулись уперед.',
      label: (done: number, goal: number) => `Ціль дня: ${done} з ${goal}`,
    },
    overall: {
      of: (total: number) => `з ${total} ${total % 10 === 1 && total % 100 !== 11 ? 'слова' : 'слів'} у «Знаю»`,
    },
    status: { known: 'Знаю', learning: 'Вивчаю', new: 'Не розпочато' },
    levelNames: { A1: 'Початковий', A2: 'Елементарний', B1: 'Середній', B2: 'Вище середнього', C1: 'Просунутий' },
    levelCounts: (known: number, learning: number, total: number) =>
      `${known} знаю · ${learning} вивчаю · ${total} усього`,
    percent: (value: number | 'under1') => (value === 'under1' ? '<1 %' : `${value} %`),
    parts: 'Частини мови',
    partCount: (known: number, total: number) => `${known} з ${total}`,
    groupLabel: (name: string, known: number, learning: number, fresh: number) =>
      `${name}: знаю ${known}, вивчаю ${learning}, не розпочато ${fresh}`,
    emptyHint:
      'Почніть зі Словника: свайпніть слово вправо, щоб вивчати його, або вліво, якщо вже знаєте.',
    toWords: 'До слів',
  },
  achievements: {
    loading: 'Рахуємо досягнення…',
    earnedCount: (n: number, total: number) => `Отримано ${n} з ${total}`,
    groups: {
      words: 'Вивчені слова',
      streak: 'Серія днів',
      sessions: 'Сесії',
      perfect: 'Без помилок',
      tests: 'Тест',
      levels: 'Рівні',
    } satisfies Record<AchievementGroup, string>,
    /** «Вивчено в застосунку»: words through every stage and review, not marked «Знаю» by hand. */
    learnedNote: 'Рахуються слова, вивчені в застосунку: ті, що пройшли всі етапи й повторення.',
    names: {
      known_1: 'Перше слово',
      known_10: 'Десятка',
      known_50: 'Півсотні',
      known_100: 'Сотня',
      known_250: 'Чверть тисячі',
      known_500: 'Пів тисячі',
      known_1000: 'Тисяча',
      streak_3: 'Три дні',
      streak_7: 'Тиждень',
      streak_14: 'Два тижні',
      streak_30: 'Місяць',
      streak_100: 'Сотня днів',
      sessions_1: 'Перший крок',
      sessions_10: 'Десять сесій',
      sessions_50: 'П’ятдесят сесій',
      perfect_1: 'Чисто',
      perfect_10: 'Десять чистих',
      test_1: 'Перший тест',
      test_90: 'Відмінно',
      test_100: 'Без жодної помилки',
      level_A1: 'Половина A1',
      level_A2: 'Половина A2',
      level_B1: 'Половина B1',
      level_B2: 'Половина B2',
      level_C1: 'Половина C1',
    } as Record<string, string>,
    condition(metric: Metric, target: number): string {
      if (typeof metric === 'object') return `Вивчити в застосунку половину слів рівня ${metric.level}`;
      switch (metric) {
        case 'learned':
          return `Вивчити в застосунку ${wordsOf(target)}`;
        case 'bestStreak':
          return `Займатися ${target} ${plural(target, 'день', 'дні', 'днів')} поспіль`;
        case 'sessions':
          return target === 1 ? 'Завершити першу сесію' : `Завершити ${target} ${plural(target, 'сесію', 'сесії', 'сесій')}`;
        case 'perfectSessions':
          return target === 1
            ? 'Сесія без жодної помилки, від 5 відповідей'
            : `${target} ${plural(target, 'сесія', 'сесії', 'сесій')} без жодної помилки, від 5 відповідей`;
        case 'tests':
          return 'Пройти перший тест';
        case 'tests90':
          return 'Тест від 10 питань: правильно 90 % і більше';
        case 'tests100':
          return 'Тест від 10 питань: усі відповіді правильні';
      }
    },
    progress: (current: number, target: number) => `${current} / ${target}`,
    label: (name: string, condition: string, earned: boolean, current: number, target: number) =>
      earned ? `${name}, отримано. ${condition}` : `${name}, ще не отримано. ${condition}. ${current} з ${target}`,
    lockedBy: (name: string) => `Досягнення «${name}»`,
    // After a session or a test: one card, however many.
    newOne: 'Нове досягнення',
    newMany: (n: number) => `Нові досягнення: ${n}`,
    // On start, for progress made before achievements existed (or restored from a file).
    already: (n: number) => `Ваш прогрес уже приніс ${n} ${plural(n, 'досягнення', 'досягнення', 'досягнень')}`,
    seeAll: 'Усі — на «Прогресі», вкладка «Досягнення».',
    announce: (title: string, names: readonly string[]) => `${title}: ${names.join(', ')}`,
    close: 'Закрити',
  },
  // The style of a translation: a badge next to it, the full word for VoiceOver.
  register: {
    short: { colloq: 'розм.', rude: 'груб.', vulgar: 'вульг.', offensive: 'образл.' },
    full: { colloq: 'розмовне', rude: 'грубе', vulgar: 'вульгарне', offensive: 'образливе' },
  },
  pos: {
    noun: 'Іменник',
    verb: 'Дієслово',
    adjective: 'Прикметник',
    adverb: 'Прислівник',
    pronoun: 'Займенник',
    preposition: 'Прийменник',
    conjunction: 'Сполучник',
    determiner: 'Означник',
    numeral: 'Числівник',
    interjection: 'Вигук',
  },
  // Next to a word whose spelling another word shares (record: verb and noun).
  posShort: {
    noun: 'ім.',
    verb: 'дієсл.',
    adjective: 'прикм.',
    adverb: 'присл.',
    pronoun: 'займ.',
    preposition: 'прийм.',
    conjunction: 'спол.',
    determiner: 'означ.',
    numeral: 'числ.',
    interjection: 'виг.',
  },
  learn: {
    loading: 'Готуємо тренування…',
    close: 'Закрити',
    closeSession: 'Завершити тренування',
    progress: (done: number, total: number) => `Пройдено ${done} з ${total}`,
    startFailed: 'Не вдалося почати тренування.',
    unavailable: {
      too_few: 'Для тренування потрібно щонайменше 5 слів у «Вивчаю».',
      nothing_due: 'На сьогодні все. Поверніться завтра.',
    },
    prompt: {
      chooseTranslation: 'Оберіть переклад',
      chooseWord: 'Оберіть англійське слово',
      listen: 'Що ви чуєте?',
      assemble: 'Складіть слово',
      spell: 'Напишіть англійською',
    },
    replay: 'Прослухати ще раз',
    silentHint: 'Не чути? Вимкніть беззвучний режим.',
    correctOption: 'правильна відповідь',
    wrongOption: 'ваша відповідь, неправильно',
    correct: 'Правильно!',
    wrong: 'Неправильно',
    almost: 'Майже! Перевір написання',
    synonym: (typed: string, translation: string, first: string) =>
      `«${typed}» теж означає «${translation}», але тут інше слово: ${first}…`,
    answerIs: (word: string, translation: string) => `Правильна відповідь: ${word}, ${translation}`,
    deferred: 'Повернемось до цього слова наступного разу.',
    next: 'Далі',
    check: 'Перевірити',
    dontKnow: 'Не знаю',
    input: 'Відповідь англійською',
    saveFailed: 'Не вдалося зберегти відповідь.',
    tiles: {
      spaceMark: '␣',
      space: 'пробіл',
      hyphen: 'дефіс',
      letter: (letter: string) => `літера ${letter}`,
      assembled: (text: string) => (text ? `Складено: ${text}` : 'Відповідь порожня'),
      removeHint: 'Повертає плитку назад',
    },
    exit: {
      title: 'Завершити тренування?',
      message: 'Відповіді збережено. Без підсумку сесія не зараховується в серію.',
      stay: 'Продовжити',
      leave: 'Вийти',
    },
    summary: {
      title: 'Тренування завершено',
      progressed: (n: number) => `Слів просунулось: ${n}`,
      toReview: (n: number) => `Перейшли в повторення: ${n}`,
      known: (n: number) => `Перейшли у «Знаю»: ${n}`,
      answers: (correct: number, wrong: number) => `Правильних відповідей: ${correct}, помилок: ${wrong}`,
      mistakes: 'Слова з помилками',
      deferred: 'відкладено',
      goal: (done: number, goal: number) => `Ціль дня: ${done} з ${goal}`,
      goalAdded: (n: number) => `+${n} за це тренування`,
      goalReached: 'Ціль дня виконано!',
      failed: 'Не вдалося зарахувати тренування.',
      done: 'Готово',
    },
  },
  // Names of the palettes in «Профіль» (src/theme/paletteIds.ts); the first is the default.
  palettes: {
    mint: 'М’ята і корал',
    sea: 'Спокійне море',
    clay: 'Тепла глина',
    graphite: 'Графіт',
    forest: 'Лісова',
    violet: 'Вечірня фіалка',
  },
  // «Голос озвучки» (app/voice.tsx).
  voice: {
    title: 'Голос озвучки',
    auto: 'Авто (найкращий доступний)',
    enhanced: 'Покращений',
    sample: (name: string) => `Прослухати зразок: ${name}`,
    hint: 'Для кращого звучання завантажте голос у Налаштуваннях iPhone: Універсальний доступ → Промовлений вміст → Голоси → English (US)',
    // The web version only (docs/19-pwa-speech.md).
    recorded: 'Цей голос читає приклади речень і частину слів. Решту слів записано заздалегідь.',
    done: 'Готово',
  },
  profile: {
    loading: 'Відкриваємо профіль…',
    name: 'Ім’я',
    namePlaceholder: 'Ваше ім’я',
    editName: 'Змінити ім’я',
    nameSaved: 'Ім’я збережено',
    learned: (n: number) => `${wordsOf(n)} у «Знаю»`,
    settingsTitle: 'Налаштування застосунку',
    sounds: 'Звуки',
    speakTranslation: 'Озвучувати переклад',
    noUkrainianVoice: 'У системі немає українського голосу.',
    haptics: 'Вібрація',
    silent: 'У беззвучному режимі',
    silentHint: 'Озвучка і звуки чути, навіть коли iPhone у беззвучному режимі.',
    newPerDay: 'Нових слів на день',
    dailyGoal: 'Щоденна ціль',
    choice: (label: string, option: string) => `${label}: ${option}`,
    theme: 'Оформлення',
    themes: { system: 'Як у системі', light: 'Світла', dark: 'Темна' },
    palette: 'Палітра',
    speechRate: 'Швидкість озвучки',
    speechRates: { 0.75: 'Повільно', 1: 'Звичайно', 1.2: 'Швидко' },
    language: 'Мова інтерфейсу',
    languageUk: 'Українська',
    dataTitle: 'Дані',
    export: 'Експортувати прогрес',
    import: 'Імпортувати прогрес',
    reset: 'Скинути прогрес',
    working: 'Зачекайте…',
    about: 'Про застосунок',
    remindersTitle: 'Нагадування',
    reminders: 'Щоденне нагадування',
    remindersHint: 'Скаже, скільки слів чекає. Не прийде, якщо ціль дня вже виконано.',
    reminderTime: 'Час нагадування',
    remindersBlocked:
      'Сповіщення вимкнено в Параметрах iOS, тому нагадування не прийдуть. Дозвольте сповіщення в Параметрах і поверніться сюди.',
    openSettings: 'Відкрити Параметри',
    notice: {
      imported: 'Дані з файлу відновлено.',
      wiped: 'Прогрес скинуто.',
      save_failed: 'Не вдалося зберегти налаштування.',
      export_failed: 'Не вдалося зберегти копію.',
      import_failed: 'Не вдалося імпортувати. Дані не змінено.',
      reset_failed: 'Не вдалося скинути прогрес. Дані не змінено.',
      not_backup: 'Це не файл резервної копії «Запасу». Дані не змінено.',
      newer: 'Файл створено новішою версією. Оновіть застосунок. Дані не змінено.',
      invalid: 'Файл пошкоджений. Дані не змінено.',
    },
    importAsk: {
      title: 'Замінити дані?',
      counts: (c: { learning: number; known: number; tests: number }) =>
        `вивчаю ${c.learning}, знаю ${c.known}, тестів ${c.tests}`,
      message: (when: string, file: string, current: string) =>
        `У файлі (від ${when}): ${file}.\nЗараз: ${current}.\n\nПоточний прогрес, статистику, історію тестів і налаштування буде повністю замінено.`,
      backup: 'Спершу зберегти копію',
      replace: 'Замінити',
      cancel: 'Скасувати',
    },
    resetAsk: {
      cancel: 'Скасувати',
      first: {
        title: 'Скинути прогрес?',
        message:
          'Зникнуть:\n• прогрес слів («Вивчаю» і «Знаю»);\n• статистика: серія днів і щоденна ціль;\n• історія тестів;\n• ім’я та налаштування.\n\nСлова в застосунку і збережені вами файли експорту лишаться.',
        confirm: 'Далі',
      },
      second: {
        title: 'Видалити без повернення?',
        message: 'Цю дію не можна скасувати. Відновити прогрес можна лише з файлу експорту.',
        confirm: 'Скинути',
      },
    },
  },
  backupReminder: {
    title: 'Збережіть копію прогресу',
    body: 'Браузер може видалити дані сайту. З файлу копії прогрес можна відновити.',
    save: 'Зберегти копію',
    close: 'Закрити нагадування',
  },
  // The web version only (docs/20-pwa-offline.md).
  update: {
    title: 'Є нова версія',
    body: 'Прогрес і завантажена озвучка збережуться.',
    apply: 'Оновити',
    applying: 'Оновлюємо…',
    close: 'Закрити сповіщення про нову версію',
  },
  install: {
    title: 'Встановіть «Запас» на iPhone',
    body: 'Натисніть «Поділитися» (якщо кнопки не видно — спершу «…») і виберіть «На екран “Початковий”». Перший раз відкрийте застосунок з інтернетом, далі він працюватиме й без нього.',
    progress: 'Прогрес із Safari туди не перейде: спершу експортуйте його в «Профілі», а у встановленому застосунку імпортуйте.',
    close: 'Закрити підказку про встановлення',
  },
  openInSafari: {
    title: 'Відкрийте в Safari',
    body: 'Це вікно не дає встановити застосунок і вчити слова без інтернету. У меню цього вікна («…» або значок Safari) виберіть «Відкрити в Safari» чи «Відкрити в браузері».',
    close: 'Закрити пораду відкрити в Safari',
  },
  // Only at the old test address of the web version (docs/21-pwa-release.md).
  moved: {
    title: '«Запас» має нову адресу',
    body: (address: string) =>
      `Ця адреса тестова. Постійна:\n${address}\n\nПрогрес туди сам не перейде: спершу експортуйте його тут, у «Профілі», а за новою адресою імпортуйте.`,
    close: 'Закрити повідомлення про нову адресу',
  },
  voiceDownload: {
    title: 'Озвучка без інтернету',
    all: 'Завантажити всю озвучку',
    rest: 'Завантажити решту озвучки',
    stop: 'Зупинити завантаження',
    size: (bytes: number) => `${megabytes(bytes)}. Слова з «Вивчаю» завантажуються самі.`,
    partly: (saved: number, total: number, left: number) => `Є ${saved} з ${total} слів, лишилося ${megabytes(left)}.`,
    loading: (saved: number, total: number, done: number, all: number) =>
      `${saved} з ${total} слів, ${megabytes(done)} з ${megabytes(all)}. Не закривайте застосунок.`,
    failed: 'Завантажилося не все. Перевірте інтернет і вільне місце на телефоні.',
    done: 'Усю озвучку завантажено',
  },
  avatar: {
    title: 'Аватар',
    change: 'Змінити аватар',
    current: (icon: string, color: string) => `${icon}, ${color}`,
    colorsTitle: 'Колір',
    iconsTitle: 'Значок',
    colors: { mintSoft: 'Світла м’ята', mint: 'М’ята', coral: 'Корал', sand: 'Пісок', sky: 'Небо', plum: 'Слива' } as Record<string, string>,
    icons: {
      letter: 'Перша буква імені',
      leaf: 'Листок',
      sun: 'Сонце',
      moon: 'Місяць',
      paw: 'Лапка',
      bird: 'Пташка',
      fish: 'Рибка',
      bolt: 'Блискавка',
      flame: 'Вогник',
      star: 'Зірка',
      medal: 'Медаль',
      sparkles: 'Іскри',
      mountain: 'Гори',
      trophy: 'Кубок',
      books: 'Книжки',
      cap: 'Академічна шапочка',
      crown: 'Корона',
    } as Record<string, string>,
    lockedHint: 'Відкривається досягненням',
    done: 'Готово',
  },
  reminders: {
    text(message: ReminderMessage): { title: string; body: string } {
      switch (message.kind) {
        case 'reviews': {
          const n = message.reviews;
          return { title: 'Час повторити', body: `На повторення ${plural(n, 'чекає', 'чекають', 'чекає')} ${wordsOf(n)}.` };
        }
        case 'learn': {
          const { continuing: c, fresh: f } = message;
          const body =
            c > 0 && f > 0
              ? `Розпочато ${wordsOf(c)}, нових на сьогодні: ${f}.`
              : c > 0
                ? `Розпочато ${wordsOf(c)}. Продовжимо?`
                : `Нових слів на сьогодні: ${f}.`;
          return { title: 'Слова чекають', body };
        }
        case 'start':
          return { title: `Ціль дня — ${wordsOf(message.goal)}`, body: 'Додайте нові слова зі Словника.' };
      }
    },
  },
  about: {
    title: 'Про застосунок',
    back: 'Профіль',
    appVersion: (v: string) => `Версія застосунку: ${v}`,
    builtAt: (when: string) => `Збірка: ${when}`,
    contentVersion: (v: string) => `Версія бази слів: ${v}`,
    sourcesTitle: 'Дані та ліцензії',
    sources: {
      wordfreq: {
        title: 'wordfreq — Robyn Speer',
        text: 'Частотність слів. Ліцензія даних CC BY-SA 4.0. Дані змінено: форми зведено до словникових, слова відібрано. Список слів із рангами поширюється за тією самою ліцензією.',
      },
      openSubtitles: { title: 'OpenSubtitles', text: 'Частотність слів містить дані OpenSubtitles.' },
      subtlex: {
        title: 'SUBTLEX (Brysbaert, New та ін.)',
        text: 'Частотність слів із субтитрів. SUBTLEX — вільно доступні дані.',
      },
      other: {
        title: 'Інші джерела wordfreq',
        text: 'Google Books Ngrams (books.google.com/ngrams), Leeds Internet Corpus, Wikipedia, ParaCrawl, NewsCrawl, GlobalVoices, OSCAR, статистика слів з Twitter і Reddit.',
      },
      lemminflect: {
        title: 'LemmInflect — Brad Jascob',
        text: 'Зведення форм слів до словникових під час збирання бази (ліцензія MIT). Містить дані SPECIALIST NLP Tools, випуск 2019, National Library of Medicine (NLM), National Institutes of Health. NLM не підтримує й не схвалює цей застосунок.',
      },
      fonts: { title: 'Шрифти Manrope і Literata', text: 'SIL Open Font License 1.1.' },
    },
    licencesTitle: 'Ліцензії застосунку',
    licences: {
      code: { title: 'Код', text: 'Відкритий код, ліцензія MIT. © 2026 bsatird.' },
      data: {
        title: 'База слів',
        text: 'Слова, переклади, приклади, транскрипція й рівні — ліцензія CC BY-SA 4.0. Рівні — наша оцінка, не офіційна шкала CEFR.',
      },
    },
    links: {
      repository: 'Код на GitHub',
      wordfreq: 'Репозиторій wordfreq',
      license: 'Ліцензія CC BY-SA 4.0',
      privacy: 'Політика конфіденційності',
    },
  },
} as const;
