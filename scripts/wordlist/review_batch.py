"""Sample of generated batches for the human review: out/review.csv (UTF-8 with BOM, for Excel).

Usage (from the repo root):
    scripts/wordlist/.venv/Scripts/python scripts/wordlist/review_batch.py 07 08

Rows: REVIEW_SHARE of the words of the given batches, picked at random with the first batch
number as the seed (the same batches give the same rows), plus every word with a validator
warning. Overrides are applied, so a fixed word shows its fixed value.
"""
from __future__ import annotations

import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from steps import cmudict  # noqa: E402
from steps.common import OUT, SAMPLE_CSV, entry_key, read_csv, write_csv  # noqa: E402
from steps.validate import lemminflect_forms, load_all, warnings  # noqa: E402

REVIEW_SHARE = 0.2
FIELDS = ["batch", "key", "word", "level", "provisional", "pos", "ipa", "translation", "translation_alt", "register", "alt_register",
          "example_en", "example_uk", "confidence", "why", "ok", "fix"]


def pick(entries: list[dict], flagged: dict[str, list[str]], seed: int) -> list[dict]:
    k = round(len(entries) * REVIEW_SHARE)
    chosen = {entry_key(e) for e in random.Random(seed).sample(entries, k)}
    rows = []
    for e in entries:
        why = flagged.get(entry_key(e), [])
        if entry_key(e) in chosen:
            why = ["random", *why]
        if why:
            rows.append({**e, "why": "; ".join(why)})
    return rows


def main(numbers: list[str]) -> int:
    names = {f"batch_{int(n):02d}" for n in numbers}
    everything = load_all()
    entries = [e for e in everything if e["batch"] in names]
    if not entries:
        print(f"no entries in {', '.join(sorted(names))}")
        return 1
    provisional = {r["word"]: r["level"] for r in read_csv(SAMPLE_CSV)}
    # Duplicates are looked for across all batches, the rest only within the reviewed ones.
    flagged = warnings(everything, provisional, cmudict.load(), lemminflect_forms)
    rows = pick(entries, flagged, seed=min(int(n) for n in numbers))
    out = [{k: ({**r, "provisional": provisional.get(entry_key(r), "")}).get(k, "") for k in FIELDS}
           for r in rows]
    write_csv(OUT / "review.csv", FIELDS, out, bom=True)
    random_rows = sum(1 for r in rows if r["why"].startswith("random"))
    print(f"{OUT / 'review.csv'}: {len(out)} rows ({random_rows} random, "
          f"{len(out) - random_rows} only for warnings) of {len(entries)} words")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
