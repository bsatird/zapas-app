"""Two recognisers for one recorded word: the sounds (wav2vec2) and the word (Whisper). Both err on
single words, so they only pick what to record again and what a person should listen to."""
import json
import re

import numpy as np

from phonemes import distance, plain, to_kokoro
from sound import RATE

SOUNDS = ("facebook/wav2vec2-lv-60-espeak-cv-ft", "ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4")
WORDS = ("openai/whisper-base.en", "911407f4214e0e1d82085af863093ec0b66f9cd6")
FAR = 0.34  # of the sounds of a word: heard as something else

# What the recogniser of sounds writes, in our symbols, for a rough comparison.
ALIKE = {"eɪ": "A", "aɪ": "I", "aʊ": "W", "ɔɪ": "Y", "oʊ": "O", "dʒ": "ʤ", "tʃ": "ʧ", "ɜː": "ɜɹ", "ɚ": "əɹ",
         "ɾ": "t", "ː": "", "ᵻ": "ɪ", "ɐ": "ə", "r": "ɹ", "ɔ": "ɑ", "ʌ": "ə", "ᵊ": "ə", "T": "t", "ll": "l"}
# Our symbols in those of the recogniser, longest first: to ask it how likely a word is.
TOKENS = {"ᵊl": ["əl"], "əɹ": ["ɚ"], "ɜɹ": ["ɜː"], "ɑɹ": ["ɑːɹ"], "ɔɹ": ["ɔːɹ"], "ɛɹ": ["ɛɹ"], "ɪɹ": ["ɪɹ"], "ʊɹ": ["ʊɹ"],
          "A": ["eɪ"], "I": ["aɪ"], "W": ["aʊ"], "Y": ["ɔɪ"], "O": ["oʊ"], "ʤ": ["dʒ"], "ʧ": ["tʃ"], "T": ["ɾ"],
          "i": ["iː"], "u": ["uː"], "ɑ": ["ɑː"], "ɔ": ["ɔː"], "ᵊ": ["ə"], "ᵻ": ["ɪ"], "ɜ": ["ɜː"]}
# Other symbols it writes for the same American sound: their chances count as those of ours.
ALSO = {"ʌ": ["ɐ", "a", "ə"], "ə": ["ɐ", "ʌ", "ᵻ", "ɪ"], "æ": ["a"], "ɪ": ["ᵻ"], "ɑː": ["ɑ", "ɔː", "ɔ"], "ɔː": ["ɔ", "ɑː", "ɑ"],
        "iː": ["i"], "i": ["iː"], "uː": ["u"], "ɹ": ["r"], "ɾ": ["t", "d"], "ɔːɹ": ["oːɹ"], "ɜː": ["ɚ"], "ɚ": ["ɜː"],
        "ʊɹ": ["oːɹ", "ɔːɹ"], "eɪ": ["eː"]}


def alike(text: str) -> str:
    for source, target in ALIKE.items():
        text = text.replace(source, target)
    return re.sub("[ˈˌ ]", "", text)


def bare(phonemes: str) -> str:
    return re.sub("[ˈˌ]", "", plain(phonemes))


def tokens(phonemes: str) -> list[str]:
    text = re.sub("[ˈˌ]", "", phonemes)
    text = re.sub("i$", "ị", text)  # the last vowel of «happy» is short
    found = []
    while text:
        size = 2 if text[:2] in TOKENS else 1
        found += {"ị": ["i"]}.get(text[0]) or TOKENS.get(text[:size], [text[0]])
        text = text[size:]
    return found


def prepared(audio: np.ndarray) -> np.ndarray:
    from scipy.signal import resample_poly

    return np.pad(resample_poly(audio, 2, 3), 4000).astype("float32")  # 24 -> 16 kHz


class Ears:
    def __init__(self, threads: int):
        import torch
        from huggingface_hub import hf_hub_download
        from transformers import (Wav2Vec2FeatureExtractor, Wav2Vec2ForCTC, WhisperForConditionalGeneration, WhisperProcessor)

        torch.set_num_threads(threads)
        self.torch = torch
        repo, revision = SOUNDS
        self.extract = Wav2Vec2FeatureExtractor.from_pretrained(repo, revision=revision)
        self.model = Wav2Vec2ForCTC.from_pretrained(repo, revision=revision).eval()
        with open(hf_hub_download(repo, "vocab.json", revision=revision), encoding="utf8") as file:
            self.numbers = json.load(file)
        self.symbols = {number: symbol for symbol, number in self.numbers.items()}
        repo, revision = WORDS
        self.processor = WhisperProcessor.from_pretrained(repo, revision=revision)
        self.whisper = WhisperForConditionalGeneration.from_pretrained(repo, revision=revision).eval()

    def text(self, clips: list[np.ndarray]) -> list[str]:
        with self.torch.inference_mode():
            features = self.processor([prepared(c) for c in clips], sampling_rate=16000, return_tensors="pt").input_features
            texts = self.processor.batch_decode(self.whisper.generate(features, max_new_tokens=10), skip_special_tokens=True)
        return [re.sub("[^a-z ]", "", text.lower()).strip() for text in texts]

    def sounds(self, clip: np.ndarray, candidates: list[str]) -> tuple[str, list[float]]:
        """What it hears, and for each pronunciation how much less likely it is than that, per sound."""
        torch = self.torch
        with torch.inference_mode():
            values = self.extract(prepared(clip), sampling_rate=16000, return_tensors="pt").input_values
            chances = self.model(values).logits[0].log_softmax(-1)
            best = chances.max(-1)
            merged = chances.clone()
            for ours, others in ALSO.items():
                merged[:, self.numbers[ours]] = chances[:, [self.numbers[s] for s in (ours, *others)]].logsumexp(-1)
            kept = [self.symbols[n] for n in torch.unique_consecutive(best.indices).tolist()]
            costs = []
            for phonemes in candidates:
                target = torch.tensor([[self.numbers[t] for t in tokens(phonemes)]])
                loss = torch.nn.functional.ctc_loss(merged[:, None], target, torch.tensor([len(chances)]),
                                                    torch.tensor([target.shape[1]]), blank=self.numbers["<pad>"], reduction="sum")
                costs.append((loss.item() + best.values.sum().item()) / target.shape[1])
        return "".join(s for s in kept if not s.startswith("<")), costs


def is_far(ipa: str, heard: str) -> bool:
    ours = alike(to_kokoro(ipa))
    return distance(ours, alike(heard)) / len(ours) > FAR
