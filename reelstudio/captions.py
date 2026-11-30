"""ASS caption generator: 6 Arabic-friendly styles + motion graphics layers."""
from .edit import PUNCT
from .transcribe import is_number

W, H = 1080, 1920
WHITE, BLACK = "&H00FFFFFF", "&H00000000"
YELLOW, GOLD, GREEN, RED, TEAL = "&H0000FFFF", "&H0028C8FF", "&H005AFF3C", "&H003232FF", "&H00C8DC00"
KUFI, NASKH = "Noto Kufi Arabic", "Noto Naskh Arabic"

STYLES = {
    "hormozi": "Bold white words, current word yellow with a pop. 3 words at a time.",
    "mrbeast": "Huge colourful words with thick outline and bounce. 2 words at a time.",
    "podcast": "Clean boxed subtitles, current word highlighted. Full phrases.",
    "cinematic": "Letterbox bars and soft serif lines that fade in and out.",
    "motion3d": "One giant word at a time with a 3D extruded look and flip-in.",
    "behind": "Giant words sit BEHIND the person (needs a real person in frame, free AI mask).",
    "numbers": "Normal captions, but every number pops up huge in the middle of the screen.",
}


def _t(x):
    x = max(x, 0)
    h, m = int(x // 3600), int(x % 3600 // 60)
    return "%d:%02d:%05.2f" % (h, m, x % 60)


def _esc(s):
    return s.replace("{", "(").replace("}", ")").replace("\\", "")


def _clean(s, keep_punct=False):
    return _esc(s if keep_punct else s.strip(PUNCT + "()\"'«»-"))


def _style(name, font, size, primary, outline=BLACK, back="&H00000000", bold=1, bstyle=1,
           outl=8, shadow=0, an=2, mv=560, spacing=0):
    return ("Style: %s,%s,%d,%s,%s,%s,%s,%d,0,0,0,100,100,%d,0,%d,%d,%d,%d,60,60,%d,1"
            % (name, font, size, primary, primary, outline, back, bold, spacing, bstyle,
               outl, shadow, an, mv))


def header(styles):
    return "\n".join([
        "[Script Info]", "ScriptType: v4.00+", "PlayResX: %d" % W, "PlayResY: %d" % H,
        "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
        "[V4+ Styles]",
        "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,"
        "Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,"
        "Alignment,MarginL,MarginR,MarginV,Encoding",
        *styles, "",
        "[Events]",
        "Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text", ""])


def ev(start, end, style, text, layer=0):
    return "Dialogue: %d,%s,%s,%s,,0,0,0,,%s" % (layer, _t(start), _t(end), style, text)


def chunk(words, max_words, max_dur=2.4, gap=0.5):
    out, cur = [], []
    for w in words:
        if cur:
            brk = (len(cur) >= max_words or w["t0"] - cur[-1]["t1"] > gap or
                   w["t1"] - cur[0]["t0"] > max_dur or cur[-1]["text"][-1:] in PUNCT)
            if brk:
                out.append(cur)
                cur = []
        cur.append(w)
    if cur:
        out.append(cur)
    return out


def _word_spans(ch):
    """(start, end) per word, so every word is on screen from its start to the next start."""
    spans = []
    for i, w in enumerate(ch):
        s = w["t0"]
        e = ch[i + 1]["t0"] if i + 1 < len(ch) else w["t1"] + 0.15
        spans.append((s, max(e, s + 0.08)))
    return spans


def _highlight_events(words, style, max_words, hi, pop=True, colors=None, keep_punct=False,
                      big=118):
    lines = []
    for ch in chunk(words, max_words):
        spans = _word_spans(ch)
        for i, (s, e) in enumerate(spans):
            parts = []
            for j, w in enumerate(ch):
                txt = _clean(w["text"], keep_punct)
                if j == i:
                    col = colors[(i + len(w["text"])) % len(colors)] if colors else hi
                    anim = ("\\fscx%d\\fscy%d\\t(0,110,\\fscx%d\\fscy%d)" %
                            (80, 80, big, big)) if pop else ""
                    parts.append("{\\1c%s&%s}%s{\\r%s}" % (col, anim, txt, style))
                else:
                    parts.append(txt)
            lines.append(ev(s, e, style, " ".join(parts)))
    return lines


def build(words, total, style="hormozi", hook=None, name=None, title=None, bar=True,
          latin=False):
    KUFI, NASKH = ("Noto Sans", "Noto Serif") if latin else ("Noto Kufi Arabic", "Noto Naskh Arabic")
    styles = [
        _style("Hormozi", KUFI, 110, WHITE, outl=9, mv=540),
        _style("Beast", KUFI, 128, WHITE, outl=12, mv=520),
        _style("Podcast", KUFI, 72, WHITE, outline="&H00302418", bstyle=3, back="&H00302418", outl=16, mv=300, bold=1),
        _style("Cine", NASKH, 74, WHITE, outl=2, shadow=3, mv=230, bold=0, spacing=0),
        _style("Num", KUFI, 86, WHITE, outl=9, mv=420),
        _style("Plain", KUFI, 100, WHITE, outl=0, an=5, mv=0),
        _style("Hook", KUFI, 78, BLACK, outline="&H0000D7FF", back="&H0000D7FF", bstyle=3, outl=26, an=5, mv=0),
        _style("Name", KUFI, 64, WHITE, outl=0, an=4, mv=0),
        _style("Role", KUFI, 44, "&H00D7D7D7", outl=0, an=4, mv=0, bold=0),
    ]
    lines = []
    if style == "hormozi":
        lines += _highlight_events(words, "Hormozi", 3, YELLOW)
    elif style == "mrbeast":
        lines += _highlight_events(words, "Beast", 2, GREEN, colors=[GREEN, YELLOW, WHITE, RED],
                                   big=125)
    elif style == "podcast":
        lines += _highlight_events(words, "Podcast", 6, TEAL, pop=False, keep_punct=True, big=100)
    elif style == "cinematic":
        for ch in chunk(words, 7, max_dur=3.2, gap=0.7):
            s, e = ch[0]["t0"], ch[-1]["t1"] + 0.25
            txt = " ".join(_clean(w["text"], True) for w in ch)
            lines.append(ev(s, e, "Cine", "{\\fad(260,260)}" + txt))
        for y in (0, H - 170):
            lines.append(ev(0, total, "Plain",
                            "{\\an7\\pos(0,%d)\\p1\\1c&H000000&\\bord0}m 0 0 l %d 0 %d 170 0 170"
                            "{\\p0}" % (y, W, W), layer=0))
    elif style == "motion3d":
        for i, w in enumerate(words):
            s = w["t0"]
            e = words[i + 1]["t0"] if i + 1 < len(words) else w["t1"] + 0.2
            e = max(e, s + 0.12)
            txt = _clean(w["text"])
            pos = "\\an5\\pos(%d,%d)" % (W // 2, 1180)
            anim = "\\frx-70\\fscx70\\fscy70\\t(0,170,\\frx0\\fscx100\\fscy100)"
            for k in range(9, 0, -1):
                shade = "&H00%02X%02X%02X&" % (20 + k * 4, 40 + k * 6, 120 + k * 8)
                lines.append(ev(s, e, "Beast",
                                "{\\an5\\fs210\\1c%s\\3c&H00000000&\\bord2%s\\pos(%d,%d)}%s" %
                                (shade, anim, W // 2 + k * 2, 1180 + k * 3, txt), layer=0))
            lines.append(ev(s, e, "Beast", "{\\fs210\\1c&H00FFFFFF&\\3c&H00000000&\\bord3%s%s}%s" %
                            (anim, pos, txt), layer=1))
    elif style == "numbers":
        lines += _highlight_events(words, "Num", 3, GOLD)
        for i, w in enumerate(words):
            if is_number(w["text"]):
                s = w["t0"]
                e = w["t1"] + 0.55
                anim = ("\\fscx40\\fscy40\\t(0,120,\\fscx125\\fscy125)\\t(120,230,\\fscx100\\fscy100)"
                        "\\fad(0,200)")
                lines.append(ev(s, e, "Beast", "{\\an5\\pos(%d,%d)\\1c%s&\\3c&H00000000&\\bord14"
                                "\\fs250%s}%s" % (W // 2, 760, GOLD, anim, _clean(w["text"])),
                                layer=3))
    elif style == "behind":
        # giant words are rendered separately (build_behind); small captions keep it readable
        lines += _highlight_events(words, "Hormozi", 3, YELLOW)
    else:
        raise ValueError("unknown style " + style)

    # --- motion graphics ---
    if bar:
        lines.append(ev(0, total, "Plain",
                        "{\\an7\\pos(0,0)\\fscx0\\1c&H0000D7FF&\\bord0\\t(0,%d,\\fscx100)\\p1}"
                        "m 0 0 l %d 0 %d 14 0 14{\\p0}" % (int(total * 1000), W, W), layer=5))
    if hook:
        lines.append(ev(0.1, 2.6, "Hook", "{\\an5\\pos(%d,330)\\fscx60\\fscy60\\fad(120,300)"
                        "\\t(0,180,\\fscx108\\fscy108)\\t(180,300,\\fscx100\\fscy100)}%s" %
                        (W // 2, _esc(hook)), layer=6))
    if name:
        s, e = 0.9, min(total, 5.0)
        lines.append(ev(s, e, "Plain", "{\\an4\\move(-700,1650,60,1650,0,350)\\fad(0,250)\\p1"
                        "\\1c&H00000000&\\1a&H55&\\bord0}m 0 0 l 640 0 640 130 0 130{\\p0}",
                        layer=6))
        lines.append(ev(s, e, "Plain", "{\\an4\\move(-700,1650,60,1650,0,350)\\fad(0,250)\\p1"
                        "\\1c&H0000D7FF&\\bord0}m 0 0 l 10 0 10 130 0 130{\\p0}", layer=7))
        lines.append(ev(s, e, "Name", "{\\move(-640,1690,90,1690,60,410)\\fad(0,250)}" + _esc(name),
                        layer=8))
        if title:
            lines.append(ev(s, e, "Role", "{\\move(-640,1738,90,1738,60,410)\\fad(0,250)}" +
                            _esc(title), layer=8))
    return header(styles) + "\n".join(lines) + "\n"


def _best_y(prof, t0, t1, fs, pref, fps=30):
    """Pick the text height where the person covers the least of the text band."""
    import numpy as np
    a, b = int(t0 * fps), max(int(t1 * fps), int(t0 * fps) + 1)
    p = prof[min(a, len(prof) - 1):min(b, len(prof))].mean(axis=0)
    rows = len(p)
    best, by = 9.0, pref
    for y in range(260, 1520, 20):
        lo, hi = int((y - fs * 0.45) / H * rows), int((y + fs * 0.45) / H * rows)
        lo, hi = max(lo, 0), min(hi, rows)
        if hi <= lo:
            continue
        cost = abs(float(p[lo:hi].mean()) - 0.13) + 0.00025 * abs(y - pref)
        if cost < best:
            best, by = cost, y
    return by


def build_behind(words, total, latin=False, y=760, prof=None):
    """Giant one-word-at-a-time text, rendered under the person by the mask merge.
    Each word is placed where the person covers the least of it, so it stays readable."""
    font = "Noto Sans Display Black" if latin else "Noto Kufi Arabic Black"
    st = _style("Giant", font, 250, WHITE, outl=0, an=5, mv=0, bold=0)
    lines = []
    for i, w in enumerate(words):
        s = w["t0"]
        e = words[i + 1]["t0"] if i + 1 < len(words) else w["t1"] + 0.25
        e = max(e, s + 0.15)
        txt = _clean(w["text"])
        fs = max(170, min(420, int(1040 / (max(len(txt), 3) * 0.5))))
        yy = _best_y(prof, s, e, fs, y) if prof is not None else y
        col = [WHITE, YELLOW, GOLD][i % 3]
        anim = "\\fscx70\\fscy70\\t(0,140,\\fscx100\\fscy100)"
        lines.append(ev(s, e, "Giant", "{\\an5\\pos(%d,%d)\\fs%d\\1c%s&\\3c&H00000000&\\bord8%s}%s"
                        % (W // 2, yy, fs, col, anim, txt)))
    return header([st]) + "\n".join(lines) + "\n"
