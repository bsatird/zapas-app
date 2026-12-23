"""Silence, loudness and the file of one recorded word. Pure, apart from `save`."""
import warnings

import numpy as np
import pyloudnorm
import soundfile

RATE = 24000  # what Kokoro makes
LOUDNESS = -18.0  # LUFS: well over the answer sounds' tails, with room for the peaks
PEAK = 0.89  # -1 dBFS: the MP3 encoder may overshoot a little
QUIET_DB = -46.0  # under the loudest part of the word: silence. A final «t» or «f» is above it
BEFORE_S, AFTER_S = 0.008, 0.025  # kept around the word, and faded


def levels(audio: np.ndarray) -> np.ndarray:
    window = int(RATE * 0.01)
    return np.sqrt(np.convolve(audio**2, np.ones(window) / window, "same"))


def last_silence(audio: np.ndarray, start: int, end: int) -> int | None:
    """The latest place in audio[start:end] where the sound has died out, next to the loudness of
    what follows; None: it never does."""
    level = levels(audio)
    silent = np.flatnonzero(level[start:end] < level[end:].max() * 10 ** (QUIET_DB / 20))
    return start + int(silent[-1]) if len(silent) else None


def trim(audio: np.ndarray) -> np.ndarray:
    level = levels(audio)
    heard = np.flatnonzero(level > level.max() * 10 ** (QUIET_DB / 20))
    before, after = int(RATE * BEFORE_S), int(RATE * AFTER_S)
    out = audio[max(0, heard[0] - before) : heard[-1] + after].copy()
    out[:before] *= np.linspace(0, 1, before)
    out[-after:] *= np.linspace(1, 0, after)
    return out


def loudness(audio: np.ndarray) -> float:
    """ITU-R BS.1770, with a shorter block: words are shorter than its 0.4 s."""
    return pyloudnorm.Meter(RATE, block_size=0.1).integrated_loudness(audio)


def limit(audio: np.ndarray, peak: float = PEAK) -> np.ndarray:
    """Turns the sound down for a few milliseconds around every peak that is too high. The model begins
    some words («exit», «uncle») with a click three times as loud as the rest."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d

    size = int(RATE * 0.004)
    gain = np.minimum(1.0, peak / np.maximum(np.abs(audio), 1e-9))
    return audio * uniform_filter1d(minimum_filter1d(gain, size * 2 + 1), size, mode="nearest")


def louder_to(audio: np.ndarray, target: float = LOUDNESS) -> np.ndarray:
    for _ in range(4):  # limiting takes some of the loudness away
        audio = limit(audio * 10 ** ((target - loudness(audio)) / 20))
    return audio


def save(path, audio: np.ndarray, kbps: int) -> None:
    """MP3, constant bitrate. libsndfile takes the bitrate as a share of 160…8 kbit/s."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        soundfile.write(path, audio, RATE, format="MP3", subtype="MPEG_LAYER_III",
                        bitrate_mode="CONSTANT", compression_level=(160 - kbps) / 152)
