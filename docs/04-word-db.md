# 04. База слів

Джерела, ліцензії й вимоги до атрибуції — [13-word-sources](13-word-sources.md) (wordfreq — Robyn
Speer, CC BY-SA 4.0; OpenSubtitles; SUBTLEX; LemmInflect зі SPECIALIST NLP Tools).

## Пайплайн (`scripts/wordlist/`)

Одна команда збирає все з нуля (Python 3.14, venv, залежності в `requirements.txt`):
`scripts/wordlist/.venv/Scripts/python scripts/wordlist/build_all.py`. Код 2 означає «потрібен
ручний вхід» (скринінг або генерація; список — у `data/interim/`). Комітимо лише `curated/`
(стоп-список, скринінг, пакети, `overrides.csv`, `ids.csv`); `data/`, `out/`, `.venv/` — у .gitignore.

1. **extract** — топ 20 000 англійських токенів з wordfreq (`en`) з частотою.
2. **normalize** — лематизація lemminflect, частоти форм сумуються в лему (`freq_rank` —
   ранг леми); прибираються токени з цифрами, апострофами, однолітерні.
3. **filter** — прибрати стоп-список `curated/too_basic.txt` і слова з прапорцями
   **скринінгу** `curated/screen/NN.json` (LLM, за рангом, частинами по 500): `too_basic`,
   `cognate` (manager, business…), `proper`, `abbrev`, `profanity`, `not_lemma`, `nonword`.
   Решта отримує попередній рівень; лишаються перші 5062 (10b: 5000 + 62 повернених на рескринінгу, щоб не витіснити прості слова хвоста). Вилучені — `out/excluded.csv`.
   **sample** — етап (10a: 1000): слова з id закріплені (пілот 300 — ще й знімком
   `pilot_ids.snapshot.csv`); решта — найчастіші слова за рангом, без квот за рівнями
   (`STAGE_BY_LEVEL`; з квотами в 1000 не потрапляли house, family, water); відкладені
   (`screen/deferred.csv`: `closed_class` — службові, `later` — `self`; обидва до 10b) не беруться.
4. **generate** — LLM пакетами по 50 слів у `curated/batches/batch_NN.json`: `ipa`, `pos`,
   `level`, `translation`, `translation_alt`, `example_en`, `example_uk`. Без API: генерує
   Claude у сесії. Правила, модель і версія промпту — у `scripts/wordlist/PROMPT.md`.
   `id` — з `curated/ids.csv` (лише доповнюється, id не змінюються).
5. **validate** — автоматичні перевірки: схема й enum'и, IPA лише з допустимих символів,
   приклад містить слово (або його форму), немає дублікатів `word+pos`, довжина полів,
   кирилиця в UK-полях і латиниця в EN-полях. З 10b (`steps/norm.py`, рішення 106): пакет
   з `meta.norm = "US"` (PROMPT v4) — американська норма: британське написання із
   `curated/spelling_variants.csv` у заголовку чи прикладі — помилка, IPA — GA без `ɒ əʊ ɪə eə ʊə`;
   у старих пакетах (`mixed`) — попередження. IPA US-записів звіряється з CMUdict (приголосні й
   наголошений склад, `steps/cmudict.py`; лише попередження). Позначка стилю в alt — окрема
   примітка в кінці пункту; найсильніша — колонка `alt_register`.
6. **review** — `review_<batch>.csv` для вибіркової перевірки (рекомендовано 10–15%
   кожного пакета + усі слова з прапорцями). Правки — у `overrides.csv`, який
   застосовується поверх генерації і не перезаписується при повторному запуску.
7. **build** — `out/words.db` + `review.csv` + `wordlist.csv` (CC BY-SA) + `report.txt`
   (кількість за рівнями і частинами мови) + `assets/db/words.db` і `words.manifest.json`
   (вбудовані в застосунок, комітяться).

**Пілот (2026-12-13)**: скринінг 8860 лем → 5000 лишилось (A1 423, A2 658, B1 1175, B2 1759,
C1 985); вилучено 3860 (cognate 1403, proper 1252, not_lemma 488, abbrev 298, nonword 293,
too_basic 82, profanity 44). Вибірка 300: A1 25, A2 39, B1 71, B2 106, C1 59 → ваша
перевірка → корекція промпту → далі пакетами до 5000.

