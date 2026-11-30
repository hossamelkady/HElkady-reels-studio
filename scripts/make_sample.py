"""Builds a demo 'raw video' (cartoon speaker, Egyptian Arabic voice with pauses),
library icons and a looping music bed, so the studio can be tried with no footage."""
import math
import os
import subprocess
import sys
import wave

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from reelstudio import tts  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else "examples"
os.makedirs(OUT, exist_ok=True)
SR = 44100
LINES = [
    "إزاي تعمل ريل احترافي في خمس دقايق؟",
    "أول حاجة، صوّر الفيديو بالموبايل وإنت بتتكلم عادي.",
    "تاني حاجة، سيب الأداة تقطع السكتات وتزوّد الكابشن.",
    "والنتيجة؟ ريل جاهز وبيجيب أكتر من ١٠٠٠٠ مشاهدة.",
    "جرّبها دلوقتي.",
]
SCRIPT = " ".join(LINES)


def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR),
                          "-f", "f32le", "-"], stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def speech():
    parts = []
    for i, l in enumerate(LINES):
        p = "/tmp/_line%d.mp3" % i
        tts.synth(l, p, "ar-m")
        parts.append(decode(p))
        parts.append(np.zeros(int(SR * (0.9 if i < len(LINES) - 1 else 0.4)), dtype=np.float32))
    return np.concatenate(parts)


def write_wav(path, y):
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes())


def music(seconds, bpm=112):
    n = int(SR * seconds)
    y = np.zeros(n)
    beat = 60.0 / bpm
    t = np.arange(int(SR * 0.25)) / SR
    kick = np.sin(2 * np.pi * np.cumsum(120 * np.exp(-t * 22) + 45) / SR) * np.exp(-t * 12)
    hat = np.random.default_rng(3).standard_normal(int(SR * 0.04)) * np.exp(-np.arange(int(SR * .04)) / SR * 90) * 0.15
    k = 0
    while k * beat < seconds:
        i = int(k * beat * SR)
        y[i:i + len(kick)] += kick[:n - i]
        j = int((k + 0.5) * beat * SR)
        if j < n:
            y[j:j + len(hat)] += hat[:n - j]
        k += 1
    notes = [110, 110, 130.8, 98]
    for b in range(int(seconds / (beat * 4)) + 1):
        f = notes[b % 4]
        i = int(b * beat * 4 * SR)
        m = min(int(beat * 4 * SR), n - i)
        if m > 0:
            tt = np.arange(m) / SR
            y[i:i + m] += 0.18 * np.sin(2 * np.pi * f * tt) * np.minimum(1, tt * 20) * np.minimum(1, (m / SR - tt) * 20)
    return y / np.abs(y).max() * 0.8


def video(y, path):
    w, h, fps = 720, 1280, 30
    total = len(y) / SR
    nf = int(total * fps)
    spf = SR // fps
    env = np.array([np.sqrt(np.mean(y[i * spf:(i + 1) * spf] ** 2)) for i in range(nf)])
    env = env / (env.max() + 1e-9)
    p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                          "-s", "%dx%d" % (w, h), "-r", str(fps), "-i", "-", "-c:v", "libx264",
                          "-pix_fmt", "yuv420p", "-crf", "18", path], stdin=subprocess.PIPE)
    for f in range(nf):
        im = Image.new("RGB", (w, h))
        d = ImageDraw.Draw(im)
        for yy in range(0, h, 4):  # gradient room
            c = int(40 + 60 * yy / h)
            d.rectangle([0, yy, w, yy + 4], fill=(c // 2, c // 2 + 10, c + 40))
        d.rectangle([60, 180, 300, 520], fill=(30, 40, 80), outline=(90, 110, 170), width=6)  # window
        d.rectangle([0, 1000, w, h], fill=(25, 30, 55))
        bob = int(6 * math.sin(f / 9.0))
        cx, cy = w // 2, 640 + bob
        d.rounded_rectangle([cx - 190, cy + 170, cx + 190, cy + 600], 80, fill=(210, 140, 60))  # body
        d.rectangle([cx - 35, cy + 120, cx + 35, cy + 190], fill=(236, 190, 150))  # neck
        d.ellipse([cx - 150, cy - 170, cx + 150, cy + 170], fill=(240, 195, 155))  # face
        d.pieslice([cx - 160, cy - 200, cx + 160, cy + 60], 180, 360, fill=(40, 30, 30))  # hair
        blink = (f % 90) < 3
        for ex in (-65, 65):
            if blink:
                d.line([cx + ex - 22, cy - 20, cx + ex + 22, cy - 20], fill=(30, 20, 20), width=6)
            else:
                d.ellipse([cx + ex - 20, cy - 40, cx + ex + 20, cy], fill="white")
                d.ellipse([cx + ex - 9, cy - 30, cx + ex + 9, cy - 10], fill=(30, 20, 20))
        mo = int(6 + 70 * env[f])
        d.ellipse([cx - 45, cy + 60, cx + 45, cy + 60 + mo], fill=(120, 30, 40))
        p.stdin.write(im.tobytes())
    p.stdin.close()
    p.wait()


def icon(name, draw_fn):
    im = Image.new("RGBA", (480, 480), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([10, 10, 470, 470], 90, fill=(255, 255, 255, 235), outline=(255, 215, 0, 255), width=10)
    draw_fn(d)
    im.save(os.path.join(OUT, "..", "library", name))


def main():
    y = speech()
    write_wav("/tmp/_speech.wav", y)
    video(y, os.path.join(OUT, "raw_sample.mp4"))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", os.path.join(OUT, "raw_sample.mp4"),
                    "-i", "/tmp/_speech.wav", "-c:v", "copy", "-c:a", "aac", "-shortest",
                    os.path.join(OUT, "raw_sample_audio.mp4")], check=True)
    os.replace(os.path.join(OUT, "raw_sample_audio.mp4"), os.path.join(OUT, "raw_sample.mp4"))
    write_wav(os.path.join(OUT, "music_loop.wav"), music(40))
    open(os.path.join(OUT, "raw_sample_script.txt"), "w", encoding="utf-8").write(SCRIPT)

    def phone(d):
        d.rounded_rectangle([160, 50, 320, 430], 24, fill=(30, 30, 40))
        d.rounded_rectangle([172, 80, 308, 390], 10, fill=(80, 170, 255))
        d.ellipse([228, 398, 252, 422], fill=(200, 200, 200))

    def play(d):
        d.rounded_rectangle([60, 120, 420, 360], 50, fill=(230, 30, 30))
        d.polygon([(210, 175), (210, 305), (320, 240)], fill="white")

    def eye(d):
        d.ellipse([60, 150, 420, 330], fill=(245, 245, 245), outline=(30, 30, 30), width=10)
        d.ellipse([190, 170, 290, 310], fill=(40, 90, 200))
        d.ellipse([225, 210, 255, 270], fill=(10, 10, 10))

    icon("phone.png", phone)
    icon("play.png", play)
    icon("eye.png", eye)
    import json
    json.dump({"موبايل": "phone.png", "الموبايل": "phone.png", "ريل": "play.png",
               "مشاهدة": "eye.png"}, open(os.path.join(OUT, "..", "library", "library.json"), "w",
                                           encoding="utf-8"), ensure_ascii=False, indent=2)
    print("sample ready in", OUT)


main()
