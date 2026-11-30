"""Synthesised sound effects (no copyrighted samples) mixed on a timeline."""
import wave
import numpy as np

SR = 44100


def _env(n, a=0.01, r=0.3):
    e = np.ones(n)
    na, nr = int(SR * a), int(SR * r)
    e[:na] = np.linspace(0, 1, na)
    e[-nr:] *= np.linspace(1, 0, nr)
    return e


def whoosh(d=0.35):
    n = int(SR * d)
    rng = np.random.default_rng(1)
    noise = rng.standard_normal(n)
    # sweep a one-pole low-pass cutoff up then down
    out = np.zeros(n)
    y = 0.0
    for i in range(n):
        f = 0.02 + 0.5 * np.sin(np.pi * i / n) ** 2
        y += f * (noise[i] - y)
        out[i] = y
    out *= np.sin(np.pi * np.linspace(0, 1, n)) ** 1.5
    return out / (np.abs(out).max() + 1e-9) * 0.5


def pop(d=0.14):
    n = int(SR * d)
    t = np.arange(n) / SR
    f = 700 * np.exp(-t * 18) + 180
    s = np.sin(2 * np.pi * np.cumsum(f) / SR)
    return s * np.exp(-t * 30) * 0.7


def ding(d=0.5):
    n = int(SR * d)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * 1318 * t) + 0.5 * np.sin(2 * np.pi * 1975 * t)
    return s * np.exp(-t * 7) * 0.35


def click(d=0.05):
    n = int(SR * d)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 2500 * t) * np.exp(-t * 90) * 0.5


KINDS = {"whoosh": whoosh, "pop": pop, "ding": ding, "click": click}


def build_track(events, total, path):
    """events: list of (time_s, kind). Writes a stereo 16-bit wav of length total."""
    buf = np.zeros(int(SR * (total + 1.0)))
    cache = {}
    for t, kind in events:
        if kind not in cache:
            cache[kind] = KINDS[kind]()
        s = cache[kind]
        # whoosh ends on the cut, the others start on the event
        i = int(SR * t) - (len(s) * 2 // 3 if kind == "whoosh" else 0)
        i = max(i, 0)
        buf[i:i + len(s)] += s[:len(buf) - i]
    buf = np.clip(buf, -1, 1)
    pcm = (np.stack([buf, buf], axis=1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return path
