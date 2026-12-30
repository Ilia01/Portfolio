#!/usr/bin/env python
"""Soundtrack for the shoti film: four scenes, one file.

    python sound.py [events.json] out.wav [out.mp3]

events.json: { "fps": 24, "scenes": [{ "name", "start", "frames", "cues" }] }
A cue is { f, type, v?, x?, n?, i? }, the types are the ones in cues.md.
Each scene is mixed on its own, starts at its "start" second and has faded
out 0.3 s before the next one begins.

Everything is synthesised, seeded and deterministic. The room, the tuning
(D major) and the mastering come from ../film-sound/sound.py.
48 kHz stereo 24-bit, about -18.5 LUFS integrated, true peak <= -1 dBTP.
"""

import importlib.util
import json
import os
import subprocess
import sys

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
SR, TAU, SEED = B.SR, B.TAU, B.SEED
tt, phase, lp, hp, bp = B.tt, B.phase, B.lp, B.hp, B.bp
swept, ad, edges, stereo, grain, mtof = (
    B.swept,
    B.ad,
    B.edges,
    B.stereo,
    B.grain,
    B.mtof,
)

FPS = 24.0
GAP = 0.3  # s of silence kept before the next scene
TAIL = 0.45  # s the page lets a scene ring on after its last frame
FADE = 0.2  # s fade at the end of a scene's window
HOLD = {"snap": 2.0, "crunch": 2.5}  # frames of silence before these
HOLD_FADE = 0.03  # s fade into that silence

# The letters spell D4 F#4 A4 C#5 and stop on the leading tone.
# D5 only arrives after the gulp.
PHRASE = [62, 66, 69, 73]
LADDER = [50, 54, 57, 59, 62, 64, 66, 69, 71, 74]  # D major, no fourth
# what a caption leaves in the air, scene by scene
CAPTION = [(69, 76), (67, 76), (69, 73)]
# The proud beat in the oven scene has no cue of its own. He puffs up after
# dusting his hands and bounces twice: this many frames after the second
# dusting step, a note of the phrase each. The loaf dropping off the wall,
# this many frames before it lands on him (the weak slap), cuts the second short.
SMUG = ((11, 69), (17, 73))
SMUG_CUT = 6
# A letter falls on the page's "bounce.out" over 22 frames and the cue is
# its first touch. The smaller touches come this many frames later: (frames, strength)
BOUNCES = ((8, 0.3), (12, 0.12))


def norm(x):
    return x / (np.abs(x).max() + 1e-12)


def modes(t, spec):
    """Sum of decaying partials: (Hz, level, decay s, phase)."""
    return sum(a * np.sin(TAU * f * t + p) * np.exp(-t / d) for f, a, d, p in spec)


def ring(x, f, q=12.0):
    """One resonance."""
    b, a = signal.iirpeak(f, q, fs=SR)
    return signal.lfilter(b, a, x)


def bursts(rng, n, idx, amp, dec, lo, hi=None):
    """Short bursts of fresh noise at samples idx, each with its own decay."""
    env = np.zeros(n)
    idx = np.asarray(idx, int)
    ok = (idx >= 0) & (idx < n)
    np.add.at(env, idx[ok], np.broadcast_to(amp, idx.shape)[ok])
    k = np.exp(-tt(7 * dec) / dec)
    env = signal.fftconvolve(env, k)[:n]
    x = rng.standard_normal(n) * env
    return hp(x, lo) if hi is None else bp(x, lo, hi)


def scatter(rng, n, rate):
    """Sample positions of random events, rate (per s) may be an array."""
    return np.nonzero(rng.random(n) < np.broadcast_to(rate, (n,)) / SR)[0]


def at(x, y, t0, g=1.0):
    """Add y into x starting t0 seconds in."""
    i = int(round(t0 * SR))
    y = y[: max(0, len(x) - i)]
    x[i : i + len(y)] += g * y
    return x


def climb(k, total):
    """Where the k-th of `total` repeats sits, 0 to 1."""
    return k / max(total - 1, 1)


# voices
# Each returns mono or stereo, or (sound, level). e["_k"] counts earlier
# cues of the same type in the scene, e["_K"] is how many there are.
def v_letter(e, rng):
    """Wooden letter on a rubber foot: weight, then its note.
    Its later bounces are the same note, tapped."""
    v = e["v"]
    i = int(e.get("i", e["_k"]))
    m = PHRASE[i] if 0 <= i < len(PHRASE) else B.note_midi(i)
    last = i == len(PHRASE) - 1
    if e.get("_bounce"):
        t = tt(0.5)
        x = B.pluck(mtof(m), 0.5, rng, bright=0.7, decay=0.12 + 0.2 * v)
        x += 0.5 * modes(
            t, ((230 + 22 * i, 1.0, 0.02, 0.3), (612 + 40 * i, 0.6, 0.01, 1.2))
        )
        tick = bp(rng.standard_normal(len(t)), 700, 2600) * np.exp(-t / 0.003)
        return x + 0.3 * norm(tick), 1.0
    x = B.boing(m, rng, dur=1.25 if last else 0.95, depth=2.0 + 0.35 * i)
    t = tt(len(x) / SR)
    x = norm(x)
    if last:  # the hanging note rings a little longer, with its fifth above
        x += 0.5 * B.pluck(mtof(m), len(x) / SR, rng, bright=0.7, decay=0.6)
        x += 0.1 * B.pluck(mtof(m + 7), len(x) / SR, rng, bright=0.5, decay=0.4)
    thud = norm(B.v_thud(dict(v=v, small=v < 0.45), rng))
    block = modes(t, ((230 + 22 * i, 1.0, 0.03, 0.3), (612 + 40 * i, 0.5, 0.016, 1.2)))
    x = at(x, thud, 0, 0.75 * v)
    return x + 0.4 * v * block


