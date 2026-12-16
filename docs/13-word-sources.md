# 13. Джерела й ліцензії даних про слова

Винесено з [04-word-db](04-word-db.md), щоб файли лишались до 150 рядків.

## Джерела та ліцензії (перевірено 2026-12-13)

| Джерело | Ліцензія | Рішення |
|---|---|---|
| **wordfreq** (rspeer) — код | Apache 2.0 | використовуємо в скриптах |
| **wordfreq** — дані частотності | CC BY-SA 4.0 | **основне джерело** рангу слів |
| SUBTLEX-US (Brysbaert, New) напряму | CC BY-NC-ND 3.0 (некомерційне, без похідних) | **не використовуємо напряму** — блокує монетизацію |
| SUBTLEX у складі wordfreq | автор wordfreq отримав дозвіл на будь-яке використання за умови атрибуції авторів SUBTLEX | покривається атрибуцією wordfreq |

Наслідки:
- В «Про застосунок» — атрибуція: wordfreq (Robyn Speer), CC BY-SA 4.0, з переліком
  джерел (зокрема SUBTLEX — Brysbaert, New та ін.) і поміткою, що SUBTLEX — вільно
  доступні дані.
- Уся база слів (слова, ранги, переклади, приклади, IPA, рівні) поширюється під CC BY-SA 4.0
  (`LICENSE-DATA.md`); код — під MIT, SA його не зачіпає.
- wordfreq більше не оновлюється (дані заморожені) — для частотного рангу це прийнятно.
- Це не юридична консультація.

## Звірка за першоджерелом (2026-12-13, етап 2)

Прочитано: `github.com/rspeer/wordfreq` гілка `master` — LICENSE.txt, NOTICE.md, SUNSET.md,
README; розділ License у метаданих встановленого пакета **wordfreq 3.1.1** (PyPI). Тегу
`v3.1.1` у репозиторії немає (є `v3.0.2`, `v3.2`); текст ліцензії в пакеті 3.1.1 дослівно
збігається з NOTICE.md у `master`. Висновки вище підтверджено, без розбіжностей:
- код — Apache 2.0 («This license applies to the code only»);
- дані — «may be redistributed under a Creative Commons Attribution-ShareAlike 4.0 license»;
- SUBTLEX: дозвіл M. Brysbaert «to be used for any purpose» за умов «must credit the
  SUBTLEX authors» і «It must remain clear that SUBTLEX is freely available data»;
- дані заморожені: «a snapshot of language usage through about 2021».

Доповнення до атрибуції в «Про застосунок» (обов'язково): автор — **Robyn Speer** (саме так);
**OpenSubtitles** («may be used with attribution to OpenSubtitles»); SUBTLEX (Brysbaert, New
та ін.). Бажано: Google Books Ngrams (з посиланням), Leeds Internet Corpus, Wikipedia, ParaCrawl.

**lemminflect 0.2.4** (`github.com/bjascob/LemmInflect`): код — MIT (© 2019 Brad Jascob).
Містить дані SPECIALIST NLP Tools (випуск 2019, NLM, NIH). Лематизатор працює лише в пайплайні;
ні його, ні лексикону в репозиторії немає.

**SPECIALIST (перевірено 2026-12-14):** [умови](https://lhncbc.nlm.nih.gov/LSG/Projects/lexicon/current/web/termsAndConditions.html)
— безкоштовно; при поширенні самих інструментів — разом з умовами; називати джерело з випуском і
датою й описувати зміни; не заявляти прав власності; не використовувати назви NLM, NIH для
реклами; без гарантій. Про похідні дані окремо нічого. Рішення: лишаємо lemminflect і називаємо
джерело (п. 99).

## Вимоги до атрибуції (обов'язково до публікації)

1. В «Про застосунок» і в `meta.source_attribution` бази: «wordfreq — **Robyn Speer**» (ім'я
   саме так, без інших варіантів), CC BY-SA 4.0, посилання на репозиторій.
2. **OpenSubtitles** — окремим рядком: «містить дані OpenSubtitles» (умова: «may be used with
   attribution to OpenSubtitles»).
3. SUBTLEX (Brysbaert, New та ін.) з поміткою, що це вільно доступні дані.
4. `wordlist.csv` постачається з `wordlist.LICENSE.txt` (CC BY-SA 4.0 + ці ж атрибуції).
5. Повний перелік джерел — у `LICENSE-DATA.md` і в «Про застосунок» (зокрема NewsCrawl,
   GlobalVoices, OSCAR, Twitter, Reddit) і LemmInflect зі SPECIALIST NLP Tools.
