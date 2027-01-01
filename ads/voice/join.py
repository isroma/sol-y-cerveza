"""Joins the best reading of each line into one narration, at one level.

    join.py <picks.json> <narration.wav>

picks.json is a list of [take.wav, from, to] in seconds. Prints where each piece lands: those
are the times a film's captions file (captions/paco.py) needs.
"""

import json
import sys

import numpy as np
import soundfile as sf


def level(audio: np.ndarray) -> float:
    return float(np.sqrt((audio[abs(audio) > 0.02] ** 2).mean()))


picks, out = json.load(open(sys.argv[1])), sys.argv[2]
pieces: list[np.ndarray] = []
reference = position = 0.0
for take, start, end in picks:
    audio, rate = sf.read(take)
    piece = audio[int(start * rate) : int(end * rate)]
    reference = reference or level(piece)
    pieces += [piece * reference / level(piece), np.zeros(int(0.3 * rate))]
    print(f"{position:.2f}-{position + len(piece) / rate:.2f}  {take}")
    position += len(piece) / rate + 0.3
sf.write(out, np.concatenate(pieces), rate)
