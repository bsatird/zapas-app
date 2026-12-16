"""Step 4: the words of the current stage.

Words that already have an id (curated/ids.csv) are fixed: they stay in the sample whatever the
screening says now, so a rescreen never drops a word that users may have progress on. Their level
is the final one (batch + overrides). The rest of the stage is the most frequent kept words not
yet taken: either regardless of level (STAGE_BY_LEVEL = False, stage 10a) or per level, so that
the stage has the level shares of the kept list.
Deferred words (curated/screen/deferred.csv) whose reason is in STAGE_DEFERS count for the shares
but are not taken. STAGE_DEFERS is empty since 10b (decision 108): function words and `self` are
taken like any other word, and deferred.csv is only a record.

Homographs (stage 10b): the sample is drawn over lemmas; then every picked word brings its twins
(curated/homographs.csv, key `word#pos`) with its own rank, right after it. Twins are on top of
the stage size. In sample.csv the `word` column holds the entry key.

Deterministic: quotas by the largest remainder method, no randomness.
The pilot (stage 2) used `stratified`; it is kept for the record and its tests.
"""
from __future__ import annotations

from .common import (
    KEPT_CSV, LEMMAS_CSV, LEVELS, PILOT_SIZE, SAMPLE_CSV, STAGE_BY_LEVEL, STAGE_DEFERS, STAGE_SIZE,
    entry_key, key_pos, read_csv, read_deferred, read_homographs, spelling, write_csv,
)


def quotas(counts: dict[str, float], n: int) -> dict[str, int]:
    total = sum(counts.values())
    if total < n:
        raise ValueError(f"cannot sample {n} from {total}")
    exact = {lvl: n * c / total for lvl, c in counts.items()}
    result = {lvl: int(x) for lvl, x in exact.items()}
    rest = n - sum(result.values())
    # Largest fractional part first; ties broken by level order for determinism.
    order = sorted(counts, key=lambda lvl: (-(exact[lvl] - result[lvl]), LEVELS.index(lvl)))
    for lvl in order[:rest]:
        result[lvl] += 1
    return result


