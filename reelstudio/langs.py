"""Language presets: Egyptian (default), Modern Standard Arabic, Gulf, English."""

PRESETS = {
    "egy": {"name": "مصري", "whisper": "ar", "latin": False,
            "m": "ar-EG-ShakirNeural", "f": "ar-EG-SalmaNeural"},
    "msa": {"name": "فصحى", "whisper": "ar", "latin": False,
            "m": "ar-SA-HamedNeural", "f": "ar-SA-ZariyahNeural"},
    "gulf": {"name": "خليجي", "whisper": "ar", "latin": False,
             "m": "ar-AE-HamdanNeural", "f": "ar-AE-FatimaNeural"},
    "en": {"name": "English", "whisper": "en", "latin": True,
           "m": "en-US-GuyNeural", "f": "en-US-AriaNeural"},
}
ALIASES = {"ar": "egy", "ar-eg": "egy", "eg": "egy", "fusha": "msa", "ar-msa": "msa",
           "ar-sa": "msa", "khaleeji": "gulf", "gulf-ar": "gulf", "ar-ae": "gulf",
           "english": "en", "en-us": "en"}
# extra Gulf voices, pick with --voice
GULF_VOICES = {"kw-m": "ar-KW-FahedNeural", "kw-f": "ar-KW-NouraNeural",
               "qa-m": "ar-QA-MoazNeural", "qa-f": "ar-QA-AmalNeural",
               "bh-m": "ar-BH-AliNeural", "bh-f": "ar-BH-LailaNeural",
               "om-m": "ar-OM-AbdullahNeural", "om-f": "ar-OM-AyshaNeural",
               "sa-m": "ar-SA-HamedNeural", "sa-f": "ar-SA-ZariyahNeural"}


def get(lang):
    k = ALIASES.get((lang or "egy").lower(), (lang or "egy").lower())
    if k not in PRESETS:
        raise SystemExit("unknown --lang %r. Use: %s" % (lang, ", ".join(PRESETS)))
    return k, PRESETS[k]


def voice_for(lang_key, voice):
    p = PRESETS[lang_key]
    v = (voice or "m").lower()
    if v in ("m", "ar-m", "en-m", "male"):
        return p["m"]
    if v in ("f", "ar-f", "en-f", "female"):
        return p["f"]
    if lang_key == "gulf" and v in GULF_VOICES:
        return GULF_VOICES[v]
    return voice  # a full edge-tts voice name
