"""Step 5: load generated batches + overrides and check every entry.

Errors fail the build. Warnings do not: they mark entries for the human review
(scripts/wordlist/review_batch.py). Sample words without generated content stop the pipeline and
are listed in data/interim/to_generate.csv, split into batches of GENERATE_BATCH_SIZE.
"""
from __future__ import annotations

import json
import re
from collections.abc import Callable
from pathlib import Path

from . import cmudict, norm
from .common import (
    BATCH_DIR, BATCH_SIZE, DATA, GENERATE_BATCH_SIZE, LEVELS, OVERRIDES_CSV, POS, SAMPLE_CSV, STRICT_FROM_BATCH,
    PipelineStop, entry_key, key_pos, read_csv, spelling, write_csv,
)

TO_GENERATE_CSV = DATA / "interim" / "to_generate.csv"

FIELDS = ("word", "pos", "level", "ipa", "translation", "translation_alt", "example_en", "example_uk")
REQUIRED = ("word", "pos", "level", "ipa", "translation", "example_en", "example_uk")
UK_FIELDS = ("translation", "translation_alt", "example_uk")
MAX_LEN = {"translation": 40, "translation_alt": 100, "example_en": 140, "example_uk": 160}
ALT_SEP = "; "

# British (RP-style) IPA of the "mixed" batches 01-20 before stage 10b; US batches: norm.IPA_GA_RE.
IPA_CHARS = "bdfhjklmnprstvwzðθʃʒŋɡ" + "aeiouæɑɒɔəɜɪʊʌ" + "ˈˌː"
IPA_RE = re.compile(rf"^/[{IPA_CHARS}]+/$")
LATIN_RE = re.compile(r"[A-Za-z]")
CYRILLIC_RE = re.compile(r"[А-Яа-яЄєІіЇїҐґ]")
RUSSIAN_ONLY_RE = re.compile(r"[ЫыЭэЁёЪъ]")
# American style puts the period inside the closing quotes: He called it a "win."
SENTENCE_END_RE = re.compile(r"[.!?][”\"’»]?$")
# Roman numerals are right in Ukrainian («у XIV столітті»). Two letters or more: a single Latin I, X
# or C may be a typo for the Cyrillic letter that looks the same.
ROMAN_RE = re.compile(r"(?<!\w)[IVX]{2,}(?!\w)")
OPENING_QUOTES = "“‘«„\"'"
EN_TOKEN_RE = re.compile(r"[a-z]+")
EXAMPLE_WORDS = (5, 12)
# Prompt versions accepted from STRICT_FROM_BATCH on: 2 (batches 07-16), 3 (17-20, adult register),
# 4 (stage 10b: American English, homograph twins), 5 (from batch_43: translation in example_uk).
PROMPT_VERSIONS = (2, 3, 4, 5)
# Style marks a translation may end with, e.g. 'дупа (вульг.)' (prompt v3). The build moves the
# mark of the main translation into `register`; marks inside translation_alt stay as text.
STYLE_TAG_RE = re.compile(r" \((розм|груб|вульг|образл|зневажл|жарг|сленг)\.\)$")
REGISTERS = ("none", "colloq", "vulgar", "rude", "offensive")
# Mild to strong: the strongest mark among the alternatives becomes `alt_register` (stage 10b).
REGISTER_ORDER = ("none", "colloq", "rude", "vulgar", "offensive")
# Any style abbreviation inside brackets: it must be the whole note, at the end of its item.
STYLE_WORD_RE = re.compile(r"(розм|груб|вульг|образл|зневажл|жарг|сленг)\.")
NOTE_RE = re.compile(r"\(([^()]*)\)")
TAG_REGISTER = {"розм": "colloq", "жарг": "colloq", "сленг": "colloq", "груб": "rude",
                "вульг": "vulgar", "образл": "offensive", "зневажл": "offensive"}
VERB_ENDINGS = ("ти", "тися")
UK_WORD_RE = re.compile(r"[а-яєіїґ’-]+")
# A generator may mark an entry it is unsure of (stage 10b); such entries always go to review.
CONFIDENCE = ("", "low")

FormsFn = Callable[[str], set[str]]


def normalize(entry: dict) -> dict:
    """Fields of an entry, trimmed. `key` is the word, or `word#pos` for a homograph's twin."""
    e = {k: (entry.get(k) or "").strip() for k in FIELDS}
    if (entry.get("key") or "").strip():
        e["key"] = entry["key"].strip()
    e["confidence"] = (entry.get("confidence") or "").strip()
    e["ipa"] = e["ipa"].replace("g", "ɡ").replace(":", "ː").replace("'", "ˈ")
    for k in UK_FIELDS:
        e[k] = e[k].replace("'", "’").replace("ʼ", "’")
    return e


