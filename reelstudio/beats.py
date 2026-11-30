"""Tiny beat tracker (numpy only): tempo from onset autocorrelation, phase by grid fit."""
import subprocess
import numpy as np


def _load(path, sr=22050):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(sr),
                          "-f", "f32le", "-"], stdout=subprocess.PIPE).stdout
    return np.frombuffer(raw, dtype=np.float32), sr


def beat_times(path, bpm_range=(80, 160)):
    y, sr = _load(path)
    if len(y) < sr * 3:
        return []
    hop, n = 512, 1024
    win = np.hanning(n)
    frames = 1 + (len(y) - n) // hop
    mag = np.empty((frames, n // 2 + 1), dtype=np.float32)
    for i in range(frames):
        mag[i] = np.abs(np.fft.rfft(y[i * hop:i * hop + n] * win))
    flux = np.maximum(0, np.diff(np.log1p(mag), axis=0)).sum(axis=1)
    flux = (flux - flux.mean()) / (flux.std() + 1e-9)
    fps = sr / hop
    ac = np.correlate(flux, flux, "full")[len(flux) - 1:]
    lo, hi = int(fps * 60 / bpm_range[1]), int(fps * 60 / bpm_range[0])
    lag = lo + int(np.argmax(ac[lo:hi]))
    period = lag / fps
    best, best_phase = -1e9, 0.0
    for ph in np.arange(0, period, 1.0 / fps):
        ts = np.arange(ph, len(flux) / fps, period)
        idx = np.clip((ts * fps).astype(int), 0, len(flux) - 1)
        s = flux[idx].sum()
        if s > best:
            best, best_phase = s, ph
    return list(np.arange(best_phase, len(y) / sr, period))
