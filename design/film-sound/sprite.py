#!/usr/bin/env python
"""Single sounds for the page, made with the same voices as the film.

    python sprite.py out.wav      one sound every 1.2 s, in the order of LIST

src/lib/sack/score.ts reads them back by position, so the two lists have to match.
"""

import sys

import numpy as np

import sound

STEP = 1.2
LIST = (
    [dict(type="boing", note=k, v=0.55) for k in range(5)]
    + [
        dict(type="thud", v=0.5, small=1),
        dict(type="tap", v=0.5),
        dict(type="flop", v=0.5),
        dict(type="flap", v=0.5),
        dict(type="rush", v=0.6, n=8, up=1),
        dict(type="burst", v=0.7),
        dict(type="wobble", v=0.5, note=1),
        dict(type="strain", v=0.4, n=12),
    ]
    + [dict(type="note", v=0.55, h=h / 5, i=0) for h in range(6)]
)

if __name__ == "__main__":
    n = int(STEP * sound.SR)
    out = np.zeros((n * len(LIST), 2))
    for k, e in enumerate(LIST):
        voice, gain, _ = sound.VOICES[e["type"]]
        rng = np.random.default_rng(sound.SEED + k)
        if e["type"] == "note":
            e = {
                **e,
                "_ctx": dict(
                    midi=sound.PLAY_SCALE[round(e["h"] * 5)],
                    rep=False,
                    run=0,
                    echo=False,
                    top=False,
                    last=False,
                    first=False,
                    fast=True,
                ),
            }
        x = voice(e, rng)
        if isinstance(x, tuple):
            x = x[0]
        if x.ndim == 1:
            x = np.stack([x, x], axis=1)
        x = x[:n] / np.abs(x).max() * e["v"] * 10 ** ((gain + 8) / 20)
        x[-2400:] *= (
            np.linspace(1, 0, min(2400, len(x)))[:, None] if len(x) >= 2400 else 1
        )
        out[k * n : k * n + len(x)] += x
    import wave

    with wave.open(sys.argv[1], "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sound.SR)
        w.writeframes((np.clip(out, -1, 1) * 32767).astype("<i2").tobytes())
