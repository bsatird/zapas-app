"""What two recognisers hear in the recorded words: the sounds (wav2vec2) and the word (Whisper).
They err on single words, so this only picks what a person should listen to."""
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor

import soundfile

from make_clips import OUT, ROOT, VOICES, words
from phonemes import distance, to_kokoro

SOUNDS = ("facebook/wav2vec2-lv-60-espeak-cv-ft", "ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4")
WORDS = ("openai/whisper-base.en", "911407f4214e0e1d82085af863093ec0b66f9cd6")
# The symbols of the recogniser in ours; final b, d, g and p, t, k are told apart by the vowel.
ALIKE = {"eɪ": "A", "aɪ": "I", "aʊ": "W", "ɔɪ": "Y", "oʊ": "O", "dʒ": "ʤ", "tʃ": "ʧ", "ɜː": "ɜɹ", "ɚ": "əɹ",
         "ɾ": "t", "ː": "", "ᵻ": "ɪ", "ɐ": "ə", "r": "ɹ", "ɔ": "ɑ", "ʌ": "ə", "ᵊ": "ə", "T": "t", "ll": "l"}


def alike(text: str) -> str:
    for source, target in ALIKE.items():
        text = text.replace(source, target)
    return re.sub("[ˈˌ ]", "", text)


def load(path):
    import numpy as np
    from scipy.signal import resample_poly

    audio, _ = soundfile.read(path)
    return np.pad(resample_poly(audio, 2, 3), 4000).astype("float32")  # 24 -> 16 kHz


def hear(job):
    kind, voice = job
    import torch
    from huggingface_hub import hf_hub_download
    from transformers import (Wav2Vec2FeatureExtractor, Wav2Vec2ForCTC, WhisperForConditionalGeneration, WhisperProcessor)

    torch.set_num_threads(3 if kind == "sounds" else 2)
    clips = [load(OUT / voice / f"{word_id}.mp3") for word_id, _, _ in words()]
    heard = []
    with torch.inference_mode():
        if kind == "sounds":
            repo, revision = SOUNDS
            extract = Wav2Vec2FeatureExtractor.from_pretrained(repo, revision=revision)
            model = Wav2Vec2ForCTC.from_pretrained(repo, revision=revision).eval()
            with open(hf_hub_download(repo, "vocab.json", revision=revision), encoding="utf8") as file:
                symbols = {number: symbol for symbol, number in json.load(file).items()}
            for clip in clips:
                best = model(extract(clip, sampling_rate=16000, return_tensors="pt").input_values).logits[0].argmax(-1)
                kept = [symbols[n] for n in torch.unique_consecutive(best).tolist()]
                heard.append("".join(s for s in kept if not s.startswith("<")))
        else:
            repo, revision = WORDS
            processor = WhisperProcessor.from_pretrained(repo, revision=revision)
            model = WhisperForConditionalGeneration.from_pretrained(repo, revision=revision).eval()
            features = processor(clips, sampling_rate=16000, return_tensors="pt").input_features
            texts = processor.batch_decode(model.generate(features, max_new_tokens=8), skip_special_tokens=True)
            heard = [re.sub("[^a-z ]", "", text.lower()).strip() for text in texts]
    return heard


def main() -> None:
    sys.stdout.reconfigure(encoding="utf8")
    rows = words()
    # Two at a time: the sounds model takes 1.3 GB in each process.
    with ProcessPoolExecutor(3) as pool:
        jobs = [(kind, voice) for voice in VOICES for kind in ("sounds", "words")]
        heard = dict(zip(jobs, pool.map(hear, jobs)))
    doubts = 0
    for i, (_, word, ipa) in enumerate(rows):
        ours = alike(to_kokoro(ipa))
        cells, bad = [], 0
        for voice in VOICES:
            sounds, text = heard["sounds", voice][i], heard["words", voice][i]
            far = distance(ours, alike(sounds)) / len(ours) > 0.34
            wrong = text != word.lower()
            bad += far and wrong
            cells.append(f"{voice} {sounds}{'!' if far else ''}{f' «{text}»' if wrong else ''}")
        doubts += bad > 0
        print(f"{'??' if bad else '  '} {word} {ipa} | " + " | ".join(cells))
    for voice in VOICES:
        right = sum(text == word.lower() for text, (_, word, _) in zip(heard["words", voice], rows))
        seconds = [soundfile.info(OUT / voice / f"{i}.mp3").duration for i, _, _ in rows]
        print(f"{voice}: {right} of {len(rows)} words recognised, {min(seconds):.2f}…{max(seconds):.2f} s")
    print(f"to listen to first: {doubts}; files: {ROOT.name}/{OUT.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    main()