def v_slide(e, rng):
    """Clay bowl pushed over wood: chattering scrape, ends on a small tok."""
    dur = max(e["n"] / FPS, 0.12)
    t = tt(dur + 0.3)
    n = len(t)
    u = np.minimum(t / dur, 1.0)
    speed = (1 - u) ** 1.25
    rate = (22 + 95 * speed) * (1 + 0.2 * lp(rng.standard_normal(n), 9) * 6)
    saw = (np.cumsum(np.maximum(rate, 4)) / SR) % 1.0
    chat = np.exp(-saw * 5.0)
    exc = rng.standard_normal(n) * (0.25 + 0.75 * chat) * speed**0.6
    exc *= np.minimum(t / 0.002, 1.0)
    clay = (
        ring(exc, 760, 9)
        + 0.7 * ring(exc, 1240, 11)
        + 0.5 * ring(exc, 2010, 12)
        + 0.3 * ring(exc, 2950, 10)
    )
    grit = bp(exc, 1800, 5200) * grain(rng, n, 90, 1.5)
    wood = bp(exc, 110, 420)
    x = norm(clay) + 0.3 * norm(grit) + 0.55 * norm(wood)
    # the scuff as it starts moving
    x += 0.5 * norm(bp(rng.standard_normal(n), 500, 2600)) * np.exp(-t / 0.012)
    tk = tt(0.28)
    tok = modes(
        tk,
        (
            (412, 1.0, 0.045, 0.0),
            (1010, 0.6, 0.022, 0.8),
            (1688, 0.35, 0.012, 1.7),
            (118, 0.7, 0.04, 0.0),
        ),
    )
    tok += 0.4 * norm(bp(rng.standard_normal(len(tk)), 900, 4000)) * np.exp(-tk / 0.002)
    return at(x, tok, dur, 0.55)


def v_hop(e, rng):
    """Cloth leaving the table with a small springy lift."""
    t = tt(0.26)
    n = len(t)
    k = e["_k"]
    f = mtof(57 + 2 * (k % 3)) * 2 ** (1.1 * np.minimum(t / 0.13, 1.0) ** 0.6)
    ph = phase(f)
    spring = (np.sin(ph) + 0.3 * np.sin(2 * ph)) * ad(t, 0.004, 0.06)
    cloth = bp(rng.standard_normal(n), 320, 2400) * (
        np.exp(-t / 0.011) + 0.4 * ad(np.maximum(t - 0.028, 0), 0.004, 0.014)
    )
    air = swept(rng, n, 500 * 2 ** (2.0 * (t / t[-1]) ** 0.7), 500) * ad(t, 0.02, 0.07)
    kick = np.sin(phase(95 + 80 * np.exp(-t / 0.02))) * np.exp(-t / 0.035)
    return norm(cloth) + 0.45 * spring + 0.3 * air + 0.5 * kick


def v_land(e, rng):
    """Sack of flour coming down: soft weight and a puff."""
    v = e["v"]
    t = tt(0.5)
    n = len(t)
    thud = B.v_thud(dict(v=v, small=v < 0.45), rng)
    x = at(np.zeros(n), norm(thud), 0)
    floomp = bp(rng.standard_normal(n), 140, 700) * ad(t, 0.003, 0.04)
    puff = lp(swept(rng, n, 700 + 1500 * np.exp(-t / 0.09), 1700), 5200, 4) * ad(
        t, 0.014, 0.1
    )
    return x + 0.6 * norm(floomp) + (0.25 + 0.4 * v) * norm(puff)


def v_step(e, rng):
    """One cloth foot: the sack's weight coming down, a brush of cloth, and
    the floor answering with a small thud. Left and right are not the same
    foot. Light ones (v 0.4 or less) are pats of the hand, with no floor."""
    t = tt(0.2)
    n = len(t)
    odd = e["_k"] % 2
    floor = float(np.clip((e["v"] - 0.4) / 0.2, 0, 1))
    f0 = (124 if odd else 104) * rng.uniform(0.97, 1.03)
    body = np.sin(phase(f0 * (1 + 0.7 * np.exp(-t / 0.012)))) * np.exp(-t / 0.03)
    body = np.tanh(1.8 * body)
    pat = bp(rng.standard_normal(n), 300, 1700 if odd else 1400) * np.exp(-t / 0.014)
    # cloth settling over the foot
    brush = swept(rng, n, (900 if odd else 760) + 500 * np.exp(-t / 0.03), 700)
    brush *= ad(np.maximum(t - 0.012, 0), 0.01, 0.03 if odd else 0.038) * (t >= 0.012)
    toe = bp(rng.standard_normal(n), 900, 3200) * ad(
        np.maximum(t - 0.03, 0), 0.003, 0.009
    )
    board = modes(
        t,
        (
            (86 if odd else 78, 1.0, 0.045, 0.0),
            (212 if odd else 188, 0.8, 0.03, 0.6),
            (430 if odd else 395, 0.35, 0.016, 1.4),
        ),
    ) * np.minimum(t / 0.002, 1.0)
    return (
        norm(pat)
        + 0.4 * body
        + 0.45 * norm(brush)
        + 0.22 * norm(toe) * (t >= 0.03)
        + 0.75 * floor * np.tanh(1.5 * norm(board))
    )


def v_look(e, rng):
    """Head turn in cloth, and a small 'hm?'."""
    t = tt(0.26)
    n = len(t)
    k = e["_k"]
    u = t / t[-1]
    turn = swept(rng, n, 650 + 1100 * np.minimum(t / 0.07, 1.0), 800) * ad(
        t, 0.0015, 0.03
    )
    back = swept(rng, n, 1500 - 500 * u, 700) * ad(
        np.maximum(t - 0.085, 0), 0.006, 0.03
    )
    back *= t >= 0.085
    # second looks ask a little higher
    m = [78, 81, 83, 86][k % 4]
    td = np.maximum(t - 0.05, 0)
    f = mtof(m) * 2 ** ((-2.0 + 2.6 * np.minimum(td / 0.09, 1.0) ** 0.8) / 12)
    hm = np.sin(phase(f)) * ad(td, 0.012, 0.05) * (t >= 0.05)
    return norm(turn) + 0.55 * norm(back) + 0.4 * hm


