import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from check_clips import doubts_of, faults, rivals, same_sound  # noqa: E402
from listen import is_far, tokens  # noqa: E402
from make_clips import words  # noqa: E402
from phonemes import to_kokoro  # noqa: E402
from sound import RATE, louder_to  # noqa: E402

ROWS = [(1, "bed", "/ˈbed/"), (2, "bad", "/ˈbæd/"), (3, "ship", "/ˈʃɪp/"), (4, "sheep", "/ˈʃiːp/"), (5, "eye", "/ˈaɪ/"),
        (6, "I", "/ˈaɪ/")]


def heard(text, sounds, cost=0.0, rival=None):
    return {"text": text, "sounds": sounds, "cost": cost, "rival": rival, "faults": []}


def test_every_word_but_homographs_is_recorded_once_under_its_id():
    rows = words()
    assert len({word_id for word_id, _, _ in rows}) == len(rows) > 5000
    assert not {"live", "record", "close"} & {word for _, word, _ in rows}


def test_neighbours_differ_in_one_sound():
    near = rivals(ROWS)
    assert [word for word, _ in near[1]] == ["bad"]
    assert [word for word, _ in near[4]] == ["ship"]
    assert near[5] == near[6] == []  # the same sounds are no neighbours


@pytest.mark.parametrize("ipa, expected", [
    ("/ˈlɪtəl/", ["l", "ɪ", "ɾ", "əl"]),
    ("/ˈhæpi/", ["h", "æ", "p", "i"]),
    ("/ˈʃiːp/", ["ʃ", "iː", "p"]),
    ("/ˈdʒɝːni/", ["dʒ", "ɜː", "n", "i"]),
])
def test_our_sounds_in_the_symbols_of_the_recogniser(ipa, expected):
    assert tokens(to_kokoro(ipa)) == expected


def test_one_recogniser_alone_does_not_make_a_doubt_but_a_neighbour_does():
    same = same_sound(ROWS)
    assert doubts_of("bed", "/ˈbed/", heard(None, "bɛd"), same) == []
    assert doubts_of("bed", "/ˈbed/", heard("bed", "ʃuːp"), same) == []
    assert doubts_of("eye", "/ˈaɪ/", heard("i", "ʃuːp"), same) == []  # another word of the same sounds
    assert len(doubts_of("bed", "/ˈbed/", heard("shoe", "ʃuːp"), same)) == 1
    assert len(doubts_of("bed", "/ˈbed/", heard("bad", "bɛd", 0.0, ["bad", 0.1]), same)) == 1
    assert "Whisper knows" in doubts_of("bed", "/ˈbed/", heard("bed", "bæd", 1.0, ["bad", 0.0]), same)[0]
    assert len(doubts_of("bed", "/ˈbed/", heard("bat", "bæd", 1.0, ["bad", 0.0]), same)) == 1


def test_far_means_another_word():
    assert not is_far("/ˈbetɚ/", "bɛɾɚ")
    assert is_far("/ˈʌp/", "æpi")


def tone(seconds):
    return louder_to(np.sin(2 * np.pi * 300 * np.arange(int(RATE * seconds)) / RATE))


def test_faults_of_the_sound_itself():
    quiet = np.zeros(RATE // 2)
    assert faults(tone(0.5), "/ˈbed/") == []
    assert faults(np.zeros(RATE), "/ˈbed/") == ["silent"]
    assert "edges" in faults(np.concatenate([quiet, tone(0.5)]), "/ˈbed/")[0]
    assert "inside" in faults(np.concatenate([tone(0.2), quiet, tone(0.2)]), "/ˈbed/")[0]
    assert "loudness" in faults(tone(0.5) * 0.2, "/ˈbed/")[0]
    assert "sounds" in faults(tone(2.0), "/ˈbed/")[0]
