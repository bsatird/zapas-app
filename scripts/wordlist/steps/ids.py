"""Stable word ids: curated/ids.csv is append-only. Existing ids never change (CLAUDE.md rule 5)."""
from __future__ import annotations

from pathlib import Path

from .common import IDS_CSV, read_csv, write_csv


def load(path: Path = IDS_CSV) -> dict[str, int]:
    if not path.exists():
        return {}
    ids = {r["word"]: int(r["id"]) for r in read_csv(path)}
    if len(set(ids.values())) != len(ids):
        raise ValueError(f"{path}: duplicate ids")
    return ids


def assign(existing: dict[str, int], words: list[str]) -> dict[str, int]:
    """Return existing ids plus new ones for unseen words, numbered after the current max."""
    result = dict(existing)
    next_id = max(result.values(), default=0) + 1
    for word in words:
        if word not in result:
            result[word] = next_id
            next_id += 1
    return result


def save(ids: dict[str, int], path: Path = IDS_CSV) -> None:
    rows = [{"id": i, "word": w} for w, i in sorted(ids.items(), key=lambda kv: kv[1])]
    write_csv(path, ["id", "word"], rows)
