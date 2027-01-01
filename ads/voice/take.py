"""Reads a script aloud in the ad's voice, once per seed.

    take.py <script.txt> <name> <first seed> <last seed>     writes <name><seed>.wav

The script has one sentence per line. To keep the same narrator in every take, the model first
replays the opening in narrator.json and then carries on with the new lines: cut that opening
(about the first 6.7 s) away. Lines from different takes can therefore be mixed.
"""

import json
import sys
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile as sf
from mlx_audio.tts.utils import load_model

narrator = json.loads((Path(__file__).parent / "narrator.json").read_text())
script, name, first, last = sys.argv[1:]
lines = [line for line in Path(script).read_text().splitlines() if line]
text = narrator["opening"] + "\n\n".join(lines)
model = load_model(narrator["model"])

sampler = type(model)
sample = sampler._sample_token
step = 0


def replay(self, *args, **kwargs):
    """Sample as usual, but answer with the saved opening while it lasts."""
    global step
    token = sample(self, *args, **kwargs)
    if step < len(narrator["codes"]):
        token = mx.array([[narrator["codes"][step]]], dtype=token.dtype)
    step += 1
    return token


sampler._sample_token = replay
for seed in range(int(first), int(last) + 1):
    step = 0
    mx.random.seed(seed)
    parts = list(
        model.generate_voice_design(text=text, language="Spanish", instruct=narrator["instruct"], temperature=0.9)
    )
    audio = np.concatenate([np.array(part.audio) for part in parts])
    sf.write(f"{name}{seed}.wav", audio, parts[0].sample_rate)
    print(f"{name}{seed}.wav", round(len(audio) / parts[0].sample_rate, 2), flush=True)
