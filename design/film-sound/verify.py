import json, sys, numpy as np, wave
from scipy import signal
import sound as S

SR = S.SR
EV = sys.argv[1]
WAV = sys.argv[2]
ev = json.load(open(EV))
w = wave.open(WAV)
raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.uint8).reshape(-1, 3)
y = (
    raw[:, 0].astype(np.int32)
    | (raw[:, 1].astype(np.int32) << 8)
    | (raw[:, 2].astype(np.int8).astype(np.int32) << 16)
).reshape(-1, 2) / 8388608.0
mix, _ = S.premix(ev)
ym, gain = S.master(mix)
db = lambda v: 20 * np.log10(np.maximum(v, 1e-12))
print(
    "master gain dB %.2f  peak premix*gain %.2f dBFS  -> limiter GR max %.2f dB"
    % (
        db(gain),
        db(np.abs(mix * gain).max()),
        db(np.abs(mix * gain).max()) - db(np.abs(y).max()),
    )
)
over = np.abs(mix * gain).max(1) > 10 ** (-1.35 / 20)
print(
    "samples over ceiling before limiter: %d (%.1f ms)" % (over.sum(), over.sum() / 48)
)
ok = np.abs(mix * gain).max(1) > 0.6
print(
    "samples above soft-clip knee (-4.4 dBFS): %.1f ms, in seconds:" % (ok.sum() / 48),
    sorted(set((np.nonzero(ok)[0] // 4800 / 10).tolist()))[:60],
)
print(
    "DC",
    y.mean(0),
    " sample peak dB",
    db(np.abs(y).max()),
    " LR corr",
    np.corrcoef(y[:, 0], y[:, 1])[0, 1],
)
# clicks: largest sample-to-sample jump
d = np.abs(np.diff(y, axis=0)).max(1)
i = d.argmax()
print("max sample jump %.3f at f%.2f" % (d.max(), i / 2000))
# silence before slam
for s in ev["snds"]:
    if s["type"] == "slam":
        i = int(round(s["f"] * 2000))
        for a, b in (
            (-5 / 24, 0),
            (-7 / 24, -5 / 24),
            (-10 / 24, -7 / 24),
            (-15 / 24, -10 / 24),
            (-1.0, -15 / 24),
        ):
            seg = y[i + int(a * SR) : i + int(b * SR)]
            print(
                "  pre-slam %.2f..%.2f s: rms %.1f dBFS peak %.1f"
                % (a, b, db(np.sqrt((seg**2).mean())), db(np.abs(seg).max()))
            )
# onsets
print("onsets from solo renders (ms rel. frame; t of 20% of peak, t of peak):")
worst = 0
for k, s in enumerate(ev["snds"]):
    if s["type"] in (
        "fall",
        "creak",
        "twirl",
        "strain",
        "rush",
        "tremble",
        "trickle",
        "line",
        "blind",
        "scribble",
        "tear",
    ):
        continue
    st, _ = S.premix(ev, solo=k, room=False)
    m = np.abs(st).max(1)
    if m.max() == 0:
        continue
    i = int(round(s["f"] * 2000))
    j = np.argmax(m >= 0.2 * m.max())
    o = (j - i) / 48
    worst = max(worst, abs(o))
    if (
        s["type"]
        in (
            "thud",
            "boing",
            "slam",
            "resolve",
            "burst",
            "clack",
            "finale",
            "tap",
            "flop",
            "grab",
            "gulp",
        )
        or abs(o) > 5
    ):
        print(
            "  %-8s f%-7g %+5.2f ms   peak at %+6.1f ms"
            % (s["type"], s["f"], o, (m.argmax() - i) / 48)
        )
print("worst onset error over all percussive events: %.2f ms" % worst)
# momentary loudness timeline
yk = signal.lfilter(*S.K2, signal.lfilter(*S.K1, y, axis=0), axis=0)
cs = np.concatenate([[0], np.cumsum((yk**2).sum(1))])
blk = int(0.4 * SR)
st = np.arange(0, len(y) - blk, 2400)
M = -0.691 + 10 * np.log10((cs[st + blk] - cs[st]) / blk + 1e-20)
print("momentary loudness, max per second (LUFS):")
print(
    " ".join(
        "%d:%.0f" % (q, M[q * 20 : (q + 1) * 20].max())
        for q in range(len(M) // 20 + 1)
        if len(M[q * 20 : (q + 1) * 20])
    )
)
top = np.argsort(-M)[:1]
print("loudest 400ms block starts f%.1f: %.1f LUFS" % (st[top[0]] / 2000, M[top[0]]))
# per-type stems: level + spectrum balance
types = sorted({s["type"] for s in ev["snds"]}) + ["motion"]
bands = [
    (20, 60),
    (60, 120),
    (120, 250),
    (250, 1000),
    (1000, 3000),
    (3000, 6000),
    (6000, 12000),
    (12000, 24000),
]


def bandpow(x):
    f, P = signal.welch(x.mean(1) if x.ndim > 1 else x, SR, nperseg=8192)
    return [10 * np.log10(P[(f >= a) & (f < b)].sum() + 1e-20) for a, b in bands]


def mom(x):
    k = signal.lfilter(*S.K2, signal.lfilter(*S.K1, x, axis=0), axis=0)
    c = np.concatenate([[0], np.cumsum((k**2).sum(1))])
    q = np.arange(0, len(x) - blk, 2400)
    return (-0.691 + 10 * np.log10((c[q + blk] - c[q]) / blk + 1e-20)).max()


print("type      peakdB  maxMomentaryLUFS  | band share dB rel total:", bands)
full = bandpow(y)
for t in types:
    st, _ = S.premix(ev, {t})
    st = st * gain
    r = np.sqrt(
        np.maximum(signal.convolve((st**2).sum(1), np.ones(2400) / 2400, "same"), 0)
    )
    bp_ = np.array(bandpow(st))
    tot = 10 * np.log10((10 ** (bp_ / 10)).sum())
    print(
        "%-9s %6.1f %9.1f   | " % (t, db(np.abs(st).max()), mom(st))
        + " ".join("%6.1f" % v for v in bp_ - tot)
    )
fb = np.array(full)
print(
    "FULL MIX band dB rel total: "
    + " ".join("%6.1f" % v for v in fb - 10 * np.log10((10 ** (fb / 10)).sum()))
)


# resolve / finale pitches
def peaks(f0, dur=0.5, off=0.05, lo=100, hi=1500, k=7):
    i = int((f0 / 24 + off) * SR)
    seg = y[i : i + int(dur * SR)].mean(1) * np.hanning(int(dur * SR))
    n = 1 << 18
    P = np.abs(np.fft.rfft(seg, n))
    fr = np.fft.rfftfreq(n, 1 / SR)
    msk = (fr > lo) & (fr < hi)
    pk, _ = signal.find_peaks(
        P * msk, height=P[msk].max() * 0.08, distance=int(12 / (SR / n))
    )
    pk = sorted(pk, key=lambda q: -P[q])[:k]
    return sorted(
        (
            round(fr[q], 1),
            round(db(P[q] / P[msk].max()), 1),
            round(69 + 12 * np.log2(fr[q] / 440), 2),
        )
        for q in pk
    )


for s in ev["snds"]:
    if s["type"] == "resolve":
        print("resolve FFT peaks (Hz, rel dB, midi):", peaks(s["f"]))
    if s["type"] == "finale":
        print("finale chord FFT peaks:", peaks(s["f"] + 5, dur=0.8))
    if s["type"] == "finale":
        print(
            "finale spring 1 / 2:",
            peaks(s["f"], dur=0.09, off=0.012, lo=200, k=2),
            peaks(s["f"] + 2.5, dur=0.09, off=0.012, lo=200, k=3),
        )
    if s["type"] == "boing" and 60 < s["f"] < 160 and 0 <= s["note"] <= 4:
        print("boing f%g" % s["f"], peaks(s["f"], dur=0.3, off=0.12, lo=200, k=2))
# brightness: level of everything above 6 kHz, 20 ms windows
hf = signal.sosfilt(signal.butter(4, 6000, "high", fs=SR, output="sos"), y, axis=0)
e = np.sqrt(np.maximum(signal.convolve((hf**2).sum(1), np.ones(960) / 960, "same"), 0))
i = e.argmax()
al = np.sqrt(np.maximum(signal.convolve((y**2).sum(1), np.ones(960) / 960, "same"), 0))
print(
    ">6 kHz: loudest 20 ms window %.1f dBFS rms at f%.1f (full-band there %.1f); hf peak sample %.1f dBFS; whole-film >6k rms %.1f vs full %.1f"
    % (
        db(e[i]),
        i / 2000,
        db(al[i]),
        db(np.abs(hf).max()),
        db(np.sqrt((hf**2).mean())),
        db(np.sqrt((y**2).mean())),
    )
)
sub = signal.sosfilt(signal.butter(4, 60, "low", fs=SR, output="sos"), y, axis=0)
lo = signal.sosfilt(signal.butter(4, [80, 300], "band", fs=SR, output="sos"), y, axis=0)
for s in ev["snds"]:
    if s["type"] in ("slam",) or (s["type"] == "thud" and s["f"] < 30):
        i = int(s["f"] * 2000)
        w = slice(i, i + int(0.4 * SR))
        print(
            "%s f%g  first 400ms rms: <60Hz %.1f dB, 80-300Hz %.1f dB, full %.1f dB"
            % (
                s["type"],
                s["f"],
                db(np.sqrt((sub[w] ** 2).mean())),
                db(np.sqrt((lo[w] ** 2).mean())),
                db(np.sqrt((y[w] ** 2).mean())),
            )
        )
# held frames before slam
c = ev.get("cues", {})
for s in ev["snds"]:
    if s["type"] == "slam":
        a = int((s["f"] - 5) * 2000)
        b = int(s["f"] * 2000)
        print(
            "frames %g-%g (held): max |sample| = %g"
            % (s["f"] - 5, s["f"] - 1, np.abs(y[a:b]).max())
        )