def evenly_spaced(items: list, k: int) -> list:
    m = len(items)
    return [items[(2 * i + 1) * m // (2 * k)] for i in range(k)]


def stratified(kept: list[dict], n: int = PILOT_SIZE) -> list[dict]:
    by_level: dict[str, list[dict]] = {lvl: [] for lvl in LEVELS}
    for row in sorted(kept, key=lambda r: int(r["freq_rank"])):
        by_level[row["level"]].append(row)
    counts = {lvl: len(rows) for lvl, rows in by_level.items() if rows}
    picked: list[dict] = []
    for lvl, k in quotas(counts, n).items():
        picked.extend(evenly_spaced(by_level[lvl], k))
    return sorted(picked, key=lambda r: int(r["freq_rank"]))


def new_quotas(kept: list[dict], fixed: list[dict], n: int) -> dict[str, int]:
    """New words per level so that fixed + new = n with the level shares of `kept`.

    A level that already has more fixed words than its share gets no new words; the shortfall
    is spread over the other levels in proportion to what they lack.
    """
    if len(fixed) == n:
        return {lvl: 0 for lvl in LEVELS}
    total = len(kept)
    have = {lvl: sum(1 for r in fixed if r["level"] == lvl) for lvl in LEVELS}
    lack = {lvl: max(0.0, n * sum(1 for r in kept if r["level"] == lvl) / total - have[lvl])
            for lvl in LEVELS}
    return quotas(lack, n - len(fixed))


def stage_sample(
    kept: list[dict], fixed: list[dict], n: int = STAGE_SIZE, skip: frozenset[str] = frozenset(),
    by_level: bool = True,
) -> list[dict]:
    """fixed (rows with freq_rank, word, level) + the most frequent free kept words.

    by_level: per-level quotas (new_quotas); otherwise the n - len(fixed) most frequent.

    Words in `skip` are never added; a fixed word stays even if it is in `skip`.
    """
    taken = {r["word"] for r in fixed}
    if len(taken) != len(fixed):
        raise ValueError("fixed words repeat")
    if len(fixed) > n:
        raise ValueError(f"{len(fixed)} fixed words do not fit in a stage of {n}")
    free = sorted((r for r in kept if r["word"] not in taken and r["word"] not in skip), key=lambda r: int(r["freq_rank"]))
    picked = list(fixed)
    if not by_level:
        if len(free) < n - len(fixed):
            raise ValueError(f"need {n - len(fixed)} new words, only {len(free)} left")
        picked.extend(free[: n - len(fixed)])
        return sorted(picked, key=lambda r: int(r["freq_rank"]))
    for lvl, k in new_quotas(kept, fixed, n).items():
        of_level = [r for r in free if r["level"] == lvl]
        if len(of_level) < k:
            raise ValueError(f"{lvl}: need {k} new words, only {len(of_level)} left")
        picked.extend(of_level[:k])
    return sorted(picked, key=lambda r: int(r["freq_rank"]))


def with_twins(rows: list[dict], twins: dict[str, list[str]]) -> list[dict]:
    """Rows of main words, each followed by its twins (same rank and level, key `word#pos`).

    A twin already in `rows` (it has an id) stays where its main word is, once.
    """
    present = {r["word"] for r in rows}
    stray = sorted(r["word"] for r in rows if key_pos(r["word"]) and spelling(r["word"]) not in present)
    if stray:
        raise ValueError(f"twins without their main word: {' '.join(stray)}")
    result = []
    for row in sorted((r for r in rows if not key_pos(r["word"])), key=lambda r: int(r["freq_rank"])):
        result.append(row)
        result.extend({**row, "word": key} for key in twins.get(row["word"], []))
    extra = sorted(present - {r["word"] for r in result})
    if extra:
        raise ValueError(f"twins with an id but not in homographs.csv: {' '.join(extra)}")
    return result


def fixed_words() -> list[dict]:
    """Entries with an id (keys), with their lemma rank and final level."""
    from . import ids as ids_mod
    from .validate import load_all

    with_id = ids_mod.load()
    final = {entry_key(e): e["level"] for e in load_all()}
    rank = {r["word"]: r["freq_rank"] for r in read_csv(LEMMAS_CSV)}
    missing = sorted(k for k in with_id if k not in final or spelling(k) not in rank)
    if missing:
        raise ValueError(f"words with an id but no batch entry or rank: {' '.join(missing)}")
    return [{"freq_rank": rank[spelling(k)], "word": k, "level": final[k]} for k in with_id]


def skip_set(deferred: dict[str, str], reasons: tuple[str, ...] = STAGE_DEFERS) -> frozenset[str]:
    """Deferred words the stage does not take: those whose reason is in `reasons`."""
    return frozenset(w for w, reason in deferred.items() if reason in reasons)


def skipped_words() -> frozenset[str]:
    deferred = read_deferred()
    known = {r["word"] for r in read_csv(LEMMAS_CSV)}
    unknown = sorted(set(deferred) - known)
    if unknown:
        raise ValueError(f"deferred words that are not candidates (typos?): {' '.join(unknown)}")
    return skip_set(deferred)


def run() -> int:
    fixed = fixed_words()
    mains = [r for r in fixed if not key_pos(r["word"])]
    rows = stage_sample(read_csv(KEPT_CSV), mains, skip=skipped_words(), by_level=STAGE_BY_LEVEL)
    # A twin with an id keeps its own level; a new twin starts with its main word's level.
    level = {r["word"]: r["level"] for r in fixed}
    rows = [{**r, "level": level.get(r["word"], r["level"])}
            for r in with_twins(rows + [r for r in fixed if key_pos(r["word"])], read_homographs())]
    write_csv(SAMPLE_CSV, ["freq_rank", "word", "level"], rows)
    return len(rows)
