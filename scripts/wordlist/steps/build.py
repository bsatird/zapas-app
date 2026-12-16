"""Step 6: words.db (schema from docs/04-word-db.md), review CSV, wordlist.csv, report."""
from __future__ import annotations

import hashlib
import json
import sqlite3
from collections import Counter
from pathlib import Path

from . import ids as ids_mod
from .common import (
    ASSETS_DB, BATCH_DIR, LEVELS, OUT, PILOT_SNAPSHOT_CSV, POS, SAMPLE_CSV, entry_key, key_pos, read_csv,
    write_csv,
)
from .validate import load_all

CONTENT_VERSION = "0.4.0-stage10b"
ATTRIBUTION = (
    "Word frequencies: wordfreq by Robyn Speer (CC BY-SA 4.0), including data from "
    "SUBTLEX (Brysbaert, New et al.; SUBTLEX is freely available data), OpenSubtitles, "
    "Google Books Ngrams, Leeds Internet Corpus, Wikipedia, ParaCrawl."
)

SCHEMA = """
CREATE TABLE words (
  id INTEGER PRIMARY KEY,
  word TEXT NOT NULL,
  ipa TEXT NOT NULL,
  pos TEXT NOT NULL,
  level TEXT NOT NULL,
  translation TEXT NOT NULL,
  translation_alt TEXT,
  register TEXT NOT NULL DEFAULT 'none'
    CHECK (register IN ('none', 'colloq', 'vulgar', 'rude', 'offensive')),
  alt_register TEXT NOT NULL DEFAULT 'none'
    CHECK (alt_register IN ('none', 'colloq', 'vulgar', 'rude', 'offensive')),
  example_en TEXT NOT NULL,
  example_uk TEXT NOT NULL,
  freq_rank INTEGER NOT NULL,
  image TEXT,
  audio TEXT
);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX idx_words_level ON words(level);
CREATE INDEX idx_words_pos ON words(pos);
CREATE INDEX idx_words_freq_rank ON words(freq_rank);
CREATE INDEX idx_words_word ON words(word);
"""

# Columns of `words` a build writes: the content version is a hash of these (and of the schema),
# so pipeline-only fields (batch, key, confidence) never change it.
DB_FIELDS = ("id", "word", "ipa", "pos", "level", "translation", "translation_alt", "register",
             "alt_register", "example_en", "example_uk", "freq_rank")

REVIEW_FIELDS = ["id", "word", "level", "pos", "ipa", "translation", "translation_alt", "register",
                 "alt_register", "example_en", "example_uk"]


def built_at() -> str:
    # Latest batch date, not wall-clock time: rebuilding the same inputs gives the same file.
    dates = [json.loads(p.read_text(encoding="utf-8"))["meta"]["date"]
             for p in BATCH_DIR.glob("batch_*.json")]
    return max(dates)


def content_version(rows: list[dict]) -> str:
    # The app replaces its copy of words.db only when this string changes, so it follows the data.
    data = [{k: r.get(k) for k in DB_FIELDS} for r in rows]
    payload = json.dumps([SCHEMA, ATTRIBUTION, data], ensure_ascii=False, sort_keys=True)
    return f"{CONTENT_VERSION}+{hashlib.sha256(payload.encode('utf-8')).hexdigest()[:8]}"


def check_stable_ids(previous: dict[int, str], current: dict[int, str]) -> None:
    """User progress points at ids. Fail if a word that is still there lost its id.

    One spelling may have several ids (a homograph and its twin, stage 10b). A removed word
    and a renamed one (same id, new spelling) are fine.
    """
    ids_of: dict[str, set[int]] = {}
    for i, word in current.items():
        ids_of.setdefault(word.casefold(), set()).add(i)
    bad = [f"{word} (id {old_id})" for old_id, word in previous.items()
           if word.casefold() in ids_of and old_id not in ids_of[word.casefold()]]
    if bad:
        raise ValueError("word ids changed, restore curated/ids.csv: " + ", ".join(bad[:10]))


def check_twin_pos(previous: dict[int, tuple[str, str]], current: dict[int, tuple[str, str]]) -> None:
    """A spelling with several entries tells them apart by part of speech: an id of such a
    spelling must keep its part of speech, or progress would move to the other meaning."""
    count: dict[str, int] = {}
    for word, _ in current.values():
        count[word.casefold()] = count.get(word.casefold(), 0) + 1
    bad = [f"{word} (id {i}: {pos} -> {current[i][1]})" for i, (word, pos) in previous.items()
           if i in current and count.get(word.casefold(), 0) > 1 and current[i][1] != pos]
    if bad:
        raise ValueError("a homograph id changed its part of speech: " + ", ".join(bad[:10]))


def check_frozen(frozen: dict[int, str], current: dict[int, str]) -> None:
    """Every frozen id -> word pair (the pilot) must be in the build as it is."""
    bad = [f"{word} (id {i})" for i, word in frozen.items() if current.get(i, "").casefold() != word.casefold()]
    if bad:
        raise ValueError(f"frozen ids changed ({PILOT_SNAPSHOT_CSV.name}): " + ", ".join(bad[:10]))


