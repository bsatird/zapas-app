# CLAUDE.md

Мобільний застосунок для вивчення 5000 англійських слів україномовними (A1–C1).
Офлайн, спершу iPhone. Відкритий код, не для App Store. Робоча назва — «Запас» (див. [docs/05-decisions.md](docs/05-decisions.md)).

## Стек

- Expo (React Native), TypeScript `strict`, expo-router (вкладки).
- expo-sqlite: дві бази — контент `words.db` (тільки читання, постачається в assets) і прогрес `user.db`.
- expo-speech — озвучка (системний TTS iOS), expo-haptics — вібрація.
- Zustand — стан UI і налаштувань; дані слів і прогресу читаються з SQLite через репозиторії.
- Jest (jest-expo) — автотести; логіка навчання покривається тестами обов'язково.
- Пайплайн бази слів — Python-скрипти в `scripts/wordlist/` (не входять у застосунок).
- Розробка на Windows; запуск на фізичному iPhone лише через Expo Go (окремих збірок немає).
- Ліцензії: код — MIT (`LICENSE`), дані про слова — CC BY-SA 4.0 (`LICENSE-DATA.md`).

Expo SDK **58** (див. 05-decisions). Перед кодом з новим API бібліотеки — дивитись актуальну документацію (Context7).

## Структура (план)

```
app/                 маршрути expo-router: (tabs)/words, test, progress, profile; learn/, test-run/
src/db/              схеми, міграції, репозиторії (contentRepo, progressRepo, statsRepo)
src/srs/             інтерфейс Scheduler + реалізація simple5 (чистий TS, без RN)
src/learning/        побудова сесії, генерація вправ, дистрактори, перевірка відповідей (чистий TS)
src/words/           view-model екрана «Слова»: фільтри, пошук, дії, undo (без RN)
src/training/        view-model навчальної сесії (без RN)
src/quiz/            view-model вкладки «Тест» і проходження тесту (без RN)
src/progress/        view-model вкладки «Прогрес», статистика й геометрія сітки (без RN)
src/navigation/      жести вкладок: позиція сторінок і повзунка (без RN)
src/feedback/        озвучка, звуки й вібрація сесії
src/speech/          озвучка: вибір голосу і читання (docs/17-speech.md)
src/profile/         view-model вкладки «Профіль» (без RN)
src/backup/          файл резервної копії: формат, перевірка, «Поділитися» і вибір файлу
src/reminders/       локальні нагадування: план тижня (чистий TS), черга, expo-notifications
src/offline/         веб: оновлення версій, озвучка офлайн, підказка встановлення, помітка на тестовій адресі (docs/20-pwa-offline.md)
src/achievements/    досягнення: каталог, обчислення з історії, синхронізація (без RN)
src/entitlements/    доступ до функцій/слів (зараз усе відкрито) — точка для монетизації
src/i18n/uk.ts       УСІ тексти інтерфейсу
src/theme/           токени (6 палітр × light/dark), useTheme/themed, рух, контраст, «Зменшити рух»
src/components/      спільні UI-компоненти
scripts/wordlist/    генерація бази слів
scripts/tts/         записи слів для веб-версії (Kokoro, Python 3.12, окреме середовище)
scripts/perf/        заміри швидкодії на тимчасовій базі 5000 слів (npm run bench)
docs/                специфікація
```

## Правила

1. Жодних рядків інтерфейсу в компонентах — тільки ключі з `src/i18n/uk.ts`.
2. Жодних кольорів/розмірів у компонентах — тільки токени з `src/theme/`.
3. Екрани не знають про конкретний алгоритм повторень: працюють через `LearningService` → інтерфейс `Scheduler`. Заміна на FSRS не має чіпати `app/`.
4. `src/srs/` і `src/learning/` — чисті функції без React Native; час передається параметром (`now`), випадковість — через seed. Кожна зміна логіки — з тестами.
5. `word.id` стабільний між версіями бази; прогрес посилається тільки на `id`.
6. Зміни схеми `user.db` — лише міграціями з версією.
7. Перевірка доступу до слів/функцій — тільки через `src/entitlements/`.
8. Не копіювати назви, кольорів, шрифтів, ілюстрацій і текстів чужих застосунків; чужі скріни в репозиторій не додавати.
9. Один етап плану = одна сесія. Не починати етап без підтвердження користувача.
10. Рішення фіксувати в `docs/05-decisions.md`. Файли docs — до 150 рядків.
11. Економити контекст: читати тільки файли, потрібні для поточної задачі.

