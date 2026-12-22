"""Kokoro-82M at a fixed revision, and one word said by it."""
import hashlib
from collections import Counter

import numpy as np
import torch
from huggingface_hub import hf_hub_download

from sound import RATE, last_silence

REPO = "hexgrad/Kokoro-82M"
REVISION = "f3ff3571791e39611d31c381e3a41a3af07b4987"
WEIGHTS_SHA256 = "496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4"  # of the model card
FRAME = RATE // 40  # one step of the durations the model reports

# A word on its own comes out worse: the model is weak on short texts (VOICES.md), and a
# recogniser heard a vowel after the last consonant («up» as «uppy»). So the word closes a phrase,
# «The word is: up.», and is cut out after the pause before it.
IS = "ðə wˈɜɹd ɪz: "
NOW = "sˈA ðə wˈɜɹd nˈW. "  # «Say the word now.»
END = "."
# The phrase, and how many times longer the pause at its end (the mark and the space) is made: the
# next one if there is no silence to cut at. The male voices say «is ship» in one breath; in a very
# long pause the model adds a syllable of its own, so the shortest come first.
LEADS = {"is": IS, "now": NOW}
TRIES = ((IS, 1), (NOW, 1), (NOW, 2), (NOW, 3))
EARLY_S = 0.3  # a word may start this long before the model says so: «th» does by 0.2 s


def fetch(name: str) -> str:
    return hf_hub_download(REPO, name, revision=REVISION)


class Voice:
    def __init__(self, name: str):
        from kokoro import KModel

        weights = fetch("kokoro-v1_0.pth")
        with open(weights, "rb") as file:
            if hashlib.file_digest(file, "sha256").hexdigest() != WEIGHTS_SHA256:
                raise ValueError("these are not the weights of the model card")
        self.model = KModel(repo_id=REPO, config=fetch("config.json"), model=weights).eval()
        self.pack = torch.load(fetch(f"voices/{name}.pt"), weights_only=True)
        self.tries = Counter()  # how many words took how many tries

    def say(self, phonemes: str, speed: float, first: str = "is") -> np.ndarray:
        """The word with some of the silence around it. `first`: which phrase to try first."""
        for lead, longer in sorted(TRIES, key=lambda one: one[0] != LEADS[first]):
            text = lead + phonemes + END
            pause = len(lead) - 1  # its place in the durations: one step comes before the text
            pace = torch.full((1, len(text) + 2), speed)
            pace[0, pause : pause + 2] /= longer
            out = self.model(text, self.pack[len(text) - 1], pace, return_output=True)
            durations = out.pred_dur.numpy()
            if len(durations) != len(text) + 2:
                raise ValueError(f"the model skipped a symbol of {phonemes}")
            edges = np.concatenate([[0], np.cumsum(durations)]) * FRAME
            audio = out.audio.numpy().astype("float64")
            end = edges[pause + 2]
            cut = last_silence(audio, max(edges[pause], end - int(EARLY_S * RATE)), end)
            if cut is not None:
                self.tries[TRIES.index((lead, longer)) + 1] += 1
                return audio[cut:]
        raise ValueError(f"no silence before {phonemes}")
