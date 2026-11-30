"""Free voice-over with Microsoft Edge neural voices (edge-tts, no API key)."""
import asyncio
import re
import time

VOICES = {"ar-f": "ar-EG-SalmaNeural", "ar-m": "ar-EG-ShakirNeural",
          "ar-sa-m": "ar-SA-HamedNeural", "en-f": "en-US-AriaNeural",
          "en-m": "en-US-GuyNeural"}


def synth(text, out_path, voice="ar-m", rate="+0%", tries=4):
    import edge_tts
    v = VOICES.get(voice, voice)
    clean = re.sub(r"[\u064b-\u0652]", "", text)  # the service sometimes drops on diacritics

    async def go(t):
        await edge_tts.Communicate(t, v, rate=rate).save(out_path)

    last = None
    for i in range(tries):
        try:
            asyncio.run(go(text if i % 2 == 0 else clean))
            return out_path
        except Exception as e:  # temporary service errors
            last = e
            time.sleep(1.5 * (i + 1))
    raise RuntimeError("voice-over service failed: %s. Use --voiceover with your own audio." % last)
