// Edge neural TTS from the browser (read-aloud websocket). Unofficial Microsoft endpoint: may change or throttle.
import { secMsGec } from './edgegec.js';
const TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4', VER = '2-143.0.3650.75';
export const VOICES = {
  egy: { m: 'ar-EG-ShakirNeural', f: 'ar-EG-SalmaNeural', lang: 'ar-EG' },
  msa: { m: 'ar-SA-HamedNeural', f: 'ar-SA-ZariyahNeural', lang: 'ar-SA' },
  gulf: { m: 'ar-AE-HamdanNeural', f: 'ar-AE-FatimaNeural', lang: 'ar-AE' },
  en: { m: 'en-US-AndrewNeural', f: 'en-US-AriaNeural', lang: 'en-US' },
};
const full = v => { const m = v.match(/^(\w+-\w+)-(\w+)$/); return m ? `Microsoft Server Speech Text to Speech Voice (${m[1]}, ${m[2]})` : v; };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const stamp = () => new Date().toUTCString().replace('GMT', '') + 'GMT+0000 (Coordinated Universal Time)';
function synthOnce(text, voice, lang, rate) {
  return new Promise((resolve, reject) => {
    const url = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TOKEN}&ConnectionId=${rid()}&Sec-MS-GEC=${secMsGec()}&Sec-MS-GEC-Version=${VER}`;
    const ws = new WebSocket(url); ws.binaryType = 'arraybuffer'; const parts = []; let ok = false;
    const to = setTimeout(() => { try { ws.close(); } catch (e) {} reject(new Error('timeout')); }, 20000);
    ws.onopen = () => {
      ws.send(`X-Timestamp:${stamp()}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`);
      const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='${full(voice)}'><prosody pitch='+0Hz' rate='${rate}' volume='+0%'>${esc(text)}</prosody></voice></speak>`;
      ws.send(`X-RequestId:${rid()}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${stamp()}Z\r\nPath:ssml\r\n\r\n${ssml}`);
    };
    ws.onmessage = e => {
      if (typeof e.data === 'string') { if (e.data.includes('Path:turn.end')) { ok = true; clearTimeout(to); ws.close(); } return; }
      const dv = new DataView(e.data), hl = dv.getUint16(0); const head = new TextDecoder().decode(new Uint8Array(e.data, 2, hl));
      if (head.includes('Path:audio')) parts.push(new Uint8Array(e.data, 2 + hl));
    };
    ws.onerror = () => { clearTimeout(to); reject(new Error('websocket error')); };
    ws.onclose = () => { clearTimeout(to); if (ok && parts.length) resolve(new Blob(parts, { type: 'audio/mpeg' })); else reject(new Error('no audio')); };
  });
}
export async function synth(text, voice, lang, rate = '+0%', tries = 3) {
  let err; for (let i = 0; i < tries; i++) { try { return await synthOnce(text, voice, lang, rate); } catch (e) { err = e; await new Promise(r => setTimeout(r, 400 * (i + 1))); } }
  throw err;
}
