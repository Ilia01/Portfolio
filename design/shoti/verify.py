#!/usr/bin/env python
"""Measurements on a render of the shoti soundtrack.

    python verify.py [events.json] out.wav

Prints level, peaks, clicks, the gaps, onsets against frames, what each
voice looks like on its own, and how it sits over the fire.
"""

import json
import os
import sys
import wave

import numpy as np
from scipy import signal

sys.dont_write_bytecode = True
import sound as S  # noqa: E402

B, SR = S.B, S.SR
SUSTAINED = {
    "crackle",
    "slide",
    "push",
    "tip",
    "rise",
    "inhale",
    "stretch",
    "skid",
    "tremble",
    "oven",
}
SOFT = {
    "whip",
    "fire",
    "steam",
    "cloud",
    "settle",
    "trickle",
    "drift",
}  # swell from the frame on
BANDS = [(20, 200), (200, 1000), (1000, 2000), (2000, 6000), (6000, 24000)]


def db(v):
    return 20 * np.log10(np.maximum(v, 1e-12))


def read24(path):
    w = wave.open(path)
    raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.uint8).reshape(-1, 3)
    return (
        raw[:, 0].astype(np.int32)
        | (raw[:, 1].astype(np.int32) << 8)
        | (raw[:, 2].astype(np.int8).astype(np.int32) << 16)
    ).reshape(-1, 2) / 8388608.0


def shares(x):
    """Share of energy per band, dB relative to the whole."""
    x = x.mean(axis=1) if x.ndim > 1 else x
    f, p = signal.welch(x, SR, nperseg=min(4096, len(x)))
    tot = p.sum() + 1e-30
    return [10 * np.log10(p[(f >= a) & (f < b)].sum() / tot + 1e-12) for a, b in BANDS]


def centroid(x):
    x = x.mean(axis=1) if x.ndim > 1 else x
    f, p = signal.welch(x, SR, nperseg=min(4096, len(x)))
    return float((f * p).sum() / (p.sum() + 1e-30))


def momentary(x):
    k = signal.lfilter(*B.K2, signal.lfilter(*B.K1, x, axis=0), axis=0)
    c = np.concatenate([[0], np.cumsum((k**2).sum(axis=1))])
    blk = int(0.4 * SR)
    if len(x) <= blk:
        return -70.0
    q = np.arange(0, len(x) - blk, 2400)
    return float((-0.691 + 10 * np.log10((c[q + blk] - c[q]) / blk + 1e-20)).max())


