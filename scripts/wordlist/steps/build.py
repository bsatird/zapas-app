"""Step 6: words.db (schema from docs/04-word-db.md), review CSV, wordlist.csv, report."""
from __future__ import annotations

import hashlib
import json
import sqlite3
from collections import Counter
from pathlib import Path

from . import ids as ids_mod
from .common import (
    ASSETS_DB, BATCH_DIR, LEVELS, OUT, PILOT_SNAPSHOT_CSV, POS, SAMPLE_CSV, read_csv, write_csv,
)
from .validate import load_all

CONTENT_VERSION = "0.3.0-stage11a"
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

REVIEW_FIELDS = ["id", "word", "level", "pos", "ipa", "translation", "translation_alt", "register",
                 "example_en", "example_uk"]


def built_at() -> str:
    # Latest batch date, not wall-clock time: rebuilding the same inputs gives the same file.
    dates = [json.loads(p.read_text(encoding="utf-8"))["meta"]["date"]
             for p in BATCH_DIR.glob("batch_*.json")]
    return max(dates)


def content_version(rows: list[dict]) -> str:
    # The app replaces its copy of words.db only when this string changes, so it follows the data.
    payload = json.dumps([SCHEMA, ATTRIBUTION, rows], ensure_ascii=False, sort_keys=True)
    return f"{CONTENT_VERSION}+{hashlib.sha256(payload.encode('utf-8')).hexdigest()[:8]}"


def check_stable_ids(previous: dict[int, str], current: dict[int, str]) -> None:
    """User progress points at ids. Fail if a word moved or a live word lost its id to another."""
    previous = {i: w.casefold() for i, w in previous.items()}
    current = {i: w.casefold() for i, w in current.items()}
    new_ids = {word: i for i, word in current.items()}
    bad = []
    for old_id, word in previous.items():
        moved = new_ids.get(word, old_id) != old_id
        taken = current.get(old_id, word) != word and word in new_ids
        if moved or taken:
            bad.append(f"{word} (id {old_id})")
    if bad:
        raise ValueError("word ids changed, restore curated/ids.csv: " + ", ".join(bad[:10]))


def check_frozen(frozen: dict[int, str], current: dict[int, str]) -> None:
    """Every frozen id -> word pair (the pilot) must be in the build as it is."""
    bad = [f"{word} (id {i})" for i, word in frozen.items() if current.get(i, "").casefold() != word.casefold()]
    if bad:
        raise ValueError(f"frozen ids changed ({PILOT_SNAPSHOT_CSV.name}): " + ", ".join(bad[:10]))


def read_frozen(path: Path = PILOT_SNAPSHOT_CSV) -> dict[int, str]:
    return {int(r["id"]): r["word"] for r in read_csv(path)} if path.exists() else {}


def read_ids(path: Path) -> dict[int, str]:
    if not path.exists():
        return {}
    con = sqlite3.connect(path)
    result = dict(con.execute("SELECT id, word FROM words"))
    con.close()
    return result


def write_assets(rows: list[dict], meta: dict[str, str], directory: Path = ASSETS_DB) -> None:
    """The database bundled with the app, plus the manifest the app compares its copy against."""
    check_stable_ids(read_ids(directory / "words.db"), {r["id"]: r["word"] for r in rows})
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
            "example_en, example_uk, freq_rank) VALUES (:id, :word, :ipa, :pos, :level, "
            ":translation, :translation_alt, :register, :example_en, :example_uk, :freq_rank)",
            [{**r, "translation_alt": r["translation_alt"] or None, "register": r["register"]}
             for r in rows],
        )
        con.executemany("INSERT INTO meta VALUES (?, ?)", sorted(meta.items()))
    con.execute("VACUUM")
    con.close()


def report(rows: list[dict], sample: list[dict]) -> str:
    lvl = Counter(r["level"] for r in rows)
    pre = Counter(r["level"] for r in sample)
    pos = Counter(r["pos"] for r in rows)
    pre_by_word = {r["word"]: r["level"] for r in sample}
    changed = sum(1 for r in rows if r["level"] != pre_by_word[r["word"].casefold()])
    lines = [f"words: {len(rows)}", "", "level  final  provisional(sample)"]
    lines += [f"{l:<6} {lvl[l]:>5}  {pre[l]:>5}" for l in LEVELS]
    lines += [f"level changed vs provisional: {changed}", "", "part of speech"]
    lines += [f"{p:<13} {pos[p]:>4}" for p in POS if pos[p]]
    return "\n".join(lines) + "\n"


def run() -> int:
    sample = read_csv(SAMPLE_CSV)
    rank = {r["word"]: int(r["freq_rank"]) for r in sample}
    entries = sorted(load_all(), key=lambda e: rank[e["word"]])
    ids = ids_mod.assign(ids_mod.load(), [e["word"] for e in entries])
    rows = [{**e, "word": e.get("display", e["word"]), "id": ids[e["word"]],
             "freq_rank": rank[e["word"]]} for e in entries]
    check_frozen(read_frozen(), {r["id"]: r["word"] for r in rows})
    ids_mod.save(ids)

    OUT.mkdir(parents=True, exist_ok=True)
    meta = {"built_at": built_at(), "source_attribution": ATTRIBUTION}
    write_assets(rows, meta)
    write_db(OUT / "words.db", rows, {**meta, "content_version": content_version(rows)})
    write_csv(OUT / "review.csv", REVIEW_FIELDS, [{k: r[k] for k in REVIEW_FIELDS} for r in rows], bom=True)
    write_csv(OUT / "wordlist.csv", ["word", "freq_rank"], [{"word": r["word"], "freq_rank": r["freq_rank"]} for r in rows])
    (OUT / "wordlist.LICENSE.txt").write_text(
        "wordlist.csv (English words and frequency ranks) is derived from wordfreq data and is "
        "licensed under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).\n"
        + ATTRIBUTION + "\n", encoding="utf-8")
    (OUT / "report.txt").write_text(report(rows, sample), encoding="utf-8")
    return len(rows)