def v_shake(e, rng):
    """One shake: the flour hits one side of the sack, then the other.
    Each shake finds less flour and more cloth."""
    t = tt(0.3)
    n = len(t)
    c = climb(e["_k"], e["_K"])
    full = 1.0 - 0.8 * c
    gap = 0.062 - 0.012 * c
    fc = 520 + 900 * c
    x = np.zeros(n)
    for t0, a in ((0.0, 1.0), (gap, 0.55)):
        td = np.maximum(t - t0, 0)
        mass = bp(rng.standard_normal(n), fc * 0.55, fc * 2.6) * ad(
            td, 0.003, 0.016 + 0.022 * full
        )
        mass = lp(mass, 3800 + 1200 * c, 4)
        thump = np.sin(phase((88 + 30 * c) * (1 + 0.8 * np.exp(-td / 0.014))))
        thump *= np.exp(-td / (0.02 + 0.03 * full))
        x += a * (norm(mass) + 0.8 * full * thump) * (t >= t0)
    flap = bp(rng.standard_normal(n), 900, 3000) * (
        ad(np.maximum(t - 0.02, 0), 0.002, 0.008) * (t >= 0.02)
    )
    # the seam creaks more as the sack empties
    sq = np.sin(phase(mtof(74 + 2 * e["_k"]) * (1 + 0.04 * np.sin(TAU * 38 * t))))
    sq *= ad(t, 0.01, 0.035)
    return x + (0.2 + 0.25 * c) * norm(flap) + (0.05 + 0.1 * c) * sq, 1.0 - 0.2 * c


def v_pour(e, rng):
    """One heavy ribbon of flour: a soft rush as it falls, then a dull wide
    'fff' while it lands in the bowl. On the page the head of the ribbon
    reaches the pile a frame after the cue and the last of it two frames
    before f + n. Later ribbons are thinner. A very short or weak one is
    a single puff."""
    v = e["v"]
    if e["n"] <= 3 or v < 0.25:
        t = tt(0.16)
        n = len(t)
        x = swept(rng, n, 1500 - 600 * t / t[-1], 1300) * ad(t, 0.006, 0.03)
        return lp(norm(x), 5000, 4), 0.6
    c = climb(e["_k"], e["_K"])
    hit = 1 / FPS
    end = max((e["n"] - 2) / FPS, hit + 0.08)
    t = tt(end + 0.45)
    n = len(t)
    # the fall: airy, sliding down a little as it goes
    fall_env = np.minimum(t / 0.02, 1.0) ** 1.5 * np.exp(-np.maximum(t - end, 0) / 0.03)
    fall = swept(rng, n, 1900 + 400 * c - 400 * np.minimum(t / end, 1.0), 1400)
    fall *= fall_env * (0.6 + 0.4 * grain(rng, n, 30, 1.0))
    # the landing: swells in, holds while it keeps coming, breathes out
    td = np.maximum(t - hit, 0)
    land_env = np.minimum(td / 0.06, 1.0) ** 1.3 * np.exp(
        -np.maximum(t - end, 0) / (0.13 - 0.04 * c)
    )
    land_env *= 0.75 + 0.25 * grain(rng, n, 12, 1.0)
    lo, hi = 240 + 160 * c, 1700 + 500 * c
    out = np.zeros((n, 2))
    for ch in range(2):
        fff = bp(rng.standard_normal(n), lo, hi) + 0.5 * bp(
            rng.standard_normal(n), 140 + 60 * c, 420
        ) * (1 - 0.6 * c)
        out[:, ch] = lp(fff, 3600, 4) * land_env
    out /= np.abs(out).max() + 1e-12
    # the bowl hums faintly under the first of it
    bowl = ring(out.mean(axis=1), 600, 6) * np.exp(-td / 0.15)
    mid = lp(0.3 * norm(fall), 4400, 4) + 0.12 * norm(bowl)
    return 0.85 * out + mid[:, None], 1.0 - 0.3 * c


def v_sigh(e, rng):
    """Empty: the air goes out of him on a falling note."""
    dur = max(e["n"] / FPS, 0.3)
    t = tt(dur + 0.4)
    n = len(t)
    u = np.minimum(t / dur, 1.0)
    f = mtof(73) * 2 ** (-(14 * u**0.8 + 0.25 * np.sin(phase(5.5 - 3 * u)) * u) / 12)
    ph = phase(f)
    tone = np.sin(ph) + 0.25 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)
    env = np.minimum(t / 0.003, 1.0) * (1 - u) ** 0.8
    air = swept(rng, n, f * 2.5, 600) + 0.5 * swept(rng, n, 500 + 900 * (1 - u), 500)
    air *= 0.6 + 0.4 * grain(rng, n, 16, 1.0)
    x = (0.5 * tone + 0.6 * air) * env
    # he folds over the rim
    td = tt(0.2)
    fold = bp(rng.standard_normal(len(td)), 220, 1300) * np.exp(-td / 0.022)
    fold = norm(fold) + 0.6 * np.sin(phase(80 + 50 * np.exp(-td / 0.03))) * np.exp(
        -td / 0.05
    )
    x = at(norm(x), fold, dur, 0.4)
    # and one last bit of flour finds its way out, two frames on
    tp = tt(0.14)
    puff = swept(rng, len(tp), 1500 - 600 * tp / tp[-1], 1300) * ad(tp, 0.005, 0.028)
    return at(x, lp(norm(puff), 5000, 4), dur + 2 / FPS, 0.3)