def main():
    args = sys.argv[1:]
    src = args.pop(0) if len(args) == 2 else os.path.join(S.HERE, "events.json")
    ev = json.load(open(src))
    y = read24(args[0])
    scenes = ev["scenes"]
    mix, spans, report = S.premix(ev)
    _, gain = S.master(mix)
    fps = S.FPS

    print("== whole file")
    print(
        "  %.3f s  %.2f LUFS  true peak %.2f dBTP  sample peak %.2f dBFS"
        % (len(y) / SR, B.lufs(y), db(B.true_peak(y)), db(np.abs(y).max()))
    )
    over = np.abs(mix * gain).max(axis=1)
    print(
        "  master gain %.2f dB, above soft-clip knee %.1f ms, above ceiling %.1f ms"
        % (db(gain), (over > 0.6).sum() / 48, (over > 10 ** (-1.35 / 20)).sum() / 48)
    )
    d = np.abs(np.diff(y, axis=0)).max(axis=1)
    i = int(d.argmax())
    print("  largest sample jump %.3f at %.3f s" % (d[i], i / SR))
    mono = y.mean(axis=1)
    print(
        "  DC %.1e %.1e   L/R correlation %.2f   mono sum %.2f dB against stereo"
        % (
            y[:, 0].mean(),
            y[:, 1].mean(),
            np.corrcoef(y[:, 0], y[:, 1])[0, 1],
            db(np.sqrt((mono**2).mean()) / np.sqrt((y**2).mean())),
        )
    )
    print("  band shares dB %s: %s" % (BANDS, " ".join("%.1f" % v for v in shares(y))))
    for r in report:
        print("  note: " + r)

    print("== scenes")
    for k, (s, (a, b)) in enumerate(zip(scenes, spans)):
        seg = y[a:b]
        m = seg.mean(axis=1)
        last = np.nonzero(np.abs(seg).max(axis=1) > 10 ** (-70 / 20))[0]
        nxt = spans[k + 1][0] if k + 1 < len(spans) else len(y)
        print(
            "  %-8s %.3f-%.3f s  %.2f LUFS  loudest 0.4 s %.1f  mono %.2f dB  "
            "last sound above -70 dBFS at %.2f s (frames end %.2f)  "
            "gap after %.3f s, peak in gap %g"
            % (
                s.get("name", k),
                a / SR,
                b / SR,
                B.lufs(seg),
                momentary(seg),
                db(np.sqrt((m**2).mean()) / np.sqrt((seg**2).mean())),
                last[-1] / SR if len(last) else 0,
                s["frames"] / fps,
                (nxt - b) / SR,
                np.abs(y[b:nxt]).max() if nxt > b else 0,
            )
        )

    print("== scene starts (playback can join at any of them)")
    for k, (a, b) in enumerate(spans):
        head = y[a : a + 96]
        print(
            "  %-8s sample before %g, first sample %.5f, peak in first 2 ms %.4f, "
            "largest jump there %.4f"
            % (
                scenes[k].get("name", k),
                np.abs(y[a - 1]).max() if a else 0,
                np.abs(y[a]).max(),
                np.abs(head).max(),
                np.abs(np.diff(y[max(a - 1, 0) : a + 96], axis=0)).max(),
            )
        )

    print("== silences held before slide, snap and crunch")
    for k, s in enumerate(scenes):
        for c in S.prepare(s, k):
            if c["type"] in S.HOLD:
                i1 = spans[k][0] + int(round(c["f"] / fps * SR))
                i0 = i1 - int(round(S.HOLD[c["type"]] / fps * SR))
                print(
                    "  %s f%g: peak %g over %.0f ms; 100 ms before that %.1f dBFS rms"
                    % (
                        c["type"],
                        c["f"],
                        np.abs(y[i0:i1]).max(),
                        (i1 - i0) / 48,
                        db(np.sqrt((y[i0 - 4800 : i0] ** 2).mean())),
                    )
                )

    print("== onsets, ms after the frame (dry, each cue alone)")
    worst = {}
    for k, s in enumerate(scenes):
        for pos, c in enumerate(S.prepare(s, k)):
            x = S.premix_scene(scenes, k, solo=pos, room=False)
            m = np.abs(x).max(axis=1)
            if m.max() == 0:
                print("  silent: %s %s f%g" % (s.get("name"), c["type"], c["f"]))
                continue
            i = int(round(c["f"] / fps * SR))
            typ = c["type"]
            soft = typ in SOFT or typ in SUSTAINED
            th = 0.02 if typ in SOFT else 0.2
            first = (np.argmax(m > 1e-5 * m.max()) - i) / 48
            j = (np.argmax(m >= th * m.max()) - i) / 48
            w = worst.setdefault(typ, [0.0, 0.0, 1e9, soft])
            w[0] = max(w[0], abs(j))
            w[1] = max(w[1], (m.argmax() - i) / 48)
            w[2] = min(w[2], first)
    for typ, (j, pk, first, soft) in sorted(worst.items()):
        print(
            "  %-8s first sample %+.2f  reaches %s of peak by %.2f ms  peak by %.1f ms%s"
            % (
                typ,
                first,
                "2%" if typ in SOFT else "20%",
                j,
                pk,
                "" if j <= 2 or soft else "   <-- LATE",
            )
        )

    print("== each voice alone, at its level in the master")
    print(
        "  type      n  peak dBFS  0.4 s LUFS  same above 200 Hz  centroid Hz"
        "  share dB <200 200-1k 1-2k 2-6k >6k"
    )
    for typ in sorted(S.VOICES):
        st, _, _ = S.premix(ev, only={typ})
        st = st * gain
        if not st.any():
            continue
        act = st[np.abs(st).max(axis=1) > 1e-4 * np.abs(st).max()]
        cnt = sum(
            c["type"] == typ for k, s in enumerate(scenes) for c in S.prepare(s, k)
        )
        print(
            "  %-8s %2d %8.1f %10.1f %12.1f %15.0f      %s"
            % (
                typ,
                cnt,
                db(np.abs(st).max()),
                momentary(st),
                momentary(B.hp(st, 200, 4)),
                centroid(act),
                " ".join("%6.1f" % v for v in shares(act)),
            )
        )

    print("== notes (strongest partials 150 to 1500 Hz, as midi)")
    for k, s in enumerate(scenes):
        for pos, c in enumerate(S.prepare(s, k)):
            if c["type"] not in ("letter", "caption", "tock"):
                continue
            x = S.premix_scene(scenes, k, solo=pos, room=False).mean(axis=1)
            i = int(round(c["f"] / fps * SR)) + int(0.1 * SR)
            seg = x[i : i + int(0.35 * SR)]
            seg = seg * np.hanning(len(seg))
            p = np.abs(np.fft.rfft(seg, 1 << 18))
            fr = np.fft.rfftfreq(1 << 18, 1 / SR)
            p[(fr < 150) | (fr > 1500)] = 0
            pk, _ = signal.find_peaks(p, height=p.max() * 0.25, distance=200)
            pk = sorted(pk, key=lambda q: -p[q])[:4]
            print(
                "  %-8s %-8s f%-5g %s"
                % (
                    s.get("name", k),
                    c["type"],
                    c["f"],
                    " ".join(
                        "%.2f" % (69 + 12 * np.log2(fr[q] / 440)) for q in sorted(pk)
                    ),
                )
            )

    print("== over the fire: voice against fire in the voice's strongest third-octave")
    fc = 200 * 2 ** (np.arange(0, 17) / 3.0)
    for k, s in enumerate(scenes):
        cues = S.prepare(s, k)
        if not any(c["type"] == "fire" for c in cues):
            continue
        full = S.premix_scene(scenes, k)
        rest = S.premix_scene(scenes, k, only=set(S.VOICES) - {"fire"})
        fire = (full - rest).mean(axis=1)
        for pos, c in enumerate(cues):
            if c["type"] in ("fire", "oven"):
                continue
            x = S.premix_scene(scenes, k, solo=pos).mean(axis=1)
            i = int(round(c["f"] / fps * SR))
            w = slice(i, i + int(0.12 * SR))
            if not fire[w].any():
                continue
            best = (-99, 0)
            for f in fc:
                sos = signal.butter(
                    2, [f / 1.12, f * 1.12], "band", fs=SR, output="sos"
                )
                a = np.sqrt((signal.sosfilt(sos, x[w]) ** 2).mean())
                b = np.sqrt((signal.sosfilt(sos, fire[w]) ** 2).mean())
                if a > best[1]:
                    best = (db(a / (b + 1e-12)), a, f)
            print(
                "  %-8s f%-5g %+6.1f dB at %5.0f Hz   broadband %+6.1f dB"
                % (
                    c["type"],
                    c["f"],
                    best[0],
                    best[2],
                    db(np.sqrt((x[w] ** 2).mean()) / np.sqrt((fire[w] ** 2).mean())),
                )
            )


if __name__ == "__main__":
    main()
