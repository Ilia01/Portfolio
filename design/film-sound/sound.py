#!/usr/bin/env python
"""Makes the soundtrack of the flour sack film.

    python sound.py events.json out.wav

Every sound is made here with numpy and scipy, and comes out the same each time.
48 kHz stereo 24-bit PCM, about -18.5 LUFS integrated, true peak <= -1 dBTP.
All timing is read from events.json (time = f / 24).
"""

import json
import sys
import wave

import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d

SR = 48000
FPS = 24.0
SEED = 20261229
TARGET_LUFS = -18.5
TP_CEIL_DB = -1.0
TAU = 2 * np.pi

# tune
# D major.  Word springs: D4 F#4 A4 B4 C#5 (leading tone, left hanging);
# the "?" landing (resolve) supplies D5.
NOTE_MIDI = {-1: 57, 0: 62, 1: 66, 2: 69, 3: 71, 4: 73, 5: 74, 6: 76, 7: 78}
PLAY_SCALE = [74, 76, 78, 81, 83, 86]  # playhead instrument: D5 E5 F#5 A5 B5 D6


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


def note_midi(k):
    k = int(round(k))
    if k in NOTE_MIDI:
        return NOTE_MIDI[k]
    major = [0, 2, 4, 5, 7, 9, 11]
    return 62 + 12 * (k // 7) + major[k % 7]


# helpers
def tt(dur):
    n = max(8, int(round(dur * SR)))
    return np.arange(n) / SR


def phase(f):
    return TAU * np.cumsum(f) / SR


def _sos(kind, fc, order=2):
    fc = np.clip(np.atleast_1d(np.asarray(fc, float)), 12.0, SR * 0.47)
    return signal.butter(order, fc if len(fc) > 1 else fc[0], kind, fs=SR, output="sos")


def lp(x, fc, order=2):
    return signal.sosfilt(_sos("low", fc, order), x, axis=0)


def hp(x, fc, order=2):
    return signal.sosfilt(_sos("high", fc, order), x, axis=0)


def bp(x, lo, hi, order=2):
    return signal.sosfilt(_sos("band", [lo, hi], order), x, axis=0)


def swept(rng, n, fc, bw):
    """Band of noise `bw` Hz wide whose centre follows fc (array, Hz)."""
    i = lp(rng.standard_normal(n), bw / 2)
    q = lp(rng.standard_normal(n), bw / 2)
    ph = phase(np.broadcast_to(np.asarray(fc, float), (n,)))
    x = i * np.cos(ph) - q * np.sin(ph)
    return x / (np.std(x) + 1e-12)


def ad(t, a, d):
    """Fast attack (s) then exponential decay (time constant s)."""
    return np.minimum(t / max(a, 1e-5), 1.0) * np.exp(-np.maximum(t - a, 0) / d)


def edges(x, fin=0.00025, fout=0.004):
    n = len(x)
    a = min(int(fin * SR), n // 4)
    b = min(int(fout * SR), n // 2)
    w = np.ones(n)
    if a > 0:
        w[:a] = np.linspace(0, 1, a, endpoint=False)
    if b > 0:
        w[-b:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, b))
    return x * (w if x.ndim == 1 else w[:, None])


def stereo(mid, side, width=0.5):
    return np.stack([mid + width * side, mid - width * side], axis=1)


def grain(rng, n, rate, power=2.0):
    """Irregular positive roughness envelope (mean ~1)."""
    g = np.abs(lp(rng.standard_normal(n), rate)) ** power
    return g / (np.mean(g) + 1e-12)


# tuned elements
def pluck(f, dur, rng, bright=1.0, decay=0.35):
    """Warm thumb-piano / wood-bar note."""
    t = tt(dur)
    d = decay * rng.uniform(0.92, 1.08)
    x = np.sin(TAU * f * t) * np.exp(-t / d)
    x += 0.22 * bright * np.sin(TAU * 2 * f * t + 0.4) * np.exp(-t / (d * 0.45))
    x += 0.10 * bright * np.sin(TAU * 3.0 * f * t) * np.exp(-t / (d * 0.2))
    x += 0.10 * bright * np.sin(TAU * 5.4 * f * t) * np.exp(-t / 0.022)
    x *= np.minimum(t / 0.0012, 1.0)
    x += (
        0.10
        * bright
        * bp(rng.standard_normal(len(t)), 1200, 3800)
        * np.exp(-t / 0.0025)
    )
    return x


def boing(midi, rng, dur=0.9, depth=2.2, big=False, rise=0.0):
    """Rubbery letter spring: tuned twang with a decaying wobble."""
    t = tt(dur)
    f0 = mtof(midi)
    w0, w1 = (8.5, 17.0) if big else (rng.uniform(11, 13), rng.uniform(22, 26))
    fw = w0 + (w1 - w0) * np.minimum(t / 0.35, 1.0)
    wph = phase(fw)
    wdec = (0.20 if big else 0.12) * rng.uniform(0.9, 1.1)
    semis = depth * np.exp(-t / wdec) * np.sin(wph) - 7.0 * np.exp(-t / 0.016)
    if rise:
        semis = semis + rise * (t / dur) ** 1.6
    ph = phase(f0 * 2 ** (semis / 12.0))
    x = np.sin(ph)
    x += 0.42 * np.sin(2 * ph) * np.exp(-t / 0.13)
    x += 0.20 * np.sin(3 * ph) * np.exp(-t / 0.07)
    x += 0.09 * np.sin(4 * ph) * np.exp(-t / 0.04)
    x *= (1 + 0.22 * np.exp(-t / wdec) * np.sin(wph + 1.0)) * ad(
        t, 0.002, 0.34 if big else 0.25
    )
    # clean bar underneath so the pitch reads as a note
    bell = np.sin(TAU * f0 * t) * np.exp(-t / 0.42) + 0.12 * np.sin(
        TAU * 4 * f0 * t
    ) * np.exp(-t / 0.05)
    bell *= np.minimum(t / 0.002, 1.0)
    # rubber thwack + low throw
    snap = bp(rng.standard_normal(len(t)), 900, 4500) * np.exp(-t / 0.006)
    fl = f0 / (4 if midi > 64 else 2)
    thump = np.sin(phase(fl * (1 + 0.9 * np.exp(-t / 0.02)))) * np.exp(
        -t / (0.09 if big else 0.05)
    )
    return (
        x
        + 0.45 * bell
        + 0.32 * snap / (np.abs(snap).max() + 1e-9)
        + (0.6 if big else 0.3) * thump
    )


# voices
# Each voice returns mono (n,) or stereo (n,2); premix() evens out
# its peak, applies v * type gain, pans and sends to the room.
def v_thud(e, rng):
    v = e["v"]
    if e.get("small"):
        t = tt(0.18)
        f0 = rng.uniform(188, 212)
        body = np.sin(phase(f0 * (1 + 0.8 * np.exp(-t / 0.010)))) * np.exp(-t / 0.032)
        knock = np.sin(TAU * rng.uniform(600, 680) * t) * np.exp(-t / 0.011)
        tick = bp(rng.standard_normal(len(t)), 1500, 3600) * np.exp(-t / 0.0035)
        return body + 0.3 * knock + 0.25 * tick
    t = tt(0.45)
    n = len(t)
    f = rng.uniform(62, 72) + rng.uniform(62, 78) * np.exp(-t / 0.03)
    body = np.sin(phase(f)) * np.exp(-t / (0.06 + 0.06 * v))
    body = np.tanh(1.6 * body) / np.tanh(1.6)
    whump = bp(rng.standard_normal(n), 110, 520) * ad(t, 0.002, 0.05)
    slap = bp(rng.standard_normal(n), 650, 3400) * np.exp(
        -t / rng.uniform(0.009, 0.014)
    )
    click = hp(rng.standard_normal(n), 2600) * np.exp(-t / 0.0012)
    x = (
        0.75 * body
        + 1.0 * whump / np.abs(whump).max()
        + 0.55 * slap / np.abs(slap).max()
        + 0.14 * click / np.abs(click).max()
    )
    return np.tanh(
        1.5 * x / np.abs(x).max()
    )  # dense, soft-edged weight instead of a bare peak


def v_poof(e, rng):
    t = tt(0.75)
    n = len(t)
    fc = 600 + rng.uniform(1700, 2300) * np.exp(-t / 0.12)
    env = ad(t, 0.012, rng.uniform(0.11, 0.16))
    m = swept(rng, n, fc, 2200) * env
    s = swept(rng, n, fc * 1.15, 2200) * env
    hiss = bp(rng.standard_normal(n), 2800, 8000) * ad(t, 0.006, 0.07) * 0.45
    m = (m + hiss) * (0.7 + 0.3 * grain(rng, n, 35, 1.0))
    return stereo(m, s, 0.45 + 0.4 * e["v"])


def v_flap(e, rng):
    t = tt(0.16)
    n = len(t)
    env = np.exp(-t / 0.014)
    t1 = rng.uniform(0.024, 0.034)
    t2 = t1 + rng.uniform(0.022, 0.032)
    for tk, a in ((t1, rng.uniform(0.45, 0.7)), (t2, rng.uniform(0.2, 0.4))):
        env += a * ad(np.maximum(t - tk, 0), 0.003, 0.012) * (t >= tk)
    hi = bp(rng.standard_normal(n), rng.uniform(260, 340), rng.uniform(1900, 2600))
    lo = bp(rng.standard_normal(n), 90, 260)
    return (hi / np.std(hi) + 0.6 * lo / np.std(lo)) * env


def v_creak(e, rng):
    """Canvas stretching as he winds up: rises into the release at f+n."""
    dur = max(e["n"] / FPS, 0.06)
    up = e.get("up", 1.0)
    t = tt(dur)
    n = len(t)
    u = t / dur
    rate = (30 + 55 * u**1.4) * up * (1 + 0.25 * lp(rng.standard_normal(n), 12) * 8)
    saw = (np.cumsum(np.maximum(rate, 5)) / SR) % 1.0 - 0.5
    fib = bp(saw, 380 * up, 520 * up) * 3 + bp(saw, 950, 1350) * 1.2
    cloth = swept(rng, n, (520 + 700 * u) * up, 700) * grain(rng, n, 45, 1.0)
    x = 0.45 * fib / (np.std(fib) + 1e-9) + cloth
    return lp(x, 3200) * (0.12 + 0.88 * u**1.6)


def v_boing(e, rng):
    k = e["note"]
    m = note_midi(k)
    if k < 0:
        return boing(m, rng, dur=0.68, depth=3.0, big=True)
    if k >= 6:
        return boing(m, rng, dur=0.5, depth=1.6, rise=10.0)
    return boing(m, rng)


def v_twirl(e, rng):
    dur = max(e["n"] / FPS, 0.08)
    t = tt(dur)
    n = len(t)
    th = TAU * e.get("turns", 1) * t / dur
    fc = 1000 + 600 * np.sin(th - 0.6) + 250 * t / dur
    x = swept(rng, n, fc, 800) * (0.2 + 0.8 * (0.5 - 0.5 * np.cos(th)) ** 1.5)
    x = x * np.sin(np.pi * t / dur) ** 0.6
    p = 0.35 * np.sin(th)
    return np.stack([x * np.sqrt(0.5 * (1 - p)), x * np.sqrt(0.5 * (1 + p))], axis=1)


def v_wobble(e, rng):
    t = tt(0.42)
    f0 = mtof(note_midi(e.get("note", 0)) - 12)
    wr = rng.uniform(24, 31)
    q = np.exp(-t / rng.uniform(0.07, 0.11)) * np.sin(TAU * wr * t)
    ph = phase(f0 * 2 ** (0.9 * q / 12))
    x = np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)
    x *= (1 + 0.6 * q) * ad(t, 0.006, 0.11)
    rub = bp(rng.standard_normal(len(t)), 500, 1600) * ad(t, 0.002, 0.02) * 0.15
    return lp(x, 1500) + rub


def v_strain(e, rng):
    """The '?' straining: a thin rubber squeak that climbs and shivers."""
    dur = max(e["n"] / FPS, 0.06)
    t = tt(dur)
    n = len(t)
    u = t / dur
    f = (
        rng.uniform(165, 180)
        * 2 ** (0.75 * u**1.5)
        * (1 + 0.012 * u * np.sin(phase(7 + 10 * u)))
    )
    ph = phase(f)
    x = sum(np.sin(k * ph) / k for k in range(1, 8))
    x = bp(x, 450, 1700) * 2 + 0.3 * np.sin(ph)
    x *= 1 - 0.45 * u * (0.5 + 0.5 * np.sin(phase(24 + 14 * u)))
    x += 0.15 * swept(rng, n, 900 + 500 * u, 500) * np.std(x)
    return x * (0.15 + 0.85 * u**1.3)


def v_flop(e, rng):
    t = tt(0.24)
    n = len(t)
    slap = bp(rng.standard_normal(n), 280, 1700) * np.exp(-t / rng.uniform(0.014, 0.02))
    body = np.sin(phase(70 + rng.uniform(70, 90) * np.exp(-t / 0.03))) * np.exp(
        -t / 0.05
    )
    sag = np.sin(phase(95 + rng.uniform(300, 360) * np.exp(-t / 0.045))) * ad(
        t, 0.004, 0.055
    )
    return slap / np.abs(slap).max() * 0.8 + 0.7 * body + 0.3 * sag


def v_gulp(e, rng):
    """Double take: a small cloth start with a swallowed two-part blip."""
    t = tt(0.22)
    n = len(t)
    a = np.sin(phase(150 + 110 * np.exp(-t / 0.03))) * ad(t, 0.003, 0.028)
    t2 = np.maximum(t - 0.075, 0)
    b = (
        np.sin(phase(190 + 230 * np.minimum(t2 / 0.06, 1) ** 0.7))
        * ad(t2, 0.006, 0.03)
        * (t >= 0.075)
    )
    cloth = bp(rng.standard_normal(n), 400, 2000) * np.exp(-t / 0.008) * 0.2
    return lp(a + 0.8 * b, 1400) + cloth


def v_tap(e, rng):
    """The polite stamp that does nothing: one very small, very dry tick."""
    t = tt(0.06)
    n = len(t)
    tick = bp(rng.standard_normal(n), 900, 2600) * np.exp(-t / 0.0022)
    body = np.sin(TAU * 205 * t) * np.exp(-t / 0.009)
    return tick / np.abs(tick).max() + 0.5 * body


def v_trickle(e, rng):
    dur = max(e["n"] / FPS, 0.1) + 0.15
    t = tt(dur)
    n = len(t)
    dens = 140 * np.exp(-t / (dur * 0.5)) + 6
    hits = (rng.random(n) < dens / SR) * rng.uniform(0.3, 1.0, n)
    hits[0] = 0.8
    k = tt(0.004)
    kern = np.exp(-k / 0.0006) * np.sin(TAU * 3600 * k)
    x = signal.fftconvolve(hits, kern)[:n]
    x = (
        bp(x, 2000, 6000)
        + 0.05
        * bp(rng.standard_normal(n), 2500, 5500)
        * np.exp(-t / (dur * 0.4))
        * np.abs(x).max()
    )
    return x


def v_rush(e, rng):
    dur = max(e["n"] / FPS, 0.08) + 0.15
    up = e.get("up", 1.0)
    t = tt(dur)
    n = len(t)
    u = t / dur
    fc = 380 * 2 ** (2.8 * u**0.7) * up
    x = swept(rng, n, fc, 500 + 600 * u.mean()) * ad(t, 0.018, dur * 0.36)
    whup = bp(rng.standard_normal(n), 90, 300) * ad(t, 0.004, 0.05)
    flut = 1 - 0.3 * np.exp(-t / 0.15) * (0.5 + 0.5 * np.sin(TAU * 31 * t))
    return x * flut + 0.9 * whup / np.std(whup) * 0.35


def v_fall(e, rng):
    dur = max(e["n"] / FPS, 0.08)
    t = tt(dur)
    n = len(t)
    u = t / dur
    if e.get("hi"):
        # soft breathy slide whistle for the returning "?"
        f = 2050 * (760 / 2050) ** (u**0.85) * (1 + 0.006 * np.sin(TAU * 6.5 * t))
        ph = phase(f)
        x = np.sin(ph) + 0.12 * np.sin(2 * ph)
        x = 0.55 * x + 0.6 * swept(rng, n, f, 350) + 0.12 * swept(rng, n, f * 2, 900)
        return x * (0.1 + 0.9 * u**1.3)
    fc = 1900 * (420 / 1900) ** u
    x = swept(rng, n, fc, 900) * (
        1 - 0.35 * u * (0.5 + 0.5 * np.sin(phase(18 + 14 * u)))
    )
    return x * (0.04 + 0.96 * u**2.0)


def v_tremble(e, rng):
    """Letters bracing: barely-there rubber shiver."""
    dur = max(e["n"] / FPS, 0.1)
    t = tt(dur)
    n = len(t)
    x = np.zeros(n)
    for k in (0, 2, 4):
        f0 = mtof(note_midi(k) - 12)
        am = 0.5 + 0.5 * np.sin(TAU * rng.uniform(23, 29) * t + rng.uniform(0, TAU))
        x += np.sin(TAU * f0 * t * (1 + 0.004 * np.sin(TAU * 27 * t))) * am**2
    ticks = bp((rng.random(n) < 45 / SR) * 1.0, 700, 2200) * 6
    return (lp(x, 900) + ticks) * np.sin(np.pi * np.minimum(t / dur, 1)) ** 0.5


def v_slam(e, rng):
    t = tt(1.7)
    n = len(t)
    sub = np.sin(phase(50 + 78 * np.exp(-t / 0.05))) * np.exp(-t / 0.34)
    sub = np.tanh(2.4 * sub) / np.tanh(2.4)
    punch = np.sin(phase(88 + 170 * np.exp(-t / 0.02))) * np.exp(-t / 0.085)
    knock = sum(
        a * np.sin(TAU * f * t + p) * np.exp(-t / d)
        for f, a, d, p in (
            (176, 1.0, 0.085, 0.3),
            (263, 0.7, 0.07, 1.1),
            (392, 0.5, 0.05, 2.0),
            (547, 0.3, 0.035, 0.7),
        )
    )
    whump = bp(rng.standard_normal((n, 2)), 110, 850) * ad(t, 0.002, 0.11)[:, None]
    crack = (
        lp(hp(rng.standard_normal((n, 2)), 1500), 6500)
        * (np.exp(-t / 0.003) + 0.35 * np.exp(-t / 0.03))[:, None]
    )
    rumble = (
        bp(rng.standard_normal((n, 2)), 38, 150)
        * (np.exp(-t / 0.45) * np.minimum(t / 0.03, 1))[:, None]
    )
    mono = 0.55 * sub + 1.0 * punch + 0.55 * knock
    out = (
        mono[:, None]
        + 0.85 * whump / np.abs(whump).max()
        + 0.55 * crack / np.abs(crack).max()
        + 0.22 * rumble / np.abs(rumble).max()
    )
    # saturate the whole hit: dense, controlled peak, and harmonics that
    # carry the weight on speakers with no sub
    return np.tanh(2.0 * out / np.abs(out).max())


def chord(rng, notes, dur):
    """notes: (midi, gain, delay_s, decay)."""
    t = tt(dur)
    x = np.zeros(len(t))
    for m, g, dl, dc in notes:
        i = int(dl * SR)
        p = pluck(mtof(m), dur - dl, rng, bright=0.8, decay=dc)
        x[i : i + len(p)] += g * p[: len(x) - i]
    return x


def v_resolve(e, rng):
    """D5 answers the hanging C#5, on a soft D major bed."""
    x = chord(
        rng,
        (
            (74, 1.0, 0, 0.55),
            (62, 0.45, 0, 0.6),
            (66, 0.38, 0.020, 0.5),
            (69, 0.40, 0.040, 0.5),
            (78, 0.16, 0.065, 0.4),
            (81, 0.10, 0.090, 0.4),
        ),
        1.8,
    )
    t = tt(1.8)
    bass = np.sin(TAU * mtof(50) * t) * ad(t, 0.006, 0.35)
    return x + 0.35 * bass


def v_burst(e, rng):
    t = tt(1.3)
    n = len(t)
    fc = 480 + 2400 * np.exp(-t / 0.10)
    env = ad(t, 0.006, 0.20) + 0.18 * np.exp(-t / 0.5) * np.minimum(t / 0.02, 1)
    m = swept(rng, n, fc, 2600) * env
    s = swept(rng, n, fc * 1.2, 2600) * env
    low = np.sin(phase(64 + 70 * np.exp(-t / 0.04))) * np.exp(-t / 0.14)
    low = np.tanh(2 * low) / np.tanh(2)
    whump = bp(rng.standard_normal(n), 120, 600) * ad(t, 0.003, 0.09)
    m = m / np.abs(m).max() + 0.55 * low + 0.6 * whump / np.abs(whump).max()
    m = np.tanh(1.5 * m / np.abs(m).max())
    return stereo(m, s / np.abs(s).max(), 0.6)


def v_tear(e, rng):
    dur = max(e["n"] / FPS, 0.15)
    t = tt(dur)
    n = len(t)
    u = t / dur
    g = grain(rng, n, 220, 2.0)
    rip = lp(hp(rng.standard_normal(n), 1300), 4800, 4) * g
    rate = 60 + 110 * u**0.7
    rasp = bp(
        ((np.cumsum(rate) / SR) % 1.0 < 0.18) * 1.0 * (0.6 + 0.4 * rng.random(n)),
        330,
        1500,
    )
    x = rip / np.std(rip) + 1.3 * rasp / np.std(rasp)
    x = lp(
        np.tanh(x / (2.5 * np.std(x))), 6500, 4
    )  # no stray spikes: an even, papery rip
    x *= np.minimum(t / 0.004, 1) * (1 - 0.75 * u**1.5)
    p = -0.6 + 1.2 * u + 0.25 * lp(rng.standard_normal(n), 14) * 6
    p = np.clip(p, -0.9, 0.9)
    return np.stack([x * np.sqrt(0.5 * (1 - p)), x * np.sqrt(0.5 * (1 + p))], axis=1)


def _pencil(rng, n, fc, bw=2300):
    x = swept(rng, n, fc, bw) * (0.55 + 0.45 * grain(rng, n, 300, 1.0))
    paper = bp(rng.standard_normal(n), 170, 420)
    return lp(x, 7000) + 0.22 * paper / np.std(paper)


def v_scribble(e, rng):
    dur = max(e["n"] / FPS, 0.05) + 0.03
    t = tt(dur)
    n = len(t)
    rate = rng.uniform(15, 21)
    sw = np.sin(TAU * rate * t + 0.25)
    fc = rng.uniform(2500, 3100) + 550 * np.sign(sw) * np.abs(sw) ** 0.5
    return (
        _pencil(rng, n, fc)
        * (0.12 + 0.88 * np.abs(sw) ** 0.7)
        * np.minimum(t / 0.002, 1)
        * (1 - 0.4 * t / dur)
    )


def v_line(e, rng):
    dur = max(e["n"] / FPS, 0.1)
    t = tt(dur)
    n = len(t)
    u = t / dur
    fc = 2100 + 1300 * np.sin(np.pi * u) ** 1.2
    return (
        _pencil(rng, n, fc, 2000)
        * np.minimum(t / 0.006, 1)
        * (0.55 + 0.45 * np.sin(np.pi * u))
    )


def v_tick(e, rng):
    t = tt(0.016)
    i = e.get("i", 0)
    x = bp(rng.standard_normal(len(t)), 2300, 5200) * np.exp(-t / 0.0028)
    return x / np.abs(x).max() + 0.5 * np.sin(
        TAU * 1700 * (1 + 0.018 * i) * t
    ) * np.exp(-t / 0.004)


def v_rule(e, rng):
    t = tt(0.034)
    n = len(t)
    fc = 1500 + 2600 * (t / t[-1]) ** 0.7 + 30 * e.get("i", 0)
    x = swept(rng, n, fc, 1300) * ad(t, 0.002, 0.012)
    if e["v"] > 0.2:  # heavier ruled line: the ruler edge knocks
        x = x + 0.6 * np.sin(TAU * 880 * t) * np.exp(-t / 0.006) * np.abs(x).max()
    return x


def v_flutter(e, rng):
    t = tt(0.13)
    n = len(t)
    r = rng.uniform(33, 42)
    env = (0.5 + 0.5 * np.cos(TAU * r * t)) ** 3 * np.exp(-t / 0.05)
    return bp(rng.standard_normal(n), 1500, 5200) * env


def v_file(e, rng):
    t = tt(0.07)
    n = len(t)
    i = e.get("i", 0)
    f = 310 * 2 ** (i / 23.0) * rng.uniform(0.985, 1.015)
    pat = bp(rng.standard_normal(n), 380, 2400) * np.exp(-t / 0.007)
    return pat / np.abs(pat).max() + 0.55 * np.sin(TAU * f * t) * np.exp(-t / 0.022)


GROUND_H = 0.06


def annotate_notes(snds):
    """Phrase context for the playhead notes, per pass: which rows are
    repeated ground-level rows (muted), repeats of the same pitch, the top
    of the arc, and the last row."""
    ctx = {}
    passes = {}
    for idx, e in enumerate(snds):
        if e["type"] == "note":
            passes.setdefault(e.get("pass", 1), []).append(idx)
    for p, ids in passes.items():
        ids.sort(key=lambda k: snds[k]["f"])
        hs = [float(np.clip(snds[k].get("h", 0), 0, 1)) for k in ids]
        top = int(np.argmax(hs))
        prev_ground, prev_m, run = False, None, 0
        for j, k in enumerate(ids):
            ground = hs[j] < GROUND_H
            m = PLAY_SCALE[int(np.floor(hs[j] * (len(PLAY_SCALE) - 1) + 0.5))]
            run = run + 1 if (ground and prev_ground) else 0
            ctx[k] = dict(
                midi=m,
                rep=ground and prev_ground,
                run=run,
                echo=(not ground and m == prev_m),
                top=(j == top and not ground),
                last=(j == len(ids) - 1),
                first=(j == 0),
                fast=(p != 0),
            )
            prev_ground, prev_m = ground, m
    return ctx


def v_note(e, rng):
    """Playhead striking a row: the sheet as a small tuned instrument.
    Pitch follows h (D major pentatonic, D5..D6).  Repeated ground-level
    rows are muted wood taps, so only the arc sings.  pass 0 = slow and
    curious (soft, long, single line, trails off); pass 1 = the same
    phrase as a flourish (brighter, octave-doubled, ends on a D chord)."""
    c = e.get("_ctx") or dict(
        midi=PLAY_SCALE[0],
        rep=False,
        run=0,
        echo=False,
        top=False,
        last=False,
        first=False,
        fast=True,
    )
    fast = c["fast"]
    dur = 0.9
    t = tt(dur)
    tock = bp(rng.standard_normal(len(t)), 700, 2100) * np.exp(-t / 0.003)
    tock = tock / np.abs(tock).max() + 0.6 * np.sin(
        TAU * rng.uniform(400, 440) * t
    ) * np.exp(-t / 0.012)
    f = mtof(c["midi"])
    if c["rep"] and not (fast and c["last"]):
        # muted row: felted tap with only a hint of the tonic
        mute = pluck(f, dur, rng, bright=0.4, decay=0.03)
        level = (
            (0.26 if fast else 0.30)
            * (0.82 ** min(c["run"], 4))
            * rng.uniform(0.85, 1.1)
        )
        if fast and c["run"] % 2 == 0:
            level *= 1.25
        return 0.6 * tock + 0.55 * mute, level
    if fast:
        x = pluck(f, dur, rng, bright=rng.uniform(1.0, 1.25), decay=0.24)
        x += 0.30 * pluck(f / 2, dur, rng, bright=0.6, decay=0.28)
        level = 0.95
        if c["last"]:
            for m, g, dl in ((62, 0.6, 0.0), (69, 0.5, 0.018), (78, 0.35, 0.036)):
                i = int(dl * SR)
                p = pluck(mtof(m), dur - dl, rng, bright=0.8, decay=0.45)[: len(x) - i]
                x[i : i + len(p)] += g * p
            level = 1.25
    else:
        x = pluck(f, dur, rng, bright=rng.uniform(0.55, 0.75), decay=0.5)
        level = 0.62
    if c["echo"]:
        level *= 0.62
    if c["top"]:
        level *= 1.2
    if c["first"]:
        level *= 0.9
    return x + 0.20 * tock, level


def blind_pos(k):
    """Blind edge (px from top) for k = frames since start, per the layout."""
    k = np.asarray(k, float)
    a = -60 + 390 * np.clip(k / 9, 0, 1) ** 2
    b = 330 + 65 * np.clip((k - 9) / 5, 0, 1)
    s = np.clip((k - 14) / 6, 0, 1)
    c = 395 - 95 * (3 * s**2 - 2 * s**3)
    d = 300 + 880 * np.clip((k - 20) / 13, 0, 1) ** 2
    return np.where(k < 9, a, np.where(k < 14, b, np.where(k < 20, c, d)))


def v_blind(e, rng):
    """Roller blind: ratchet clicks every 30 px of travel + rolling paper."""
    dur = max(e["n"] / FPS, 0.2)
    t = tt(dur)
    n = len(t)
    y = blind_pos(t / dur * 34.0)
    vel = lp(np.gradient(y) * SR, 40)  # px / s
    a = np.clip(np.abs(vel) / 2200.0, 0, 1)
    step = np.floor(y / 30.0)
    hits = np.zeros(n)
    idx = np.nonzero(np.diff(step) != 0)[0]
    hits[idx] = rng.uniform(0.6, 1.0, len(idx)) * np.where(vel[idx] < 0, 0.6, 1.0)
    k = tt(0.012)
    kern = np.sin(TAU * 1900 * k) * np.exp(-k / 0.0012) + 0.6 * np.sin(
        TAU * 720 * k
    ) * np.exp(-k / 0.003)
    clicks = signal.fftconvolve(hits, kern)[:n]
    fc = 650 + 1500 * a + np.where(vel < 0, 700.0, 0.0)
    roll = swept(rng, n, fc, 900) * a**0.8 * (0.6 + 0.4 * grain(rng, n, 80, 1.0))
    low = bp(rng.standard_normal(n), 110, 380)
    low = low / np.std(low) * a
    return 0.9 * clicks + 0.5 * roll + 0.35 * low


def v_grab(e, rng):
    t = tt(0.2)
    n = len(t)
    cloth = bp(rng.standard_normal(n), 300, 2200) * (
        np.exp(-t / 0.012) + 0.5 * ad(np.maximum(t - 0.03, 0), 0.004, 0.02)
    )
    tug = np.sin(phase(82 + 60 * np.exp(-t / 0.03))) * np.exp(-t / 0.06)
    sq = (
        np.sin(phase(520 + 260 * t / 0.2))
        * ad(np.maximum(t - 0.02, 0), 0.02, 0.04)
        * 0.12
    )
    return cloth / np.abs(cloth).max() + 0.7 * tug + sq


def v_clack(e, rng):
    t = tt(0.3)
    n = len(t)
    x = sum(
        a * np.sin(TAU * f * t + p) * np.exp(-t / d)
        for f, a, d, p in (
            (530, 1.0, 0.03, 0.2),
            (1340, 0.55, 0.014, 1.0),
            (2310, 0.25, 0.007, 2.1),
            (148, 0.8, 0.05, 0.0),
        )
    )
    click = bp(rng.standard_normal(n), 1500, 5000) * np.exp(-t / 0.0015)
    # second, smaller knock: the bar settles
    j = int(0.062 * SR)
    y = x + 0.5 * click / np.abs(click).max()
    y[j:] += 0.28 * y[: n - j]
    return y


FINALE_STEPS = (
    (0.0, 69, 0.85),
    (2.5, 73, 0.8),
    (5.0, 74, 1.0),
)  # "link." A4, "a" C#5, "Paste" D5


def v_finale(e, rng):
    """Three words spring up right to left: A4, C#5 (the hanging note again), D5 + full chord."""
    dur = 2.6
    t = tt(dur)
    x = np.zeros(len(t))
    for df, m, g in FINALE_STEPS:
        i = int(round(df / FPS * SR))
        b = boing(m, rng, dur=0.6)
        x[i : i + len(b)] += g * b / np.abs(b).max()
    x *= 1.0
    i = int(round(FINALE_STEPS[-1][0] / FPS * SR))
    c = chord(
        rng,
        (
            (74, 1.0, 0, 0.8),
            (62, 0.55, 0, 0.9),
            (57, 0.45, 0.0, 0.9),
            (66, 0.45, 0.022, 0.8),
            (69, 0.45, 0.044, 0.8),
            (78, 0.22, 0.066, 0.6),
            (81, 0.16, 0.088, 0.6),
            (86, 0.10, 0.110, 0.5),
        ),
        dur - i / SR,
    )
    tc = tt(dur - i / SR)
    bass = np.sin(TAU * mtof(50) * tc) * ad(tc, 0.008, 0.5) + 0.3 * np.sin(
        TAU * mtof(38) * tc
    ) * ad(tc, 0.01, 0.4)
    x[i : i + len(c)] += 0.45 * c + 0.22 * bass
    return x


#           voice        gain dB  room send
VOICES = {
    "fall": (v_fall, -17, 0.30),
    "thud": (v_thud, -10, 0.22),
    "poof": (v_poof, -19, 0.30),
    "flap": (v_flap, -15, 0.25),
    "creak": (v_creak, -19, 0.20),
    "boing": (v_boing, -11, 0.32),
    "twirl": (v_twirl, -21, 0.30),
    "wobble": (v_wobble, -15, 0.30),
    "strain": (v_strain, -10, 0.22),
    "flop": (v_flop, -8, 0.22),
    "gulp": (v_gulp, -16, 0.20),
    "tap": (v_tap, -15.0, 0.06),
    "trickle": (v_trickle, -21, 0.20),
    "rush": (v_rush, -15, 0.35),
    "tremble": (v_tremble, -24, 0.20),
    "slam": (v_slam, -11, 0.45),
    "resolve": (v_resolve, -15, 0.40),
    "burst": (v_burst, -13, 0.40),
    "tear": (v_tear, -18, 0.25),
    "scribble": (v_scribble, -15, 0.18),
    "line": (v_line, -16, 0.18),
    "tick": (v_tick, -14, 0.15),
    "rule": (v_rule, -12, 0.15),
    "flutter": (v_flutter, -12, 0.25),
    "file": (v_file, -12, 0.20),
    "note": (v_note, -17, 0.35),
    "blind": (v_blind, -12, 0.25),
    "grab": (v_grab, -15, 0.22),
    "clack": (v_clack, -9, 0.30),
    "finale": (v_finale, -13, 0.40),
}

# during the playhead run (cues play..exit) his repeated leap sits under the notes
PLAY_DUCK = {"thud": -7, "poof": -5, "boing": -4, "creak": -4, "twirl": -3}
PRE_SLAM_SILENCE = 5.2 / FPS  # s of digital silence before a slam (the 5 held frames)
PRE_SLAM_FADE = 0.07  # s fade into that silence


# mix tools
def room_ir(rng):
    """Small dry room: a few early reflections + a short dark tail."""
    n = int(0.55 * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for c in range(2):
        tail = rng.standard_normal(n)
        lo = lp(tail, 900) * np.exp(-t / 0.085)
        mid = bp(tail, 900, 3500) * np.exp(-t / 0.060)
        hi = hp(tail, 3500) * np.exp(-t / 0.032)
        tail = (lo + mid + 0.7 * hi) * np.minimum(t / 0.012, 1) ** 2
        ir[:, c] = 0.9 * tail / np.sqrt(np.sum(tail**2))
        for _ in range(7):
            d = rng.uniform(0.004, 0.032)
            ir[int(d * SR), c] += (
                rng.choice([-1, 1]) * rng.uniform(0.25, 0.55) * np.exp(-d / 0.03)
            )
    ir = hp(ir, 160)
    return edges(ir, 0, 0.05)


def place(bus, send_bus, x, t0, pan, gain, send):
    i = int(round(t0 * SR))
    if i >= len(bus) or i < 0:
        return
    if x.ndim == 1:
        p = float(np.clip(pan, -1, 1)) * 0.75
        th = (p + 1) * np.pi / 4
        x = np.stack([x * np.cos(th), x * np.sin(th)], axis=1) * np.sqrt(2) * 0.84
    else:
        p = float(np.clip(pan, -1, 1)) * 0.6
        x = x * np.array([min(1.0, 1 - p), min(1.0, 1 + p)])
    x = x[: len(bus) - i] * gain
    bus[i : i + len(x)] += x
    send_bus[i : i + len(x)] += x * send


def motion_layer(speed, n, rng):
    """Cloth rustle (from deformation) and air (from speed), per-frame data."""
    sp = np.asarray(speed, float)
    if sp.ndim != 2 or sp.shape[1] < 3 or len(sp) < 2:
        return np.zeros((n, 2))
    tf = np.arange(len(sp)) / FPS
    ts = np.arange(n) / SR
    s = lp(np.interp(ts, tf, sp[:, 0]), 18)
    p = lp(np.interp(ts, tf, sp[:, 1]), 10)
    d = lp(np.interp(ts, tf, np.minimum(sp[:, 2], 160.0)), 18)
    s = np.clip(s / 70.0, 0, 1.2)
    d = np.clip(d / 160.0, 0, 1)
    rust = bp(rng.standard_normal(n), 450, 3200)
    rust = np.tanh(rust / np.std(rust) * grain(rng, n, 70, 1.5) / 3.0) * 3.0 * d**1.4
    air = swept(rng, n, 350 + 1300 * s, 500) * s**2
    x = 0.005 * rust + 0.012 * air
    p = np.clip(p, -1, 1) * 0.7
    th = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(th), x * np.sin(th)], axis=1)


