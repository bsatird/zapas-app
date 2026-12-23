# Як долучитися · Contributing

Issues and pull requests in Ukrainian or English are welcome.

## Помилка в перекладі, прикладі чи рівні

Найпростіше — створити issue: слово, що не так і як має бути.

Щоб виправити самостійно, **не редагуйте** `words.db` і згенеровані пакети
(`curated/batches/`). Додайте рядок у кінець `scripts/wordlist/curated/overrides.csv`:

```
word,field,value
change,level,A1
```

- `word` — слово з бази малими літерами;
- `field` — `translation`, `translation_alt`, `example_en`, `example_uk`, `level`, `pos`, `ipa`,
  `register` (none, colloq, vulgar, rude, offensive) або `display` (лише регістр літер, напр.
  June);
- `value` — нове значення; якщо в ньому є кома, візьміть його в лапки.

Потім зберіть базу (`build_all.py`, [docs/22-development.md](docs/22-development.md#build-the-word-database)) і додайте в
pull request `overrides.csv` разом з `assets/db/`. Файл `curated/ids.csv` лише доповнюється: id
слова не змінюються, бо на них тримається прогрес користувачів.

Переклади й рівні — власні: **не копіюйте** з Oxford, Cambridge чи інших захищених словників і
списків.

## Код

1. Для більшої зміни спершу створіть issue й опишіть задум.
2. Правила проєкту — у [CLAUDE.md](CLAUDE.md): тексти лише в `src/i18n/uk.ts`, кольори й розміри
   лише з `src/theme/`, логіка навчання — чистий TypeScript з тестами.
3. Перед pull request: `npm test`, `npx tsc --noEmit`, `npm run lint` (для пайплайну — `pytest`).

## Ліцензія внесків

Надсилаючи зміни, ви погоджуєтеся, що код поширюється за [MIT](LICENSE), а дані про слова — за
[CC BY-SA 4.0](LICENSE-DATA.md).
