import os
import shutil
import tempfile

from . import segment, langs, beats as beatmod, captions, edit, overlays, render, sfx, transcribe, tts
from .utils import log, probe, run


def make(inp, out, style="hormozi", script=None, voiceover=None, tts_text=None,
         voice="m", music=None, library=None, hook=None, name=None, title=None,
         fit="cover", behind_y=760, model="small", lang="egy", use_sfx=True, keep_work=False):
    lang_key, preset = langs.get(lang)
    work = tempfile.mkdtemp(prefix="reels_")
    try:
        vinfo = probe(inp)
        if tts_text:
            voiceover = tts.synth(tts_text, os.path.join(work, "vo.mp3"), langs.voice_for(lang_key, voice))
            script = script or tts_text
            log("voice-over generated with free neural voice")
        audio_src = voiceover or inp
        ainfo = probe(audio_src)
        if not ainfo["has_audio"]:
            raise SystemExit("no speech: give a video with audio, or --voiceover / --tts")
        dur = ainfo["duration"]
        # speech to words
        wav = os.path.join(work, "speech.wav")
        run(["ffmpeg", "-y", "-v", "error", "-i", audio_src, "-ac", "1", "-ar", "16000", wav])
        log("transcribing (%s, %s)" % (model, preset["name"]))
        words = transcribe.transcribe(wav, preset["whisper"], model)
        if script:
            words = transcribe.apply_script(words, script)
        if not words:
            raise SystemExit("no speech found")
        log("%d words" % len(words))
        beats = beatmod.beat_times(music) if music else None
        if beats:
            log("music: %d beats found, cuts snap to them" % len(beats))
        tl = edit.plan(words, dur, beats)
        log("%d shots, %.1fs final length" % (len(tl.segments), tl.total))
        base = render.render_base(inp, audio_src, tl, os.path.join(work, "base.mp4"), fit,
                                  loop_video=bool(voiceover))
        # remap words onto output timeline
        wo = [{"t0": tl.out(w["t0"]), "t1": tl.out(w["t1"]), "text": w["text"]} for w in words]
        ass = os.path.join(work, "captions.ass")
        open(ass, "w", encoding="utf-8").write(
            captions.build(wo, tl.total, style, hook, name, title, latin=preset["latin"]))
        if style == "behind":
            log("segmenting the person (MediaPipe)")
            mask, prof = segment.mask_video(base, os.path.join(work, "mask.mkv"))
            bass = os.path.join(work, "behind.ass")
            open(bass, "w", encoding="utf-8").write(
                captions.build_behind(wo, tl.total, preset["latin"], behind_y, prof))
            base = render.render_behind(base, bass, mask, os.path.join(work, "base2.mp4"))
        ovs = []
        if library:
            ovs = overlays.pick(wo, overlays.load(library))
            log("%d overlays from library" % len(ovs))
        wav_sfx = None
        if use_sfx:
            ev = [(s["o0"], "whoosh") for s in tl.segments[1:]]
            ev += [(o["t0"], "pop") for o in ovs]
            ev += [(w["t0"], "ding") for w in wo if transcribe.is_number(w["text"])
                   and style == "numbers"]
            wav_sfx = sfx.build_track(ev, tl.total, os.path.join(work, "sfx.wav"))
        render.render_final(base, ass, ovs, wav_sfx, music, tl.total, out, work)
        log("done: " + out)
        return out
    finally:
        if keep_work:
            print("work dir kept:", work)
        else:
            shutil.rmtree(work, ignore_errors=True)