K1 = (
    [1.53512485958697, -2.69169618940638, 1.19839281085285],
    [1.0, -1.69065929318241, 0.73248077421585],
)
K2 = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])


def lufs(x):
    """ITU-R BS.1770 integrated loudness (gated)."""
    y = signal.lfilter(*K2, signal.lfilter(*K1, x, axis=0), axis=0)
    blk, hop = int(0.4 * SR), int(0.1 * SR)
    if len(y) < blk:
        return -70.0
    cs = np.concatenate([np.zeros((1, y.shape[1])), np.cumsum(y**2, axis=0)])
    st = np.arange(0, len(y) - blk + 1, hop)
    z = ((cs[st + blk] - cs[st]) / blk).sum(axis=1)
    l = -0.691 + 10 * np.log10(z + 1e-20)
    keep = l > -70
    if not keep.any():
        return -70.0
    rel = -0.691 + 10 * np.log10(z[keep].mean()) - 10
    keep &= l > rel
    return -0.691 + 10 * np.log10(z[keep].mean())


def true_peak(x):
    return float(np.abs(signal.resample_poly(x, 4, 1, axis=0)).max())


def limit(x, ceil):
    """Look-ahead peak limiter (5 ms), linked stereo."""
    pk = np.abs(x).max(axis=1)
    g = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
    w = int(0.005 * SR) | 1
    g = minimum_filter1d(g, size=w, mode="nearest")
    g = uniform_filter1d(g, size=w, mode="nearest")
    # slow release so the slam's body is not pumped
    rel = np.exp(-1.0 / (0.06 * SR))
    inv = 1 - g
    inv = np.maximum(inv, signal.lfilter([1 - rel], [1, -rel], inv))
    return x * (1 - np.clip(inv, 0, 1))[:, None]


