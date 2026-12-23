"""Checks every recorded word: the file, its length, silence and loudness, and what two recognisers
hear in it. What was heard is kept in data/heard.json for each file, so only new files are listened to.

  check_clips.py [processes]    -> data/doubts.json for fix_clips.py, and the list on the screen
"""
import collections
import hashlib
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed

import numpy as np
import soundfile

from listen import Ears, bare, is_far
from make_clips import HERE, path_of, words
from phonemes import to_kokoro
from sound import LOUDNESS, QUIET_DB, RATE, levels, loudness

HEARD, DOUBTS = HERE / "data/heard.json", HERE / "data/doubts.json"
BATCH = 24
EDGE_S = 0.12  # of silence, with the 0.05 s an MP3 adds
GAP_S = 0.22  # of silence inside: longer than before a final p, t, k
LOUD_OFF = 2.0  # LU
SURE = 0.5  # how much likelier than its neighbour a word must be, per sound, to be clear without Whisper
NEARER = 0.3  # how much likelier the neighbour must be to make a doubt, even if Whisper knows the word


def rivals(rows) -> dict[int, list[tuple[str, str]]]:
    """For each word the ones that differ from it in one sound: bed and bad, ship and sheep."""
    said = {word_id: bare(to_kokoro(ipa)) for word_id, _, ipa in rows}
    names = {word_id: (word, to_kokoro(ipa)) for word_id, word, ipa in rows}
    groups = collections.defaultdict(set)
    for word_id, sounds in said.items():
        for i in range(len(sounds)):
            groups[sounds[:i] + "_" + sounds[i + 1 :]].add(word_id)
    found = collections.defaultdict(set)
    for group in groups.values():
        for one in group:
            found[one] |= {other for other in group if said[other] != said[one]}
    return {one: [names[other] for other in sorted(others)] for one, others in found.items()}


def faults(audio: np.ndarray, ipa: str) -> list[str]:
    """What is wrong with the sound itself."""
    found = []
    seconds = len(audio) / RATE
    level = levels(audio)
    heard = np.flatnonzero(level > level.max() * 10 ** (QUIET_DB / 20))
    if level.max() < 0.01:
        return ["silent"]
    before, after = heard[0] / RATE, (len(audio) - heard[-1]) / RATE
    if max(before, after) > EDGE_S:
        found.append(f"silence at the edges {before:.2f} and {after:.2f} s")
    if len(heard) > 1 and (gap := np.diff(heard).max() / RATE) > GAP_S:
        found.append(f"silence of {gap:.2f} s inside")
    if abs(off := loudness(audio) - LOUDNESS) > LOUD_OFF:
        found.append(f"loudness {off:+.1f} LU")
    if np.abs(audio).max() >= 1:
        found.append("clipped")
    sounds = len(bare(to_kokoro(ipa)))
    said = seconds - before - after
    if not 0.16 + 0.045 * sounds < said < 0.55 + 0.13 * sounds:
        found.append(f"{said:.2f} s for {sounds} sounds")
    return found


ears = None


def start(threads: int) -> None:
    global ears
    ears = Ears(threads)


def judge(clips: list[np.ndarray], jobs) -> list[dict]:
    """jobs: (ipa, rivals) of each clip."""
    results = []
    for clip, (ipa, others) in zip(clips, jobs):
        sounds, costs = ears.sounds(clip, [to_kokoro(ipa), *(said for _, said in others)])
        closest = min(zip(costs[1:], (word for word, _ in others)), default=None)
        results.append({"text": None, "sounds": sounds, "cost": round(costs[0], 3),
                        "rival": closest and [closest[1], round(closest[0], 3)], "faults": faults(clip, ipa)})
    # Whisper is slow, and is asked only where the sounds alone do not settle it.
    asked = [i for i, (result, (ipa, _)) in enumerate(zip(results, jobs)) if not settled(ipa, result)]
    if asked:
        for i, text in zip(asked, ears.text([clips[i] for i in asked])):
            results[i]["text"] = text
    return results


def settled(ipa: str, result: dict) -> bool:
    rival = result["rival"]
    return not is_far(ipa, result["sounds"]) and result["cost"] < 1 and (not rival or result["cost"] + SURE < rival[1])


def listen(batch):
    clips = [soundfile.read(path_of(word_id))[0] for word_id, _, _ in batch]
    return [(word_id, result) for (word_id, _, _), result in zip(batch, judge(clips, [job[1:] for job in batch]))]