def v_plop(e, rng):
    """Wet dough on wood: dull weight, a smack, and the surface sticking.
    Smaller ones stacking up climb a step each."""
    v = e["v"]
    k = e["_k"]
    t = tt(0.42)
    n = len(t)
    big = v >= 0.7
    step = 0 if big else LADDER[min(k, len(LADDER) - 1)] - 50
    f0 = (72 if big else 92) * 2 ** (step / 24)
    body = np.sin(phase(f0 * (1 + 1.1 * np.exp(-t / 0.028)))) * np.exp(
        -t / (0.11 if big else 0.06)
    )
    body = np.tanh(2.2 * body)
    whump = bp(rng.standard_normal(n), 170, 700) * ad(t, 0.003, 0.05 if big else 0.03)
    smack = bp(rng.standard_normal(n), 600, 3200) * np.exp(-t / 0.009)
    # it spreads: a short downward squelch
    fs = (950 if big else 1250) * 2 ** (step / 24) * np.exp(-t / 0.07) + 260
    squelch = swept(rng, n, fs, 380) * ad(np.maximum(t - 0.012, 0), 0.012, 0.045)
    # and sticks: wet ticks just after
    idx = scatter(rng, n, 420 * np.exp(-np.maximum(t - 0.03, 0) / 0.045) * (t > 0.03))
    stick = bursts(rng, n, idx, rng.uniform(0.3, 1.0, len(idx)), 0.0012, 1400, 4200)
    tone = modes(
        t, ((mtof(50 + step), 1.0, 0.07, 0.0), (mtof(62 + step), 0.4, 0.04, 1.0))
    )
    x = (
        0.4 * body
        + 1.0 * norm(whump)
        + 0.7 * norm(smack)
        + 0.8 * norm(squelch)
        + 0.3 * norm(stick)
        + (0.3 if big else 0.5) * tone
    )
    return np.tanh(1.4 * norm(x))


def v_jiggle(e, rng):
    """Dough settling: a slow fat wobble."""
    dur = max(e["n"] / FPS, 0.25)
    t = tt(dur)
    n = len(t)
    u = t / dur
    rate = 10.5 - 4.0 * u
    w = np.sin(phase(rate))
    dec = np.exp(-t / (dur * 0.38))
    f = mtof(50) * 2 ** (2.6 * dec * w / 12)
    ph = phase(f)
    x = 0.7 * np.sin(ph) + 0.7 * np.sin(2 * ph) + 0.45 * np.sin(3 * ph)
    x += 0.15 * np.sin(5 * ph)
    x *= (0.45 + 0.55 * np.abs(w)) * dec * np.minimum(t / 0.0015, 1.0)
    wet = swept(rng, n, 700 + 350 * w, 500) * np.abs(w) ** 2 * dec
    return lp(x, 1800) + 0.22 * wet


def v_grab(e, rng):
    """Cloth closing on dough."""
    x = norm(B.v_grab(e, rng))
    t = tt(len(x) / SR)
    n = len(t)
    sq = swept(rng, n, 480 + 1000 * np.minimum(t / 0.07, 1.0) ** 0.7, 420)
    sq *= ad(np.maximum(t - 0.008, 0), 0.012, 0.03)
    return x + 0.6 * norm(sq)


def v_stretch(e, rng):
    """Dough pulled out: a rubbery groan that climbs, creaks and shivers.
    Each pull starts above where the last one started. It stops dead."""
    dur = max(e["n"] / FPS, 0.1)
    k = e["_k"]
    t = tt(dur)
    n = len(t)
    u = t / dur
    far = min(e["n"] / 30.0, 1.0)  # a long pull goes further
    semis = 47 + 5 * k + (6 + k + 3 * far) * u**1.3
    shiver = (0.02 + 0.015 * far * u**2) * (0.3 + u) * np.sin(phase(9 + 4 * k + 14 * u))
    f = mtof(semis) * (1 + shiver)
    ph = phase(f)
    x = sum(np.sin(j * ph) / j for j in range(1, 10))
    form = 520 * 2 ** ((5 * k + 6 * u) / 12)
    x = bp(x, 420, 1500) * 1.4 + ring(x, float(np.mean(form)), 5) + 0.35 * np.sin(ph)
    x *= 1 - 0.5 * u * (0.5 + 0.5 * np.sin(phase(20 + 6 * k + 18 * u)))
    # fibres letting go one by one, faster as it tightens
    rate = (9 + 5 * k) * 2 ** ((1.6 + 0.7 * far) * u)
    saw = (np.cumsum(rate) / SR) % 1.0
    idx = np.nonzero(np.diff(saw) < 0)[0]
    creak = bursts(rng, n, idx, rng.uniform(0.4, 1.0, len(idx)), 0.003, 900, 3000)
    grip = bursts(rng, n, [0], [1.0], 0.005, 600, 2600)
    wet = swept(rng, n, 900 + 700 * u, 600) * grain(rng, n, 40, 1.0)
    # near the end it starts to sing, thin and high
    thin = ring(np.sign(np.sin(ph)), float(mtof(semis[-1] + 24)), 9) * u**3 * far
    x = (
        norm(x)
        + 0.7 * norm(creak) * (0.3 + 0.7 * u)
        + 0.12 * norm(wet)
        + 0.3 * norm(thin)
    )
    x *= (0.22 + 0.78 * u**1.2) * np.minimum(t / 0.004, 1.0)
    return x + 0.4 * norm(grip), 0.8 + 0.1 * k


def v_snap(e, rng):
    """It lets go: a crack, the end whipping back, the dough thrumming."""
    t = tt(0.7)
    n = len(t)
    crack = bp(rng.standard_normal(n), 1400, 5200) * (
        np.exp(-t / 0.0022) + 0.25 * np.exp(-t / 0.02)
    )
    whip = np.sin(phase(300 + 2500 * np.exp(-t / 0.012))) * np.exp(-t / 0.03)
    w = np.sin(phase(13 + 6 * np.minimum(t / 0.3, 1)))
    f = mtof(50) * 2 ** ((3.2 * np.exp(-t / 0.16) * w - 9 * np.exp(-t / 0.02)) / 12)
    ph = phase(f)
    thrum = np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.28 * np.sin(3 * ph)
    thrum += 0.12 * np.sin(4 * ph)
    thrum *= (1 + 0.3 * np.exp(-t / 0.16) * w) * ad(t, 0.003, 0.2)
    slap = bp(rng.standard_normal(n), 400, 2600) * np.exp(-t / 0.016)
    x = 1.0 * norm(crack) + 0.9 * whip + 0.4 * thrum + 0.7 * norm(slap)
    return np.tanh(1.5 * norm(x))