def write_wav24(path, x):
    q = np.round(np.clip(x, -1, 1) * 8388607.0).astype("<i4")
    b = q.reshape(-1).view(np.uint8).reshape(-1, 4)[:, :3]
    with wave.open(path, "wb") as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(3)
        w.setframerate(SR)
        w.writeframes(b.tobytes())


# main
def premix(ev, only=None, solo=None, room=True):
    """Dry + room mix before mastering.  `only`: optional set of event types
    (plus "motion") to solo, used by the verification script."""
    snds = ev["snds"]
    unknown = sorted({s["type"] for s in snds} - set(VOICES))
    if unknown:
        raise SystemExit(
            "sound.py: unknown event type(s) in events.json: " + ", ".join(unknown)
        )
    end_f = float(ev.get("END", max(s["f"] for s in snds) + 48))
    n = int(round(end_f / FPS * SR))
    bus = np.zeros((n, 2))
    send = np.zeros((n, 2))
    slams = sorted(s["f"] for s in snds if s["type"] == "slam")
    report = []
    cues = ev.get("cues", {})
    note_ctx = annotate_notes(snds)
    play0 = cues.get("play", 1e9)
    play1 = cues.get("exit", play0 + 46) if "play" in cues else -1

    for idx, e in enumerate(snds):
        typ = e["type"]
        fn, gdb, snd = VOICES[typ]
        rng = np.random.default_rng([SEED, idx, int(round(e["f"] * 100))])
        f = float(e["f"])
        # some sounds step aside for others
        if typ == "fall" and any(0 <= sf - (f + e.get("n", 0)) <= 3 for sf in slams):
            report.append(f"dropped fall @f{f:g} (kept silent before the slam)")
            continue
        if only is not None and typ not in only:
            continue
        if solo is not None and idx != solo:
            continue
        if typ == "note":
            e = dict(e, _ctx=note_ctx.get(idx))
        x = fn(e, rng)
        rel = 1.0
        if isinstance(x, tuple):  # voice supplied its own phrase dynamics
            x, rel = x
        x = edges(np.asarray(x, float) / (np.abs(x).max() + 1e-12))
        g = rel * float(e.get("v", 1.0)) * 10 ** (gdb / 20.0)
        if play0 <= f < play1 and typ in PLAY_DUCK:
            g *= 10 ** (PLAY_DUCK[typ] / 20.0)  # leave room for the sheet instrument
        place(bus, send, x, f / FPS, e.get("pan", 0.0) or 0.0, g, snd)

    if solo is None and (only is None or "motion" in only):
        bus += motion_layer(ev.get("speed", []), n, np.random.default_rng([SEED, 999]))

    # the comic silence: fade, then hard digital silence, before each slam
    duck = np.ones(n)
    for sf in slams:
        i1 = min(n, int(round(sf / FPS * SR)))
        i0 = max(0, i1 - int(PRE_SLAM_SILENCE * SR))
        ia = max(0, i0 - int(PRE_SLAM_FADE * SR))
        duck[ia:i0] = np.minimum(
            duck[ia:i0], 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, i0 - ia))
        )
        duck[i0:i1] = 0.0
    bus *= duck[:, None]
    send *= duck[:, None]

    ir = room_ir(np.random.default_rng([SEED, 1000]))
    if room:
        wet = np.stack(
            [signal.fftconvolve(send[:, c], ir[:, c])[:n] for c in range(2)], axis=1
        )
    else:
        wet = np.zeros_like(bus)
    mix = bus + 0.9 * wet

    # DC / rumble filter and a gentle air roll-off (causal, so nothing can
    # ring backwards into the silence), then re-assert the silence
    if not room:  # quick dry solo for the verification script
        return mix, report
    mix = signal.sosfilt(_sos("high", 27, 2), mix, axis=0)
    mix = signal.sosfilt(_sos("low", 15000, 1), mix, axis=0)
    mix = mix + 0.80 * signal.sosfilt(
        _sos("high", 4000, 1), mix, axis=0
    )  # ~+5 dB presence/air shelf
    return mix * duck[:, None], report


