import argparse
import sys

from . import captions, __version__


def main(argv=None):
    p = argparse.ArgumentParser(prog="reelstudio", description="Raw video in, reel out.")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("styles", help="list caption styles")
    m = sub.add_parser("make", help="build a reel")
    m.add_argument("input", help="raw video (or b-roll when using --tts/--voiceover)")
    m.add_argument("-o", "--out", default="reel.mp4")
    m.add_argument("--style", default="hormozi", choices=list(captions.STYLES))
    m.add_argument("--script", help="exact spoken text (fixes dialect mistakes)")
    m.add_argument("--script-file")
    m.add_argument("--voiceover", help="audio file that replaces the video's own sound")
    m.add_argument("--tts", help="text to speak with a free neural voice")
    m.add_argument("--voice", default="m", help="m or f (matches --lang), a Gulf code (kw-m, qa-f, bh-m, om-f, sa-m) or a full edge voice name")
    m.add_argument("--music", help="background music file; cuts snap to its beat")
    m.add_argument("--library", help="folder with library.json (keyword to image/video)")
    m.add_argument("--hook", help="title shown in the first 2 seconds")
    m.add_argument("--name", help="lower-third name")
    m.add_argument("--title", help="lower-third role")
    m.add_argument("--fit", default="cover", choices=["cover", "blur"])
    m.add_argument("--behind-y", type=int, default=760, help="vertical position (px of 1920) of the text-behind-person style")
    m.add_argument("--model", default="small", help="whisper model: tiny/base/small/medium")
    m.add_argument("--lang", default="egy", help="egy (Egyptian, default), msa (فصحى), gulf (خليجي), en (English)")
    m.add_argument("--no-sfx", action="store_true")
    m.add_argument("--keep-work", action="store_true")
    a = p.parse_args(argv)
    if a.cmd == "styles":
        for k, v in captions.STYLES.items():
            print("%-10s %s" % (k, v))
        return 0
    from .pipeline import make
    script = a.script
    if a.script_file:
        script = open(a.script_file, encoding="utf-8").read()
    make(a.input, a.out, a.style, script, a.voiceover, a.tts, a.voice, a.music, a.library,
         a.hook, a.name, a.title, a.fit, a.behind_y, a.model, a.lang, not a.no_sfx, a.keep_work)
    return 0


if __name__ == "__main__":
    sys.exit(main())
