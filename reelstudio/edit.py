"""Edit planning: remove silences, choose cut points (snapped to the beat when music
is given) and give every shot a different zoom."""
import random

PUNCT = "،,.؟?!:؛;"


def kept_ranges(words, duration, pad_in=0.10, pad_out=0.18, merge_gap=0.45):
    rng = []
    for w in words:
        a, b = max(0.0, w["t0"] - pad_in), min(duration, w["t1"] + pad_out)
        if rng and a - rng[-1][1] <= merge_gap:
            rng[-1][1] = max(rng[-1][1], b)
        else:
            rng.append([a, b])
    return [tuple(r) for r in rng]


class Timeline:
    """Maps source seconds to output seconds through the kept segments."""

    def __init__(self, segments):
        self.segments = segments
        acc = 0.0
        for s in segments:
            s["o0"] = acc
            acc += s["b"] - s["a"]
            s["o1"] = acc
        self.total = acc

    def out(self, t):
        for s in self.segments:
            if s["a"] - 1e-6 <= t <= s["b"] + 1e-6:
                return s["o0"] + (t - s["a"])
        # time fell in a removed gap: snap to the next segment start
        for s in self.segments:
            if t < s["a"]:
                return s["o0"]
        return self.total


def _range_out(ranges):
    acc, res = 0.0, []
    for a, b in ranges:
        res.append((a, b, acc))
        acc += b - a
    return res


def plan(words, duration, beats=None, min_seg=1.3, max_seg=3.2, seed=7):
    rng = random.Random(seed)
    ranges = kept_ranges(words, duration)
    rmap = _range_out(ranges)

    def to_out(t):
        for a, b, o in rmap:
            if a <= t <= b:
                return o + t - a
        return 0.0

    # candidate cut points: gaps between words (and after punctuation)
    cands = []
    for i in range(len(words) - 1):
        g0, g1 = words[i]["t1"], words[i + 1]["t0"]
        t = (g0 + g1) / 2 if g1 > g0 else g0
        punct = words[i]["text"][-1:] in PUNCT
        cands.append((t, max(g1 - g0, 0.0), punct))

    def score(c):
        t, gap, punct = c
        s = gap * 2 + (0.6 if punct else 0.0)
        if beats:
            d = min(abs(to_out(t) - b) for b in beats)
            s -= d * 4
        return s

    segs = []
    for a, b in ranges:
        cur = a
        while b - cur > max_seg:
            pool = [c for c in cands if cur + min_seg <= c[0] <= min(b - 0.6, cur + max_seg)]
            if not pool:
                break
            best = max(pool, key=score)
            segs.append({"a": cur, "b": best[0]})
            cur = best[0]
        segs.append({"a": cur, "b": b})

    # varied zoom: punch-ins and slow push-ins, never the same look twice in a row
    looks = [(1.0, 1.10), (1.22, 1.22), (1.06, 1.18), (1.35, 1.35), (1.14, 1.04), (1.0, 1.0)]
    last = None
    for s in segs:
        choice = rng.choice([l for l in looks if l != last])
        s["z0"], s["z1"] = choice
        last = choice
    return Timeline(segs)
