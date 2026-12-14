"""Step 3: drop too-basic and screened-out words, keep the first TARGET_TOTAL lemmas by rank.

Screening (curated/screen/*.json) is done by hand/LLM in rank order. Each screened word maps to
a provisional level (A1..C1) or to an exclusion flag. If the kept list runs out of screened words
before reaching the target, the step stops and writes the next chunk to screen.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .common import (
    DATA, KEPT_CSV, LEMMAS_CSV, LEVELS, OUT, SCREEN_CHUNK, TARGET_TOTAL, PipelineStop,
    read_csv, read_screen, read_too_basic, write_csv,
)

TO_SCREEN_CSV = DATA / "interim" / "to_screen.csv"
EXCLUDED_CSV = OUT / "excluded.csv"


@dataclass
class Selection:
    kept: list[dict] = field(default_factory=list)       # freq_rank, word, level
    excluded: list[dict] = field(default_factory=list)   # freq_rank, word, reason
    unscreened: list[dict] = field(default_factory=list)  # next words that need screening


def select(
    lemmas: list[dict], too_basic: set[str], screen: dict[str, str],
    target: int = TARGET_TOTAL, chunk: int = SCREEN_CHUNK,
) -> Selection:
    ordered = sorted(lemmas, key=lambda r: int(r["freq_rank"]))
    last = max((i for i, r in enumerate(ordered) if r["word"] in screen), default=-1)
    gaps = [r["word"] for r in ordered[:last] if r["word"] not in screen and r["word"] not in too_basic]
    if gaps:
        raise ValueError(f"screening must follow rank order; unscreened earlier words: {' '.join(gaps)}")
    sel = Selection()
    for row in ordered:
        if len(sel.kept) >= target or len(sel.unscreened) >= chunk:
            break
        word, rank = row["word"], int(row["freq_rank"])
        if word in too_basic:
            sel.excluded.append({"freq_rank": rank, "word": word, "reason": "too_basic_list"})
        elif word not in screen:
            sel.unscreened.append({"freq_rank": rank, "word": word, "forms": row.get("forms", "")})
        elif screen[word] in LEVELS:
            sel.kept.append({"freq_rank": rank, "word": word, "level": screen[word]})
        else:
            sel.excluded.append({"freq_rank": rank, "word": word, "reason": screen[word]})
    return sel


def run() -> int:
    lemmas, screen = read_csv(LEMMAS_CSV), read_screen()
    unknown = sorted(set(screen) - {r["word"] for r in lemmas})
    if unknown:
        raise ValueError(f"screened words that are not candidates (typos?): {' '.join(unknown)}")
    sel = select(lemmas, read_too_basic(), screen)
    write_csv(EXCLUDED_CSV, ["freq_rank", "word", "reason"], sel.excluded, bom=True)
    if sel.unscreened:
        write_csv(TO_SCREEN_CSV, ["freq_rank", "word", "forms"], sel.unscreened)
        raise PipelineStop(
            f"screening needed: {len(sel.kept)}/{TARGET_TOTAL} kept; next "
            f"{len(sel.unscreened)} words in {TO_SCREEN_CSV}"
        )
    write_csv(KEPT_CSV, ["freq_rank", "word", "level"], sel.kept)
    return len(sel.kept)