def read_frozen(path: Path = PILOT_SNAPSHOT_CSV) -> dict[int, str]:
    return {int(r["id"]): r["word"] for r in read_csv(path)} if path.exists() else {}


def read_ids(path: Path) -> dict[int, str]:
    return {i: word for i, (word, _) in read_entries(path).items()}


def read_entries(path: Path) -> dict[int, tuple[str, str]]:
    """{id: (word, pos)} of a built words.db."""
    if not path.exists():
        return {}
    con = sqlite3.connect(path)
    result = {i: (word, pos) for i, word, pos in con.execute("SELECT id, word, pos FROM words")}
    con.close()
    return result


def write_assets(rows: list[dict], meta: dict[str, str], directory: Path = ASSETS_DB) -> None:
    """The database bundled with the app, plus the manifest the app compares its copy against."""
    previous = read_entries(directory / "words.db")
    check_stable_ids({i: w for i, (w, _) in previous.items()}, {r["id"]: r["word"] for r in rows})
    check_twin_pos(previous, {r["id"]: (r["word"], r["pos"]) for r in rows})
    version = content_version(rows)
    directory.mkdir(parents=True, exist_ok=True)
    write_db(directory / "words.db", rows, {**meta, "content_version": version})
    manifest = {"content_version": version, "word_count": len(rows)}
    (directory / "words.manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")


def write_db(path: Path, rows: list[dict], meta: dict[str, str]) -> None:
    path.unlink(missing_ok=True)
    con = sqlite3.connect(path)
    with con:
        con.executescript(SCHEMA)
        con.executemany(
            "INSERT INTO words (id, word, ipa, pos, level, translation, translation_alt, register, "
            "alt_register, example_en, example_uk, freq_rank) VALUES (:id, :word, :ipa, :pos, :level, "
            ":translation, :translation_alt, :register, :alt_register, :example_en, :example_uk, :freq_rank)",
            [{**r, "translation_alt": r["translation_alt"] or None, "alt_register": r.get("alt_register", "none")}
             for r in rows],
        )
        con.executemany("INSERT INTO meta VALUES (?, ?)", sorted(meta.items()))
    con.execute("VACUUM")
    con.close()


def report(rows: list[dict], sample: list[dict]) -> str:
    lvl = Counter(r["level"] for r in rows)
    pre = Counter(r["level"] for r in sample)
    pos = Counter(r["pos"] for r in rows)
    pre_by_key = {r["word"]: r["level"] for r in sample}
    changed = sum(1 for r in rows if r["level"] != pre_by_key[r["key"]])
    twins = sum(1 for r in rows if key_pos(r["key"]))
    lines = [f"words: {len(rows)} (homograph twins: {twins})", "", "level  final  provisional(sample)"]
    lines += [f"{l:<6} {lvl[l]:>5}  {pre[l]:>5}" for l in LEVELS]
    lines += [f"level changed vs provisional: {changed}", "", "part of speech"]
    lines += [f"{p:<13} {pos[p]:>4}" for p in POS if pos[p]]
    return "\n".join(lines) + "\n"


def run() -> int:
    sample = read_csv(SAMPLE_CSV)
    order = {r["word"]: i for i, r in enumerate(sample)}  # by rank, a twin right after its word
    rank = {r["word"]: int(r["freq_rank"]) for r in sample}
    entries = sorted(load_all(), key=lambda e: order[entry_key(e)])
    ids = ids_mod.assign(ids_mod.load(), [entry_key(e) for e in entries])
    rows = [{**e, "key": entry_key(e), "word": e.get("display", e["word"]), "id": ids[entry_key(e)],
             "freq_rank": rank[entry_key(e)]} for e in entries]
    check_frozen(read_frozen(), {r["id"]: r["word"] for r in rows})
    ids_mod.save(ids)

    OUT.mkdir(parents=True, exist_ok=True)
    meta = {"built_at": built_at(), "source_attribution": ATTRIBUTION}
    write_assets(rows, meta)
    write_db(OUT / "words.db", rows, {**meta, "content_version": content_version(rows)})
    write_csv(OUT / "review.csv", REVIEW_FIELDS, [{k: r[k] for k in REVIEW_FIELDS} for r in rows], bom=True)
    words = {r["word"]: r["freq_rank"] for r in rows if not key_pos(r["key"])}  # a twin: one line
    write_csv(OUT / "wordlist.csv", ["word", "freq_rank"], [{"word": w, "freq_rank": f} for w, f in words.items()])
    (OUT / "wordlist.LICENSE.txt").write_text(
        "wordlist.csv (English words and frequency ranks) is derived from wordfreq data and is "
        "licensed under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).\n"
        + ATTRIBUTION + "\n", encoding="utf-8")
    (OUT / "report.txt").write_text(report(rows, sample), encoding="utf-8")
    return len(rows)
