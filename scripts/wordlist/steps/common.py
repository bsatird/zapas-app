"""Shared paths, enums and CSV helpers for the word list pipeline."""
from __future__ import annotations

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CURATED = ROOT / "curated"
DATA = ROOT / "data"
OUT = ROOT / "out"
ASSETS_DB = ROOT.parent.parent / "assets" / "db"

RAW_CSV = DATA / "raw" / "wordfreq_en.csv"
LEMMAS_CSV = DATA / "interim" / "lemmas.csv"
KEPT_CSV = DATA / "interim" / "kept.csv"
SAMPLE_CSV = DATA / "interim" / "sample.csv"

TOO_BASIC_TXT = CURATED / "too_basic.txt"
SCREEN_DIR = CURATED / "screen"
# Kept words that a stage does not take yet: word,reason (curated/screen/deferred.csv).
DEFERRED_CSV = SCREEN_DIR / "deferred.csv"
BATCH_DIR = CURATED / "batches"
OVERRIDES_CSV = CURATED / "overrides.csv"
IDS_CSV = CURATED / "ids.csv"
# Pilot (stage 2) id -> word pairs: frozen, the build fails if any of them changes.
PILOT_SNAPSHOT_CSV = CURATED / "pilot_ids.snapshot.csv"
# Homographs said differently by part of speech (record: verb and noun), stage 10b: one row per
# extra entry, its "twin" (word,pos,note). The main entry keeps the key `word` and its id; the
# twin's key is `word#pos`, so it gets an id of its own in ids.csv.
HOMOGRAPHS_CSV = CURATED / "homographs.csv"
KEY_SEP = "#"

LEVELS = ("A1", "A2", "B1", "B2", "C1")
POS = (
    "noun", "verb", "adjective", "adverb", "pronoun", "preposition",
    "conjunction", "determiner", "numeral", "interjection",
)
# closed_class: function words (pronouns, determiners, prepositions, conjunctions, modal and
# auxiliary verbs, demonstratives, question words); 10a left them out.
# later: a content word without a clear main translation for a card (self); 10a left it out.
# (Until prompt v3 there was also `sensitive`; dropped: the dictionary is for adults.)
# Since 10b deferred.csv is only a record of which words these are (decision 108).
DEFER_REASONS = ("closed_class", "later")
# Reasons the current stage skips: none since 10b, which takes function words and `self`
# (decision 108). 10a skipped ("closed_class", "later").
STAGE_DEFERS: tuple[str, ...] = ()
SCREEN_FLAGS = ("too_basic", "cognate", "proper", "abbrev", "profanity", "not_lemma", "nonword", "variant")

# 10b: 5062, not 5000: the 67 words returned by the 10b rescreen (false friends, coarse words)
# would otherwise push simple tail words (snail, bakery, noisy) out (user decision, 2026-12-16).
TARGET_TOTAL = 5062
PILOT_SIZE = 300
# Main words in the app after the current stage (10a: first 1000; 10b raises it in tranches of
# ~500 entries, twins on top: tranche 1 = 492 main words (towards is a `variant`), ranks 30-1761; tranche 2 = 495, ranks 1764-2580;
# tranche 3 = 493, ranks 2581-3467; tranche 4 = 496, ranks 3468-4420;
# tranche 5 = 499, ranks 4421-5388; tranche 6 = 499, ranks 5389-6410;
# tranche 7 = 499, ranks 6412-7573; tranche 8 = 589, ranks 7574-8885: the whole base).
STAGE_SIZE = 5062
# 10a: new words are the most frequent free ones, whatever their level (user decision: with level
# quotas the 1000 lacked basic words like house, family, water). True: per-level quotas.
STAGE_BY_LEVEL = False
# Batches from this number on are checked strictly (prompt version 2 or 3, example length).
STRICT_FROM_BATCH = 7
BATCH_SIZE = 50  # the most a batch may hold (validator)
GENERATE_BATCH_SIZE = 25  # how to_generate.csv is split: 25 for the tail, tranches 6-8 (50 before)
SCREEN_CHUNK = 500


def twin_key(word: str, pos: str) -> str:
    return f"{word}{KEY_SEP}{pos}"


def entry_key(entry: dict) -> str:
    """The key of a generated entry: `key` for a homograph's twin, otherwise the word."""
    return entry.get("key") or entry["word"]


def spelling(key: str) -> str:
    """'record#noun' -> 'record'; a plain word is its own key."""
    return key.split(KEY_SEP, 1)[0]


def key_pos(key: str) -> str | None:
    """'record#noun' -> 'noun'; None for the key of a main entry."""
    return key.split(KEY_SEP, 1)[1] if KEY_SEP in key else None


class PipelineStop(Exception):
    """Pipeline cannot continue until curated input is added (screening, generation)."""


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(path: Path, fieldnames: list[str], rows: list[dict], bom: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig" if bom else "utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def read_too_basic(path: Path = TOO_BASIC_TXT) -> set[str]:
    words = set()
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip().lower()
        if line:
            words.add(line)
    return words


def read_screen(directory: Path = SCREEN_DIR) -> dict[str, str]:
    """Merge curated/screen/*.json into {word: level | flag}.

    File format: {"chunk": N, "groups": {"A1": "house cat ...", "cognate": "manager ..."}}.
    A word may appear only once across all files.
    """
    result: dict[str, str] = {}
    if not directory.exists():
        return result
    for path in sorted(directory.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        for value, words in data["groups"].items():
            if value not in LEVELS and value not in SCREEN_FLAGS:
                raise ValueError(f"{path.name}: invalid group '{value}'")
            for word in words.split():
                if word in result:
                    raise ValueError(f"{path.name}: '{word}' screened twice")
                result[word] = value
    return result


def read_deferred(path: Path = DEFERRED_CSV) -> dict[str, str]:
    """{word: reason} from deferred.csv; a word appears once, with a known reason."""
    result: dict[str, str] = {}
    if not path.exists():
        return result
    for row in read_csv(path):
        word, reason = row["word"].strip(), row["reason"].strip()
        if reason not in DEFER_REASONS:
            raise ValueError(f"{path.name}: invalid reason '{reason}' for '{word}'")
        if word in result:
            raise ValueError(f"{path.name}: '{word}' deferred twice")
        result[word] = reason
    return result


def read_homographs(path: Path = HOMOGRAPHS_CSV) -> dict[str, list[str]]:
    """{word: [twin keys]} from homographs.csv: a known part of speech, each pair once."""
    result: dict[str, list[str]] = {}
    if not path.exists():
        return result
    for row in read_csv(path):
        word, pos = row["word"].strip(), row["pos"].strip()
        if pos not in POS:
            raise ValueError(f"{path.name}: invalid pos '{pos}' for '{word}'")
        key = twin_key(word, pos)
        if key in result.get(word, []):
            raise ValueError(f"{path.name}: '{key}' listed twice")
        result.setdefault(word, []).append(key)
    return result