def batch_number(name: str) -> int:
    return int(name.removeprefix("batch_"))


def check_batch(name: str, data: dict) -> list[str]:
    errs = []
    if len(data["words"]) > BATCH_SIZE:
        errs.append(f"{name}: {len(data['words'])} words, at most {BATCH_SIZE}")
    if batch_number(name) >= STRICT_FROM_BATCH and data["meta"].get("prompt_version") not in PROMPT_VERSIONS:
        errs.append(f"{name}: prompt_version must be one of {PROMPT_VERSIONS}")
    return errs


def load_batches(directory: Path = BATCH_DIR) -> list[dict]:
    entries, errs = [], []
    for path in sorted(directory.glob("batch_*.json")) if directory.exists() else []:
        data = json.loads(path.read_text(encoding="utf-8"))
        errs.extend(check_batch(path.stem, data))
        for item in data["words"]:
            entry = normalize(item)
            entry["batch"] = path.stem
            entry["norm"] = norm.batch_norm(data["meta"])
            entries.append(entry)
    if errs:
        raise ValueError("bad batches:\n  " + "\n  ".join(errs))
    return entries


def split_register(translation: str) -> tuple[str, str]:
    """'дитина (розм.)' -> ('дитина', 'colloq'); without a style mark the register is 'none'."""
    m = STYLE_TAG_RE.search(translation)
    if not m:
        return translation, "none"
    return translation[:m.start()], TAG_REGISTER[m.group(1)]


def alt_register(alt: str) -> str:
    """The strongest style mark among the alternatives: 'біс; чорт (груб.)' -> 'rude'."""
    found = [split_register(item)[1] for item in alt.split(ALT_SEP)] if alt else []
    return max(found, key=REGISTER_ORDER.index, default="none")


def mark_errors(field: str, text: str) -> list[str]:
    """A style mark is a note of its own, at the end of its item: not '(груб., брит.)'."""
    errs = []
    for item in text.split(ALT_SEP) if field == "translation_alt" else [text]:
        for m in NOTE_RE.finditer(item):
            if not STYLE_WORD_RE.search(m.group(1)):
                continue
            if not STYLE_WORD_RE.fullmatch(m.group(1)):
                errs.append(f"{field}: a style mark mixed with a note in '{item}'")
            elif m.end() != len(item):
                errs.append(f"{field}: a style mark not at the end of '{item}'")
    return errs


def extract_registers(entries: list[dict]) -> list[dict]:
    """The style mark leaves the main translation; a `register` override wins over it.
    Marks in the alternatives stay as text; the strongest of them is `alt_register`."""
    for e in entries:
        e["translation"], found = split_register(e["translation"])
        e.setdefault("register", found)
        e["alt_register"] = alt_register(e["translation_alt"])
    return entries


def apply_overrides(entries: list[dict], overrides: list[dict]) -> list[dict]:
    by_word = {entry_key(e): e for e in entries}  # the `word` column of overrides.csv holds the key
    for o in overrides:
        if o["word"] in by_word and o["field"] == "register":
            if o["value"] not in REGISTERS:
                raise ValueError(f"bad override: {o}")
            by_word[o["word"]]["register"] = o["value"]
            continue
        if o["word"] in by_word and o["field"] == "display":
            # Spelling shown in the database (June). The key stays lowercase, so ids cannot move.
            if o["value"].casefold() != spelling(o["word"]):
                raise ValueError(f"bad override: {o}")
            by_word[o["word"]]["display"] = o["value"]
            continue
        if o["word"] not in by_word or o["field"] not in FIELDS or o["field"] == "word":
            raise ValueError(f"bad override: {o}")
        by_word[o["word"]][o["field"]] = o["value"]
        by_word[o["word"]].update(normalize(by_word[o["word"]]))
        if key_pos(o["word"]) and o["field"] == "pos":
            raise ValueError(f"bad override: {o} (a twin's part of speech is its key)")
    return entries


def is_strict(e: dict) -> bool:
    return "batch" in e and batch_number(e["batch"]) >= STRICT_FROM_BATCH


def example_length_ok(e: dict) -> bool:
    lo, hi = EXAMPLE_WORDS
    return lo <= len(e["example_en"].split()) <= hi


def starts_with_capital(text: str) -> bool:
    """A sentence may open with a quoted word: “Decide” is a verb."""
    return text.lstrip(OPENING_QUOTES)[:1].isupper()