## Команди

```
npm install
npx expo start            # QR-код → Expo Go на iPhone
npm test                  # Jest (тести тільки в src/)
npm run bench             # заміри на 5000 словах (docs/09-performance.md)
npx tsc --noEmit          # перевірка типів
npm run lint
npx expo-doctor           # залежності та конфігурація
npx expo install <пакет>  # додавати залежності тільки так
node scripts/web/build.js # веб-збірка в dist/ з перевіркою перед публікацією (docs/21-pwa-release.md)
scripts/wordlist/.venv/Scripts/python scripts/wordlist/build_all.py    # база слів з нуля
scripts/wordlist/.venv/Scripts/python -m pytest scripts/wordlist/tests  # тести пайплайну
scripts/tts/.venv/Scripts/python scripts/tts/make_clips.py    # записи слів, яких бракує (docs/19-pwa-speech.md)
```

## Документація

- [docs/01-idea.md](docs/01-idea.md) — ідея, аудиторія, межі MVP.
- [docs/02-screens.md](docs/02-screens.md) — екрани та сценарії.
- [docs/03-learning.md](docs/03-learning.md) — статуси, етапи, інтервальне повторення, тест.
- [docs/04-word-db.md](docs/04-word-db.md) — пайплайн, схеми БД ([13-word-sources](docs/13-word-sources.md) — джерела й ліцензії).
- [docs/05-decisions.md](docs/05-decisions.md) — рішення (ранні — [05-decisions-early](docs/05-decisions-early.md); 116 — [05-decisions-10b](docs/05-decisions-10b.md); 117+ — [05-decisions-12](docs/05-decisions-12.md)).
- [docs/07-design-polish.md](docs/07-design-polish.md) — токени вигляду й правила руху.
- [docs/07-palettes.md](docs/07-palettes.md) — 6 палітр на вибір, збереження, правило нової палітри.
- [docs/06-roadmap.md](docs/06-roadmap.md) — етапи та їхні результати. Етап 13 (PWA) завершено; далі — Android (етап 14).
- [docs/08-open-questions.md](docs/08-open-questions.md) — відкриті питання, ризики, після MVP.
- [docs/09-performance.md](docs/09-performance.md) — заміри швидкодії, бюджети, ручна перевірка.
- [docs/10-accessibility.md](docs/10-accessibility.md) — контраст обох тем, VoiceOver, шрифт, рух.
- [docs/11-motivation.md](docs/11-motivation.md) — нагадування, досягнення, аватари.
- [docs/12-publishing.md](docs/12-publishing.md) — як опублікувати репозиторій на GitHub.
- [docs/14-stage-10b.md](docs/14-stage-10b.md) — етап 10b: стан, транші, що робити далі.
- [docs/15-stage-10b-log.md](docs/15-stage-10b-log.md) — етап 10b: журнал сесій.
- [docs/16-stage-12.md](docs/16-stage-12.md) — етап 12: підсумок, правила жестів, обмеження.
- [docs/17-speech.md](docs/17-speech.md) — озвучка: вибір голосу й швидкості, відкат, особливості iOS.
- [docs/18-pwa.md](docs/18-pwa.md) — PWA: перебіг, відмінності від iOS, обходи, хостинг.
- [docs/19-pwa-speech.md](docs/19-pwa-speech.md) — PWA: озвучка записаними словами (Kokoro), як перегенерувати слово, перевірка записів, програвач.
- [docs/20-pwa-offline.md](docs/20-pwa-offline.md) — PWA: service worker, оновлення версій, кеш озвучки, іконка, встановлення.
- [docs/21-pwa-release.md](docs/21-pwa-release.md) — PWA: постійна адреса, як випустити оновлення, тестова адреса.
- [docs/22-development.md](docs/22-development.md) — для розробників, англійською: Expo Go, збірка бази, структура, тести. README — для звичайних людей: `README.md` українською, `README.en.md` англійською.
