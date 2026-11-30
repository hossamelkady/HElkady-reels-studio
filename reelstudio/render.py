import os
from .utils import run, log

W, H, FPS = 1080, 1920, 30
FONTS = "/usr/share/fonts"


def _fit(fit):
    if fit == "blur":
        return ("split[bg][fg];[bg]scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d,"
                "boxblur=30:5[bgb];[fg]scale=%d:%d:force_original_aspect_ratio=decrease[fgs];"
                "[bgb][fgs]overlay=(W-w)/2:(H-h)/2" % (W, H, W, H, W, H))
    return "scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d" % (W, H, W, H)


def render_base(video, audio, timeline, out, fit="cover", loop_video=False):
    """Cut, zoom and join the segments. Audio comes from `audio` (video itself or voice-over)."""
    parts, vs, As = [], [], []
    for i, s in enumerate(timeline.segments):
        d = s["b"] - s["a"]
        z0, z1 = s["z0"], s["z1"]
        zoom = ("scale=w='trunc(%d*(%.3f+(%.3f)*t/%.3f)/2)*2':h=-2:eval=frame,crop=%d:%d"
                % (W, z0, z1 - z0, max(d, 0.05), W, H))
        parts.append("[0:v]trim=start=%.3f:end=%.3f,setpts=PTS-STARTPTS,fps=%d,%s,%s,setsar=1[v%d]"
                     % (s["a"], s["b"], FPS, _fit(fit), zoom, i))
        parts.append("[1:a]atrim=start=%.3f:end=%.3f,asetpts=PTS-STARTPTS,aresample=44100,"
                     "aformat=channel_layouts=stereo,afade=t=in:d=0.02,afade=t=out:st=%.3f:d=0.02[a%d]"
                     % (s["a"], s["b"], max(d - 0.02, 0), i))
        vs.append("[v%d][a%d]" % (i, i))
    parts.append("%sconcat=n=%d:v=1:a=1[v][a]" % ("".join(vs), len(vs)))
    fc = ";".join(parts)
    cmd = ["ffmpeg", "-y", "-v", "error"]
    if loop_video:
        cmd += ["-stream_loop", "-1"]
    cmd += ["-i", video, "-i", audio, "-filter_complex", fc, "-map", "[v]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "fast", "-crf", "17", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", out]
    run(cmd)
    return out


def render_final(base, ass_path, overlays, sfx_wav, music, total, out, workdir):
    cmd = ["ffmpeg", "-y", "-v", "error", "-i", base]
    fc = []
    cur = "[0:v]"
    idx = 1
    for k, o in enumerate(overlays):
        d = o["t1"] - o["t0"]
        ext = os.path.splitext(o["file"])[1].lower()
        if ext in (".png", ".jpg", ".jpeg", ".webp"):
            cmd += ["-loop", "1", "-framerate", str(FPS), "-t", "%.2f" % d, "-i", o["file"]]
        else:
            cmd += ["-stream_loop", "-1", "-t", "%.2f" % d, "-i", o["file"]]
        fc.append("[%d:v]scale=520:-2,format=rgba,fade=t=in:st=0:d=0.2:alpha=1,"
                  "fade=t=out:st=%.2f:d=0.25:alpha=1,setpts=PTS+%.3f/TB[ov%d]"
                  % (idx, d - 0.25, o["t0"], k))
        fc.append("%s[ov%d]overlay=x=(W-w)/2:y='450+50*max(0,1-(t-%.3f)/0.25)':"
                  "enable='between(t,%.3f,%.3f)'[o%d]" % (cur, k, o["t0"], o["t0"], o["t1"], k))
        cur = "[o%d]" % k
        idx += 1
    fc.append("%sass=%s:fontsdir=%s[vout]" % (cur, ass_path, FONTS))
    amix_in = ["[0:a]"]
    if sfx_wav:
        cmd += ["-i", sfx_wav]
        fc.append("[%d:a]volume=0.9[sfx]" % idx)
        amix_in.append("[sfx]")
        idx += 1
    if music:
        cmd += ["-stream_loop", "-1", "-i", music]
        fc.append("[%d:a]atrim=0:%.2f,asetpts=PTS-STARTPTS,volume=0.14,afade=t=out:st=%.2f:d=1[mus]"
                  % (idx, total, max(total - 1, 0)))
        amix_in.append("[mus]")
        idx += 1
    fc.append("%samix=inputs=%d:duration=first:normalize=0,alimiter=limit=0.95[aout]"
              % ("".join(amix_in), len(amix_in)))
    cmd += ["-filter_complex", ";".join(fc), "-map", "[vout]", "-map", "[aout]",
            "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-t", "%.2f" % total, out]
    run(cmd)
    return out


def render_behind(base, behind_ass, mask, out):
    """Words are drawn on a copy of the video, then the person from the original is put back on top."""
    fc = ("[0:v]split[a][b];[a]ass=%s:fontsdir=%s,format=gbrp[t];[b]format=gbrp[o];"
          "[1:v]format=gray,scale=%d:%d[m];[t][o][m]maskedmerge,format=yuv420p[v]"
          % (behind_ass, FONTS, W, H))
    run(["ffmpeg", "-y", "-v", "error", "-i", base, "-i", mask, "-filter_complex", fc,
         "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "fast", "-crf", "17",
         "-c:a", "copy", out])
    return out