def check_entry(e: dict, forms_fn: FormsFn) -> list[str]:
    errs = []
    for k in REQUIRED:
        if not e[k]:
            errs.append(f"{k}: empty")
    key = entry_key(e)
    if spelling(key) != e["word"]:
        errs.append(f"key: '{key}' is not the key of '{e['word']}'")
    twin_pos = key_pos(key)
    if twin_pos is not None and twin_pos != e["pos"]:
        errs.append(f"key: '{key}' but pos '{e['pos']}'")
    if e.get("confidence", "") not in CONFIDENCE:
        errs.append(f"confidence: invalid '{e['confidence']}'")
    if e["level"] and e["level"] not in LEVELS:
        errs.append(f"level: invalid '{e['level']}'")
    if e["pos"] and e["pos"] not in POS:
        errs.append(f"pos: invalid '{e['pos']}'")
    us = e.get("norm") == "US"
    if e["ipa"] and us:
        errs.extend(norm.ga_ipa_errors(e["ipa"]))
    elif e["ipa"] and not IPA_RE.match(e["ipa"]):
        errs.append(f"ipa: invalid '{e['ipa']}'")
    if us:
        for w in norm.british_spellings(e["word"]) + norm.british_spellings(e["example_en"]):
            errs.append(f"British spelling '{w}' (the norm is American)")
    for k in ("translation", "translation_alt"):
        errs.extend(mark_errors(k, e[k]))
    for k in UK_FIELDS:
        v = e[k]
        if not v:
            continue
        if LATIN_RE.search(ROMAN_RE.sub("", v) if k == "example_uk" else v):
            errs.append(f"{k}: Latin letters in '{v}'")
        if RUSSIAN_ONLY_RE.search(v):
            errs.append(f"{k}: Russian letters in '{v}'")
        if not CYRILLIC_RE.search(v):
            errs.append(f"{k}: no Cyrillic in '{v}'")
    t = e["translation"]
    if t and t[0].isalpha() and not t[0].islower():
        errs.append(f"translation: starts with a capital letter '{t}'")
    if "register" in e:  # set by extract_registers: the mark must be gone by then
        if e["register"] not in REGISTERS:
            errs.append(f"register: invalid '{e['register']}'")
        if STYLE_TAG_RE.search(t):
            errs.append(f"translation: style mark left in '{t}'")
    for k, n in MAX_LEN.items():
        if len(e[k]) > n:
            errs.append(f"{k}: longer than {n}")
    if e["translation_alt"]:
        alts = e["translation_alt"].split(ALT_SEP)
        if any(not a.strip() or a != a.strip() or ";" in a for a in alts):
            errs.append("translation_alt: empty item or bad separator (use '; ')")
        if len(set(alts)) != len(alts) or e["translation"] in alts:
            errs.append("translation_alt: repeats a translation")
    en = e["example_en"]
    if en:
        if CYRILLIC_RE.search(en) or CYRILLIC_RE.search(e["word"]):
            errs.append("example_en: Cyrillic letters")
        if len(en.split()) < 3 or not SENTENCE_END_RE.search(en) or not starts_with_capital(en):
            errs.append("example_en: not a full sentence")
        if is_strict(e) and not example_length_ok(e):
            errs.append(f"example_en: not {EXAMPLE_WORDS[0]}-{EXAMPLE_WORDS[1]} words")
        if e["word"] and not forms_fn(e["word"]) & set(EN_TOKEN_RE.findall(en.lower())):
            errs.append(f"example_en: does not contain '{e['word']}' or its form")
    uk = e["example_uk"]
    if uk and (not SENTENCE_END_RE.search(uk) or not starts_with_capital(uk)):
        errs.append("example_uk: not a full sentence")
    return errs


def validate(entries: list[dict], sample_words: list[str], forms_fn: FormsFn) -> tuple[list[str], list[str]]:
    """Returns (errors, missing sample keys in sample order). `sample_words` are entry keys."""
    errors = []
    seen: dict[str, str] = {}
    pos_of: dict[str, set[str]] = {}
    for e in entries:
        key = entry_key(e)
        if key in seen:
            errors.append(f"{key}: duplicate (in {seen[key]} and {e['batch']})")
        seen[key] = e.get("batch", "?")
        pos_of.setdefault(e["word"], set())
        if e["pos"] in pos_of[e["word"]]:
            errors.append(f"{key}: a second '{e['word']}' with pos '{e['pos']}'")
        pos_of[e["word"]].add(e["pos"])
        errors.extend(f"{key}: {msg}" for msg in check_entry(e, forms_fn))
    sample_set = set(sample_words)
    errors.extend(f"{w}: not in sample" for w in seen if w not in sample_set)
    missing = [w for w in sample_words if w not in seen]
    return errors, missing


