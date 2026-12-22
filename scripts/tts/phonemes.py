"""The IPA of words.db in the symbols Kokoro reads (misaki, EN_PHONES.md), and how far two
pronunciations are apart. Pure: no model, no files."""
import re

# Longest first: a diphthong before its parts.
SYMBOLS = {
    "eɪ": "A", "aɪ": "I", "aʊ": "W", "ɔɪ": "Y", "oʊ": "O",
    "dʒ": "ʤ", "tʃ": "ʧ", "ɝː": "ɜɹ", "ɝ": "ɜɹ", "ɚ": "əɹ",
    "ː": "", "r": "ɹ", "e": "ɛ", "/": "",
}
VOWELS = "AIWYOæɑɔəɛɜɪiuʊʌᵊᵻ"
SYMBOL_SET = set(VOWELS + "ˈˌTʤʧɹbdfhjklmnpstvwzɡŋʃʒðθ")


def to_kokoro(ipa: str) -> str:
    """«/ˈbetɚ/» → «bˈɛTəɹ». Kokoro puts a stress mark right before the vowel, not before the
    syllable, and writes the American flap as T."""
    text = ipa
    for source, target in SYMBOLS.items():
        text = text.replace(source, target)
    text = re.sub(f"([ˈˌ])([^{VOWELS}ˈˌ ]*)", r"\2\1", text)
    # The flap: t between a vowel (or r) and an unstressed vowel, but not in button.
    text = re.sub(f"(?<=[{VOWELS}ɹ])t(?=[əɪi])(?!ən)", "T", text)
    # The final syllable without a vowel of its own: little, vegetable, sudden.
    return re.sub("ə(?=l$)", "ᵊ", text)


def plain(phonemes: str) -> str:
    """What two dictionaries write differently about the same sound is written alike."""
    text = phonemes.replace("T", "t").replace("ɾ", "t").replace("ᵊ", "ə").replace("ᵻ", "ɪ").replace("ː", "")
    return text.replace("juə", "jə").replace("jəw", "ju")


def stress(phonemes: str) -> int:
    """Which vowel, from 0, has the main stress; -1 without one."""
    head, mark, _ = phonemes.partition("ˈ")
    return sum(ch in VOWELS for ch in head) if mark else -1


def distance(a: str, b: str) -> int:
    """Levenshtein distance."""
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        before, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            before, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, before + (x != y))
    return row[-1]


def differences(ours: str, theirs: str) -> int:
    """How many sounds differ; the stress is compared apart (`stress`)."""
    bare = [re.sub("[ˈˌ]", "", plain(p)) for p in (ours, theirs)]
    return distance(*bare)