def v_tumble(e, rng):
    """Thrown clear, he turns over in the air: cloth flapping round, fast
    then slower, under a small falling 'whee'. The landings are cues of
    their own."""
    dur = max(e["n"] / FPS, 0.2)
    t = tt(dur)
    n = len(t)
    u = t / dur
    count = max(3, int(round(e["n"] / 2.2)))
    x = np.zeros(n)
    for j in range(count):
        t0 = dur * (1 - np.sqrt(1 - j / count))  # even turns of a slowing spin
        tb = tt(0.09)
        flap = bp(rng.standard_normal(len(tb)), 380, 2400 - 120 * j) * np.exp(
            -tb / 0.011
        )
        low = np.sin(phase((210 - 9 * j) * (1 + 0.5 * np.exp(-tb / 0.01)))) * np.exp(
            -tb / 0.022
        )
        at(x, norm(flap) + 0.5 * low, t0, 0.93**j * rng.uniform(0.85, 1.0))
    speed = 1 - u
    air = swept(rng, n, 500 + 1500 * speed, 600) * (0.25 + 0.75 * speed) ** 1.5
    f = mtof(86) * 2 ** (-(9 * u**0.7 + 0.3 * np.sin(phase(11 - 5 * u))) / 12)
    whee = np.sin(phase(f)) * np.sin(np.pi * np.minimum(u * 1.15, 1.0)) ** 0.7
    fade = np.minimum(1.0, (dur - t) / 0.05)
    return (x + 0.3 * air + 0.16 * whee) * fade


def v_rise(e, rng):
    """The oven shoulders up through the floor: stone grinding on stone,
    grit falling, and a heavy seat when it stops."""
    dur = max(e["n"] / FPS, 0.3)
    t = tt(dur + 0.9)
    n = len(t)
    u = np.minimum(t / dur, 1.0)
    on = (t < dur) * np.minimum(t / 0.004, 1.0)
    push = (0.55 + 0.45 * np.sin(np.pi * u) ** 0.5) * on
    rate = (13 + 12 * u) * (1 + 0.3 * lp(rng.standard_normal(n), 7) * 7)
    saw = (np.cumsum(np.maximum(rate, 3)) / SR) % 1.0
    chat = np.exp(-saw * 4.0)
    exc = rng.standard_normal((n, 2)) * ((0.2 + 0.8 * chat) * push)[:, None]
    stone = np.stack(
        [
            ring(exc[:, c], 196 * (1 + 0.1 * c), 5)
            + 0.8 * ring(exc[:, c], 330 * (1 - 0.05 * c), 6)
            + 0.6 * ring(exc[:, c], 520, 5)
            + 0.4 * ring(exc[:, c], 880, 6)
            for c in range(2)
        ],
        axis=1,
    )
    grit = bp(exc, 900, 3600) * grain(rng, n, 50, 2.0)[:, None]
    low = bp(rng.standard_normal(n), 38, 130) * push
    low = np.tanh(2.0 * norm(low))
    # loose bits: thick at the start, a few after it seats
    dens = 55 * np.exp(-t / (dur * 0.5)) * (t < dur) + 30 * np.exp(
        -np.maximum(t - dur, 0) / 0.18
    ) * (t >= dur)
    peb = np.zeros((n, 2))
    for c in range(2):
        idx = scatter(rng, n, dens)
        peb[:, c] = bursts(
            rng, n, idx, rng.uniform(0.2, 1.0, len(idx)) ** 2, 0.0015, 1300, 5200
        )
    crack = bp(rng.standard_normal(n), 350, 3000) * np.exp(-t / 0.014)
    x = (
        1.0 * stone / np.abs(stone).max()
        + 0.3 * grit / np.abs(grit).max()
        + 0.3 * peb / (np.abs(peb).max() + 1e-9)
        + (0.3 * low + 0.6 * norm(crack))[:, None]
    )
    ts = tt(0.85)
    seat = norm(B.v_thud(dict(v=1.0), rng))
    seat = at(np.zeros(len(ts)), seat, 0)
    seat += 0.7 * modes(
        ts,
        (
            (98, 1.0, 0.14, 0.0),
            (147, 0.7, 0.11, 0.6),
            (233, 0.6, 0.07, 1.4),
            (392, 0.35, 0.045, 0.2),
            (610, 0.2, 0.03, 2.2),
        ),
    )
    seat = np.tanh(1.6 * norm(seat))
    i = int(round(dur * SR))
    m = min(len(seat), n - i)
    x[i : i + m] += 0.9 * seat[:m, None]
    return x


def v_whoosh(e, rng):
    """A loaf of dough through the air. Later throws are quicker and higher."""
    c = climb(e["_k"], e["_K"])
    dur = 0.24 - 0.07 * c
    t = tt(dur)
    n = len(t)
    u = t / dur
    fc = (520 + 260 * c) * 2 ** ((2.3 + 0.5 * c) * u**0.8)
    env = (
        np.minimum(t / 0.012, 1.0)
        * np.sin(np.pi * np.minimum(u * 0.85 + 0.15, 1)) ** 0.8
    )
    x = swept(rng, n, fc, 600 + 300 * c) * env
    x *= 1 - 0.4 * (0.5 + 0.5 * np.sin(TAU * (26 + 8 * c) * t))
    low = bp(rng.standard_normal(n), 150, 420) * ad(t, 0.004, 0.035)
    return x + 0.35 * norm(low) * np.abs(x).max()


