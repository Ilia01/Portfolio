#!/usr/bin/env python
"""Single sounds of the props and what he does with them, for the page.

    python props.py out.wav      one sound every 1.2 s, in the order of LIST

Built from the recordings in clips/ and ../shoti/clips (public domain).
src/lib/sack/score.ts reads them back by position, so PROPS there has to match.
"""

import functools
import importlib.util
import os
import subprocess
import sys

import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True


def _shoti():
    path = os.path.join(HERE, "..", "shoti", "sound.py")
    spec = importlib.util.spec_from_file_location("shoti_sound", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


T = _shoti()
SR, bp, hp, lp, edges = T.SR, T.bp, T.hp, T.lp, T.edges
cut, layers, glued, norm, tt = T.cut, T.layers, T.glued, T.norm, T.tt
swell = T.swell
STEP = 1.2
LONGEST = 1.12  # s, so nothing runs into the next one


def clip(name):
    """Clips of both films are found by name, whichever folder they are in."""
    own = f"{HERE}/clips/{name}.mp3"
    return own if os.path.exists(own) else f"{HERE}/../shoti/clips/{name}.mp3"


@functools.lru_cache(maxsize=None)
def tape(name):
    raw = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-i", clip(name)]
        + ["-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        check=True,
        capture_output=True,
    ).stdout
    x = hp(np.frombuffer(raw, dtype=np.float32).astype(float), 35)
    e = np.sqrt(lp(x**2, 200).clip(0))
    first = int(np.argmax(e > 0.08 * e.max()))
    return norm(x[max(0, first - 48) :])


T.tape = tape


def fade(x, up=0.0, down=0.05):
    """Fades at both ends, in seconds."""
    x = x.copy()
    a, b = min(int(up * SR), len(x)), min(int(down * SR), len(x))
    if a:
        x[:a] *= np.linspace(0, 1, a) ** 1.5
    if b:
        x[-b:] *= np.linspace(1, 0, b) ** 1.5
    return x


def ride(x, start, end, curve=1.0):
    """Plays x back while its speed goes from start to end. Tape slowing down."""
    n = len(x)
    out, p = [], 0.0
    while p < n - 2 and len(out) < LONGEST * SR:
        i = int(p)
        out.append(x[i] + (x[i + 1] - x[i]) * (p - i))
        p += start + (end - start) * (p / n) ** curve
    return np.array(out)


def cloth(k, pitch=1.0, **kw):
    return cut(f"cloth{k}", pitch, **kw)


def step(_):
    return layers(
        0.2,
        (0, 1, cut("footstep_carpet_001", 1.1, lo=90, hi=3800)),
        (0.004, 0.45, cloth(1, 1.5, dur=0.12, hi=5000)),
    )


def skid(_):
    # two rubber heels, not a car
    a = cut("tire_skid-1", 1.35, lo=500, hi=6500)
    b = cut("tire_skid-1", 1.62, lo=700, a=0.05)
    return fade(layers(0.5, (0, 1, a), (0.012, 0.4, b), (0, 0.4, cloth(3))), 0, 0.12)


def land(_):
    return glued(
        layers(
            0.45,
            (0, 1, cut("impactSoft_heavy_001", 0.9, hi=2600)),
            (0.0, 0.6, cut("impactPunch_medium_001", 0.8, hi=1800)),
            (0.03, 0.5, cloth(2, 1.1)),
        )
    )


def grunt(_):
    # air pushed out of a full sack
    return fade(
        layers(
            0.4,
            (0, 1, bp(cut("gasp-1", 0.72, dur=0.35), 160, 1900)),
            (0.02, 0.35, cut("creak3", 0.6, hi=1500)),
        ),
        0.02,
        0.12,
    )


def sigh(_):
    x = cut("breath-1", 0.5, lo=200, hi=3400)
    return fade(layers(0.95, (0, 1, x), (0.1, 0.25, cloth(4, 0.7))), 0.12, 0.3)


def yawn(_):
    # in through the nose, long way out
    up = cut("breath-3", 0.8, lo=250, hi=3000, a=1.3, dur=0.5)
    out = ride(cut("breath-3", 1.0, lo=180, hi=2400, a=0.1, dur=0.8), 1.2, 0.65)
    return fade(layers(1.1, (0, 0.55, up[::-1]), (0.4, 1, out)), 0.08, 0.3)


def rope(_):
    return fade(
        layers(
            0.4,
            (0, 1, cut("creak3", 1.25, lo=300)),
            (0.0, 0.5, cut("clothBelt2", 1.0, hi=6000, dur=0.3)),
            (0.09, 0.4, cut("creak3", 1.6, lo=500)),
        ),
        0,
        0.08,
    )


def unroll(_):
    # canvas falling open, stopped short by its own weight
    runs = [
        (0.034 * k, 0.35 + 0.05 * k, cloth(1 + k % 4, 1.7 - 0.05 * k)) for k in range(9)
    ]
    return layers(
        0.75,
        *runs,
        (0.36, 1, cut("wing_flap-2", 0.7, dur=0.3, hi=3200)),
        (0.37, 0.7, cut("impactSoft_heavy_001", 1.0, hi=1500)),
    )


def snapup(_):
    # a blind let go: ratchet, slap round the roller, two flaps
    ticks = [
        (0.03 * k * (1 - 0.03 * k), 0.4, cut("metalClick", 1.2, dur=0.05))
        for k in range(9)
    ]
    return layers(
        0.8,
        (0, 0.5, fade(ride(cut("cloth2"), 1.0, 2.6), 0.02)),
        *ticks,
        (0.24, 1, cut("slap-1", 0.8)),
        (0.36, 0.45, cut("wing_flap-2", 1.2, dur=0.14)),
        (0.47, 0.25, cut("wing_flap-2", 1.35, dur=0.12)),
    )


def sheet(_):
    return layers(
        0.55,
        (0, 1, cut("wing_flap-2", 0.6, dur=0.4, hi=4200)),
        (0.05, 0.6, cloth(3, 0.85)),
    )


def drag(_):
    # wood legs over a wooden floor
    a = cut("sawing-1", 0.7, a=0.0, dur=0.42, hi=2200)
    b = cut("sawing-1", 0.62, a=0.3, dur=0.45, hi=2000)
    return fade(
        layers(
            0.9, (0, 1, a), (0.42, 0.85, b), (0.02, 0.35, cut("creak2", 0.6, hi=2000))
        ),
        0.03,
        0.15,
    )


def clank(_):
    # iron camera set down on its legs, dry
    return layers(
        0.45,
        (0, 1, fade(cut("impactMetal_medium_001", 0.8, dur=0.3), 0, 0.2)),
        (0.0, 0.7, cut("impactWood_heavy_001", 0.9)),
        (0.085, 0.4, cut("impactMetal_light_002", 1.0, dur=0.2)),
    )


def kick(_):
    # the leg clicks out and locks
    return layers(
        0.3,
        (0, 0.8, cut("impactPunch_medium_002", 1.3, hi=2600)),
        (0.05, 1, cut("impactWood_light_002", 0.9)),
        (0.11, 0.6, cut("metalLatch", 0.9)),
    )


def screw(_):
    turns = [
        (0.1 * k, 0.8 + 0.07 * k, cut("creak3", 1.9 + 0.12 * k, lo=700))
        for k in range(4)
    ]
    clicks = [
        (0.1 * k + 0.06, 0.6, cut("clock_tick-3", 1.5, dur=0.05)) for k in range(4)
    ]
    return layers(0.52, *turns, *clicks)


def click(_):
    return layers(
        0.16,
        (0, 1, cut("lever-1", 1.0)),
        (0.012, 0.5, cut("metalClick", 1.1, dur=0.06)),
    )


def crank(_):
    # one turn of the handle, eight teeth
    teeth = [
        (
            0.052 * k,
            0.75 + 0.25 * np.cos(k * np.pi / 4),
            cut("lever-2", 1.5 + 0.05 * (k % 2), dur=0.05),
        )
        for k in range(8)
    ]
    hum = bp(cut("engineCircular_000", 0.8, dur=0.44), 90, 700)
    return layers(0.44, *teeth, (0, 0.22, fade(hum, 0.03, 0.05)))


def film(_):
    # film running through the gate: 24 pull-downs a second
    pulls = [
        (
            k / 24 + 0.002 * (k % 3),
            0.7 + 0.3 * (k % 2),
            cut("clock_tick-4", 1.9, dur=0.035, lo=700),
        )
        for k in range(25)
    ]
    whir = bp(cut("engineCircular_000", 1.4, dur=0.8), 200, 2600)
    whir = np.tile(whir, 2)[: int(1.05 * SR)]
    return fade(layers(1.05, *pulls, (0, 0.18, whir)), 0.02, 0.08)


def leader(_):
    # end of the reel slapping round: slower each time
    at = np.cumsum([0, 0.09, 0.1, 0.12, 0.15, 0.2, 0.27])
    return layers(
        1.1,
        *[
            (t, 1 - 0.1 * k, cut("paper-5", 1.7 - 0.05 * k, a=0.12, dur=0.07))
            for k, t in enumerate(at)
        ],
        *[
            (t, 0.6 - 0.05 * k, cut("clock_tick-3", 1.0, dur=0.06))
            for k, t in enumerate(at)
        ],
    )


def ding(_):
    return fade(cut("bell-3", 1.0, lo=300), 0, 0.3)


def scribble(_):
    x = cut("pencil-1", 1.05, a=0.62, dur=0.5, lo=400)
    return fade(x, 0.01, 0.08)


def paper(_):
    return cut("page_turn-1", 1.0, lo=150)


def knock(_):
    k = lambda p: layers(  # noqa: E731
        0.2,
        (0, 1, cut("impactWood_medium_002", p)),
        (0, 0.4, cut("impactPlank_medium_001", p, hi=1800)),
    )
    return layers(0.62, (0, 0.9, k(1.0)), (0.17, 0.8, k(1.03)), (0.34, 1, k(0.98)))


def bang(_):
    # something solid that doesn't move
    return glued(
        layers(
            0.6,
            (0, 1, cut("impactWood_heavy_000", 0.7)),
            (0, 0.9, cut("ground_slam-3", 0.9, hi=1400)),
            (0.01, 0.3, cut("impactMetal_heavy_001", 0.6, dur=0.4, hi=1800)),
        ),
        1.8,
    )


def spring(_):
    return fade(cut("spring-1", 1.1), 0, 0.1)


def smoke(_):
    # it gives up: a pop, then steam leaving
    h = fade(cut("hiss-1", 0.6, lo=900, hi=7000), 0.02, 0.35)
    return fade(layers(1.0, (0, 0.9, cut("pop-1", 0.6)), (0.04, 0.55, h)), 0, 0.3)


def plug(_):
    # two pins out of a socket
    return layers(
        0.4,
        (0, 0.45, cloth(2, 1.6, dur=0.1)),
        (0.05, 1, cut("pop-1", 0.8)),
        (0.052, 0.7, cut("impactTin_medium_001", 1.3, dur=0.12)),
        (0.16, 0.35, cut("impactWood_light_001", 1.2)),
    )


def belt(_):
    # conveyor: rubber and a dry roller
    hum = bp(cut("generator-2", 1.0, dur=1.05), 60, 900)
    rolls = [
        (0.17 * k, 0.4, cut("creak3", 0.9 + 0.1 * (k % 2), hi=1800, dur=0.12))
        for k in range(6)
    ]
    return fade(layers(1.05, (0, 1, hum), *rolls), 0.06, 0.2)


def creak(_):
    return fade(cut("creak1", 0.75), 0.01, 0.1)


def wheels(_):
    # small cart: rumble with a squeak once a turn
    rum = bp(cut("engineCircular_000", 0.45, dur=1.05), 50, 600)
    hum = np.tile(rum, 3)[: int(1.05 * SR)]
    return fade(
        layers(
            1.05,
            (0, 1, hum),
            *[(0.05 + 0.34 * k, 0.32, cut("creak3", 1.7, lo=600)) for k in range(3)],
            *[
                (0.17 * k, 0.4, cut("impactWood_light_003", 0.8, dur=0.06))
                for k in range(6)
            ],
        ),
        0.05,
        0.15,
    )


def fuse(_):
    strike = cut("matchstick-1", 1.0, dur=0.14)
    h = bp(cut("electric-1", 1.3, a=0.3, dur=0.9), 1800, 9000)
    return fade(layers(1.05, (0, 1, strike), (0.1, 0.5, fade(h, 0.05))), 0, 0.12)


def rocket(_):
    # skyrocket off a stick, up and out of hearing
    x = cut("hiss-3", 0.75, lo=500)
    w = ride(cut("whoosh-1", 1.0, lo=300, dur=1.6), 0.8, 1.9)
    return fade(
        layers(1.1, (0, 0.8, cut("pop-1", 0.5)), (0, 0.9, w), (0, 0.4, x)), 0.004, 0.5
    )


def cannon(_):
    return glued(
        layers(
            1.0,
            (0, 1, fade(cut("explosionCrunch_000", 0.9, hi=3000), 0, 0.8)),
            (0, 0.8, cut("ground_slam-1", 0.7, hi=1500)),
            (0, 0.45, cut("gunshot-3", 0.8, dur=0.4, hi=4500)),
        ),
        2.0,
    )


def pile(_):
    # iron weight on a wooden post
    return glued(
        layers(
            0.8,
            (0, 1, cut("impactMetal_heavy_002", 0.62, dur=0.7)),
            (0, 0.9, cut("impactWood_heavy_002", 0.6)),
            (0, 0.7, cut("ground_slam-3", 0.8, hi=900)),
        )
    )


def twang(_):
    # rubber band let go: starts sharp, then settles on its note
    n = int(0.5 * SR)
    t = tt(0.5)[:n]
    f = 150 * (1 + 0.5 * np.exp(-t * 26)) * (1 + 0.02 * np.sin(2 * np.pi * 14 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = sum(
        np.sin(ph * k + k) / k**1.1 * np.exp(-t * (5 + 2.4 * k)) for k in range(1, 13)
    )
    return layers(0.5, (0, 0.9, norm(s)), (0, 0.6, cut("whip-1", 1.4, dur=0.1)))


def bounce(_):
    # a sack of flour on a trampoline mat
    return glued(
        layers(
            0.45,
            (0, 1, cut("impactSoft_heavy_001", 0.8, hi=1500)),
            (0.0, 0.5, cloth(4, 0.9)),
            (0.03, 0.4, fade(cut("spring-1", 0.7, hi=1800, dur=0.3), 0.01, 0.2)),
        )
    )


def shrug(_):
    return layers(
        0.35, (0, 1, cloth(1, 1.15, dur=0.2)), (0.14, 0.6, cloth(3, 1.3, dur=0.15))
    )


def snatch(_):
    # pulled off his feet: cloth through air, and nothing at the end of it
    w = fade(cut("whoosh-3", 1.7, lo=350, hi=7000, dur=0.2), 0.03, 0.1)
    return layers(
        0.24,
        (0, 1, w),
        (0.02, 0.6, cloth(1, 1.4, dur=0.14)),
        (0.05, 0.35, cloth(3, 1.7, dur=0.12)),
    )


def board(_):
    # skateboard on plywood: up to speed and off again, a click over the lip
    roll = bp(cut("engineCircular_000", 1.3, dur=1.0), 180, 2600)
    roll = ride(np.tile(roll, 2), 0.7, 1.5, 0.6)[: int(0.95 * SR)]
    e = swell(len(roll) / SR, 0.35, 0.4, 0.8)[: len(roll)]
    grain = bp(cut("sawing-1", 0.7, dur=0.95), 300, 3200)
    joints = [
        (0.1 + 0.15 * k, 0.3, cut("impactWood_light_001", 1.5, dur=0.05, hi=3000))
        for k in range(4)
    ]
    return fade(
        layers(
            1.05,
            (0, 1, roll * e),
            (0, 0.35, grain[: len(e)] * e[: len(grain)]),
            *joints,
            (0.86, 0.8, cut("impactWood_light_003", 1.2, dur=0.09)),
        ),
        0.04,
        0.1,
    )


def whump(rng):
    # a full sack into a heap of flour, and the flour settling after
    settle = T.powder(rng, swell(0.5, 0.06, 0.9, 1.4), density=140, hi=4200)
    return glued(
        layers(
            0.62,
            (0, 1, cut("impactSoft_heavy_001", 0.7, hi=900)),
            (0, 0.5, cut("snow_002", 0.8, hi=2600)),
            (0.01, 0.4, cloth(4, 0.8)),
            (0.05, 0.5, settle),
        ),
        1.2,
    )


def far(_):
    # a firework a long way off: the bang has lost its top, and comes twice
    b = fade(cut("firework-2", 0.9, hi=1100, hit=True, dur=0.6), 0, 0.45)
    return fade(
        layers(0.95, (0, 1, b), (0.19, 0.4, lp(b, 600)), (0.37, 0.18, lp(b, 420))),
        0,
        0.3,
    )


def scrabble(rng):
    # feet going round under him and getting nowhere
    pats = [
        (
            0.058 * k + float(rng.uniform(0, 0.008)),
            0.7 + 0.3 * (k % 2),
            cut(f"footstep_carpet_00{k % 4}", 1.5 + 0.12 * (k % 3), dur=0.07, hi=4200),
        )
        for k in range(6)
    ]
    return fade(layers(0.42, *pats, (0, 0.3, cloth(2, 1.5, dur=0.35))), 0, 0.06)


def watch(_):
    return layers(
        0.12,
        (0, 1, cut("metalClick", 1.6, dur=0.05)),
        (0.045, 0.5, cut("clock_tick-4", 1.3, dur=0.04)),
    )


def blow(_):
    # one short breath across something dusty
    x = cut("breath-2", 1.25, lo=700, hi=8000, dur=0.42)
    return fade(
        layers(0.45, (0, 1, x), (0.03, 0.3, cut("hiss-2", 0.8, lo=1500, dur=0.3))),
        0.05,
        0.2,
    )


def tick(_):
    return cut("clock_tick-3", 1.0, dur=0.07)


def hood(_):
    # heavy cloth over a head: thrown, then it lands and hangs
    return fade(
        layers(
            0.6,
            (0, 0.8, cloth(2, 0.62, hi=3500)),
            (0.1, 1, cloth(4, 0.55, hi=2800)),
            (0.24, 0.6, cut("dropLeather", 0.7, hi=1500)),
        ),
        0.03,
        0.15,
    )


def cough(_):
    # a sack clearing its throat: two puffs of cloth and a little flour
    def puff(p):
        return layers(
            0.13,
            (0, 1, bp(cut("cloth3", p, dur=0.11), 250, 2200)),
            (0, 0.7, cut("impactPunch_medium_000", 1.5 * p, dur=0.1, hi=800)),
            (0.01, 0.35, cut("snow_001", 1.4 * p, dur=0.1, hi=3000)),
        )

    return fade(layers(0.36, (0, 1, puff(0.9)), (0.17, 0.75, puff(1.05))), 0, 0.05)


def rub(_):
    # rubbing out pencil: there and back, four times
    strokes = [
        (
            0.12 * k,
            1 - 0.12 * k,
            fade(
                bp(
                    cut("scratch_00" + "1351"[k], 0.5 + 0.06 * (k % 2), dur=0.13),
                    400,
                    4200,
                ),
                0.02,
                0.04,
            ),
        )
        for k in range(4)
    ]
    return layers(0.52, *strokes, (0, 0.25, cut("paper-5", 0.8, dur=0.5, hi=3000)))


# voice, and how loud it is next to the others (dB)
LIST = [
    (step, -9),
    (skid, -4),
    (land, 0),
    (grunt, -4),
    (sigh, -7),
    (yawn, -6),
    (rope, -6),
    (unroll, -2),
    (snapup, -1),
    (sheet, -3),
    (drag, -5),
    (clank, -2),
    (kick, -4),
    (screw, -7),
    (click, -5),
    (crank, -8),
    (film, -11),
    (leader, -6),
    (ding, -4),
    (scribble, -8),
    (paper, -7),
    (knock, -3),
    (bang, 1),
    (spring, -3),
    (smoke, -4),
    (plug, -3),
    (belt, -8),
    (creak, -6),
    (wheels, -8),
    (fuse, -7),
    (rocket, -1),
    (cannon, 2),
    (pile, 1),
    (twang, -2),
    (bounce, -2),
    (shrug, -9),
    (snatch, -5),
    (board, -8),
    (whump, -1),
    (far, -9),
    (scrabble, -8),
    (watch, -7),
    (blow, -8),
    (tick, -7),
    (hood, -5),
    (cough, -7),
    (rub, -9),
]
LOUD = -16.0  # what 0 dB in LIST means, in LUFS of the loudest tenth of a second


def loudness(x):
    """How loud the loudest 0.1 s is, the way ears weigh it."""
    y = signal.lfilter(*T.B.K2, signal.lfilter(*T.B.K1, x))
    n = int(0.1 * SR)
    e = np.convolve(y**2, np.ones(n) / n, "same")
    return 10 * np.log10(e.max() + 1e-12)


if __name__ == "__main__":
    n = int(STEP * SR)
    out = np.zeros((n * len(LIST), 2))
    for k, (voice, level) in enumerate(LIST):
        x = voice(np.random.default_rng(T.SEED + 100 + k))
        x = edges(x[: int(LONGEST * SR)], 0.0004, 0.02)
        need = lambda x: 10 ** ((LOUD + level - loudness(x)) / 20)  # noqa: E731
        while np.abs(x).max() * need(x) > 0.89:
            x = glued(x, 1.3)
        gain = need(x)
        out[k * n : k * n + len(x)] += (x * gain)[:, None]
        print(
            f"{voice.__name__:9} {len(x) / SR:.2f} s  peak {np.abs(x).max() * gain:.2f}  {loudness(x * gain):.1f}"
        )
    T.B.write_wav24(sys.argv[1], out)
