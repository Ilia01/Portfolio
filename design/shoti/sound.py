#!/usr/bin/env python
"""Soundtrack for the shoti film: four scenes, one file.

    python sound.py [events.json] out.wav [out.mp3]

events.json: { "fps": 24, "scenes": [{ "name", "start", "frames", "cues" }] }
A cue is { f, type, v?, x?, n?, i? }, the types are the ones in cues.md.
Each scene is mixed on its own, starts at its "start" second and has faded
out 0.3 s before the next one begins.

Built from the recordings in clips/ (public domain, see clips/README.md):
cut, slowed down, layered and placed on the frame. Only the notes of the
letters and captions are made here. Room and mastering are shared with
../film-sound/sound.py.
48 kHz stereo 24-bit, about -18.5 LUFS integrated, true peak <= -1 dBTP.
"""

import functools
import glob
import importlib.util
import json
import os
import subprocess
import sys
from fractions import Fraction

import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True  # leave no cache folders next to the sources


def _film():
    path = os.path.join(HERE, "..", "film-sound", "sound.py")
    spec = importlib.util.spec_from_file_location("film_sound", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


B = _film()
SR, SEED = B.SR, B.SEED
tt, lp, hp, bp, ad, edges, mtof = B.tt, B.lp, B.hp, B.bp, B.ad, B.edges, B.mtof

FPS = 24.0
GAP = 0.3  # s of silence kept before the next scene
TAIL = 0.45  # s the page lets a scene ring on after its last frame
FADE = 0.2  # s fade at the end of a scene's window
# frames of silence before these
HOLD = {"slide": 2.0, "snap": 3.0, "crunch": 3.0}
HOLD_FADE = 0.03  # s fade into that silence

# The letters spell D4 F#4 A4 C#5 and stop on the leading tone.
# D5 only arrives when the last letter falls over.
PHRASE = [62, 66, 69, 73]
CAPTION = [(69, 76), (67, 76), (69, 73), (66, 69)]


# recordings
@functools.lru_cache(maxsize=None)
def tape(name):
    """A recording from clips/, mono, without rumble, from its first real sound."""
    raw = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-i", f"{HERE}/clips/{name}.mp3"]
        + ["-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        check=True,
        capture_output=True,
    ).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(float)
    x = hp(x, 35)
    e = np.sqrt(lp(x**2, 200).clip(0))
    first = int(np.argmax(e > 0.08 * e.max()))
    return norm(x[max(0, first - 48) :])


@functools.lru_cache(maxsize=None)
def family(prefix):
    """Every take of one kind of sound."""
    found = glob.glob(f"{HERE}/clips/{prefix}*.mp3")
    return sorted(os.path.basename(p)[:-4] for p in found)


@functools.lru_cache(maxsize=None)
def _pitched(name, num, den):
    return signal.resample_poly(tape(name), den, num)


def cut(name, pitch=1.0, lo=None, hi=None, a=0.0, dur=None, hit=False):
    """Part of a recording. pitch 0.5 is half as fast and an octave lower.
    hit starts it right at its attack."""
    r = Fraction(float(pitch)).limit_denominator(40)
    x = _pitched(name, r.numerator, r.denominator)
    if hit:
        e = np.sqrt(np.convolve(x**2, np.ones(96) / 96, "same"))
        a = max(0.0, (np.argmax(e > 0.35 * e.max()) - 40) / SR)
    i = int(a * SR)
    x = x[i : i + int(dur * SR) if dur else None].copy()
    if lo:
        x = hp(x, lo)
    if hi:
        x = lp(x, hi, 4)
    return edges(norm(x), 0.0004, min(0.03, len(x) / SR / 4))


def take(prefix, k, rng, spread=0.05):
    """The k-th take of a kind, never quite the same speed twice."""
    names = family(prefix)
    return names[k % len(names)], float(rng.uniform(1 - spread, 1 + spread))


def norm(x):
    return x / (np.abs(x).max() + 1e-12)


def layers(dur, *parts):
    """Sounds on top of each other: (start s, level, sound)."""
    n = int(round(dur * SR))
    out = np.zeros(n)
    for t0, g, x in parts:
        i = int(round(t0 * SR))
        x = x[: max(0, n - i)]
        out[i : i + len(x)] += g * x
    return out


def swell(dur, up=0.3, down=0.5, shape=1.0):
    """Envelope that rises and falls over dur seconds."""
    u = np.linspace(0, 1, int(round(dur * SR)))
    return np.minimum(np.minimum(u / up, (1 - u) / down), 1.0).clip(0) ** shape


def glued(x, drive=1.5):
    """Layers pressed together into one sound."""
    return np.tanh(drive * norm(x)) / np.tanh(drive)


def powder(rng, env, density=110, pitch=(0.7, 1.25), lo=70, hi=3600, kind="snow"):
    """Flour on the move: many tiny pieces of powder being pressed, packed as
    densely as env says."""
    n = len(env)
    out = np.zeros(n + SR // 4)
    names = family(kind)
    count = rng.poisson(density * n / SR)
    for t0 in np.sort(rng.integers(0, n, count)):
        g = env[t0]
        if g < 0.004:
            continue
        x = tape(names[rng.integers(len(names))])
        size = int(rng.uniform(0.02, 0.075) * SR)
        i = rng.integers(0, max(1, min(len(x), int(0.16 * SR)) - size))
        p = rng.uniform(*pitch)
        idx = np.arange(0, size - 1, p)
        y = np.interp(idx, np.arange(size), x[i : i + size])
        y *= np.hanning(len(y)) ** 0.7
        out[t0 : t0 + len(y)] += (
            y[: len(out) - t0] * g * rng.uniform(0.35, 1.0) / (np.abs(y).max() + 1e-9)
        )
    return bp(out, lo, hi)


def wide(fn):
    """The same thing twice, a little different left and right."""
    a, b = fn(), fn()
    n = min(len(a), len(b))
    m, s = (a[:n] + b[:n]) / 2, (a[:n] - b[:n]) / 2
    return np.stack([m + 0.7 * s, m - 0.7 * s], axis=1)


def on(x, mono):
    """Add a mono sound to the middle of a stereo one."""
    n = max(len(x), len(mono))
    out = np.zeros((n, 2))
    out[: len(x)] += x
    out[: len(mono)] += mono[:, None]
    return out


def climb(k, total):
    """Where the k-th of `total` repeats sits, 0 to 1."""
    return k / max(total - 1, 1)


def length(e, least=0.1):
    return max(e["n"] / FPS, least)


# voices
# Each returns mono or stereo, or (sound, level). e["_k"] counts earlier
# cues of the same type in the scene, e["_K"] is how many there are.


# 1. flour
def v_letter(e, rng):
    """A big wooden letter lands on the table, and rings its note. The one
    that falls over after the gulp is the note they were all waiting for."""
    i = int(e.get("i", e["_k"])) % 4
    if e.get("_resolve"):
        return layers(
            1.9,
            (0, 1.0, cut("impactWood_heavy_003", 1.05)),
            (0, 0.9, cut("impactPlank_medium_004", 1.0)),
            (0.12, 0.35, cut("impactWood_light_002", 0.9)),
            (0.2, 0.18, cut("impactWood_light_003", 0.95)),
            (0, 0.55, norm(B.v_resolve({}, rng))),
        )
    wood, p = take("impactWood_heavy", i, rng)
    plank, q = take("impactPlank", i, rng)
    note = B.pluck(mtof(PHRASE[i]), 1.0, rng, bright=0.7, decay=0.34 + 0.1 * (i == 3))
    return layers(
        1.0,
        (0, 0.9, cut(wood, 1.25 * p)),
        (0, 0.9, cut(plank, (0.95 + 0.06 * i) * q)),
        (0, 0.5 * e["v"], cut("impactWood_medium_002", 0.9 + 0.08 * i)),
        (0.001, 0.42, note),
    )


def v_push(e, rng):
    """The clay bowl shoved along the wood, one heave after another."""
    dur = length(e, 0.3)
    n = int(round(dur * SR))
    saw = norm(tape("sawing-1"))
    scrape = _pitched("sawing-1", 7, 10)
    while len(scrape) < n:
        scrape = np.concatenate([scrape, saw])
    scrape = bp(scrape[:n], 180, 2600)
    clay = bp(scrape, 420, 900) + 0.6 * bp(scrape, 1100, 1500)
    grit = powder(
        rng, 0.6 * swell(dur, 0.05, 0.2), 60, (1.1, 1.9), 500, 5200, "footstep_concrete"
    )
    x = norm(scrape) + 0.7 * norm(clay)
    x *= swell(dur, 0.06, 0.15)
    return layers(dur, (0, 1, x), (0, 0.5, norm(grit)))


def v_bump(e, rng):
    """The bowl knocks into wood."""
    return layers(
        0.8,
        (0, 0.8, cut("porcelain-5", 0.62, hi=3800, dur=0.24)),
        (0, 0.9, cut("impactWood_medium_002", 0.95)),
        (0, 0.4, cut("impactPlate_light_001", 0.7, hi=4000)),
        (0.004, 0.3, B.pluck(mtof(PHRASE[-1]), 0.8, rng, bright=0.6, decay=0.25)),
    )


def v_step(e, rng):
    """A cloth foot full of flour. Left and right are different takes."""
    name, p = take("footstep_carpet", e["_k"], rng, 0.07)
    snow, q = take("snow", e["_k"], rng, 0.1)
    full = 1.0 if e["v"] >= 0.35 else 0.4
    return layers(
        0.4,
        (0, 1.0, cut(name, 0.95 * p, hit=True)),
        (0.004, 0.5 * full, cut(snow, 1.15 * q, hi=2600)),
        (0.05, 0.12, cut("cloth4", 1.3 * p, lo=300, a=0.05 * (e["_k"] % 3), dur=0.12)),
    )


def v_hop(e, rng):
    """Cloth pulled tight and gone."""
    name, p = take("cloth[0-9]", e["_k"], rng, 0.08)
    return layers(
        0.5,
        (0, 1.0, cut(name, 1.25 * p, lo=120, hit=True, dur=0.2)),
        (0.01, 0.5, cut("wing_flap-2", 1.2 * p, hit=True, dur=0.2)),
        (0.02, 0.25, cut("whoosh-1", 0.9 * p, hi=3500, dur=0.25)),
    )


def v_land(e, rng):
    """A sack of flour comes down."""
    v = e["v"]
    a, p = take("snow", e["_k"], rng)
    b, q = take("snow", e["_k"] + 2, rng)
    return layers(
        0.8,
        (0, 0.7 * v, cut("impactSoft_heavy_001", 1.25)),
        (0, 0.6, cut("impactPunch_heavy_002", 1.1 * p, hit=True)),
        (0, 1.0, cut(a, 0.8 * p)),
        (0.018, 0.7 * v, cut(b, 0.65 * q)),
        (0.004, 0.45, cut("dropLeather", 1.1, hit=True)),
        (0.05, 0.12 * v, cut("breath-1", 0.6, hi=2600)),
    )


def v_look(e, rng):
    """He turns: a small rub of cloth."""
    name, p = take("cloth[0-9]", e["_k"] + 1, rng, 0.12)
    return cut(name, 1.35 * p, lo=250, hit=True, dur=0.16)


def v_cloth(e, rng):
    """Any bigger movement of the cloth."""
    name, p = take("cloth[0-9]", e["_k"], rng, 0.1)
    return layers(
        0.6,
        (0, 1.0, cut(name, p, lo=90, hit=True)),
        (0.03, 0.4, cut("clothBelt2", 0.85 * p, hi=4500, dur=0.3)),
    )


def v_tip(e, rng):
    """He leans over, and the flour inside him slides to the other end."""
    dur = length(e, 0.4)
    slide = powder(rng, swell(dur, 0.6, 0.25), 130, (0.5, 0.8), 60, 1100)
    return layers(
        dur + 0.2,
        (0, 0.5, cut("cloth3", 0.9, lo=80)),
        (0.02, 0.35, cut("creak3", 0.45, hi=2500)),
        (0, 1.0, norm(slide)),
    )


def v_trickle(e, rng):
    """A thin thread of flour, and a last pff."""
    dur = length(e, 0.3)

    def one():
        env = 0.7 * swell(dur, 0.08, 0.3)
        return powder(rng, env, 170, (1.3, 2.2), 420, 5200)

    puff = cut("breath-2", 0.9, lo=300, hi=4200)
    return on(wide(one), layers(dur + 0.4, (max(0, dur - 0.06), 0.14, puff)))


def v_shake(e, rng):
    """One shake: everything inside hits one side of the cloth, then the other."""
    c = climb(e["_k"], e["_K"])
    a, p = take("snow", e["_k"], rng)
    b, q = take("snow", e["_k"] + 3, rng)
    gap = 0.075 - 0.02 * c
    return layers(
        0.6,
        (0, 0.9, cut(a, 0.6 * p, hi=1500)),
        (0, 0.6, cut("impactPunch_medium_002", 0.9 * p, hit=True)),
        (gap, 0.8, cut(b, 0.68 * q, hi=1800)),
        (gap, 0.4, cut("impactPunch_medium_000", 1.05 * q, hit=True)),
        (0, 0.5, cut("cloth1", 1.2 * p, lo=200, hit=True)),
        (gap, 0.45, cut("wing_flap-2", 1.1 * q, hit=True, dur=0.16)),
    )


def v_slide(e, rng):
    """The whole load works its way up inside him: packed powder and cloth
    under strain, climbing towards the drop."""
    dur = length(e, 0.2)
    n = int(round(dur * SR))
    u = np.linspace(0, 1, n)
    load = powder(rng, 0.25 + 0.75 * u**1.5, 200, (0.45, 0.75), 60, 1500)[:n]
    strain = cut("creak2", 0.4, hi=1800, dur=dur)
    rub = cut("clothBelt2", 0.65, lo=120, hi=3200, dur=dur)
    x = layers(dur, (0, 1.0, norm(load)), (0, 0.3, strain), (0, 0.45, rub))
    return x * (0.3 + 0.7 * u)


def v_drop(e, rng):
    """The whole load slides out of him at once and falls."""
    dur = length(e, 0.14)
    n = int(round(dur * SR))
    rush = powder(rng, np.linspace(0.35, 1, n) ** 1.4, 260, (0.5, 0.8), 60, 1700)
    air = cut("whoosh-3", 0.7, lo=120, hi=1500, dur=dur)
    air *= np.linspace(0.1, 1, len(air)) ** 2
    return layers(
        dur + 0.12,
        (0, 0.8, cut("cloth2", 0.75, hit=True)),
        (0, 0.6, cut("clothBelt2", 0.7, hi=3000, dur=0.2)),
        (0, 1.0, norm(rush)),
        (0, 0.4, air),
    )


def v_fwump(e, rng):
    """The load hits the bowl. Packed flour giving way in many small layers,
    a soft weight under it, the clay answering short and dull because it is
    full at once, and the air pushed out sideways."""
    v = e["v"]
    crush = []
    for j, (t0, g, p) in enumerate(
        (
            (0, 1.0, 0.66),
            (0.007, 1.0, 0.85),
            (0.02, 0.75, 0.6),
            (0.04, 0.55, 0.75),
            (0.068, 0.42, 0.55),
            (0.1, 0.3, 0.7),
            (0.145, 0.2, 0.5),
        )
    ):
        name, q = take("snow", j, rng, 0.04)
        crush.append((t0, g, cut(name, p * q)))
    hit = layers(
        0.9,
        *crush,
        (0, 0.6, cut("impactSoft_heavy_001", 0.95)),
        (0, 1.2, norm(bp(cut("snow_000", 0.95), 600, 4500))),
        (0.02, 0.9, norm(bp(cut("snow_001", 0.85), 500, 3800))),
        (0, 0.6, cut("impactPunch_heavy_003", 0.95, hit=True)),
        (0.006, 0.6, cut("dropLeather", 0.75, hit=True)),
        (0.002, 0.42, cut("impactPlate_light_001", 0.55, hi=2400)),
        (0.002, 0.3, cut("porcelain-5", 0.45, hi=1800, dur=0.3)),
    )
    tail = int(1.3 * SR)
    t = np.arange(tail) / SR

    def spill():
        env = np.minimum(t / 0.03, 1) * np.exp(-t / 0.22)
        return powder(rng, env, 260, (0.6, 1.3), 90, 3200)

    def air():
        x = cut("breath-1", 0.4, lo=150, hi=2300)
        x = np.concatenate([x, np.zeros(max(0, tail - len(x)))])[:tail]
        shift = int(rng.uniform(0, 0.012) * SR)
        return np.roll(x, shift) * np.minimum(t / 0.05, 1)

    out = on(0.8 * wide(spill), glued(hit, 1.6 + 0.6 * v))
    return mix2(out, 0.3 * wide(air))


def mix2(a, b):
    n = max(len(a), len(b))
    out = np.zeros((n, 2))
    out[: len(a)] += a
    out[: len(b)] += b
    return out


def v_rock(e, rng):
    """The full bowl tips from one side of its foot to the other."""
    k = e["_k"]
    wood, p = take("impactPlank", k, rng)
    return layers(
        0.5,
        (0, 0.9, cut("impactPlate_light_00" + str(k % 5), 0.6 + 0.03 * k, hi=3200)),
        (0, 0.7, cut("porcelain-5", 0.55 + 0.03 * k, hi=3000, dur=0.26)),
        (0, 0.6, cut(wood, 1.05 * p)),
        (0.004, 0.25, cut(family("snow")[k % 5], 0.8, hi=1500)),
    )


def v_cloud(e, rng):
    """Flour in the air: almost nothing, a wide soft hush."""
    dur = length(e, 0.6)

    def one():
        n = int(dur * SR)
        x = np.zeros(n)
        i = 0
        while i < n:
            y = cut("breath-1", rng.uniform(0.28, 0.36), lo=260, hi=2600)
            y *= swell(len(y) / SR, 0.35, 0.6)
            m = min(len(y), n - i)
            x[i : i + m] += y[:m]
            i += int(0.3 * len(y))
        return x * swell(dur, 0.08, 0.8, 1.3)

    return wide(one)


def v_settle(e, rng):
    """The last of it comes down, grain by grain."""
    dur = length(e, 0.4)

    def one():
        env = 0.8 * swell(dur, 0.02, 0.95, 1.6)
        return powder(rng, env, 48, (1.4, 2.4), 700, 6500)

    return wide(one)


def v_drift(e, rng):
    """An empty cloth floats down, turning over now and then."""
    dur = length(e, 0.5)
    parts, t0, k = [], 0.0, 0
    while t0 < dur - 0.1:
        name, p = take("cloth[0-9]", k, rng, 0.1)
        g = 0.55 + 0.45 * (k % 2)
        flap = cut(name, 0.8 * p, lo=140, hi=2600, hit=True)
        parts.append((t0, g, flap * swell(len(flap) / SR, 0.25, 0.6)))
        t0 += 0.27 + 0.05 * k
        k += 1
    return layers(dur + 0.3, *parts)


# 2. dough
def v_rise(e, rng):
    """Dough swelling under the cloth: one slow breath, skin stretching."""
    dur = length(e, 0.4)
    k = e["_k"]
    n = int(round(dur * SR))
    breath = cut("breath-3", 0.62 + 0.03 * k, lo=260, hi=1900, dur=min(dur, 0.9))
    skin = cut("creak3", 0.32 + 0.05 * k, hi=1400, dur=dur)
    wet = cut("squish-" + str(3 + k % 2), 0.3 + 0.04 * k, hi=1500, dur=dur)
    x = layers(dur, (0, 0.75, breath), (0.1 * dur, 0.4, skin), (0.05, 0.5, wet))
    return x * swell(n / SR, 0.35, 0.45)


def v_creak(e, rng):
    name, p = take("creak", e["_k"], rng, 0.08)
    return cut(name, 0.7 * p, hi=3800, hit=True, dur=length(e, 0.25))


def v_wake(e, rng):
    """He comes to with a small start."""
    return layers(
        0.5,
        (0, 0.7, cut("gasp-2", 1.7, lo=350, hi=5000, dur=0.22)),
        (0, 0.6, cut("cloth4", 1.3, lo=200, hit=True)),
    )


def v_inhale(e, rng):
    """A deep breath in, the cloth filling out."""
    dur = length(e, 0.3)
    n = int(round(dur * SR))
    x = cut("breath-2", 0.29 / dur, lo=200, hi=5200)
    x = np.concatenate([x, np.zeros(max(0, n - len(x)))])[:n]
    u = np.linspace(0, 1, n)
    x *= 0.2 + 0.8 * u**1.2
    rub = cut("clothBelt2", 0.6, lo=200, hi=3800, dur=dur)
    rub = np.concatenate([rub, np.zeros(max(0, n - len(rub)))])[:n] * u
    return norm(x) + 0.45 * rub


def v_pop(e, rng):
    """Back in shape: cloth snapping tight."""
    return layers(
        0.5,
        (0, 0.9, cut("pop-1", 0.7, hit=True)),
        (0, 0.9, cut("wing_flap-2", 1.0, hit=True, dur=0.25)),
        (0, 0.5, cut("impactPunch_medium_002", 1.3, hit=True)),
        (0.008, 0.4, cut("cloth1", 1.2, lo=150, hit=True)),
    )


def v_grab(e, rng):
    """Hands into wet dough."""
    name, p = take("squish-", e["_k"] + 3, rng)
    return layers(
        0.6,
        (0, 1.0, cut(name, 0.7 * p, hi=5200)),
        (0, 0.5, cut("cloth2", 1.2 * p, hit=True)),
        (0, 0.4, cut("impactPunch_medium_001", 1.1, hit=True)),
    )


def v_stretch(e, rng):
    """Dough pulled out: wet strands giving and a skin that creaks higher
    and faster the tighter it gets."""
    dur = length(e, 0.3)
    k = e["_k"]
    n = int(round(dur * SR))
    parts, t0, j = [], 0.0, 0
    while t0 < dur:
        u = t0 / dur
        p = 0.34 * 2 ** (1.5 * u**1.3 + 0.18 * k)
        name = family("creak")[j % 3]
        x = cut(name, p, lo=110, hi=1500 + 2400 * u, hit=True, dur=0.22 - 0.09 * u)
        parts.append((t0, 0.35 + 0.65 * u, x))
        if j % 2 == 0:
            wet, q = take("squish-", j // 2, rng, 0.1)
            y = cut(wet, (0.42 + 0.3 * u) * q, hi=2600, dur=0.3)
            parts.append((t0, 0.6 - 0.25 * u, y))
        t0 += 0.17 - 0.115 * u + rng.uniform(-0.01, 0.015)
        j += 1
    x = layers(dur, *parts)
    return glued(x, 1.2) * np.minimum(1, (dur - np.arange(n) / SR) / 0.01)


def v_skid(e, rng):
    """Cloth feet losing the floor."""
    dur = length(e, 0.2)
    rub = powder(
        rng, swell(dur, 0.1, 0.5), 150, (0.9, 1.5), 200, 3000, "footstep_carpet"
    )
    return layers(
        dur + 0.1,
        (0, 1.0, norm(rub)),
        (0, 0.5, cut("clothBelt2", 0.8, dur=dur, hi=4000)),
    )


def v_tremble(e, rng):
    """As tight as it goes: tiny fast creaks that hardly get louder."""
    dur = length(e, 0.2)
    parts, t0, j = [], 0.0, 0
    while t0 < dur:
        x = cut(
            "creak" + str(1 + j % 3), 1.05 + 0.25 * t0 / dur, lo=500, hit=True, dur=0.05
        )
        parts.append((t0, 0.5 + 0.5 * t0 / dur, x))
        t0 += rng.uniform(0.036, 0.052)
        j += 1
    return layers(dur, *parts)


def v_snap(e, rng):
    """It lets go."""
    return layers(
        0.9,
        (0, 1.0, cut("whip-1", 1.15, hit=True, dur=0.35)),
        (0, 0.9, cut("slap-1", 0.95, hit=True)),
        (0, 0.6, cut("impactPunch_heavy_000", 1.4, hit=True)),
        (0.02, 0.4, cut("spring-1", 0.55, hi=1800, dur=0.3)),
    )


def v_whip(e, rng):
    """Something quick going past."""
    name, p = take("whoosh-1", e["_k"], rng, 0.12)
    dur = float(np.clip(e["n"] / FPS, 0.12, 0.4))
    x = cut("whoosh-3", 1.3 * p, lo=250, hi=5000, a=0.1, dur=dur)
    return x * swell(dur, 0.6, 0.35, 1.5)


def v_slap(e, rng):
    """Wet dough flat on something hard. Every one is a little higher.
    A weak one (v 0.6 or less) just flops."""
    c = climb(e["_k"], e["_K"])
    name, p = take("squish-", e["_k"], rng, 0.03)
    punch, q = take("impactPunch_medium", e["_k"], rng)
    hard = float(np.clip((e["v"] - 0.5) / 0.25, 0, 1))
    x = layers(
        0.7,
        (
            0,
            0.35 + 0.65 * hard,
            cut("slap-1", (0.78 + 0.16 * c) * p, hi=7000, hit=True),
        ),
        (0.001, 0.9, cut(name, (0.62 + 0.14 * c) * p, hi=5000)),
        (0, 0.8, cut(punch, (0.85 + 0.15 * c) * q, hit=True)),
        (0, 0.3 * hard, cut("impactPlate_light_001", 0.6 + 0.12 * c, hi=2200)),
    )
    return glued(x, 1.5)


def v_spin(e, rng):
    """The bowl on its rim: knocks that come faster and flatter until they
    run together."""
    dur = length(e, 0.5)
    parts, t0, gap, j = [], 0.0, 0.17, 0
    while t0 < dur - 0.02:
        u = t0 / dur
        name = "porcelain-1" if j % 2 else "impactPlate_light_00" + str(j % 5)
        x = cut(name, (0.62 if j % 2 else 0.75) + 0.12 * u, hi=5200, dur=0.2)
        parts.append((t0, (1 - 0.72 * u) * rng.uniform(0.85, 1), x))
        gap = max(0.02, 0.17 * (1 - u) ** 0.8)
        t0 += gap
        j += 1
    return layers(dur + 0.2, *parts)


def v_clunk(e, rng):
    """And flat."""
    return layers(
        0.7,
        (0, 1.0, cut("porcelain-5", 0.5, hi=3000, dur=0.36)),
        (0, 0.9, cut("impactPlank_medium_004", 0.95)),
        (0, 0.5, cut("impactPlate_light_003", 0.55, hi=3000)),
    )


# 3. oven
def v_oven(e, rng):
    """A clay oven on the move: stone on stone, very low."""
    dur = length(e, 0.4)

    def one():
        n = int(dur * SR)
        x = np.zeros(n)
        i = 0
        while i < n:
            y = cut("sawing-2", 0.5, a=rng.uniform(0, 1.0), dur=0.9, hi=1300)
            y *= swell(0.9, 0.3, 0.3)[: len(y)]
            m = min(len(y), n - i)
            x[i : i + m] += y[:m]
            i += int(0.55 * SR)
        grit = powder(
            rng, np.full(n, 0.6), 40, (0.6, 1.2), 200, 3600, "footstep_concrete"
        )
        return (norm(x) + 0.5 * norm(grit[:n])) * swell(dur, 0.1, 0.12)

    seat = layers(
        dur + 0.7,
        (dur, 0.9, cut("impactMining_001", 0.8)),
        (dur, 0.7, cut("impactPlate_heavy_002", 0.6, hi=2500)),
        (dur + 0.01, 0.5, cut("footstep_concrete_000", 0.6)),
    )
    return on(wide(one), seat)


def v_fire(e, rng):
    """The fire under everything: a recording, without its wind.
    e["_flares"] (s, strength) makes it livelier for a moment."""
    dur = max(e["n"] / FPS, 0.5)
    n = int(round(dur * SR))
    heat = np.ones(n)
    t = np.arange(n) / SR
    for tf, v in e.get("_flares", ()):
        heat += 1.6 * v * np.exp(-np.maximum(t - tf, 0) / 0.7) * (t >= tf)

    def one():
        a = _loop("campfire-1", n, rng.uniform(0, 4))
        b = _loop("campfire-2", n, rng.uniform(0, 1))
        bed = bp(a, 110, 700)
        snap = hp(b, 900) + 0.8 * hp(a, 1600)
        return norm(bed) * 0.35 * heat**0.5 + norm(snap) * heat

    x = wide(one)
    fin = np.minimum(1.0, 0.25 + 0.75 * t / 0.35)
    fout = np.minimum(1.0, (dur - t) / 0.45)
    return x[:n] * (fin * fout)[:, None]


def _loop(name, n, start):
    x = tape(name)
    f = int(0.08 * SR)
    out = np.zeros(n + len(x))
    i, a = 0, int(start * SR)
    w = np.ones(len(x) - a)
    w[-f:] = np.linspace(1, 0, f)
    out[: len(x) - a] += x[a:] * w
    i = len(x) - a - f
    while i < n:
        w = np.ones(len(x))
        w[:f], w[-f:] = np.linspace(0, 1, f), np.linspace(1, 0, f)
        out[i : i + len(x)] += (x * w)[: len(out) - i]
        i += len(x) - f
    return out[:n]


def v_bake(e, rng):
    """A loaf puffs up on the wall and its crust starts to set."""
    k = e["_k"]
    puff = cut("breath-2", 1.0 + 0.12 * k, lo=400, hi=4000)
    parts = [(0, 0.35, puff), (0, 0.6, cut("pop-1", 0.55 + 0.1 * k, hit=True))]
    for j in range(7):
        t0 = 0.05 + 0.07 * j + rng.uniform(0, 0.04)
        x = cut(
            "twig_snap-1", rng.uniform(0.7, 1.1), lo=900, hi=8000, a=0.02 * j, dur=0.04
        )
        parts.append((t0, rng.uniform(0.2, 0.6), x))
    return layers(0.8, *parts)


def v_crackle(e, rng):
    """Crust ticking as it dries."""
    dur = length(e, 0.3)
    parts, t0 = [], 0.0
    while t0 < dur:
        a = rng.uniform(0, 0.4)
        x = cut("eat-2", rng.uniform(0.9, 1.4), lo=1200, hi=9000, a=a, dur=0.03)
        parts.append((t0, rng.uniform(0.15, 1.0) ** 1.5, x))
        t0 += rng.exponential(0.045) + 0.008
    return layers(dur + 0.1, *parts)


def v_hat(e, rng):
    """A warm loaf lands on his head: a hollow pat, flour giving under it."""
    a, p = take("snow", e["_k"], rng)
    return layers(
        0.7,
        (0, 0.8, cut("impactPunch_medium_003", 1.05 * p, hit=True)),
        (0, 0.7, cut("impactWood_light_001", 0.8 * p, hi=2500)),
        (0, 0.6, cut(a, 0.95 * p, hi=2400)),
        (0.004, 0.25, cut("eat-3", 1.0, lo=900, hi=7000, hit=True, dur=0.12)),
    )


def v_flare(e, rng):
    """The fire jumps at him."""
    x = layers(
        1.3,
        (0, 1.0, cut("matchstick-3", 0.45, hi=6500)),
        (0, 0.7, cut("whoosh-1", 0.5, hi=3600)),
        (0, 0.7, cut("impactSoft_heavy_001", 1.1)),
        (0.05, 0.5, cut("campfire-2", 0.9, lo=700, a=0.85, dur=0.9)),
    )
    t = np.arange(len(x)) / SR
    return glued(x, 1.6) * np.exp(-t / 0.42) * np.minimum(1, (1.3 - t) / 0.3).clip(0)


def v_singe(e, rng):
    """One corner is alight: a small spit and a hiss."""
    dur = length(e, 0.4)
    sizzle = cut("frying_sizzle-2", 1.0, lo=1500, hi=9000, a=1.0, dur=dur)
    return layers(
        dur + 0.3,
        (0, 0.9, cut("matchstick-1", 1.1, lo=300, hi=8000, dur=0.3)),
        (0, 0.35, sizzle * swell(len(sizzle) / SR, 0.05, 0.6)),
    )


def v_blow(e, rng):
    """Pff."""
    return layers(
        0.6,
        (0, 1.0, cut("breath-2", 1.05, lo=300, hi=6000, a=0.03)),
        (0.07, 0.3, cut("hiss-1", 1.0, lo=1500, hi=7000, dur=0.35)),
    )


# 4. home
def v_steam(e, rng):
    """Steam off warm bread."""
    dur = length(e, 0.4)

    def one():
        x = cut(
            "hiss-" + str(1 + rng.integers(3)), 0.85 / max(dur, 0.85), lo=900, hi=5200
        )
        x = np.concatenate([x, np.zeros(max(0, int(dur * SR) - len(x)))])[
            : int(dur * SR)
        ]
        return x * swell(dur, 0.35, 0.6, 1.3)

    return wide(one)


def v_crunch(e, rng):
    """A bite out of a crust. The second one tries to be quiet."""
    k = e["_k"]
    main = ("eat-2", "eat-4", "eat-3")[k % 3]
    x = layers(
        1.0,
        (0, 1.0, cut(main, 0.92, lo=180, hit=True)),
        (0, 0.75, cut("twig_snap-1", 0.75, lo=500, hi=9000, hit=True, dur=0.2)),
        (0.012, 0.6, cut("eat-3", 0.8, lo=300, hit=True, dur=0.4)),
        (0, 0.5, cut("wood_chop-5", 1.2)),
        (0.02, 0.35, cut(family("snow")[k], 1.3, hi=3000)),
    )
    return glued(x, 1.5), 1.0 - 0.15 * min(k, 2)


def v_crumb(e, rng):
    """Crumbs bouncing off the table, fewer and fewer."""
    dur = length(e, 0.1)
    parts, t0, k = [], 0.0, 0
    while t0 < dur:
        g = (1 - 0.7 * t0 / dur) * rng.uniform(0.4, 1.0)
        a = rng.uniform(0.0, 0.25)
        x = cut("eat-2", rng.uniform(1.0, 1.5), lo=900, a=a, dur=0.035)
        name, p = take("impactWood_light", k, rng, 0.1)
        parts += [(t0, g, x), (t0, 0.35 * g, cut(name, 1.9 * p, dur=0.12))]
        t0 += rng.uniform(0.018, 0.06)
        k += 1
    return layers(dur + 0.2, *parts)


def v_gulp(e, rng):
    """Down it goes."""
    return layers(
        0.8,
        (0, 1.0, cut("drink-4", 0.82, hit=True)),
        (0.2, 0.7, cut("drink-5", 0.75, hi=2500, hit=True, dur=0.25)),
        (0.02, 0.2, cut("cloth2", 1.2, lo=200, hit=True)),
    )


def v_tock(e, rng):
    """A baked loaf drops on the pile: hollow, with a crust."""
    name, p = take("impactWood_light", e["_k"] + 1, rng)
    return layers(
        0.6,
        (0, 1.0, cut(name, 0.72 * p, hi=3000)),
        (0, 0.6, cut("impactPunch_medium_003", 1.2 * p, hit=True)),
        (0, 0.45, cut("twig_snap-1", 0.8 * p, lo=700, hi=8000, hit=True, dur=0.08)),
        (0.006, 0.3, cut("eat-3", 1.05 * p, lo=900, hi=7000, hit=True, dur=0.12)),
    )


def v_caption(e, rng):
    """A line of text: two soft bars."""
    lo, hi = CAPTION[e["_scene"] % len(CAPTION)]
    return B.chord(rng, ((lo, 0.8, 0, 0.3), (hi, 1.0, 0.045, 0.4)), 0.9)


#            voice       gain dB  room send
VOICES = {
    "letter": (v_letter, -10, 0.3),
    "push": (v_push, -16, 0.22),
    "bump": (v_bump, -11, 0.28),
    "step": (v_step, -15, 0.18),
    "hop": (v_hop, -17, 0.2),
    "land": (v_land, -11, 0.2),
    "look": (v_look, -22, 0.18),
    "cloth": (v_cloth, -18, 0.18),
    "tip": (v_tip, -14, 0.2),
    "trickle": (v_trickle, -19, 0.15),
    "shake": (v_shake, -11, 0.2),
    "slide": (v_slide, -15, 0.2),
    "drop": (v_drop, -12, 0.2),
    "fwump": (v_fwump, -4, 0.3),
    "rock": (v_rock, -10, 0.25),
    "cloud": (v_cloud, -19, 0.3),
    "settle": (v_settle, -24, 0.25),
    "drift": (v_drift, -19, 0.25),
    "rise": (v_rise, -15, 0.2),
    "creak": (v_creak, -20, 0.2),
    "wake": (v_wake, -16, 0.2),
    "inhale": (v_inhale, -16, 0.15),
    "pop": (v_pop, -10, 0.25),
    "grab": (v_grab, -13, 0.2),
    "stretch": (v_stretch, -14, 0.2),
    "skid": (v_skid, -17, 0.18),
    "tremble": (v_tremble, -20, 0.18),
    "snap": (v_snap, -6, 0.35),
    "whip": (v_whip, -17, 0.25),
    "slap": (v_slap, -7.5, 0.28),
    "spin": (v_spin, -13, 0.28),
    "clunk": (v_clunk, -9, 0.28),
    "oven": (v_oven, -12, 0.3),
    "fire": (v_fire, -21, 0.12),
    "bake": (v_bake, -14, 0.18),
    "crackle": (v_crackle, -21, 0.15),
    "hat": (v_hat, -10, 0.2),
    "flare": (v_flare, -8, 0.35),
    "singe": (v_singe, -15, 0.15),
    "blow": (v_blow, -13, 0.15),
    "steam": (v_steam, -25, 0.2),
    "crunch": (v_crunch, -7, 0.12),
    "crumb": (v_crumb, -23, 0.18),
    "gulp": (v_gulp, -10, 0.15),
    "tock": (v_tock, -9, 0.32),
    "caption": (v_caption, -20, 0.35),
}
CUE_TYPES = set(VOICES)
FIRE_DUCK_DB = -7.0  # how far the fire steps back under everything else
TRIM_DB = 2.0  # most a scene is moved towards the others in loudness


def prepare(scene, index):
    """Sort the cues, count repeats, and find where the phrase resolves."""
    cues = sorted((dict(c) for c in scene["cues"]), key=lambda c: (c["f"], c["type"]))
    unknown = sorted({c["type"] for c in cues} - CUE_TYPES)
    if unknown:
        raise SystemExit(f"sound.py: unknown cue type(s): {', '.join(unknown)}")
    total = {}
    for c in cues:
        c.setdefault("v", 0.7)
        c.setdefault("x", 0.0)
        c.setdefault("n", 8)
        c["_k"] = total.get(c["type"], 0)
        c["_scene"] = index
        total[c["type"]] = c["_k"] + 1
    for c in cues:
        c["_K"] = total[c["type"]]
    # the load falls until it hits the bowl, however long that is
    hits = [c["f"] for c in cues if c["type"] == "fwump"]
    for c in cues:
        if c["type"] == "drop":
            c["n"] = min([h - c["f"] for h in hits if h > c["f"]], default=4)
    gulps = [c["f"] for c in cues if c["type"] == "gulp"]
    after = [c for c in cues if c["type"] == "letter" and gulps and c["f"] >= gulps[-1]]
    if after:
        after[0]["_resolve"] = True
    flares = [c for c in cues if c["type"] == "flare"]
    for c in cues:
        if c["type"] == "fire":
            c["_flares"] = [((f["f"] - c["f"]) / FPS, f["v"]) for f in flares]
    return cues


def window(scenes, index):
    """Seconds a scene may sound for, counted from its start."""
    s = scenes[index]
    dur = s["frames"] / FPS + TAIL
    if index + 1 < len(scenes):
        dur = min(dur, scenes[index + 1]["start"] - s["start"] - GAP)
    return dur


def follower(x, attack=0.004, release=0.16):
    """Peak envelope with a fast rise and slow fall."""
    a = np.abs(x).max(axis=1)
    k = int(attack * SR) | 1
    a = signal.fftconvolve(a, np.ones(k) / k, "same")
    r = np.exp(-1.0 / (release * SR))
    back = signal.lfilter([1 - r], [1, -r], a[::-1])[::-1]
    return np.maximum(a, signal.lfilter([1 - r], [1, -r], np.maximum(a, back)))


def premix_scene(scenes, index, only=None, solo=None, room=True, report=None):
    """One scene before mastering, as long as its window.
    `only` (set of types) and `solo` (cue position after prepare) are for
    checking single voices."""
    scene = scenes[index]
    dur = window(scenes, index)
    n = max(int(round(dur * SR)), SR // 10)
    bus, send = np.zeros((n, 2)), np.zeros((n, 2))
    fire, fire_send = np.zeros((n, 2)), np.zeros((n, 2))
    cues = prepare(scene, index)
    holds = [
        (c["f"], HOLD[c["type"]]) for c in cues if c["type"] in HOLD and c["f"] > 0
    ]
    for pos, c in enumerate(cues):
        typ = c["type"]
        c["_room"] = dur - FADE - c["f"] / FPS
        if only is not None and typ not in only:
            continue
        if solo is not None and pos != solo:
            continue
        if report is not None:
            for hf, hn in holds:
                if hf - hn <= c["f"] < hf:
                    report.append(
                        f"{scene.get('name', index)}: {typ} @f{c['f']:g} falls in "
                        f"the silence before f{hf:g}"
                    )
        fn, gdb, snd = VOICES[typ]
        rng = np.random.default_rng([SEED, 7, index, pos, int(round(c["f"] * 100))])
        x = fn(c, rng)
        rel = 1.0
        if isinstance(x, tuple):
            x, rel = x
        x = edges(norm(np.asarray(x, float)))
        g = rel * float(c["v"]) * 10 ** (gdb / 20.0)
        if typ == "fire":
            B.place(fire, fire_send, x, c["f"] / FPS, c["x"], g, snd)
        else:
            B.place(bus, send, x, c["f"] / FPS, c["x"], g, snd)

    # the fire steps back whenever something else speaks
    if fire.any():
        env = follower(bus)
        duck = 1 - (1 - 10 ** (FIRE_DUCK_DB / 20)) * np.clip(env / 0.05, 0, 1)
        bus += fire * duck[:, None]
        send += fire_send * duck[:, None]

    # held breath before the drop, the snap and each bite
    gate = np.ones(n)
    for hf, hn in holds:
        i1 = min(n, int(round(hf / FPS * SR)))
        i0 = max(0, i1 - int(round(hn / FPS * SR)))
        ia = max(0, i0 - int(HOLD_FADE * SR))
        gate[ia:i0] = np.minimum(
            gate[ia:i0], 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, i0 - ia))
        )
        gate[i0:i1] = 0.0
    # and the end of the scene
    k = min(int(FADE * SR), n)
    gate[n - k :] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, k))
    bus *= gate[:, None]
    send *= gate[:, None]
    if not room:
        return bus
    ir = B.room_ir(np.random.default_rng([SEED, 1000]))
    wet = np.stack(
        [signal.fftconvolve(send[:, c], ir[:, c])[:n] for c in range(2)], axis=1
    )
    mix = bus + 0.9 * wet
    mix = signal.sosfilt(B._sos("high", 27, 2), mix, axis=0)
    mix = signal.sosfilt(B._sos("low", 15000, 1), mix, axis=0)
    mix = mix + 0.3 * signal.sosfilt(B._sos("high", 4000, 1), mix, axis=0)
    return mix * gate[:, None]


