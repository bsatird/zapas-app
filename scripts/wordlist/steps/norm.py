"""American English as the norm of the data (decision 106): spelling, examples and GA IPA.

A batch says which norm it follows in `meta.norm`: "US" (prompt v4 and every batch fixed in
stage 10b) or "mixed" (batches 01-20 before the fix: headwords American, IPA British, examples
mixed). US batches are checked strictly; mixed ones only get warnings, so they stay visible.
"""
from __future__ import annotations

import csv
import re
from functools import cache
from pathlib import Path

from .common import CURATED

SPELLING_VARIANTS_CSV = CURATED / "spelling_variants.csv"
NORMS = ("US", "mixed")

# GA in the convention of PROMPT v4: rhotic (ɚ ɝ r), oʊ, no ɒ. ASCII g is normalized to ɡ.
IPA_GA_CHARS = "bdfhjklmnprstvwzðθʃʒŋɡ" + "aeiouæɑɔəɜɪʊʌɚɝ" + "ˈˌː"
IPA_GA_RE = re.compile(rf"^/[{IPA_GA_CHARS}]+/$")
RP_MARKERS = ("ɒ", "əʊ", "ɪə", "eə", "ʊə")
# A GA diphthong before schwa (fire /ˈfaɪə/... proprietary /prəˈpraɪəˌteri/, power /ˈpaʊə/) is not
# an RP centring diphthong: the marker counts only when it does not end such a diphthong.
RP_MARKER_RE = {m: re.compile(("(?<![aeɔo])" if m[0] in "ɪʊ" else "") + re.escape(m)) for m in RP_MARKERS}
WORD_RE = re.compile(r"[a-z]+")


def batch_norm(meta: dict) -> str:
    norm = meta.get("norm") or ("US" if meta.get("prompt_version", 0) >= 4 else "mixed")
    if norm not in NORMS:
        raise ValueError(f"meta.norm must be one of {NORMS}, not '{norm}'")
    return norm


def endings(base: str) -> set[str]:
    """A base form with the usual endings; too many forms do no harm, they only have to match."""
    stem = base[:-1] if base.endswith("e") else base
    return {base, base + "s", base + "es", base + "d", base + "ed", stem + "ing", base + "ing",
            base + "r", base + "er", base + "ers", base + "ly"}


@cache
def variants(path: Path = SPELLING_VARIANTS_CSV) -> tuple[dict[str, str], dict[str, str]]:
    """({British spelling form: American base}, {British word or phrase: American})."""
    spelling: dict[str, str] = {}
    lexis: dict[str, str] = {}
    if not path.exists():
        return spelling, lexis
    lines = [line for line in path.read_text(encoding="utf-8").splitlines() if not line.startswith("#")]
    for row in csv.DictReader(lines):
        if row["kind"] == "spelling":
            for form in endings(row["uk"]):
                spelling.setdefault(form, row["us"])
        elif row["kind"] == "lexis":
            lexis[row["uk"]] = row["us"]
        else:
            raise ValueError(f"{path.name}: invalid kind '{row['kind']}'")
    return spelling, lexis


def british_spellings(text: str) -> list[str]:
    spelling, _ = variants()
    return [w for w in WORD_RE.findall(text.lower()) if w in spelling]


def british_lexis(text: str) -> list[str]:
    _, lexis = variants()
    padded = " " + " ".join(WORD_RE.findall(text.lower())) + " "
    return [w for w in lexis if f" {w} " in padded or f" {w}s " in padded]


# Vowel length (PROMPT v4): ɑ ɔ ɝ are always long (ɑː ɔː ɝː; ɔ only in ɔɪ without ː);
# i and u are long in a stressed syllable (ˈsiːnɪk, jiːst); short i/u only unstressed (ˈhæpi).
SHORT_ALWAYS_LONG_RE = re.compile(r"ɑ(?!ː)|ɔ(?![ːɪ])|ɝ(?!ː)")
STRESSED_SHORT_IU_RE = re.compile(r"[ˈˌ][^aeiouæɑɔəɜɪʊʌɚɝˈˌ]*[iu](?!ː)")
VOWEL_RE = re.compile(r"[aeiouæɑɔəɜɪʊʌɚɝ]")


def length_errors(ipa: str) -> list[str]:
    body = ipa.strip("/")
    if "ˈ" not in body:  # one syllable: it is the stressed one
        body = "ˈ" + body
    wrong = SHORT_ALWAYS_LONG_RE.findall(body) + [m[-1] for m in STRESSED_SHORT_IU_RE.findall(body)]
    return [f"ipa: vowel length, {' '.join(sorted(set(wrong)))} without ː in '{ipa}'"] if wrong else []


def stress_errors(ipa: str) -> list[str]:
    """Exactly one ˈ in every word of the entry, one-syllable words too (PROMPT v4, 2026-12-16)."""
    errs = []
    for word in ipa.strip("/").split():
        n = word.count("ˈ")
        if n != 1:
            errs.append(f"ipa: {'no ˈ' if n == 0 else 'more than one ˈ'} in '{word}' of '{ipa}'")
    return errs


def ga_ipa_errors(ipa: str) -> list[str]:
    errs = length_errors(ipa) + stress_errors(ipa)
    if not IPA_GA_RE.match(ipa):
        errs.append(f"ipa: invalid GA '{ipa}'")
    found = [m for m in RP_MARKERS if RP_MARKER_RE[m].search(ipa)]
    if found:
        errs.append(f"ipa: British sounds {' '.join(found)} in '{ipa}'")
    return errs
