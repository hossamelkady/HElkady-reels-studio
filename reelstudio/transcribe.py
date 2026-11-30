"""Speech to word timings (faster-whisper, free and local) and script alignment."""
import re


def transcribe(audio_path, lang="ar", model="small"):
    from faster_whisper import WhisperModel
    m = WhisperModel(model, device="cpu", compute_type="int8")
    segs, _ = m.transcribe(audio_path, language=lang, word_timestamps=True,
                           vad_filter=False)
    words = []
    for s in segs:
        for w in (s.words or []):
            t = w.word.strip()
            if t:
                words.append({"t0": float(w.start), "t1": float(w.end), "text": t})
    return words


def apply_script(words, script):
    """Keep the recognised timing but use the exact words the user wrote.

    Whisper often mangles Egyptian dialect. If the user gives the real text, we
    spread those tokens over the recognised speech time by character length.
    """
    toks = script.split()
    if not words or not toks:
        return words
    if len(toks) == len(words):
        return [{"t0": w["t0"], "t1": w["t1"], "text": t} for w, t in zip(words, toks)]
    # cumulative speech-time axis (gaps removed)
    axis, acc = [], 0.0
    for w in words:
        d = max(w["t1"] - w["t0"], 0.01)
        axis.append((acc, acc + d, w))
        acc += d
    total = acc
    weights = [max(len(t), 1) for t in toks]
    wsum = float(sum(weights))

    def to_real(x):
        for a0, a1, w in axis:
            if x <= a1 + 1e-9:
                f = 0 if a1 == a0 else (x - a0) / (a1 - a0)
                return w["t0"] + f * (w["t1"] - w["t0"])
        return words[-1]["t1"]

    out, c = [], 0.0
    for t, wt in zip(toks, weights):
        s, e = c / wsum * total, (c + wt) / wsum * total
        out.append({"t0": to_real(s), "t1": to_real(e), "text": t})
        c += wt
    return out


_AR_NUM = ["صفر", "واحد", "اتنين", "اثنين", "ثلاثة", "تلاتة", "ثلاث", "أربعة", "اربعة",
           "خمسة", "خمس", "ستة", "سبعة", "تمانية", "ثمانية", "تسعة", "عشرة", "عشر",
           "مية", "مائة", "ثمانية", "ثلاثون", "عشرون", "خمسون", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "twenty", "thirty", "fifty", "hundred", "thousand", "million", "percent", "ألف", "الف", "مليون", "في المية", "بالمية"]


def is_number(tok):
    t = re.sub(r"[^\w]", "", tok, flags=re.UNICODE)
    if not t:
        return False
    if re.fullmatch(r"[0-9\u0660-\u0669\u06f0-\u06f9]+", t):
        return True
    return t.lower() in _AR_NUM
