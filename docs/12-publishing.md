# 12. Публікація на GitHub

Публічний репозиторій — новий, з одним початковим комітом, без історії. Приватний
`bsatird/zapas` лишається архівом. Команди — для PowerShell з кореня приватного репозиторію.

## 0. Перед публікацією

- Перевірити етап 11d на iPhone.
- За бажанням покласти скріни **лише цього застосунку** в `docs/screenshots/`, додати їх у
  `README.md` і `README.uk.md` та закомітити. На скрінах не має бути особистого (ім'я в профілі,
  сповіщення інших програм).
- Злити `stage-11d-opensource` у `master`.

## 1. Створити репозиторій і адресу для комітів

1. GitHub → **New repository** → Public. **Без** README, `.gitignore` і ліцензії.
2. GitHub → Settings → Emails → **Keep my email addresses private** і **Block command line
   pushes that expose my email**. Скопіювати адресу вигляду `ID+username@users.noreply.github.com`.

## 2. Зібрати чисту теку з `master`

```
git switch master
git status --short                      # має бути порожньо
git archive --format=tar -o ..\zapas-public.tar master
New-Item -ItemType Directory ..\zapas-public
tar -xf ..\zapas-public.tar -C ..\zapas-public
```

`git archive` бере лише відстежувані файли `master`: `out/`, `data/`, `.venv/`, `node_modules/`
і локальні налаштування туди не потрапляють. Конвеєр `git archive | tar` у PowerShell псує
бінарні файли, тому — через проміжний файл.

## 3. Один коміт

```
cd ..\zapas-public
git init -b main
git config user.name "USERNAME"
git config user.email "ID+USERNAME@users.noreply.github.com"
git add -A
git commit -m "Initial public release"
```

## 4. Перевірка до завантаження

```
git log --format="%an <%ae> | %cn <%ce>"      # лише noreply-адреса
(git ls-files | Measure-Object).Count         # стільки ж, як нижче
git -C ..\zapas ls-tree -r --name-only master | Measure-Object | % Count
git grep -n -I -i -E "[a-z]:\\(dev|users)|/user[s]/|@gmai[l]|docs/referenc[e]|photo_[0-9]"
git grep -n -I "5000 WORD[S]"                # з урахуванням регістру
git grep -n -I -i "$env:USERNAME"
git ls-files | % { "{0,8:N0}  {1}" -f (Get-Item -LiteralPath $_).Length, $_ } | Sort-Object -Descending | Select-Object -First 10
```

Очікується: перший пошук і пошук за іменем користувача Windows не знаходять нічого; другий —
лише один рядок у `docs/01-idea.md`; найбільші файли — `package-lock.json` і `assets/db/words.db`.

## 5. Завантажити

```
git remote add origin https://github.com/USERNAME/REPO.git
git push -u origin main
```

## 6. Перевірка після завантаження

- На сторінці репозиторію: ліцензія визначилась як MIT, README показується, посилання на
  `README.uk.md`, `LICENSE-DATA.md`, `PRIVACY.md` відкриваються, комітів — один.
- Чистий клон в іншу теку → `npm ci` → `npm test` → `npx expo start` → застосунок
  відкривається в Expo Go (за кроками README).

## 7. Заповнити адресу репозиторію (окремий коміт у публічному)

1. У `src/config.ts`: `REPO_URL = 'https://github.com/USERNAME/REPO'` (`PRIVACY_URL` будується з нього сам).
2. `npm ci`, `npm test`, `npx tsc --noEmit`; коміт «Add the repository address», push.
3. На iPhone: Профіль → «Про застосунок» → «Код на GitHub» і «Політика конфіденційності»
   відкривають правильні сторінки.

## 8. Заморозити приватний репозиторій

`bsatird/zapas` → Settings → **Archive this repository**. Далі він не оновлюється: розробка
ведеться лише в публічному. Локальну копію приватного репозиторію не використовувати для
нових комітів і не додавати в неї публічний `remote` (так історія не потрапить назовні).
