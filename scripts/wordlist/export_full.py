"""Every word of the database with all fields and validator flags: out/words_full.csv.

UTF-8 with BOM (for Excel), sorted by id. Not committed (out/ is in .gitignore).
Runs as the last step of build_all.py; on its own (from the repo root):
    scripts/wordlist/.venv/Scripts/python scripts/wordlist/export_full.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from steps import cmudict, ids as ids_mod  # noqa: E402
from steps.common import OUT, SAMPLE_CSV, entry_key, read_csv, write_csv  # noqa: E402
from steps.validate import lemminflect_forms, load_all, not_in_example, warnings  # noqa: E402

FULL_CSV = OUT / "words_full.csv"
# A report, not a warning: entries whose main translation is not found in example_uk.
NOT_IN_EXAMPLE_CSV = OUT / "translation_not_in_example.csv"
NOT_IN_EXAMPLE_FIELDS = ["key", "translation", "example_uk", "batch"]
FIELDS = ["id", "key", "word", "level", "pos", "ipa", "translation", "translation_alt", "register", "alt_register",
          "example_en", "example_uk", "batch", "confidence", "flags"]
FLAG_SEP = "; "


def full_rows(entries: list[dict], ids: dict[str, int], provisional: dict[str, str]) -> list[dict]:
    """One row per entry, with its id and validator warnings, sorted by id."""
    missing = sorted(entry_key(e) for e in entries if entry_key(e) not in ids)
    if missing:
        raise ValueError(f"words without an id: {' '.join(missing)}")
    flagged = warnings(entries, provisional, cmudict.load(), lemminflect_forms)
    rows = [
        {**{k: e.get(k, "") for k in FIELDS}, "key": entry_key(e), "word": e.get("display", e["word"]),
         "id": ids[entry_key(e)],
         "flags": FLAG_SEP.join(flagged.get(entry_key(e), []))}
        for e in entries
    ]
    return sorted(rows, key=lambda r: r["id"])


def run() -> int:
    provisional = {r["word"]: r["level"] for r in read_csv(SAMPLE_CSV)}
    entries = load_all()
    rows = full_rows(entries, ids_mod.load(), provisional)
    write_csv(FULL_CSV, FIELDS, rows, bom=True)
    write_csv(NOT_IN_EXAMPLE_CSV, NOT_IN_EXAMPLE_FIELDS, not_in_example(entries), bom=True)
    return len(rows)


if __name__ == "__main__":
    print(f"{FULL_CSV}: {run()} rows")
