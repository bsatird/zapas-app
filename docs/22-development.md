# 22. Development

How to run Zapas from source, rebuild its word database and test it. What the app is and how to use
it: [README](../README.en.md) ([українською](../README.md)). The specification and the decisions in
this folder are in Ukrainian; the rules for code are in [CLAUDE.md](../CLAUDE.md).

There are two versions of the same code:

- the **web version** at <https://zapas-app.pages.dev>, a PWA that needs no computer;
- the **iPhone version**, run through [Expo Go](https://expo.dev/go), which loads it from your
  computer. It has reminders and vibration, which the web version lacks.

Both are tested **only on iPhone**: in Expo Go and in Safari.

## Run it on an iPhone (from a Windows PC)

You need a Windows PC, an iPhone and a Wi-Fi network they are both on.

1. **Install Node.js** (the LTS version) from [nodejs.org](https://nodejs.org). The project
   needs Node 22.13+, 24.3+ or 26+.
2. **Get the code.** On the GitHub page press **Code → Download ZIP** and unpack it. If you
   know Git, clone the repository instead.
3. **Create a free Expo account** at [expo.dev/signup](https://expo.dev/signup). Expo Go on a
   real iPhone requires it.
4. **Install Expo Go** from the App Store on the iPhone and sign in with that account.
5. **Open a terminal in the project folder**: open the folder in File Explorer, click the
   address bar, type `cmd`, press Enter. (In PowerShell, `npm` may fail with "running scripts
   is disabled"; `cmd` avoids that.)
6. **Install the dependencies** (a few minutes the first time):

   ```
   npm install
   ```

7. **Sign in on the computer** with the same Expo account:

   ```
   npx expo login
   ```

8. **Start the app:**

   ```
   npx expo start
   ```

   If Windows Firewall asks, allow access on private networks.
9. **Scan the QR code** in the terminal with the iPhone camera and open the link in Expo Go.

If the phone cannot connect (guest Wi-Fi, VPN, office network), stop with Ctrl+C and run
`npx expo start --tunnel`. It is slower, and may ask to install a helper package.

Keep the terminal open while you use the app. Next time, only steps 8 and 9 are needed.

## Build the web version

```
node scripts/web/build.js
```

The result is in `dist/`. Publishing is described in [21-pwa-release.md](21-pwa-release.md), the service
worker and updates in [20-pwa-offline.md](20-pwa-offline.md).

## Build the word database

The app ships with a ready database (`assets/db/words.db`), so you need this only to change
words. It needs [Python](https://www.python.org/downloads/) 3.14.

```
py -3.14 -m venv scripts/wordlist/.venv
scripts\wordlist\.venv\Scripts\python -m pip install -r scripts/wordlist/requirements.txt
scripts\wordlist\.venv\Scripts\python scripts/wordlist/build_all.py
```

The pipeline takes the most frequent words from wordfreq, merges word forms, applies the
screening lists and generated entries in `scripts/wordlist/curated/`, validates them and
writes `assets/db/words.db`. Corrections go into `curated/overrides.csv`
([CONTRIBUTING.md](../CONTRIBUTING.md)). New words need screening and generation first: the
script stops with exit code 2 and says what is missing. The rules are in
`scripts/wordlist/PROMPT.md`; details are in [04-word-db.md](04-word-db.md).

The database has **5104 entries**: 5062 main words and 42 homograph twins (a second entry for a
spelling that is said differently by part of speech: record noun / record verb).

## Project structure

```
app/               screens (expo-router)
src/               logic, database, view models, components, theme, texts (i18n/uk.ts)
assets/            word database and sounds
scripts/wordlist/  Python pipeline that builds the word database
scripts/web/       web build, service worker, icon
scripts/tts/       recorded words of the web version
scripts/perf/      performance measurements on the 5104-entry database
docs/              specification and decisions (in Ukrainian)
```

Built with Expo SDK 58, React Native, TypeScript, expo-sqlite and Zustand.

## Tests

```
npm test            # Jest
npx tsc --noEmit    # type check
npm run lint
npx expo-doctor     # dependencies and configuration
npm run bench       # performance on 5104 entries
scripts\wordlist\.venv\Scripts\python -m pytest scripts/wordlist/tests
```

## Limitations of the iPhone version

- **Expo Go only.** There is no standalone app, and no icon of its own. The computer has to
  run `npx expo start` when you open the app.
- **Expo Go supports only the latest Expo SDK.** When the next SDK comes out, the project has
  to be upgraded before the App Store Expo Go opens it again.
- **Your progress lives inside Expo Go.** Deleting Expo Go deletes it. Export a backup from
  the «Профіль» tab now and then.
- **Android is untested,** and the icons are iOS symbols.
- **Navigation gestures rely on an internal expo-router API** and may need fixes after an SDK
  upgrade.
- **The «glass» effect on the tab bar needs iOS 26;** older versions show a plain pill.
- **American English only:** spelling, IPA (General American) and examples follow US usage;
  British forms appear only as marked alternatives.
- **Speech is switched off for homographs; the IPA shows the pronunciation.** Words said differently by
  part of speech (record, present, lead) have two entries, but the phone's voice says both the same
  way, so the listening exercise and the speaker button on the word card are off for them.
- **Reminders carry the Expo Go name and icon,** and another project opened in Expo Go can
  cancel them.

## Limitations of the web version

Those that matter to a learner are in the [README](../README.en.md#good-to-know-first). Also:

- No vibration on an iPhone: Safari does not allow it. Reminders would need a server.
- Example sentences, translations and words said in different ways (record, lead) are read by the
  browser's voice. Enhanced voices downloaded in iOS are not available to websites.
- The app cannot tell whether VoiceOver is on, so automatic speech may overlap with it.
- It works in one tab at a time.
- When a new version is out, «Є нова версія» (New version) appears with an update button; progress
  is kept.
