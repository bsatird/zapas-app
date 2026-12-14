"""Writes the three feedback sounds of the training session (own tones, no licence needed).

Run from the repository root: python scripts/sounds/make_sounds.py
"""
import math
import struct
import wave
from pathlib import Path

RATE = 22050
OUT = Path(__file__).resolve().parents[2] / "assets" / "sounds"

# name -> notes as (frequency in Hz, duration in seconds)
SOUNDS = {
    "correct": [(659.25, 0.09), (987.77, 0.16)],
    "wrong": [(233.08, 0.12), (174.61, 0.18)],
    "done": [(523.25, 0.10), (659.25, 0.10), (783.99, 0.10), (1046.50, 0.28)],
}


def note(frequency: float, duration: float) -> list[float]:
    total = int(RATE * duration)
    attack = int(RATE * 0.008)
    samples = []
    for i in range(total):
        envelope = min(1.0, i / attack) * (1 - i / total) ** 1.5
        samples.append(0.35 * envelope * math.sin(2 * math.pi * frequency * i / RATE))
    return samples


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, notes in SOUNDS.items():
        samples = [s for n in notes for s in note(*n)]
        with wave.open(str(OUT / f"{name}.wav"), "wb") as out:
            out.setnchannels(1)
            out.setsampwidth(2)
            out.setframerate(RATE)
            out.writeframes(b"".join(struct.pack("<h", int(s * 32767)) for s in samples))


if __name__ == "__main__":
    main()