def v_slap(e, rng):
    """Wet dough flat on the hot clay wall: smack, stick, and the oven
    answering like a pot. The pot note climbs with every loaf.
    A weak one (v 0.6 or less) has missed the wall and just flops."""
    k = e["_k"]
    wall = float(np.clip((e["v"] - 0.6) / 0.15, 0, 1))
    t = tt(0.5)
    n = len(t)
    f0 = mtof(LADDER[min(k, len(LADDER) - 1)])
    smack = bp(rng.standard_normal(n), 500, 5200) * np.exp(-t / 0.006)
    td = np.maximum(t - 0.008, 0)
    flat = bp(rng.standard_normal(n), 350, 2600) * np.exp(-td / 0.012) * (t >= 0.008)
    idx = scatter(rng, n, 500 * np.exp(-np.maximum(t - 0.02, 0) / 0.035) * (t > 0.02))
    stick = bursts(rng, n, idx, rng.uniform(0.3, 1.0, len(idx)), 0.001, 1500, 4800)
    body = np.sin(phase(74 * 2 ** (k / 12) * (1 + 1.2 * np.exp(-t / 0.02))))
    body = np.tanh(2.0 * body * np.exp(-t / 0.05))
    pot = modes(
        t,
        (
            (f0, 1.0, 0.11, 0.0),
            (f0 * 2.0, 0.35, 0.06, 0.7),
            (f0 * 2.76, 0.3, 0.035, 1.3),
            (f0 * 5.4, 0.12, 0.014, 0.4),
        ),
    ) * np.minimum(t / 0.0015, 1.0)
    air = bp(rng.standard_normal(n), f0 * 1.6, f0 * 3.2) * ad(t, 0.004, 0.05)
    x = (
        1.0 * norm(smack)
        + 0.7 * norm(flat)
        + 0.3 * norm(stick)
        + 0.35 * body
        + wall * (0.75 * pot + 0.25 * norm(air))
    )
    if wall < 1:
        sag = np.sin(phase(95 + 330 * np.exp(-t / 0.045))) * ad(t, 0.004, 0.055)
        flop = bp(rng.standard_normal(n), 250, 1500) * np.exp(-t / 0.02)
        x = x + (1 - wall) * (0.5 * sag + 0.6 * norm(flop))
    return np.tanh(1.3 * norm(x)), 0.85 + 0.15 * climb(k, e["_K"])


def v_flare(e, rng):
    """The fire jumps: a soft boom, a rush upwards, sparks."""
    t = tt(1.2)
    n = len(t)
    fc = 300 + 1700 * ad(t, 0.07, 0.3)
    env = np.minimum(t / 0.003, 1.0) * (
        0.35 * np.exp(-t / 0.03) + ad(t, 0.06, 0.26) + 0.12 * np.exp(-t / 0.5)
    )
    flick = 0.7 + 0.3 * grain(rng, n, 28, 1.0)
    m = swept(rng, n, fc, 1700) * env * flick
    s = swept(rng, n, fc * 1.25, 1700) * env * flick
    boom = np.sin(phase(52 + 60 * np.exp(-t / 0.05))) * ad(t, 0.004, 0.16)
    boom = np.tanh(2.5 * boom)
    whump = bp(rng.standard_normal(n), 120, 600) * ad(t, 0.004, 0.1)
    idx = scatter(rng, n, 90 * np.exp(-t / 0.3))
    spark = bursts(rng, n, idx, rng.uniform(0.2, 1.0, len(idx)) ** 2, 0.0009, 1800)
    m = norm(m) + 0.35 * boom + 0.6 * norm(whump) + 0.35 * norm(spark)
    return stereo(np.tanh(1.4 * norm(m)), norm(s), 0.6)


def v_fire(e, rng):
    """Fire under the oven: a low breathing bed and dry crackle on top.
    e["_flares"] (s, strength) makes it livelier for a moment."""
    dur = max(e["n"] / FPS, 0.5)
    t = tt(dur)
    n = len(t)
    heat = np.ones(n)
    for tf, v in e.get("_flares", ()):
        heat += 0.9 * v * np.exp(-np.maximum(t - tf, 0) / 0.8) * (t >= tf)
    breath = 0.6 + 0.4 * grain(rng, n, 5, 1.0)
    out = np.zeros((n, 2))
    for c in range(2):
        bed = bp(rng.standard_normal(n), 70, 420) * breath
        bed += 0.45 * bp(rng.standard_normal(n), 420, 1500) * grain(rng, n, 14, 1.5)
        bed /= np.std(bed)
        idx = scatter(rng, n, 16 * heat)
        amp = np.minimum(rng.lognormal(-1.2, 0.9, len(idx)), 2.5)
        snap = lp(bursts(rng, n, idx, amp, 0.0007, 1700), 9000)
        idx = scatter(rng, n, 2.2 * heat)
        pop = bursts(rng, n, idx, rng.uniform(0.6, 1.4, len(idx)), 0.003, 700, 3600)
        out[:, c] = 0.3 * bed * heat**0.5 + 2.2 * snap + 1.6 * pop
    # catching: a crackle right where it starts
    first = bursts(rng, n, [0, int(0.021 * SR)], [1.6, 0.9], 0.0012, 1500)
    out += 2.2 * first[:, None]
    rms = np.sqrt(np.mean(out**2))
    out = np.tanh(out / (7 * rms)) * 7 * rms
    fin = np.minimum(1.0, 0.25 + 0.75 * t / 0.35)
    fout = np.minimum(1.0, (dur - t) / 0.45)
    return out * (fin * fout)[:, None]


def v_singe(e, rng):
    """A corner catches: a spit and a bright hiss that outlasts the flare's bang."""
    t = tt(0.6)
    n = len(t)
    spit = hp(rng.standard_normal(n), 2500) * np.exp(-t / 0.0015)
    hiss = bp(rng.standard_normal(n), 3200, 9000) * grain(rng, n, 420, 2.0)
    hiss *= ad(t, 0.006, 0.13) + 0.25 * np.exp(-t / 0.22)
    mid = swept(rng, n, 2300 + 800 * t / t[-1], 900) * ad(t, 0.008, 0.09)
    return 0.8 * norm(spit) + norm(hiss) + 0.45 * norm(mid)


