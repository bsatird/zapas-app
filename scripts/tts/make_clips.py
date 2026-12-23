"""Records every word with Kokoro-82M for the web version (docs/19-pwa-speech.md).

words.db -> public/words/<version>/<word id>.mp3 and src/speech/clips.json.
The pronunciation is our own IPA, the one on the word card. A file that is there is not made again, so a
run that was stopped goes on from where it was: `make_clips.py [processes]`.
"""
import collections
import json
import os
import sqlite3
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

from phonemes import SYMBOL_SET, to_kokoro
from sound import louder_to, save, trim

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VERSION = "2"  # in the address: files are cached for good, so new recordings need a new one
OUT = ROOT / "public/words" / VERSION
VOICE = "af_heart"
SPEED = 0.9  # a little slower than running speech: these are words to learn
KBPS = 48
BATCH = 20
RETAKES = HERE / "retakes.json"  # word id -> [phrase, speed]: words that came out better another way (fix_clips.py)


def words() -> list[tuple[int, str, str]]:
    """(id, word, ipa), the most frequent first. A homograph has no single pronunciation and is left out."""
    db = sqlite3.connect(f"file:{(ROOT / 'assets/db/words.db').as_posix()}?mode=ro", uri=True)
    rows = db.execute("SELECT id, word, ipa FROM words ORDER BY freq_rank, id").fetchall()
    spellings = collections.Counter(word.lower() for _, word, _ in rows)
    found = [row for row in rows if spellings[row[1].lower()] == 1]
    for _, word, ipa in found:
        if odd := set(to_kokoro(ipa)) - SYMBOL_SET:
            sys.exit(f"{word}: {odd} is unknown to the model")
    return found


def path_of(word_id: int) -> Path:
    return OUT / f"{word_id}.mp3"


def store(word_id: int, audio) -> None:
    """Under another name first: a run stopped in the middle leaves no half of a file."""
    part = OUT.parent / f"{word_id}.{os.getpid()}.part"
    save(part, audio, KBPS)
    os.replace(part, path_of(word_id))


voice = None  # of a process


def start(threads: int) -> None:
    global voice
    import torch

    from model import Voice

    torch.set_num_threads(threads)
    voice = Voice(VOICE)


def take(ipa: str, phrase: str = "is", speed: float = SPEED):
    return louder_to(trim(voice.say(to_kokoro(ipa), speed, phrase)))


def retakes() -> dict[str, list]:
    return json.loads(RETAKES.read_text("utf8")) if RETAKES.exists() else {}


def record(rows: list[tuple[int, str, str]]) -> list[str]:
    failed, other = [], retakes()
    for word_id, word, ipa in rows:
        try:
            store(word_id, take(ipa, *other.get(str(word_id), [])))
        except ValueError as error:
            failed.append(f"{word_id} {word}: {error}")
    return failed


def write_list(rows: list[tuple[int, str, str]]) -> None:
    size = sum(path.stat().st_size for path in OUT.glob("*.mp3"))
    clips = {"version": VERSION, "bytes": size, "words": {word: word_id for word_id, word, _ in sorted(rows)}}
    text = json.dumps(clips, ensure_ascii=False, indent=0).replace("\n}\n}", "\n}}") + "\n"
    (ROOT / "src/speech/clips.json").write_text(text, "utf8", newline="\n")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf8", line_buffering=True)
    processes = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    OUT.mkdir(parents=True, exist_ok=True)
    for part in OUT.parent.glob("*.part"):
        part.unlink()
    rows = words()
    left = [row for row in rows if not path_of(row[0]).exists()]
    print(f"{len(rows)} words, {len(left)} to record")
    failed, done, started = [], 0, time.time()
    batches = [left[i : i + BATCH] for i in range(0, len(left), BATCH)]
    if batches:
        with ProcessPoolExecutor(processes, initializer=start, initargs=(max(1, os.cpu_count() // processes),)) as pool:
            for job in as_completed([pool.submit(record, batch) for batch in batches]):
                failed += job.result()
                done += BATCH
                if done % 200 == 0:
                    print(f"{done} in {time.time() - started:.0f} s")
    size = sum(path_of(row[0]).stat().st_size for row in rows if path_of(row[0]).exists())
    print(f"{len(rows) - len(failed)} files, {size / 1e6:.1f} MB, {time.time() - started:.0f} s")
    print("NOT RECORDED:", *failed or ["none"], sep="\n")
    write_list(rows)


if __name__ == "__main__":
    main()
