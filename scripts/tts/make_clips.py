"""Records words with Kokoro-82M for the web version (docs/19-pwa-speech.md).

words.txt + words.db -> public/words/<version>/<voice>/<word id>.mp3 and src/speech/clips.json.
The pronunciation is our own IPA, the one on the word card. Every voice has a process of its own.
"""
import json
import shutil
import sqlite3
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from phonemes import SYMBOL_SET, to_kokoro
from sound import RATE, louder_to, save, trim

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VERSION = "1"  # in the address: files are cached for good, so new recordings need a new one
OUT = ROOT / "public/words" / VERSION
VOICES = {"heart": "af_heart", "bella": "af_bella", "michael": "am_michael", "fenrir": "am_fenrir"}
SPEED = 0.9  # a little slower than running speech: these are words to learn
KBPS = 48


def words() -> list[tuple[int, str, str]]:
    """(id, word, ipa) of words.txt. A homograph has no single pronunciation and stays silent."""
    db = sqlite3.connect(f"file:{(ROOT / 'assets/db/words.db').as_posix()}?mode=ro", uri=True)
    found = []
    for word in (HERE / "words.txt").read_text("utf8").split():
        rows = db.execute("SELECT id, word, ipa FROM words WHERE lower(word) = lower(?)", (word,)).fetchall()
        if len(rows) != 1:
            sys.exit(f"{word}: {len(rows)} entries in words.db, one is needed")
        if odd := set(to_kokoro(rows[0][2])) - SYMBOL_SET:
            sys.exit(f"{word}: {odd} is unknown to the model")
        found.append(rows[0])
    return found


def record(name: str) -> tuple[str, float, float, int, dict]:
    import torch

    from model import Voice

    torch.set_num_threads(3)
    voice = Voice(VOICES[name], SPEED)
    started, seconds, size = time.time(), 0.0, 0  # the time without loading the model
    for word_id, _, ipa in words():
        audio = louder_to(trim(voice.say(to_kokoro(ipa))))
        path = OUT / name / f"{word_id}.mp3"
        save(path, audio, KBPS)
        seconds += len(audio) / RATE
        size += path.stat().st_size
    return name, time.time() - started, seconds, size, dict(voice.tries)


def main() -> None:
    shutil.rmtree(OUT, ignore_errors=True)  # only what this script has written
    count = len(words())
    with ProcessPoolExecutor(len(VOICES)) as pool:
        for name, took, seconds, size, tries in pool.map(record, VOICES):
            print(f"{name}: {count} words, {took:.0f} s, {seconds / count:.2f} s and {size / count:.0f} bytes a word, tries {tries}")
    clips = {"version": VERSION, "voices": list(VOICES), "words": {word: i for i, word, _ in words()}}
    text = json.dumps(clips, ensure_ascii=False, indent=2) + "\n"
    (ROOT / "src/speech/clips.json").write_text(text, "utf8", newline="\n")


if __name__ == "__main__":
    main()