def loaf_notes(count):
    """The loaves land on the letters' phrase and stop on C#5 again."""
    if count >= len(PHRASE):
        low = (
            [50, 54, 57, 59, 62, 64, 66, 69][-(count - 1) :]
            if count > 4
            else PHRASE[:3]
        )
        return list(low)[-(count - 1) :] + [PHRASE[-1]]
    return PHRASE[len(PHRASE) - count :]


def v_loaf(e, rng):
    """Baked loaf on the board: a hollow knock, crust cracking, and a note."""
    k = e["_k"]
    notes = loaf_notes(e["_K"])
    m = notes[min(int(e.get("i", k)), len(notes) - 1)]
    last = k == e["_K"] - 1
    t = tt(1.0 if last else 0.7)
    n = len(t)
    f0 = mtof(m - 12)
    knock = modes(
        t,
        (
            (f0, 1.0, 0.05, 0.0),
            (f0 * 2.32, 0.5, 0.022, 0.9),
            (f0 * 4.1, 0.25, 0.01, 1.8),
        ),
    ) * np.minimum(t / 0.001, 1.0)
    hollow = bp(rng.standard_normal(n), f0 * 1.3, f0 * 3.4) * ad(t, 0.002, 0.03)
    body = np.sin(phase(70 + 70 * np.exp(-t / 0.02))) * np.exp(-t / 0.035)
    tick = hp(rng.standard_normal(n), 2200) * np.exp(-t / 0.0015)
    # the crust gives a little
    idx = scatter(rng, n, 260 * np.exp(-t / 0.035))
    crust = bursts(rng, n, idx, rng.uniform(0.2, 1.0, len(idx)) ** 2, 0.0007, 2400)
    note = B.pluck(mtof(m), len(t) / SR, rng, bright=0.9, decay=0.5 if last else 0.3)
    x = (
        0.9 * knock
        + 0.7 * norm(hollow)
        + 0.5 * np.tanh(2 * body)
        + 0.4 * norm(tick)
        + 0.45 * norm(crust)
        + 0.5 * note
    )
    return x, 0.85 + 0.15 * climb(k, e["_K"])


def v_steam(e, rng):
    """A breath of steam off the crust."""
    dur = max(e["n"] / FPS, 0.3)
    t = tt(dur + 0.25)
    n = len(t)
    u = t / t[-1]
    env = np.minimum(t / 0.09, 1.0) ** 1.5 * (1 - u) ** 1.4
    env *= 0.75 + 0.25 * grain(rng, n, 7, 1.0)
    fc = 2400 + 1500 * u**0.6
    m = swept(rng, n, fc, 2600) + 0.3 * swept(rng, n, 1300 + 300 * u, 600)
    s = swept(rng, n, fc * 1.2, 2600)
    return stereo(hp(lp(m, 8000), 900) * env, hp(lp(s, 8000), 900) * env, 0.6)


def v_crunch(e, rng):
    """A bite of crust: one break, then it shatters small and dry.
    The second bite is sneakier: less break, more crumbs."""
    k = e["_k"]
    t = tt(0.48)
    n = len(t)
    sly = min(k, 2) * 0.5
    brk = [0, int(rng.uniform(0.006, 0.009) * SR), int(rng.uniform(0.016, 0.022) * SR)]
    x = 1.0 * bursts(rng, n, brk, [1.0, 0.7, 0.8 - 0.3 * sly], 0.0016, 1500)
    spread = 0.055 + 0.03 * sly
    for lo, hi, w in ((2000, 4200, 0.9), (3600, 7500, 0.8), (6200, 12000, 0.5)):
        idx = scatter(rng, n, (650 + 200 * sly) * np.exp(-t / spread) + 14)
        idx = idx[idx < int(0.4 * SR)]
        amp = rng.uniform(0.15, 1.0, len(idx)) ** 2.5 * np.exp(
            -idx / SR / (spread * 2.2)
        )
        x += w * bursts(rng, n, idx, amp, rng.uniform(0.0004, 0.0009), lo, hi)
    x = np.tanh(4.0 * norm(lp(x, 8000, 4)))
    # teeth meeting through the crumb
    chomp = np.sin(phase((210 - 30 * sly) * (1 + 0.8 * np.exp(-t / 0.01))))
    chomp *= np.exp(-t / 0.022)
    crumb = bp(rng.standard_normal(n), 320, 1300) * ad(t, 0.002, 0.03)
    return x + 0.35 * chomp + 0.4 * norm(crumb), 1.0 - 0.12 * min(k, 2)


def v_gulp(e, rng):
    """Down it goes: a drop in the throat, a stop, and a small rise."""
    t = tt(0.4)
    n = len(t)
    fa = 150 + 210 * np.exp(-t / 0.035)
    pa = phase(fa)
    a = (np.sin(pa) + 0.4 * np.sin(2 * pa) + 0.15 * np.sin(3 * pa)) * ad(t, 0.004, 0.04)
    t0 = 0.125
    tb = np.maximum(t - t0, 0)
    fb = 170 + 420 * np.minimum(tb / 0.085, 1.0) ** 1.6
    pb = phase(fb)
    b = (np.sin(pb) + 0.35 * np.sin(2 * pb) + 0.12 * np.sin(3 * pb)) * ad(
        tb, 0.012, 0.035
    )
    b *= t >= t0
    click = bp(rng.standard_normal(n), 700, 2600) * np.exp(-t / 0.003)
    cloth = bp(rng.standard_normal(n), 300, 1500) * ad(tb, 0.004, 0.02) * (t >= t0)
    return lp(a + 0.9 * b, 2400) + 0.25 * norm(click) + 0.12 * norm(cloth)