VSI_RE = re.compile(r"(?<![а-яіїєґ’'])вс(?:і|іх|ім|іма|е|ього|ьому)(?![а-яіїєґ’'])", re.IGNORECASE)


UK_VOWELS = "аеєиіїоуюя"


def vsi_after_consonant(text: str) -> bool:
    """«всі/все…» where euphony wants «у»: at the start, after a consonant or a punctuation mark.
    After a word that ends in a vowel «в» is right: «на всі», «де все» (PROMPT v4)."""
    for m in VSI_RE.finditer(text):
        before = text[:m.start()]
        if not (before.endswith(" ") and before.rstrip()[-1:].lower() in UK_VOWELS):
            return True
    return False


def infinitive(translation: str) -> bool:
    """A verb is translated by an infinitive, maybe in a phrase: «бити ногою», «завдавати болю»."""
    words = UK_WORD_RE.findall(STYLE_TAG_RE.sub("", translation).lower())
    return any(w.endswith(VERB_ENDINGS) for w in words)


# Words before an occurrence that show the other part of speech (PROMPT v4: the example shows the
# entry's part of speech). A heuristic for warnings only: "I record", "can record" (verb) under a
# noun entry; "a record", "the record" (noun) under a verb entry.
VERB_CUES = {"i", "you", "we", "they", "he", "she", "will", "would", "can", "could", "should", "must",
             "might", "may", "shall", "don't", "doesn't", "didn't", "won't", "can't", "cannot", "please"}
NOUN_CUES = {"a", "an", "the", "this", "that", "these", "those", "my", "your", "his", "her", "its",
             "our", "their", "every", "each", "no"}


def pos_mismatch(e: dict, forms_fn: FormsFn) -> str | None:
    """'verb' or 'noun' if every occurrence of the word in example_en looks like that part of speech."""
    if e["pos"] not in ("noun", "verb") or " " in e["word"]:
        return None
    tokens = EN_TOKEN_RE.findall(e["example_en"].lower())
    forms = forms_fn(e["word"])
    before = [tokens[i - 1] if i else "" for i, tok in enumerate(tokens) if tok in forms]
    cues, other = (VERB_CUES, "verb") if e["pos"] == "noun" else (NOUN_CUES, "noun")
    return other if before and all(b in cues for b in before) else None


def _plain(word: str) -> str:
    """Lowercase, no apostrophes; «в» and «у» at the start are the same letter (euphony)."""
    word = re.sub("[’']", "", word.lower()).strip("-")
    return "у" + word[1:] if word.startswith("в") else word


def translation_in_example(translation: str, example_uk: str) -> bool:
    """Every word of the main translation (notes in brackets aside) has a word in the example
    with the same stem: its first 70% of letters, at least 4 (a shorter word: all of them).
    A heuristic for a report only (not_in_example): it misses changes inside the stem («сіль» — «солі»)."""
    text = NOTE_RE.sub("", STYLE_TAG_RE.sub("", translation))
    found = [_plain(w) for w in UK_WORD_RE.findall(example_uk.lower())]
    for word in filter(None, map(_plain, UK_WORD_RE.findall(text.lower()))):
        stem = word[:max(4, round(len(word) * 0.7))]
        if not any(w.startswith(stem) for w in found):
            return False
    return True


def not_in_example(entries: list[dict]) -> list[dict]:
    """Entries whose main translation is not found in example_uk. Information only: not a warning,
    so it does not put an entry in the review sample (out/translation_not_in_example.csv)."""
    return [{"key": entry_key(e), "translation": e["translation"], "example_uk": e["example_uk"], "batch": e["batch"]}
            for e in entries if not translation_in_example(e["translation"], e["example_uk"])]


