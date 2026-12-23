import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from phonemes import SYMBOL_SET, differences, stress, to_kokoro  # noqa: E402
from sound import LOUDNESS, RATE, last_silence, loudness, louder_to, trim  # noqa: E402


@pytest.mark.parametrize("ipa, expected", [
    ("/ˈlaɪk/", "lˈIk"),
    ("/əˈbaʊt/", "əbˈWt"),
    ("/ˈdʒʌst/", "ʤˈʌst"),
    ("/ˈwɝːld/", "wˈɜɹld"),
    ("/ˈbetɚ/", "bˈɛTəɹ"),  # the American flap
    ("/ˈbʌtən/", "bˈʌtən"),  # no flap before n
    ("/ˈlɪtəl/", "lˈɪTᵊl"),
    ("/ɪkˈstrɔːrdəˌneri/", "ɪkstɹˈɔɹdənˌɛɹi"),
    ("/hoʊˈtel/", "hOtˈɛl"),  # a stressed vowel after t: no flap
])
def test_ipa_becomes_the_symbols_of_the_model(ipa, expected):
    assert to_kokoro(ipa) == expected
    assert set(expected) <= SYMBOL_SET


def test_the_same_sound_written_differently_is_no_difference():
    assert differences("kwˈɛsʧən", "kwˈɛsʧᵊn") == 0
    assert differences("bˈɛTəɹ", "bˈɛtəɹ") == 0
    assert differences("ˌɑntɹəpɹənˈɜɹ", "ˌɑntɹəpɹənˈʊɹ") == 1


def test_stress_is_the_number_of_the_vowel():
    assert stress("əbˈWt") == 1
    assert stress("lˈIk") == 0
    assert stress("ˌʌp") == -1


def tone(seconds, level):
    return level * np.sin(2 * np.pi * 300 * np.arange(int(RATE * seconds)) / RATE)


def test_trim_cuts_silence_at_both_ends_and_keeps_a_pause_inside():
    quiet = np.zeros(RATE // 2)
    gap = np.zeros(int(RATE * 0.08))  # before the release of a final p, t, k
    out = trim(np.concatenate([quiet, tone(0.3, 0.5), gap, tone(0.02, 0.05), quiet]))
    assert 0.40 <= len(out) / RATE <= 0.48
    assert abs(out[0]) < 0.01 and abs(out[-1]) < 0.01


def test_quiet_and_loud_recordings_end_up_equally_loud_without_clipping():
    a, b = (louder_to(tone(0.4, level)) for level in (0.02, 0.9))
    assert np.sqrt(np.mean(a**2)) == pytest.approx(np.sqrt(np.mean(b**2)), rel=0.05)
    assert max(abs(a).max(), abs(b).max()) <= 0.9


def test_a_click_at_the_start_does_not_make_the_word_quiet():
    plain = tone(0.5, 0.2)
    click = plain.copy()
    click[200:210] = 0.95
    out = louder_to(click)
    assert np.abs(out).max() <= 0.9
    assert loudness(out) == pytest.approx(LOUDNESS, abs=0.5)
    assert np.allclose(out[2000:] / louder_to(plain)[2000:].max(), louder_to(plain)[2000:] / louder_to(plain)[2000:].max(), atol=0.05)


PAUSE = np.zeros(int(RATE * 0.06))


def test_the_cut_is_made_in_the_last_silence_before_the_word():
    # The word before, a stray syllable inside the drawn-out pause, then the word, which starts
    # before the pause is over.
    audio = np.concatenate([tone(0.1, 0.5), PAUSE, tone(0.1, 0.3), PAUSE, tone(0.3, 0.1)])
    cut = last_silence(audio, int(RATE * 0.1), int(RATE * 0.4))
    assert 0.26 <= cut / RATE <= 0.32


def test_a_word_that_runs_on_from_the_one_before_has_no_place_to_cut():
    joined = np.concatenate([tone(0.1, 0.1), tone(0.05, 0.03), tone(0.3, 0.5)])  # «is ship»
    assert last_silence(joined, int(RATE * 0.1), int(RATE * 0.2)) is None