def v_caption(e, rng):
    """A line of text: two soft bars that leave the question open.
    The one after the gulp is the answer instead."""
    if e.get("_resolve"):
        return v_resolve(e, rng)
    lo, hi = CAPTION[e["_scene"] % len(CAPTION)]
    hi += (0, 2, -1)[e["_k"] % 3] if e["_k"] else 0
    x = B.chord(rng, ((lo, 0.8, 0, 0.3), (hi, 1.0, 0.045, 0.4)), 0.9)
    t = tt(0.9)
    tock = bp(rng.standard_normal(len(t)), 700, 2100) * np.exp(-t / 0.003)
    return x + 0.15 * norm(tock), 0.8


def v_smug(e, rng):
    """One note of his pleased little figure, stopped dead if it has to be."""
    room = float(np.clip(e.get("_cut", 0.6), 0.05, 0.6))
    f = mtof(e["i"])
    x = B.pluck(f, room, rng, bright=1.1, decay=0.3)
    x += 0.3 * B.pluck(f / 2, room, rng, bright=0.6, decay=0.25)
    t = tt(room)
    strut = np.sin(phase(f * 2 ** (-3 * np.exp(-t / 0.02) / 12))) * ad(t, 0.003, 0.05)
    x = x + 0.25 * strut
    k = min(int(0.012 * SR), len(x) // 2)
    x[-k:] *= np.linspace(1, 0, k)
    return x


def v_resolve(e, rng):
    """D5 at last, on the film's D major chord. It rings for as long as
    the scene has left (e["_room"], seconds)."""
    room = float(np.clip(e.get("_room", 1.8), 0.3, 1.8))
    d = min(1.0, room / 1.9)
    x = B.chord(
        rng,
        (
            (74, 1.0, 0, 0.55 * d),
            (62, 0.45, 0, 0.6 * d),
            (66, 0.38, 0.020, 0.5 * d),
            (69, 0.40, 0.040, 0.5 * d),
            (78, 0.16, 0.065, 0.4 * d),
            (81, 0.10, 0.090, 0.4 * d),
        ),
        room,
    )
    t = tt(room)
    bass = np.sin(TAU * mtof(50) * t) * ad(t, 0.006, 0.35 * d)
    return x + 0.35 * bass, 1.9


#            voice       gain dB  room send
VOICES = {
    "letter": (v_letter, -10, 0.32),
    "slide": (v_slide, -15, 0.25),
    "hop": (v_hop, -16, 0.25),
    "land": (v_land, -11, 0.22),
    "step": (v_step, -13, 0.2),
    "look": (v_look, -19, 0.22),
    "shake": (v_shake, -11, 0.25),
    "pour": (v_pour, -15, 0.2),
    "sigh": (v_sigh, -17, 0.3),
    "plop": (v_plop, -8, 0.22),
    "jiggle": (v_jiggle, -14, 0.25),
    "grab": (v_grab, -14, 0.22),
    "stretch": (v_stretch, -13, 0.22),
    "snap": (v_snap, -9, 0.35),
    "tumble": (v_tumble, -15, 0.25),
    "rise": (v_rise, -11, 0.35),
    "whoosh": (v_whoosh, -16, 0.3),
    "slap": (v_slap, -10.5, 0.3),
    "flare": (v_flare, -12, 0.4),
    "fire": (v_fire, -19, 0.15),
    "singe": (v_singe, -13, 0.15),
    "loaf": (v_loaf, -10, 0.28),
    "steam": (v_steam, -19, 0.25),
    "crunch": (v_crunch, -13.5, 0.15),
    "gulp": (v_gulp, -11, 0.2),
    "caption": (v_caption, -17, 0.35),
    "resolve": (v_resolve, -19, 0.4),
    "smug": (v_smug, -15, 0.3),
}
CUE_TYPES = set(VOICES) - {"resolve", "smug"}
RESOLVE_AFTER = 7  # frames from the gulp to the answer, if no caption follows
FIRE_DUCK_DB = -7.0  # how far the fire steps back under everything else
TRIM_DB = 2.0  # most a scene is moved towards the others in loudness


def prepare(scene, index):
    """Sort the cues, count repeats, and decide where the phrase resolves."""
    cues = sorted((dict(c) for c in scene["cues"]), key=lambda c: (c["f"], c["type"]))
    unknown = sorted({c["type"] for c in cues} - CUE_TYPES)
    if unknown:
        raise SystemExit(f"sound.py: unknown cue type(s): {', '.join(unknown)}")
    letters = 0
    for c in list(cues):
        if c["type"] == "letter":
            c.setdefault("i", letters)
            letters += 1
            v = c.get("v", 0.7)
            cues += [dict(c, f=c["f"] + df, v=v * g, _bounce=True) for df, g in BOUNCES]
    cues.sort(key=lambda c: (c["f"], c["type"]))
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
    gulps = [c for c in cues if c["type"] == "gulp"]
    if gulps:
        g = gulps[-1]
        later = [c for c in cues if c["type"] == "caption" and c["f"] >= g["f"]]
        if later:
            later[0]["_resolve"] = True
        else:
            cues.append(
                dict(
                    g,
                    f=g["f"] + RESOLVE_AFTER,
                    type="resolve",
                    v=0.7,
                    x=0.0,
                    _k=0,
                    _K=1,
                )
            )
    miss = [c for c in cues if c["type"] == "slap" and c["v"] <= 0.6]
    if miss:
        steps = [c for c in cues if c["type"] == "step" and c["f"] < miss[0]["f"]]
        stop = miss[0]["f"] - SMUG_CUT
        for df, m in SMUG if steps else ():
            f = steps[-1]["f"] + df
            if f < stop:
                cues.append(
                    dict(f=f, type="smug", i=m, v=0.7, x=steps[-1]["x"], n=0)
                    | dict(_k=0, _K=1, _scene=index, _cut=(stop - f) / FPS)
                )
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

    # held breath before the snap and before each bite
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
    mix = mix + 0.80 * signal.sosfilt(B._sos("high", 4000, 1), mix, axis=0)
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
