# HElkady Reels Studio

Raw talking video in, ready-to-post vertical reel (1080x1920) out. Built for Arabic.
خام الفيديو يدخل، والريل يطلع جاهز للنشر. مبني للعربي.

## What it does / بيعمل إيه
- Transcribes speech with word timing (faster-whisper, free, runs locally). `--script` fixes dialect mistakes.
- Jump-cut editing: removes silences, cuts every 1.3 to 3.2 s at word gaps, snaps cuts to the beat if you give `--music`.
- Varied zoom per shot (punch-ins and slow push-ins, never the same look twice in a row).
- Synthesised sound effects (whoosh on cuts, pop on overlays, ding on numbers). No copyrighted samples.
- Image/video overlay library: drop files in a folder, map keywords in `library.json`, they appear when the word is spoken.
- Motion graphics: progress bar, hook title, lower third.
- Voice-over: free neural Egyptian Arabic voice (`--tts`, edge-tts) or your own audio file (`--voiceover`).
- 6 caption styles: `hormozi`, `mrbeast`, `podcast`, `cinematic`, `motion3d`, `numbers`.

## Languages / اللغات
`--lang` sets transcription language, caption font and the default voice-over voice:

| `--lang` | Language | Voice-over (`m` / `f`) |
|---|---|---|
| `egy` (default) | مصري | ar-EG Shakir / Salma |
| `msa` | فصحى | ar-SA Hamed / Zariyah |
| `gulf` | خليجي | ar-AE Hamdan / Fatima. Others with `--voice kw-m kw-f qa-m qa-f bh-m bh-f om-m om-f sa-m sa-f` |
| `en` | English | en-US Guy / Aria (Noto Sans captions) |

```bash
python -m reelstudio make broll.mp4 --lang gulf --tts "هلا والله، اليوم بنسوي ريلز" --voice kw-f
python -m reelstudio make talk.mp4 --lang en --style mrbeast --model small
```
Whisper handles MSA and English well. Gulf and Egyptian dialect are less accurate, so pass `--script` with the real text for dialect speech.

## Install
```bash
sudo apt install ffmpeg fonts-noto-core fonts-noto-ui-core   # ffmpeg needs libass; need Noto Kufi/Naskh Arabic
pip install -r requirements.txt
```

## Use
```bash
python scripts/make_sample.py examples          # demo footage, icons, music
python -m reelstudio styles
python -m reelstudio make examples/raw_sample.mp4 -o reel.mp4 \
  --style hormozi --script-file examples/raw_sample_script.txt \
  --music examples/music_loop.wav --library library \
  --hook "ريل احترافي في 5 دقايق" --name "اسمك" --title "وظيفتك"

# voice-over from text (b-roll video in, speech from the free voice)
python -m reelstudio make broll.mp4 -o reel.mp4 --tts "النص هنا" --voice ar-m
# voice-over from your own audio file
python -m reelstudio make broll.mp4 -o reel.mp4 --voiceover voice.mp3
```
Horizontal footage: add `--fit blur`. Better recognition: `--model medium` (slower).

## Known limits
- `--tts` uses Microsoft's free online voices through edge-tts. The service is sometimes flaky; the tool retries, then asks you to use `--voiceover`.
- Whisper makes mistakes with Egyptian dialect. Pass `--script` with the real text.
- Examples use a cartoon speaker so the repo has no real person's footage.

MIT license.

## Web version (experimental) / نسخة الويب
`docs/` is a static page that runs entirely in the browser (Canvas + WebAudio + MediaRecorder). Nothing is uploaded.
Styles: hormozi, mrbeast, podcast, cinematic, motion3d, numbers.
Paste the script for accurate captions. Optional voice-over file upload (replaces the video's sound, video loops). Auto-transcribe (Whisper base in the browser, about 80 MB download, dialect accuracy is limited) works. Use up to about 60 seconds of video. Output is MP4 or WebM depending on the browser. Rendering runs in real time.

## Web tool: remake, timed script, Edge voices
- **Remake** button re-renders with changed settings (style, language, hook, script) without re-uploading the video.
- **Timed script file** (SRT, VTT, JSON `[{start,end,text}]`, or TXT lines like `0:03.5 --> 0:06 text`) drives caption timing.
- **Generate voice-over** from the script with Microsoft Edge neural voices (ar-EG, ar-SA, ar-AE, en-US), placed at the cue times. It replaces the video's original audio; tick "keep original" to keep it. You can also upload a ready audio file.
- Edge voices use Microsoft's unofficial read-aloud service straight from the browser. It only accepts requests from the Microsoft Edge browser, and it can change or throttle without notice. In other browsers, upload an audio file instead.
