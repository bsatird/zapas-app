"""Records the doubtful words of check_clips.py again, in other phrases and at other speeds, and keeps
the take the recognisers understand best. What was chosen goes to retakes.json, so that make_clips.py
records the same from nothing. Then run check_clips.py again.

  fix_clips.py [processes]
"""
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed

import numpy as np
import soundfile

import check_clips
import make_clips
from make_clips import HERE, RETAKES, SPEED, path_of, retakes, store, words

TAKES = [("now", SPEED), ("is", 0.8), ("now", 0.8), ("is", 1.0), ("now", 1.0), ("is", 0.7), ("now", 0.7)]


def start(threads: int) -> None:
    check_clips.start(threads)
    make_clips.start(threads)


def value(doubts: list[str], result: dict) -> tuple[int, float]:
    """Fewer doubts first; then how clear it is, and how far from its neighbour."""
    apart = min(result["rival"][1] - result["cost"], 1.5) if result["rival"] else 1.5
    return -len(doubts), apart - result["cost"]


def again(job):
    word_id, word, ipa, near, same = job
    takes, clips = [None], [soundfile.read(path_of(word_id))[0]]
    for phrase, speed in TAKES:
        try:
            clips.append(np.asarray(make_clips.take(ipa, phrase, speed)))
            takes.append([phrase, speed])
        except ValueError:
            pass  # no silence to cut at
    results = check_clips.judge(clips, [(ipa, near)] * len(clips))
    values = [value(check_clips.doubts_of(word, ipa, result, same), result) for result in results]
    best = max(range(len(values)), key=lambda i: values[i])
    if best and values[best][0] > values[0][0]:
        store(word_id, clips[best])
        return word_id, takes[best]
    return word_id, None


def main() -> None:
    sys.stdout.reconfigure(encoding="utf8", line_buffering=True)
    processes = int(sys.argv[1]) if len(sys.argv) > 1 else 2
    rows = {word_id: (word, ipa) for word_id, word, ipa in words()}
    near, same = check_clips.rivals(words()), dict(check_clips.same_sound(words()))
    doubts = json.loads(check_clips.DOUBTS.read_text("utf8"))
    chosen, started = retakes(), time.time()
    jobs = [(int(i), *rows[int(i)], near.get(int(i), []), same) for i in doubts]
    with ProcessPoolExecutor(processes, initializer=start, initargs=(max(1, os.cpu_count() // processes),)) as pool:
        for done, job in enumerate(as_completed([pool.submit(again, job) for job in jobs]), 1):
            word_id, take = job.result()
            if take:
                chosen[str(word_id)] = take
                text = ",\n".join(f'"{i}": {json.dumps(chosen[i])}' for i in sorted(chosen, key=int))
                RETAKES.write_text(f"{{\n{text}\n}}\n", "utf8", newline="\n")
            if done % 25 == 0:
                print(f"{done} of {len(jobs)} in {time.time() - started:.0f} s, better {len(chosen)}")
    print(f"{len(jobs)} words recorded again; other takes in use: {len(chosen)}")


if __name__ == "__main__":
    main()