def doubts_of(word: str, ipa: str, result: dict, same: dict[str, set[str]]) -> list[str]:
    """Why a person, or another try, is needed. A single recogniser is not believed on its own, but
    for a word that it takes for its neighbour: Whisper guesses a common word from little."""
    found = list(result["faults"])
    if result["text"] is None:
        return found
    right = result["text"].replace(" ", "") in same[bare(to_kokoro(ipa))] | {word.lower()}
    if is_far(ipa, result["sounds"]) and not right:
        found.append(f"heard as «{result['text']}», {result['sounds']}")
    if result["rival"] and result["rival"][1] + NEARER < result["cost"]:
        found.append(f"closer to «{result['rival'][0]}»" + (", but Whisper knows it" if right else ""))
    elif result["rival"] and not right and result["text"] == result["rival"][0].lower():
        found.append(f"Whisper hears its neighbour «{result['text']}»")
    return found


def same_sound(rows) -> dict[str, set[str]]:
    same = collections.defaultdict(set)
    for _, word, ipa in rows:
        same[bare(to_kokoro(ipa))].add(word.lower())
    from misaki import en

    # Whisper may write another word of the same sounds: «oh» for «owe», «or» for «ore».
    lexicon = en.Lexicon(british=False)
    for words_of in (lexicon.silvers, lexicon.golds):
        for word, said in words_of.items():
            for one in said.values() if isinstance(said, dict) else [said]:
                if one and bare(one) in same:
                    same[bare(one)].add(word.lower())
    return same


def main() -> None:
    sys.stdout.reconfigure(encoding="utf8", line_buffering=True)
    processes = int(sys.argv[1]) if len(sys.argv) > 1 else 2
    rows = words()
    missing = [f"{word_id} {word}" for word_id, word, _ in rows if not path_of(word_id).exists()]
    there = [row for row in rows if path_of(row[0]).exists()]
    near = rivals(rows)
    marks = {row[0]: hashlib.md5(path_of(row[0]).read_bytes()).hexdigest() for row in there}
    heard = json.loads(HEARD.read_text("utf8")) if HEARD.exists() else {}
    new = [(word_id, ipa, near.get(word_id, [])) for word_id, _, ipa in there if heard.get(str(word_id), {}).get("file") != marks[word_id]]
    print(f"{len(rows)} words, {len(missing)} without a file, {len(new)} files to listen to")

    def keep() -> None:
        part = HEARD.with_suffix(".part")
        part.write_text(json.dumps(heard, ensure_ascii=False), "utf8")
        os.replace(part, HEARD)

    if new:
        started, saved = time.time(), time.time()
        batches = [new[i : i + BATCH] for i in range(0, len(new), BATCH)]
        with ProcessPoolExecutor(processes, initializer=start, initargs=(max(1, os.cpu_count() // processes),)) as pool:
            for done, job in enumerate(as_completed([pool.submit(listen, batch) for batch in batches]), 1):
                heard.update((str(word_id), {"file": marks[word_id], **result}) for word_id, result in job.result())
                if time.time() - saved > 30:
                    keep()
                    saved = time.time()
                    print(f"{done * BATCH} in {saved - started:.0f} s")
        keep()

    same, doubts = same_sound(rows), {}
    for word_id, word, ipa in there:
        if why := doubts_of(word, ipa, heard[str(word_id)], same):
            doubts[word_id] = {"word": word, "ipa": ipa, "why": why}
    DOUBTS.write_text(json.dumps(doubts, ensure_ascii=False, indent=1), "utf8")
    for word_id, doubt in doubts.items():
        print(f"{word_id}\t{doubt['word']}\t{doubt['ipa']}\t{'; '.join(doubt['why'])}")
    results = [(word, ipa, heard[str(word_id)]) for word_id, word, ipa in there]
    clear = sum(result["text"] is None for _, _, result in results)
    by_word = sum((result["text"] or "").replace(" ", "") in same[bare(to_kokoro(ipa))] for _, ipa, result in results)
    paired = [result for _, _, result in results if result["rival"]]
    won = sum(result["cost"] < result["rival"][1] for result in paired)
    print(f"files {len(there)}, missing {missing or 0}; clear by their sounds {clear}, the rest known to Whisper {by_word}")
    print(f"words with a neighbour one sound away {len(paired)}, closest to themselves {won}; doubts {len(doubts)}")


if __name__ == "__main__":
    main()
