"""CMUdict (American pronunciations) as a checker only, stage 10b: it is never copied into the data.

Used for two things: finding homographs whose pronunciation depends on the part of speech
(find_homographs.py) and checking the GA IPA of generated entries (a warning, not an error).
The dictionary is downloaded into data/raw/cmudict/ (not committed, see docs/14-stage-10b.md):
    https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict  (BSD-style licence)

A pronunciation is compared by its skeleton: the consonants in order and the syllable that has
the primary stress. Vowel qualities and length marks are left out: dictionaries write them
differently, while a wrong stress or a missing consonant is what a learner would repeat.
"""
from __future__ import annotations

import re
from pathlib import Path

from .common import DATA

CMUDICT = DATA / "raw" / "cmudict" / "cmudict.dict"

CONSONANTS = {
    "B": "b", "CH": "tʃ", "D": "d", "DH": "ð", "F": "f", "G": "ɡ", "HH": "h", "JH": "dʒ", "K": "k",
    "L": "l", "M": "m", "N": "n", "NG": "ŋ", "P": "p", "R": "r", "S": "s", "SH": "ʃ", "T": "t",
    "TH": "θ", "V": "v", "W": "w", "Y": "j", "Z": "z", "ZH": "ʒ",
}
# GA vowels in the convention of PROMPT v4 (stressed / unstressed where they differ).
VOWELS = {
    "AA": "ɑː", "AE": "æ", "AH": ("ʌ", "ə"), "AO": "ɔː", "AW": "aʊ", "AY": "aɪ", "EH": "e",
    "ER": ("ɝː", "ɚ"), "EY": "eɪ", "IH": "ɪ", "IY": ("iː", "i"), "OW": "oʊ", "OY": "ɔɪ", "UH": "ʊ",
    "UW": "uː",
}
STRESS_MARK = {"1": "ˈ", "2": "ˌ", "0": ""}

Skeleton = tuple[tuple[str, ...], int]  # consonants, index of the primary-stressed syllable (-1: none)

VARIANT_RE = re.compile(r"\(\d+\)$")


def load(path: Path = CMUDICT) -> dict[str, list[list[str]]]:
    """{word: [phones]}; empty if the file has not been downloaded."""
    result: dict[str, list[list[str]]] = {}
    if not path.exists():
        return result
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        head, *phones = line.split()
        result.setdefault(VARIANT_RE.sub("", head), []).append(phones)
    return result


# Consonant clusters that may start an English syllable: the stress mark goes before them.
ONSETS = {"pl", "bl", "kl", "ɡl", "fl", "sl", "pr", "br", "tr", "dr", "kr", "ɡr", "fr", "θr", "ʃr",
          "tw", "dw", "kw", "sw", "sp", "st", "sk", "sm", "sn", "spr", "str", "skr", "spl", "skw",
          "pj", "bj", "kj", "fj", "mj", "vj", "hj", "nj", "lj"}


def to_ipa(phones: list[str]) -> str:
    """ARPAbet -> IPA in the convention of PROMPT v4, the stress mark before the syllable."""
    out: list[str] = []  # one item per phone
    marks: list[tuple[int, str]] = []  # (index of the stressed vowel, mark)
    for p in phones:
        base, digit = p.rstrip("012"), p[len(p.rstrip("012")):]
        if base in CONSONANTS:
            out.append(CONSONANTS[base])
            continue
        vowel = VOWELS[base]
        if isinstance(vowel, tuple):
            vowel = vowel[0] if digit in ("1", "2") else vowel[1]
        if STRESS_MARK.get(digit):
            marks.append((len(out), STRESS_MARK[digit]))
        out.append(vowel)
    for at, mark in reversed(marks):
        start = at
        while start > 0 and out[start - 1] in CONSONANTS.values():
            start -= 1
        onset = start if start == 0 else at
        for i in range(start, at):  # the longest legal cluster before the vowel
            if "".join(out[i:at]) in ONSETS or i == at - 1:
                onset = i
                break
        out.insert(onset, mark)
    return "/" + "".join(out) + "/"


def skeleton_of_phones(phones: list[str]) -> Skeleton:
    consonants, syllable, stress = [], 0, -1
    for p in phones:
        base, digit = p.rstrip("012"), p[len(p.rstrip("012")):]
        if base in CONSONANTS:
            consonants.extend(CONSONANTS[base])  # tʃ and dʒ count as two, as in an IPA string
        elif base == "ER":  # r-coloured vowel: a nucleus plus r
            if digit == "1":
                stress = syllable
            syllable += 1
            consonants.append("r")
        else:
            if digit == "1":
                stress = syllable
            syllable += 1
    return tuple(consonants), stress


_IPA_CONSONANTS = set("bdfhjklmnprstvwzðθʃʒŋɡ")
_NUCLEI = ("aɪ", "aʊ", "ɔɪ", "eɪ", "oʊ", "əʊ", "ɪə", "eə", "ʊə")
_VOWEL_CHARS = set("aeiouæɑɒɔəɜɪʊʌɚɝ")


def skeleton_of_ipa(ipa: str) -> Skeleton:
    """The same skeleton from an IPA string such as /rɪˈkɔːrd/ or /ˈbʌtn/."""
    text = ipa.strip("/").replace("ː", "").replace("ɚ", "ər").replace("ɝ", "ɜr")
    consonants, syllable, stress, pending, i = [], 0, -1, False, 0
    while i < len(text):
        ch = text[i]
        if ch == "ˈ":
            pending = True
        elif ch == "ˌ":
            pass
        elif ch in _IPA_CONSONANTS:
            consonants.append(ch)
        elif ch in _VOWEL_CHARS:
            if text[i:i + 2] in _NUCLEI:
                i += 1
            if pending:
                stress, pending = syllable, False
            syllable += 1
        i += 1
    if pending and syllable:  # a stress mark with no vowel after it
        stress = syllable - 1
    return tuple(consonants), stress


def ipa_matches(ipa: str, word: str, pron: dict[str, list[list[str]]]) -> bool | None:
    """True/False if CMUdict knows every part of the word (a phrase is checked word by word);
    None if it does not know it. A monosyllable's stress mark is optional."""
    parts = word.lower().split()
    if not parts or any(p not in pron for p in parts):
        return None
    candidates: list[Skeleton] = [((), -1)]
    for part in parts:
        candidates = [(c + s[0], s[1] if st == -1 else st) for c, st in candidates
                      for s in (skeleton_of_phones(ph) for ph in pron[part])]
    got = skeleton_of_ipa(ipa)
    for cons, stress in candidates:
        if cons != got[0]:
            continue
        if stress == got[1] or got[1] == -1 and stress in (0, -1) or len(parts) > 1:
            return True
    return False
