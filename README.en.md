<p align="right"><a href="README.md">Українська</a> · English</p>

<p align="center">
  <img src="docs/screenshots/banner-en.png" width="100%" alt="Запас (Zapas). Learn English words a little every day and review them in time, before you forget. The picture shows a jar of English words.">
</p>

<p align="center">
  <a href="https://zapas-app.pages.dev"><img src="docs/screenshots/button-en.png" width="240" alt="Open the app"></a>
</p>

<p align="center"><b>Free, no ads, no sign-up, works offline.</b></p>

Zapas («Запас», "a stock" or "a supply" in Ukrainian) is an app for Ukrainian speakers who are
learning English, so its interface and translations are in Ukrainian. You pick the words and do short
exercises; the app keeps track of what to review and when. It opens right in the phone's browser.

<p align="center">
  <img src="docs/screenshots/demo.gif" width="280" alt="Animation: the word heart is swiped into learning, its translation is chosen in an exercise, the answer is right, the daily goal is reached.">
</p>

## What it looks like

<p align="center">
  <img src="docs/screenshots/dictionary.png" width="155" alt="Dictionary: a list of English words with levels">
  <img src="docs/screenshots/word-card.png" width="155" alt="The card of the word heart: pronunciation, translation and an example">
  <img src="docs/screenshots/exercise.png" width="155" alt="An exercise: assemble the word journey from letters">
  <img src="docs/screenshots/progress.png" width="155" alt="Progress: day streak, daily goal and the number of known words">
  <br><sub>Dictionary · Word card · Exercise · Progress</sub>
</p>

<p align="center">
  <img src="docs/screenshots/dark-theme.png" width="155" alt="Words in learning, dark theme">
  <img src="docs/screenshots/palette-sea.png" width="155" alt="Test with a chart of results, blue palette">
  <img src="docs/screenshots/palette-violet.png" width="155" alt="Achievements, violet palette">
  <br><sub>Dark theme · "Calm sea" palette · "Evening violet" palette</sub>
</p>

<p align="center"><sub>The progress in the pictures is demo data.</sub></p>

## Why it helps

- **Words come back in time.** A learned word returns for review after 1, 3, 7, 14 and 30 days: often
  at first, then less and less.
- **Over 5000 words, A1 to C1.** Each has a translation, a transcription and an example sentence.
- **Five kinds of exercises.** You recognise a word, hear it, assemble it from letters and finally type it.
- **You can listen to the words.** A computer voice reads them with an American accent.
- **You can see yourself moving.** A day streak, a daily goal, tests by level and 25 achievements.
- **It looks the way you like.** Light and dark themes, six colour palettes.

## How learning works

1. **Pick words.** Browse the Dictionary: swipe right to learn a word, left if you already know it.
   Five words are enough to start.
2. **Practise.** Every word goes through five exercises, from the easiest to the hardest. After a
   mistake it goes one step back.
3. **Review when the app shows it is time.** After the fifth successful review the word moves to
   «Знаю» (Known).

## Install it on your phone

The app is at <https://zapas-app.pages.dev>. Add it to the home screen to give it an icon and to use it
offline.

**iPhone, in Safari**

1. Open the address in **Safari**, not in the window inside Telegram or Instagram.
2. Tap Share (if you do not see it, tap "…" first) and choose **Add to Home Screen**.
3. Open the app from its icon the first time with an internet connection. After that it works offline.

**Android, in Chrome** (not tested on a real phone yet)

1. Open the address in **Chrome**.
2. In the "⋮" menu choose **Add to Home screen** or Install app.
3. Open it the first time with an internet connection, too.

> [!TIP]
> Install the app before you start learning. On an iPhone, progress made in Safari does not move to
> the installed app by itself: export it in «Профіль» (Profile) and import it in the installed app.

Recordings of the words you are learning download by themselves. To hear any word offline, download all
of them in «Профіль» (≈ 21 MB).

## Good to know first

- **Your progress can disappear.** It is kept only in your phone's browser. You lose it if you clear
  Safari's data or delete the icon, and sometimes a browser deletes data by itself. Save a copy now and
  then: «Профіль» → «Експортувати прогрес» (Profile → Export).
- **Translations contain mistakes.** The translations, examples and transcriptions were made by AI and
  only partly checked.
- **The levels A1–C1 are approximate.** They are this project's own estimate, not an official CEFR scale.
- **There are no reminders.** The app will not notify you that it is time to review.
- **American English only:** spelling, pronunciation and examples.
- **Example sentences and some words are read by the browser's voice,** so the sound depends on the phone.
- **There are colloquial and rude words.** The database holds the most frequent words, so some of them
  are; they carry a mark.

## Questions

**Where is my progress?**<br>
Only on your phone, in the browser. There is no account and progress is not sent to a server, so we
cannot restore it for you. A backup file moves it to a new phone. Details, including what the site's
host sees, are in the [privacy policy](PRIVACY.md).

**Is it really free?**<br>
Yes. No subscription, no paid words, no ads. The code is open.

**Do I need the App Store or Google Play?**<br>
No, the app is not there. It opens in the browser, and adding it to the home screen takes a minute.

**Do I need the internet?**<br>
To open it for the first time, yes. After that words, exercises and progress work without it.

**I found a mistake in a translation. What can I do?**<br>
[Tell us on GitHub](https://github.com/bsatird/zapas-app/issues): which word, and what it should be. To
fix it yourself, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Where the words come from

Word frequencies come from [wordfreq](https://github.com/rspeer/wordfreq). The translations,
examples, IPA and parts of speech were **generated by AI** (Claude, by Anthropic) and **partly
checked by hand**. The levels A1–C1 are **this project's own estimate, not an official CEFR
scale**.

## For developers

Running from source, the Expo Go version, building the word database and tests:
[docs/22-development.md](docs/22-development.md).

## Licences and attribution

- **Code:** [MIT](LICENSE).
- **Word data** (database, translations, examples, IPA, levels):
  [CC BY-SA 4.0](LICENSE-DATA.md).
- **Word frequencies:** [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer
  (data CC BY-SA 4.0, code Apache 2.0), which includes data from OpenSubtitles, SUBTLEX
  (Brysbaert, New et al.; SUBTLEX is freely available data), Google Books Ngrams and other
  sources. The full list is in [LICENSE-DATA.md](LICENSE-DATA.md).
- **Pronunciation check** in the pipeline: [CMUdict](https://github.com/cmusphinx/cmudict),
  © 1993–2015 Carnegie Mellon University (BSD-style licence). Used only to find homographs and
  to check IPA; it is not part of the app or the repository. See [LICENSE-DATA.md](LICENSE-DATA.md).
- **Lemmatisation** in the pipeline: LemmInflect (MIT), with data from the SPECIALIST NLP
  Tools, 2019 release, National Library of Medicine.
- **Fonts:** Manrope and Literata, SIL Open Font License 1.1.
- **Sounds:** made for this project (`scripts/sounds/make_sounds.py`), MIT.