_balance = {}


def balance(scenes):
    """Gain per scene, so that one played on its own is about as loud as
    the others. Limited to TRIM_DB either way."""
    key = json.dumps(scenes, sort_keys=True)
    if key not in _balance:
        loud = [B.lufs(premix_scene(scenes, i)) for i in range(len(scenes))]
        mid = float(np.median(loud))
        _balance[key] = [
            10 ** (float(np.clip(mid - l, -TRIM_DB, TRIM_DB)) / 20) for l in loud
        ]
    return _balance[key]


def premix(ev, only=None):
    """All scenes laid out on one timeline, before mastering."""
    global FPS
    FPS = float(ev.get("fps", 24))
    scenes = ev["scenes"]
    for i, s in enumerate(scenes):  # no start given: straight after the last
        if "start" not in s:
            last = scenes[i - 1] if i else None
            s["start"] = last["start"] + last["frames"] / FPS + TAIL + GAP if i else 0.0
    trim = balance(scenes)
    report = []
    for i, s in enumerate(scenes):
        if i + 1 < len(scenes) and window(scenes, i) < s["frames"] / FPS:
            report.append(
                f"{s.get('name', i)}: next scene starts too soon, "
                f"sound is cut {s['frames'] / FPS - window(scenes, i):.2f} s early"
            )
    end = max(s["start"] + window(scenes, i) for i, s in enumerate(scenes))
    mix = np.zeros((int(round(end * SR)) + 1, 2))
    spans = []
    for i, s in enumerate(scenes):
        x = premix_scene(scenes, i, only=only, report=report) * trim[i]
        a = int(round(s["start"] * SR))
        x = x[: len(mix) - a]
        mix[a : a + len(x)] += x
        spans.append((a, a + len(x)))
    return mix, spans, report