def softclip(x, knee=0.6, top=0.9):
    """Transparent below `knee`; above it, peaks bend smoothly towards `top`
    (tape-like saturation instead of limiter pumping on the big hits)."""
    a = np.abs(x)
    over = np.maximum(a - knee, 0)
    return np.sign(x) * (
        np.minimum(a, knee) + (top - knee) * np.tanh(over / (top - knee))
    )


def master(mix):
    """Loudness-normalise to TARGET_LUFS through soft clip + limiter."""
    ceil = 10 ** ((TP_CEIL_DB - 0.35) / 20)
    gain = 1.0
    y = mix
    for _ in range(8):
        gain *= 10 ** ((TARGET_LUFS - lufs(y)) / 20)
        y = limit(softclip(mix * gain), ceil)
        if abs(lufs(y) - TARGET_LUFS) < 0.02:
            break
    tp = true_peak(y)
    lim = 10 ** (TP_CEIL_DB / 20)
    if tp > lim:
        y *= lim / tp * 0.998
    fo = min(int(0.03 * SR), len(y))
    y[-fo:] *= np.linspace(1, 0, fo)[:, None]
    return y, gain


def render(ev):
    mix, report = premix(ev)
    y, _ = master(mix)
    return y, report


def main():
    if len(sys.argv) != 3:
        raise SystemExit("usage: sound.py events.json out.wav")
    with open(sys.argv[1]) as fh:
        ev = json.load(fh)
    y, report = render(ev)
    write_wav24(sys.argv[2], y)
    print(
        f"wrote {sys.argv[2]}: {len(y) / SR:.3f} s, {lufs(y):.2f} LUFS, "
        f"true peak {20 * np.log10(true_peak(y)):.2f} dBTP"
    )
    for r in report:
        print("  " + r)


if __name__ == "__main__":
    main()
