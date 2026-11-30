"""Image / video overlay library, triggered by keywords in the speech."""
import json
import os
import re


def _norm(s):
    s = re.sub(r"[\u064b-\u0652\u0640]", "", s)
    s = s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ة", "ه").replace("ى", "ي")
    return re.sub(r"[^\w]", "", s.lower())


def load(lib_dir):
    p = os.path.join(lib_dir, "library.json")
    if not os.path.exists(p):
        return {}
    data = json.load(open(p, encoding="utf-8"))
    return {_norm(k): os.path.join(lib_dir, v) for k, v in data.items()
            if os.path.exists(os.path.join(lib_dir, v))}


def pick(words_out, lib, gap=3.0, dur=1.8, limit=8):
    """words_out: words with output-timeline times. Returns [{t0,t1,file}]."""
    res, last = [], -99.0
    used = {}
    for w in words_out:
        n = _norm(w["text"])
        for kw, f in lib.items():
            if kw and (n == kw or (len(kw) > 3 and kw in n) or
                       (len(n) > 3 and n in kw)):
                if w["t0"] - last >= gap and used.get(f, 0) < 2 and len(res) < limit:
                    res.append({"t0": w["t0"], "t1": w["t0"] + dur, "file": f})
                    last = w["t0"]
                    used[f] = used.get(f, 0) + 1
                break
    return res
