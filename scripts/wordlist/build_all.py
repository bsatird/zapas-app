"""Rebuild the word database from scratch: extract -> normalize -> filter -> sample -> validate -> build
-> export (out/words_full.csv, every word with all fields and validator flags).

Usage (from the repo root):
    scripts/wordlist/.venv/Scripts/python scripts/wordlist/build_all.py

Exit codes: 0 built; 2 curated input needed (screening or generation, see message); 1 error.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from steps import build, extract, filter as filter_step, normalize, sample, validate  # noqa: E402
from steps.common import PipelineStop  # noqa: E402

import export_full  # noqa: E402

STEPS = [
    ("extract", extract.run),
    ("normalize", normalize.run),
    ("filter", filter_step.run),
    ("sample", sample.run),
    ("validate", validate.run),
    ("build", build.run),
    ("export", export_full.run),
]


def main() -> int:
    for name, step in STEPS:
        try:
            count = step()
        except PipelineStop as stop:
            print(f"[{name}] STOP: {stop}")
            return 2
        except ValueError as err:
            print(f"[{name}] ERROR: {err}")
            return 1
        print(f"[{name}] ok: {count}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
