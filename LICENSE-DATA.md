# Licence of the word data: CC BY-SA 4.0

The code of this project is under the MIT licence ([LICENSE](LICENSE)). The **word data** is not:
it is licensed under
[Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/)
([legal code](https://creativecommons.org/licenses/by-sa/4.0/legalcode)).

## What the data licence covers

- `assets/db/words.db` and `assets/db/words.manifest.json`: the database built into the app
  (English words, frequency ranks, IPA, parts of speech, levels, Ukrainian translations,
  example sentences and their translations);
- `scripts/wordlist/curated/`: screening results, levels, generated batches, corrections
  and word ids;
- `wordlist.csv` (English words and frequency ranks), which the pipeline writes to
  `scripts/wordlist/out/`;
- `public/words/`: the recorded words of the web version, read by a speech model from the IPA of
  the database (see «Recorded words» below).

If you share this data or anything derived from it, credit the sources below, say what you
changed, and use the same licence.

Suggested credit: «Word data of the Zapas app by bsatird, CC BY-SA 4.0; word frequencies from
wordfreq by Robyn Speer» together with the source list below.

## Where the data comes from

**Word frequencies: [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer**, data under
CC BY-SA 4.0. The name must be written exactly this way. Changes made here: word forms are
merged into their dictionary form, words are filtered and selected, and the ranks are ranks of
the dictionary forms.

The English data of wordfreq draws on:

- **OpenSubtitles**: data from [OPUS OpenSubtitles 2018](http://opus.nlpl.eu/OpenSubtitles.php),
  which originates from the [OpenSubtitles project](http://www.opensubtitles.org/);
- **SUBTLEX** word lists (SUBTLEX-US, SUBTLEX-UK and others) by Marc Brysbaert et al.
  [SUBTLEX is freely available data](http://crr.ugent.be/programs-data/subtitle-frequencies);
- **Google Books Ngrams** ([books.google.com/ngrams](http://books.google.com/ngrams));
- the **Leeds Internet Corpus**, University of Leeds Centre for Translation Studies
  ([corpus.leeds.ac.uk/list.html](http://corpus.leeds.ac.uk/list.html));
- **Wikipedia** ([wikipedia.org](http://www.wikipedia.org));
- **ParaCrawl** ([paracrawl.eu](https://paracrawl.eu));
- **NewsCrawl 2014**, **GlobalVoices**, **OSCAR**, **Twitter** and **Reddit** word statistics.

**Translations, examples, IPA, parts of speech and levels** were generated with a large language
model (Claude, by Anthropic) following `scripts/wordlist/PROMPT.md`, and partly checked and
corrected by hand. The levels are this project's own estimate, not an official CEFR scale.

## Recorded words

The recordings in `public/words/` were made with
[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad (Apache License 2.0), voices
`af_heart`, `af_bella`, `am_michael` and `am_fenrir`, from the IPA of this database; the words were
cut out, trimmed and brought to one loudness. They are synthetic: no person said these words.
Neither the model nor its code is included in this repository. According to its model card, its
training data includes [Koniwa](https://github.com/koniwa/koniwa) `tnc` (CC BY 3.0) and
[SIWIS](https://datashare.ed.ac.uk/handle/10283/2353) (CC BY 4.0).

## Tools used to build the data

**CMUdict** (Carnegie Mellon Pronouncing Dictionary, © 1993–2015 Carnegie Mellon University,
all rights reserved; BSD-style licence, text in the `LICENSE` file of
[github.com/cmusphinx/cmudict](https://github.com/cmusphinx/cmudict)) is used only to find
homographs and to check the generated IPA of entries. Its pronunciations are not copied into the
data, and the dictionary is not included in this repository or in the app (it is downloaded into
the uncommitted `scripts/wordlist/data/raw/cmudict/`; see `docs/14-stage-10b.md`).

The pipeline lemmatises words with [LemmInflect](https://github.com/bjascob/LemmInflect)
(MIT, © 2019 Brad Jascob), which incorporates data from the SPECIALIST NLP Tools,
[2019 release](https://data.lhncbc.nlm.nih.gov/public/lsg/lexicon/2020/web/release/2019.html),
developed by the National Library of Medicine (NLM), National Institutes of Health
([terms](https://lhncbc.nlm.nih.gov/LSG/Projects/lexicon/current/web/termsAndConditions.html)).
It is used unmodified. Neither the lexicon, the tools nor LemmInflect are included in this
repository; `pip` installs LemmInflect from `scripts/wordlist/requirements.txt`. NLM does not
endorse this project.
