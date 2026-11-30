"""Person mask video with MediaPipe selfie segmentation (free, runs on CPU)."""
import os
import subprocess
import urllib.request

import numpy as np

MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/image_segmenter/"
             "selfie_segmenter/float16/latest/selfie_segmenter.tflite")
MODEL_PATH = os.path.expanduser("~/.cache/reelstudio/selfie_segmenter.tflite")


def _model():
    if not os.path.exists(MODEL_PATH):
        os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
        urllib.request.urlretrieve(MODEL_URL, MODEL_PATH)
    return MODEL_PATH


def mask_video(video, out, w=540, h=960, fps=30, sw=432, sh=768):
    """Writes a grayscale mask video (white = person) the same size as `video`."""
    import mediapipe as mp
    from mediapipe.tasks import python as mpt
    from mediapipe.tasks.python import vision
    opts = vision.ImageSegmenterOptions(
        base_options=mpt.BaseOptions(model_asset_path=_model()),
        running_mode=vision.RunningMode.VIDEO, output_confidence_masks=True,
        output_category_mask=False)
    seg = vision.ImageSegmenter.create_from_options(opts)
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", video, "-vf",
                            "fps=%d,scale=%d:%d" % (fps, sw, sh), "-f", "rawvideo",
                            "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    enc = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "gray",
                            "-s", "%dx%d" % (sw, sh), "-r", str(fps), "-i", "-",
                            "-vf", "scale=%d:%d:flags=bicubic,gblur=sigma=2" % (w, h),
                            "-c:v", "ffv1", "-pix_fmt", "gray", out], stdin=subprocess.PIPE)
    n, size = 0, sw * sh * 3
    prev = None
    prof = []
    while True:
        buf = dec.stdout.read(size)
        if len(buf) < size:
            break
        rgb = np.frombuffer(buf, np.uint8).reshape(sh, sw, 3)
        res = seg.segment_for_video(
            mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)),
            int(n * 1000 / fps))
        m = res.confidence_masks[0].numpy_view().astype(np.float32)
        # the selfie model returns person confidence on some builds and background on others
        if m[sh // 2 - 40:sh // 2 + 40, sw // 2 - 40:sw // 2 + 40].mean() < 0.5 and m.mean() > 0.5:
            m = 1 - m
        if prev is not None:
            m = 0.6 * m + 0.4 * prev  # light temporal smoothing against flicker
        prev = m
        mm = (m > 0.5)[:, int(sw * .15):int(sw * .85)]
        prof.append(mm.mean(axis=1).astype(np.float16))
        enc.stdin.write((np.clip((m - 0.35) / 0.3, 0, 1) * 255).astype(np.uint8).tobytes())
        n += 1
    enc.stdin.close()
    enc.wait()
    dec.wait()
    try:
        seg.close()
    except Exception:
        pass
    return out, (np.stack(prof).astype(np.float32) if prof else np.zeros((1, sh), np.float32))
