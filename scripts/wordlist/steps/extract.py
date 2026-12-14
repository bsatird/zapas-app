"""Step 1: dump the top English words from wordfreq with their frequencies."""
from __future__ import annotations

from wordfreq import top_n_list, word_frequency

from .common import RAW_CSV, write_csv

TOP_N = 20000


def run() -> int:
    words = top_n_list("en", TOP_N)
    rows = [
        {"raw_rank": i, "word": w, "freq": f"{word_frequency(w, 'en'):.6e}"}
        for i, w in enumerate(words, start=1)
    ]
    write_csv(RAW_CSV, ["raw_rank", "word", "freq"], rows)
    return len(rows)