def master(mix):
    """The film's mastering chain. If peaks between samples come out over
    the ceiling, the limiter is set lower and it runs again, so the
    loudness stays on target."""
    ceil_db = B.TP_CEIL_DB - 0.35
    for _ in range(5):
        ceil = 10 ** (ceil_db / 20)
        gain, y = 1.0, mix
        for _ in range(8):
            gain *= 10 ** ((B.TARGET_LUFS - B.lufs(y)) / 20)
            y = B.limit(B.softclip(mix * gain), ceil)
            if abs(B.lufs(y) - B.TARGET_LUFS) < 0.01:
                break
        over = 20 * np.log10(B.true_peak(y)) - B.TP_CEIL_DB
        if over <= 0:
            break
        ceil_db -= over + 0.05
    return y, gain


def render(ev):
    mix, spans, report = premix(ev)
    y, _ = master(mix)
    # mastering never adds sound, but make the gaps exact
    keep = np.zeros(len(y), bool)
    for a, b in spans:
        keep[a:b] = True
    y[~keep] = 0.0
    return y, spans, report


def encode(wav, mp3):
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", wav, "-map_metadata", "-1"]
        + ["-fflags", "+bitexact", "-flags:a", "+bitexact"]
        + ["-c:a", "libmp3lame", "-b:a", "128k", mp3],
        check=True,
    )


def main():
    args = sys.argv[1:]
    if args and args[0].endswith(".json"):
        src, args = args[0], args[1:]
    else:
        src = os.path.join(HERE, "events.json")
    if not 1 <= len(args) <= 2:
        raise SystemExit("usage: sound.py [events.json] out.wav [out.mp3]")
    with open(src) as fh:
        ev = json.load(fh)
    y, spans, report = render(ev)
    B.write_wav24(args[0], y)
    print(
        f"wrote {args[0]}: {len(y) / SR:.3f} s, {B.lufs(y):.2f} LUFS, "
        f"true peak {20 * np.log10(B.true_peak(y)):.2f} dBTP"
    )
    for s, (a, b) in zip(ev["scenes"], spans):
        print(
            f"  {s.get('name', '?'):<10} {a / SR:7.3f} to {b / SR:7.3f} s"
            f"  {B.lufs(y[a:b]):6.2f} LUFS"
        )
    for r in report:
        print("  " + r)
    if len(args) == 2:
        encode(args[0], args[1])
        print(f"wrote {args[1]}")


if __name__ == "__main__":
    main()
