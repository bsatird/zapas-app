"""Candidates for homograph twins (decision 104): words of the 5000 with CMUdict variants that
differ in stress, in the stressed vowel, in a consonant or in a secondary stress.
Writes data/interim/homograph_candidates.csv.

Usage (from the repo root; needs data/interim/kept.csv and data/raw/cmudict/cmudict.dict):
    scripts/wordlist/.venv/Scripts/python scripts/wordlist/find_homographs.py

A candidate is not a decision: many are accent variants (data, either). Which of them depend on
the part of speech, and which twin is worth its own card, is decided by hand in
curated/homographs.csv (docs/14-stage-10b.md).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from steps import cmudict  # noqa: E402
from steps.common import DATA, KEPT_CSV, read_csv, write_csv  # noqa: E402

CANDIDATES_CSV = DATA / "interim" / "homograph_candidates.csv"


def stressed_vowel(phones: list[str]) -> str:
    return next((p.rstrip("012") for p in phones if p.endswith("1")), "")


def differences(variants: list[list[str]]) -> list[str]:
    """How the variants of one word differ: stress, vowel (the stressed one), consonants."""
    skeletons = {cmudict.skeleton_of_phones(v) for v in variants}
    kinds = []
    if len({s[1] for s in skeletons}) > 1:
        kinds.append("stress")
    if len({stressed_vowel(v) for v in variants}) > 1:
        kinds.append("vowel")
    if len({s[0] for s in skeletons}) > 1:
        kinds.append("consonants")
    # -ate: a verb has a secondary stress on /eɪt/, an adjective or noun a reduced /ət/.
    if len({tuple(i for i, p in enumerate(v) if p.endswith("2")) for v in variants}) > 1:
        kinds.append("secondary")
    return kinds


def candidates(kept: list[dict], pron: dict[str, list[list[str]]]) -> list[dict]:
    rows = []
    for r in kept:
        variants = pron.get(r["word"], [])
        kinds = differences(variants) if len(variants) > 1 else []
        if kinds:
            rows.append({**r, "differs": " ".join(kinds),
                         "variants": " ".join(cmudict.to_ipa(v) for v in variants)})
    return rows


def main() -> int:
    pron = cmudict.load()
    if not pron:
        print(f"no CMUdict at {cmudict.CMUDICT} (see docs/14-stage-10b.md)")
        return 1
    rows = candidates(read_csv(KEPT_CSV), pron)
    write_csv(CANDIDATES_CSV, ["freq_rank", "word", "level", "differs", "variants"], rows)
    print(f"{CANDIDATES_CSV}: {len(rows)} candidates")
    return 0


if __name__ == "__main__":
    sys.exit(main())