**Точність і регістр** (промпт v3, скасовує «4+»). Словник для дорослих: основний переклад —
найточніше й найчастіше значення, навіть грубе чи про насильство (`drug` — «наркотик», `gun` —
«зброя»); розмовні, грубі й образливі слова — з позначкою стилю (`(розм.)`, `(вульг.)`,
`(образл.)`…; `build` переносить її з `translation` у `register`); приклади природні, без шокуючих подробиць і ненависті, образливе слово — лише як
згадування; інші значення — у `translation_alt` (деталі — `PROMPT.md`).

**Правило рівнів.** Рівень A1–C1 визначається складністю слова і тим, коли його вивчає
український учень, а не частотним рангом. Рівні — наша власна оцінка: ми не копіюємо списки
Oxford чи інших власницьких джерел, навіть з пам'яті. Це наближення, не офіційна шкала CEFR.

## Схема `words.db` (контент, тільки читання)

`words`
| поле | тип | примітка |
|---|---|---|
| `id` | INTEGER PK | стабільний між версіями бази |
| `word` | TEXT | англійське слово/фраза |
| `ipa` | TEXT | транскрипція, напр. `/ˈdjuːti/` |
| `pos` | TEXT | enum: noun, verb, adjective, adverb, pronoun, preposition, conjunction, determiner, numeral, interjection |
| `level` | TEXT | A1, A2, B1, B2, C1 |
| `translation` | TEXT | основний переклад |
| `translation_alt` | TEXT NULL | додаткові варіанти через `; ` |
| `register` | TEXT NOT NULL | none (типово), colloq, vulgar, rude, offensive (CHECK) — стиль перекладу, бейдж; з позначки в `translation` або з `overrides.csv` |
| `alt_register` | TEXT NOT NULL | ті самі значення (10b) — найсильніша позначка серед `translation_alt` |
| `example_en` | TEXT | приклад речення |
| `example_uk` | TEXT | переклад прикладу |
| `freq_rank` | INTEGER | ранг у wordfreq |
| `image` | TEXT NULL | шлях до картинки (після MVP) |
| `audio` | TEXT NULL | файл озвучки (якщо колись відмовимось від TTS) |

`meta`: `content_version`, `built_at`, `source_attribution`.

`content_version` = `<версія>+<хеш вмісту>`: змінюється сам, коли змінюються дані. Під час
запуску застосунок копіює базу з ресурсів і перезаписує копію, якщо її версія відрізняється
від маніфесту або файл пошкоджений. Збірка падає, якщо слово отримало інший id, ніж у
попередній вбудованій базі. Виправлення написання: змінити слово в `ids.csv`, зберігши id.
Індекси: `level`, `pos`, `freq_rank`, `word`.

Одне слово = один запис з основною частиною мови; багатозначність — через `translation_alt`.
Виняток (10b, рішення 104): омограф із різною вимовою за частиною мови має ще запис-«близнюк»
(`curated/homographs.csv`). Ключ близнюка в `ids.csv`, `overrides.csv` і `sample.csv` — `word#pos`,
у пакеті — поле `"key"`; основний запис лишає ключ `word` і свій id. Збірка не дає id
омографа змінити частину мови (`check_twin_pos`).

## Схема `user.db` (прогрес, з міграціями)

- `word_progress`: `word_id` PK, `status`, `due_date` (YYYY-MM-DD), `scheduler` (назва
  алгоритму), `scheduler_state` (JSON: етап, крок, `lapses`), `correct_count`, `wrong_count`,
  `first_seen_date`, `last_progressed_date` (щоб денна ціль не рахувала слово двічі),
  `added_at`, `known_at`, `updated_at`.
- `daily_activity`: `date` PK, `words_progressed`, `new_words_started`, `sessions_completed`.
- `test_attempts`: `id`, `level_filter`, `score`, `total`, `taken_at`.
- `settings`: `key` PK, `value` (JSON; типові значення — у `src/db/settingsRepo.ts`).
- `schema_migrations`: `version`, `applied_at`.

Слово без рядка в `word_progress` має статус `new`. Оновлення `words.db` у новій версії
застосунку не торкається `user.db`; осиротілі `word_id` ігноруються й логуються.