def warnings(entries: list[dict], provisional: dict[str, str],
             pron: dict[str, list[list[str]]] | None = None,
             forms_fn: FormsFn | None = None) -> dict[str, list[str]]:
    """{key: [reason]} for entries a human should look at; they do not fail the build.
    `pron`: CMUdict, to check the IPA of US entries (see steps/cmudict.py)."""
    found: dict[str, list[str]] = {}
    forms_fn = forms_fn or (lambda word: {word})

    def warn(word: str, msg: str) -> None:
        found.setdefault(word, []).append(msg)

    by_translation: dict[str, list[str]] = {}
    by_example: dict[str, list[str]] = {}
    for e in entries:
        w = entry_key(e)
        pre = provisional.get(w)
        if pre in LEVELS and e["level"] in LEVELS and abs(LEVELS.index(pre) - LEVELS.index(e["level"])) >= 2:
            warn(w, f"level {pre} -> {e['level']}")
        if e["pos"] == "verb" and not infinitive(e["translation"]):
            warn(w, "verb translation is not an infinitive")
        if e.get("norm") == "US":
            for uk in norm.british_lexis(e["example_en"]):
                warn(w, f"British word '{uk}' in example_en")
            if pron and cmudict.ipa_matches(e["ipa"], e["word"], pron) is False:
                variants = ", ".join(cmudict.to_ipa(p) for p in pron[e["word"].lower().split()[0]])
                warn(w, f"ipa differs from CMUdict ({variants})")
        else:
            for uk in norm.british_spellings(e["example_en"]):
                warn(w, f"British spelling '{uk}' in example_en")
        if not is_strict(e) and e["example_en"] and not example_length_ok(e):
            warn(w, f"example_en not {EXAMPLE_WORDS[0]}-{EXAMPLE_WORDS[1]} words")
        if e.get("confidence") == "low":
            warn(w, "low confidence")
        if e.get("norm") == "US" and (other := pos_mismatch(e, forms_fn)):
            warn(w, f"example_en seems to use the word as a {other}, pos is {e['pos']}")
        if any(vsi_after_consonant(e[k]) for k in UK_FIELDS):
            warn(w, "«всі/все» → «усі/усе» (PROMPT v4)")
        by_translation.setdefault(e["translation"], []).append(w)
        by_example.setdefault(e["example_en"].lower(), []).append(w)
    for groups, what in ((by_translation, "translation"), (by_example, "example_en")):
        for words in groups.values():
            if len(words) > 1:
                for w in words:
                    warn(w, f"same {what} as {', '.join(x for x in words if x != w)}")
    return found


def lemminflect_forms(word: str) -> set[str]:
    from lemminflect import getAllInflections, getAllInflectionsOOV

    forms = {word}
    infl = getAllInflections(word) or {}
    if not infl:
        for upos in ("NOUN", "VERB", "ADJ"):
            infl.update(getAllInflectionsOOV(word, upos))
    elif "VB" in infl and "VBD" not in infl:  # the dictionary has no forms of 'dare' but the base one
        infl.update(getAllInflectionsOOV(word, "VERB"))
    for values in infl.values():
        forms.update(values)
    return forms


def load_all() -> list[dict]:
    overrides = read_csv(OVERRIDES_CSV) if OVERRIDES_CSV.exists() else []
    return extract_registers(apply_overrides(load_batches(), overrides))


def assign_batches(keys: list[str], first: int, size: int = BATCH_SIZE) -> list[str]:
    """Batch name per key, `size` keys a batch, but a twin (`word#pos`) stays in the batch of the
    key before it (its main word or another twin), so a batch may close a little early."""
    groups: list[list[str]] = []
    for key in keys:
        if key_pos(key) and groups and spelling(groups[-1][0]) == spelling(key):
            groups[-1].append(key)
        else:
            groups.append([key])
    names, number, filled = [], first, 0
    for group in groups:
        if filled and filled + len(group) > size:
            number, filled = number + 1, 0
        names.extend([f"batch_{number:02d}"] * len(group))
        filled += len(group)
    return names


def run() -> int:
    sample = read_csv(SAMPLE_CSV)
    entries = load_all()
    errors, missing = validate(entries, [r["word"] for r in sample], lemminflect_forms)
    if errors:
        raise ValueError("validation failed:\n  " + "\n  ".join(errors))
    flagged = warnings(entries, {r["word"]: r["level"] for r in sample}, cmudict.load(), lemminflect_forms)
    if flagged:
        print(f"[validate] {len(flagged)} words with warnings (review_batch.py lists them)")
    if missing:
        first = len(list(BATCH_DIR.glob("batch_*.json"))) + 1 if BATCH_DIR.exists() else 1
        info = {r["word"]: r for r in sample}
        rows = [
            {"batch": batch, "freq_rank": info[w]["freq_rank"], "word": w, "level": info[w]["level"]}
            for batch, w in zip(assign_batches(missing, first, GENERATE_BATCH_SIZE), missing)
        ]
        write_csv(TO_GENERATE_CSV, ["batch", "freq_rank", "word", "level"], rows)
        raise PipelineStop(f"generation needed: {len(missing)} words in {TO_GENERATE_CSV}")
    return len(entries)
