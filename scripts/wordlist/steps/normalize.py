"""Step 2: drop non-words, merge inflected forms into lemmas, rank lemmas by summed frequency."""
from __future__ import annotations

import re
from collections.abc import Callable, Iterable

from .common import LEMMAS_CSV, RAW_CSV, read_csv, write_csv

WORD_RE = re.compile(r"^[a-z]{2,}$")
# Pieces left by tokenizing contractions ("didn't" -> "didn", "t").
FRAGMENTS = frozenset({
    "ll", "re", "ve", "didn", "doesn", "isn", "wasn", "couldn", "wouldn", "shouldn",
    "aren", "weren", "hasn", "haven", "hadn", "ain", "mustn", "needn",
})
# A form is merged into a lemma only if the lemma is not much rarer than the form:
# protects "data" -> "datum", "media" -> "medium".
MIN_LEMMA_RATIO = 0.05

LemmaFn = Callable[[str], dict[str, tuple[str, ...]]]
FreqFn = Callable[[str], float]


def is_candidate_token(word: str) -> bool:
    return bool(WORD_RE.match(word)) and word not in FRAGMENTS


def choose_lemma(word: str, freq: float, lemma_fn: LemmaFn, freq_fn: FreqFn) -> str:
    candidates = {lemma for lemmas in lemma_fn(word).values() for lemma in lemmas}
    if not candidates or word in candidates:
        return word
    best = max(sorted(candidates), key=freq_fn)
    if freq_fn(best) < freq * MIN_LEMMA_RATIO:
        return word
    return best


def merge(entries: Iterable[tuple[str, float]], lemma_fn: LemmaFn, freq_fn: FreqFn) -> list[dict]:
    """entries: (word, freq). Returns lemmas sorted by summed frequency with 1-based freq_rank."""
    totals: dict[str, float] = {}
    forms: dict[str, list[str]] = {}
    for word, freq in entries:
        if not is_candidate_token(word):
            continue
        lemma = choose_lemma(word, freq, lemma_fn, freq_fn)
        if not is_candidate_token(lemma):
            continue
        totals[lemma] = totals.get(lemma, 0.0) + freq
        forms.setdefault(lemma, []).append(word)
    ordered = sorted(totals, key=lambda w: (-totals[w], w))
    return [
        {"freq_rank": i, "word": w, "freq": f"{totals[w]:.6e}", "forms": " ".join(forms[w])}
        for i, w in enumerate(ordered, start=1)
    ]


def run() -> int:
    from lemminflect import getAllLemmas
    from wordfreq import word_frequency

    raw = read_csv(RAW_CSV)
    rows = merge(
        ((r["word"], float(r["freq"])) for r in raw),
        lemma_fn=getAllLemmas,
        freq_fn=lambda w: word_frequency(w, "en"),
    )
    write_csv(LEMMAS_CSV, ["freq_rank", "word", "freq", "forms"], rows)
    return len(rows)
