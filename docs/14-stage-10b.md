# 14. Етап 10b: 1000 → 5000 слів

Рішення — 104–109 у [05-decisions](05-decisions.md). Цей файл — стан етапу: з нього
продовжує наступна сесія. Гілка `stage-10b-words`; коміти лише з локальним noreply-автором;
нічого не пушити й не зливати без окремого підтвердження користувача.

## Середовище

`.venv`, `data/`, `out/` у `scripts/wordlist/` не комітяться. Відтворити:
```
py -3.14 -m venv scripts/wordlist/.venv
scripts/wordlist/.venv/Scripts/python -m pip install -r scripts/wordlist/requirements.txt
scripts/wordlist/.venv/Scripts/python scripts/wordlist/build_all.py
```
2026-12-16: збірка з нуля відтворила `data/raw` і `data/interim` побайтово (звірено з
попередньою копією). CMUdict (BSD-подібна ліцензія; лише для перевірок, не комітиться):
```
mkdir -p scripts/wordlist/data/raw/cmudict && cd scripts/wordlist/data/raw/cmudict
curl -sSfLO https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict
curl -sSfLO https://raw.githubusercontent.com/cmusphinx/cmudict/master/LICENSE
```
Без нього збірка працює, але без звірки IPA; `find_homographs.py` без нього не працює.

## Порядок і стан

| № | Крок | Стан |
|---|---|---|
| 0 | Гілка, середовище | ✅ 2026-12-16 |
| 1 | Документи й рішення | ✅ 2026-12-16 |
| 2 | Пайплайн: ключ `word#pos`, омографи | ✅ f6bee83 |
| 3 | Пайплайн: позначки в alt, норма US, IPA GA, CMUdict | ✅ 1a7171b |
| 4 | Застосунок: `altRegister`, «Слухай» для омографів, мітка частини мови, дистрактори, сітка, bench | ✅ |
| 5 | Дані: скринінг 10b, омографи, груба лексика, 27 рівнів → **зупинка: затвердження списків** | ⏸ проєкт у `screen/REVISION_10b.md` |
| 5b | Дані: правки 1000 (близнюки, US-приклади, IPA GA), PROMPT v4 | — |
| 6 | Експеримент Sonnet/Opus → **зупинка: сліпа оцінка** | — |
| 7 | Транші 1–8 → **зупинка після кожного: вибірка й звіт** | — |
| 8 | Завершення, перевірка на iPhone | — |

## Транші (ранги за частотою; рівні — попередні зі скринінгу)

| транш | ранги | A1 | A2 | B1 | B2 | C1 | стан |
|---|---|---|---|---|---|---|---|
| 1 | 30–1816 | 81 | 120 | 211 | 86 | 2 | — |
| 2 | 1818–2665 | 32 | 87 | 235 | 137 | 9 | — |
| 3 | 2666–3559 | 19 | 54 | 157 | 238 | 32 | — |
| 4 | 3563–4552 | 11 | 40 | 119 | 253 | 77 | — |
| 5 | 4553–5541 | 13 | 37 | 83 | 263 | 104 | — |
| 6 | 5542–6591 | 3 | 21 | 56 | 229 | 191 | — |
| 7 | 6593–7773 | 5 | 25 | 42 | 199 | 229 | — |
| 8 | 7774–8874 | 3 | 17 | 36 | 186 | 258 | — |

Межі зсунуться після повторного скринінгу (груба лексика, cognate, рівні).

**Приймання траншу:** 0 помилок валідатора; переглянуто кожне попередження; вибірка 20%
перевірена користувачем, помилок < 3%; розбіжності IPA з CMUdict розібрано; групи синонімів
переглянуто. Системна помилка → нова версія промпту й перегенерація, а не латки.

**Вибірка для користувача** — один CSV у `scripts/wordlist/out/` (колонки `words_full.csv` +
`confidence` + попередження валідатора). Правки повертаються списком «слово: було → стало» і
переносяться в `curated/overrides.csv`.

## Груба лексика (затверджено 2026-12-16)

- без позначки: penis, vagina, orgasm, anal, rape, rapist, porn, bloody;
- `colloq`: butt, boob, horny, hooker, badass;
- `rude`: crap, damn, bastard, moron, piss, shitty;
- `vulgar`: shit, fuck, ass, asshole, dick, cock, pussy, tit, cum, cunt, bullshit;
- `offensive` (приклад лише як згадування): bitch, whore, slut.

Не беремо: negro, retarded; словоформи fucking, fucked, fuckin, fucks, fucker, assholes,
dammit; `wtf`; `goddamn` — alt до damn.

## Експеримент Sonnet/Opus

CSV для користувача містить лише пари X/Y, що суттєво відрізняються (переклад, alt, приклад,
IPA або рівень); однакові й майже однакові пари входять у підсумок як «збіг». Ключ X/Y
зберігається поза репозиторієм до кінця оцінки.

## Журнал сесій

- **2026-12-16** — план затверджено з правками; кроки 0–1.
- **2026-12-16** — кроки 2–4 (коміти f6bee83, 1a7171b, 442e706): pytest 136, Jest 753, tsc,
  lint, bench 27 — зелені. Крок 5: проєкт списків у `scripts/wordlist/curated/screen/REVISION_10b.md`
  (ще не застосовано; чернетка даних — `data/interim/proposal_10b.py`, не в git).
  **Далі:** після затвердження — застосувати до `screen/*.json`, `homographs.csv`, `overrides.csv`,
  перерахувати межі траншів у цьому файлі, крок 5b.
