// Reels Studio (browser). Canvas draws the frames, WebAudio mixes sound, MediaRecorder saves the file.
const $ = id => document.getElementById(id);
const W = 720, H = 1280, S = W / 1080, FPS = 30;
const log = m => { $('log').textContent += m + '\n'; $('status').textContent = m.split(' / ')[0]; console.log(m); };
const PUNCT = '،,.؟?!:؛;';
let timed = null, words = [], speech = [], audioBuf = null, videoBuf = null, voBuf = null;

import { synth, VOICES } from './edgetts.js';
let cues = [];
const useVoNow = () => !!voBuf && !$('keep').checked;
// ---------- timed script parsing ----------
function toSec(x) { x = String(x).trim().replace(',', '.'); const p = x.split(':').map(Number); return p.reduce((a, v) => a * 60 + v, 0); }
function splitCue(text, a, b) {
  const toks = text.replace(/<[^>]+>/g, '').replace(/\{[^}]*\}/g, '').trim().split(/\s+/).filter(Boolean); if (!toks.length) return [];
  const sum = toks.reduce((s, t) => s + Math.max(t.length, 1), 0); let c = 0;
  return toks.map(t => { const w = Math.max(t.length, 1), o = { t0: a + (b - a) * c / sum, t1: a + (b - a) * (c + w) / sum, text: t }; c += w; return o; });
}
function parseTimed(raw, name) {
  raw = raw.replace(/^\uFEFF/, '').trim(); let cues = [];
  if (/^[\[{]/.test(raw)) {
    let j = JSON.parse(raw); if (!Array.isArray(j)) j = j.words || j.segments || j.cues || [];
    const num = v => typeof v === 'string' ? toSec(v) : v;
    for (const c of j) { const a = num(c.start ?? c.t0 ?? c.from), b = num(c.end ?? c.t1 ?? c.to), t = c.text ?? c.word ?? ''; if (a != null && b != null) cues.push([a, b, t]); }
  } else {
    const re = /(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}|(\d{1,2}:)?\d{1,2}:\d{2}/.source;
    const lines = raw.split(/\r?\n/); let i = 0;
        const lrc = new RegExp('^\\s*\\[(' + re + ')\\]\\s*(.*)');
    const simple = new RegExp('^\\s*(' + re + ')\\s+(.+)');
    for (i = 0; i < lines.length; i++) {
      let m = null;
      if (lines[i].includes('-->')) { const [l, r] = lines[i].split('-->'); const tm = x => (x.trim().match(/[0-9:.,]+/) || [''])[0];
        if (/\d:\d/.test(l) && /\d:\d/.test(r)) { const tx = []; while (i + 1 < lines.length && lines[i + 1].trim()) tx.push(lines[++i]); cues.push([toSec(tm(l)), toSec(tm(r)), tx.join(' ')]); continue; } }
      m = lines[i].match(lrc) || lines[i].match(simple); if (m) cues.push([toSec(m[1]), null, m[m.length - 1]]);
    }
    for (let k = 0; k < cues.length; k++) if (cues[k][1] == null) cues[k][1] = k + 1 < cues.length ? cues[k + 1][0] : cues[k][0] + 2.5;
  }
  window.__cues = cues.map(c => ({ a: c[0], b: c[1], text: String(c[2]).replace(/<[^>]+>/g, '').trim() })).filter(c => c.text);
  const out = []; for (const [a, b, t] of cues) out.push(...splitCue(String(t), a, Math.max(b, a + 0.2)));
  return out;
}
function wavBlob(buf) {
  const n = buf.length, ch = buf.getChannelData(0), sr = buf.sampleRate, ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
  const w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, ch[i])) * 32767, true);
  return new Blob([ab], { type: 'audio/wav' });
}
async function genVO() {
  const lang = $('lang').value, V = VOICES[lang], voice = V[$('gender').value];
  let list = (timed && window.__cues && window.__cues.length) ? window.__cues.map(c => ({ ...c })) : null, isTimed = !!list;
  if (!list) { const t = $('script').value.trim(); if (!t) return log('اكتب السكربت أو ارفع ملف التوقيت الأول. / Add a script or timed file first.');
    list = t.split(/(?<=[.!؟?۔،,؛;])\s+|\n+/).map(x => x.trim()).filter(x => x.length > 1).map(text => ({ text })); }
  $('genvo').disabled = true; const ctx = new AudioContext(); const bufs = [];
  try {
    for (let i = 0; i < list.length; i++) { log(`توليد الصوت ${i + 1}/${list.length} (${voice})...`); $('prog').value = i / list.length;
      bufs.push(await ctx.decodeAudioData(await (await synth(list[i].text, voice, V.lang)).arrayBuffer())); }
    let t = 0.2; const placed = [];
    list.forEach((c, i) => { const d = bufs[i].duration; let start = isTimed ? c.a : t, rate = 1;
      if (isTimed) { const win = c.b - c.a; rate = Math.min(1.4, Math.max(1, d / win)); } else { start = t; }
      const len = d / rate; placed.push({ start, rate, buf: bufs[i], end: start + len }); t = start + len + 0.3; });
    const total = Math.max(...placed.map(p => p.end)) + 0.4, sr = 24000;
    const oc = new OfflineAudioContext(1, Math.ceil(total * sr), sr);
    placed.forEach(p => { const s = oc.createBufferSource(); s.buffer = p.buf; s.playbackRate.value = p.rate; s.connect(oc.destination); s.start(p.start); });
    voBuf = await oc.startRendering(); $('au').src = URL.createObjectURL(wavBlob(voBuf)); $('keep').checked = false;
    // timing for captions comes from where each cue was placed
    const ws = []; placed.forEach((p, i) => ws.push(...splitCue(list[i].text, p.start, Math.max(p.end, p.start + 0.2))));
    timed = ws; if (!isTimed) $('script').value = list.map(c => c.text).join(' ');
    log(`✔ تم توليد التعليق الصوتي (${voBuf.duration.toFixed(1)}s). اضغط "اعمل الريل". / voice-over ready`);
    const over = placed.filter((p, i) => isTimed && p.rate >= 1.4 && bufs[i].duration / 1.4 > list[i].b - list[i].a + 0.05).length;
    if (over) log(`تنبيه: ${over} جملة أطول من وقتها حتى بعد التسريع، طوّل التوقيت أو قصّر النص. / ${over} cue(s) longer than their slot`);
    refreshAudio();
  } catch (err) { log('فشل توليد صوت Edge / Edge TTS failed: ' + err.message + '\n' + (/Edg(A|iOS)?\//.test(navigator.userAgent) ? '' : 'السبب غالبا إنك مش على متصفح Edge: افتح الصفحة من Edge. / Not in Edge browser: open this page in Microsoft Edge.\n') + 'أو ارفع ملف صوت جاهز في (1b). / Or upload a ready voice-over file in 1b.'); }
  ctx.close(); $('genvo').disabled = false;
}
$('genvo').onclick = genVO;
function setMode() {
  const vo = useVoNow();
  $('audiomode').textContent = voBuf ? (vo ? 'الصوت: التعليق الصوتي بيستبدل صوت الفيديو. / Audio: voice-over replaces the video audio.' : 'الصوت: صوت الفيديو الأصلي (التعليق الصوتي متجاهل). / Audio: original kept, voice-over ignored.') : 'الصوت: صوت الفيديو الأصلي. / Audio: original video audio.';
}
// ---------- audio analysis ----------
async function loadAudio(file) {
  const ac = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 16000);
  const buf = await file.arrayBuffer();
  const ctx = new AudioContext();
  const a = await ctx.decodeAudioData(buf.slice(0));
  ctx.close();
  return a;
}
function detectSpeech(a) {
  const d = a.getChannelData(0), sr = a.sampleRate, hop = Math.floor(sr * 0.02);
  const rms = [];
  for (let i = 0; i + hop <= d.length; i += hop) { let s = 0; for (let j = 0; j < hop; j++) s += d[i + j] * d[i + j]; rms.push(Math.sqrt(s / hop)); }
  const sorted = [...rms].sort((x, y) => x - y);
  const floor = sorted[Math.floor(sorted.length * 0.1)], peak = sorted[Math.floor(sorted.length * 0.95)];
  const th = floor + (peak - floor) * 0.12;
  const spans = []; let cur = null;
  rms.forEach((v, i) => { const t = i * 0.02; if (v > th) { if (!cur) cur = [t, t + 0.02]; else cur[1] = t + 0.02; } else if (cur && t - cur[1] > 0.3) { if (cur[1] - cur[0] > 0.12) spans.push(cur); cur = null; } });
  if (cur && cur[1] - cur[0] > 0.12) spans.push(cur);
  return spans;
}
function alignScript(text, spans) {
  const toks = text.trim().split(/\s+/).filter(Boolean);
  const total = spans.reduce((s, x) => s + x[1] - x[0], 0);
  const wsum = toks.reduce((s, t) => s + Math.max(t.length, 1), 0);
  const toReal = x => { let acc = 0; for (const [a, b] of spans) { const d = b - a; if (x <= acc + d + 1e-9) return a + (x - acc); acc += d; } return spans[spans.length - 1][1]; };
  let c = 0; const out = [];
  for (const t of toks) { const w = Math.max(t.length, 1); out.push({ t0: toReal(c / wsum * total), t1: toReal((c + w) / wsum * total), text: t }); c += w; }
  return out;
}
const MODEL = ((navigator.deviceMemory || 2) >= 8 && !/Mobi|Android/i.test(navigator.userAgent)) ? 'Xenova/whisper-base' : 'Xenova/whisper-tiny';
async function whisperWords(a, lang) {
  log('جاري تحميل نموذج Whisper... / Loading Whisper model...');
  const { pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3');
  const asr = await pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8', device: 'wasm', progress_callback: p => { if (p.status === 'progress') $('prog').value = (p.progress || 0) / 100; } });
  const off = new OfflineAudioContext(1, Math.ceil(a.duration * 16000), 16000);
  const s = off.createBufferSource(); s.buffer = a; s.connect(off.destination); s.start();
  const mono = (await off.startRendering()).getChannelData(0);
  const r = await asr(mono, { return_timestamps: 'word', language: lang === 'en' ? 'english' : 'arabic', task: 'transcribe', chunk_length_s: 30 });
  return r.chunks.map(c => ({ t0: c.timestamp[0], t1: c.timestamp[1] ?? c.timestamp[0] + 0.3, text: c.text.trim() })).filter(w => w.text);
}

// ---------- edit plan ----------
function plan(ws, dur) {
  const ranges = [];
  for (const w of ws) { const a = Math.max(0, w.t0 - 0.1), b = Math.min(dur, w.t1 + 0.18); const l = ranges[ranges.length - 1]; if (l && a - l[1] <= 0.45) l[1] = Math.max(l[1], b); else ranges.push([a, b]); }
  const cands = [];
  for (let i = 0; i < ws.length - 1; i++) cands.push({ t: (ws[i].t1 + ws[i + 1].t0) / 2, gap: Math.max(ws[i + 1].t0 - ws[i].t1, 0), p: PUNCT.includes(ws[i].text.slice(-1)) });
  const segs = [];
  for (const [a, b] of ranges) {
    let cur = a;
    while (b - cur > 3.2) {
      const pool = cands.filter(c => c.t >= cur + 1.3 && c.t <= Math.min(b - 0.6, cur + 3.2));
      if (!pool.length) break;
      const best = pool.reduce((m, c) => (c.gap * 2 + (c.p ? .6 : 0) > m.gap * 2 + (m.p ? .6 : 0) ? c : m));
      segs.push({ a: cur, b: best.t }); cur = best.t;
    }
    segs.push({ a: cur, b });
  }
  const looks = [[1, 1.1], [1.22, 1.22], [1.06, 1.18], [1.35, 1.35], [1.14, 1.04], [1, 1]]; let last = -1;
  let acc = 0;
  for (const s of segs) { let k; do { k = Math.floor(Math.random() * looks.length); } while (k === last); last = k; [s.z0, s.z1] = looks[k]; s.o0 = acc; acc += s.b - s.a; s.o1 = acc; }
  const out = t => { for (const s of segs) if (t >= s.a - 1e-6 && t <= s.b + 1e-6) return s.o0 + t - s.a; for (const s of segs) if (t < s.a) return s.o0; return acc; };
  return { segs, total: acc, out };
}

// ---------- captions ----------
const isNum = t => /^[0-9\u0660-\u0669]+$/.test(t.replace(/[^\w\u0660-\u0669]/g, '')) || ['one','two','three','four','five','six','seven','eight','nine','ten','hundred','thousand','million','percent','خمسة','عشرة','مية','ألف','الف','مليون'].includes(t.toLowerCase().replace(/[^\p{L}]/gu, ''));
function chunk(ws, maxW, maxDur = 2.4, gap = 0.5) {
  const out = []; let cur = [];
  for (const w of ws) { if (cur.length && (cur.length >= maxW || w.t0 - cur[cur.length - 1].t1 > gap || w.t1 - cur[0].t0 > maxDur || PUNCT.includes(cur[cur.length - 1].text.slice(-1)))) { out.push(cur); cur = []; } cur.push(w); }
  if (cur.length) out.push(cur); return out;
}
const clean = (t, keep) => keep ? t : t.replace(new RegExp('^[' + PUNCT + '()"\'«»-]+|[' + PUNCT + '()"\'«»-]+$', 'g'), '');
const STYLES = {
  hormozi: { n: 3, font: '800 {s}px "Noto Kufi Arabic",Tahoma,sans-serif', size: 110, y: 1380, hi: '#ffff00', out: 9 },
  mrbeast: { n: 2, font: '800 {s}px "Noto Kufi Arabic",Tahoma,sans-serif', size: 128, y: 1400, hi: '#3cff5a', cols: ['#3cff5a', '#ffff00', '#fff', '#ff3232'], out: 12, big: 1.25 },
  podcast: { n: 6, font: '800 {s}px "Noto Kufi Arabic",Tahoma,sans-serif', size: 72, y: 1560, hi: '#00dcc8', box: 'rgba(24,36,48,1)', keep: true, pop: false },
  cinematic: { n: 7, font: '500 {s}px "Noto Naskh Arabic",serif', size: 74, y: 1690, hi: '#fff', out: 2, bars: true, noHi: true, keep: true, gap: 0.7, dur: 3.2 },
  motion3d: { n: 1, font: '800 {s}px "Noto Kufi Arabic",Tahoma,sans-serif', size: 210, y: 1100, hi: '#fff', out: 6, ext: true },
  neon: { n: 3, font: '800 {s}px "Cairo","Noto Kufi Arabic",sans-serif', size: 104, y: 1380, hi: '#ff3df2', glow: '#00e5ff', out: 0, txt: '#eaffff' },
  karaoke: { n: 4, font: '800 {s}px "Tajawal","Noto Kufi Arabic",sans-serif', size: 100, y: 1450, hi: '#ffd400', out: 8, txt: '#ffffff', karaoke: true, keep: true, pop: false, dim: 'rgba(255,255,255,.55)', dur: 3.6, gap: 0.7 },
  marker: { n: 3, font: '800 {s}px "Cairo","Noto Kufi Arabic",sans-serif', size: 96, y: 1400, hi: '#ffe14d', out: 7, marker: true },
  pill: { n: 4, font: '800 {s}px "Cairo","Noto Kufi Arabic",sans-serif', size: 74, y: 1560, hi: '#e11d48', box: '#ffffff', txt: '#111827', out: 0, pop: false, keep: true },
  comic: { n: 2, font: '400 {s}px "Lalezar","Noto Kufi Arabic",sans-serif', size: 150, y: 1380, hi: '#ffffff', out: 10, txt: '#ffe14d', shadow: ['#ff2d87', 12, 14], rot: -4, big: 1.2 },
  hollow: { n: 3, font: '800 {s}px "Cairo","Noto Kufi Arabic",sans-serif', size: 120, y: 1400, hi: '#ffd400', out: 6, hollow: true, big: 1.12 },
  numbers: { n: 3, font: '800 {s}px "Noto Kufi Arabic",Tahoma,sans-serif', size: 86, y: 1500, hi: '#ffc828', out: 9, nums: true },
};
function layoutLine(ctx, toks, font, size, rtl) {
  const meas = sz => { ctx.font = font.replace('{s}', Math.round(sz * S)); const sp = ctx.measureText(' ').width;
    const ms = toks.map(t => ctx.measureText(t.text).width); return { sp, ms, total: ms.reduce((a, b) => a + b, 0) + sp * (toks.length - 1) }; };
  let m = meas(size), k = 1;
  if (m.total > W * 0.9) { k = W * 0.9 / m.total; m = meas(size * k); }
  const { sp, ms, total } = m;
  let x = rtl ? W / 2 + total / 2 : W / 2 - total / 2; const pos = [];
  toks.forEach((t, i) => { if (rtl) { x -= ms[i]; pos.push({ x, w: ms[i] }); x -= sp; } else { pos.push({ x, w: ms[i] }); x += ms[i] + sp; } });
  pos.k = k; return pos;
}
function drawText(ctx, text, x, y, fill, stroke, lw) { ctx.lineJoin = 'round'; if (lw) { ctx.lineWidth = lw * S * 2; ctx.strokeStyle = stroke; ctx.strokeText(text, x, y); } ctx.fillStyle = fill; ctx.fillText(text, x, y); }
function drawCaptions(ctx, style, chunks, t, rtl, wsOut, total, hook) {
  const st = STYLES[style];
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.direction = 'ltr';
  if (st.bars) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 170 * S); ctx.fillRect(0, H - 170 * S, W, 170 * S); }
  let idx = -1, ch = null;
  for (const c of chunks) { if (t >= c[0].t0 && t < c[c.length - 1].t1 + 0.2) { ch = c; break; } }
  if (ch) {
    let ai = 0; ch.forEach((w, i) => { if (t >= w.t0) ai = i; });
    const toks = ch.map(w => ({ text: clean(w.text, st.keep), raw: w }));
    if (style === 'motion3d') { const tk = [toks[0]]; drawBig(ctx, tk[0].text, t - ch[0].t0, st, rtl); }
    else {
      const pos = layoutLine(ctx, toks, st.font, st.size, rtl); const y = st.y * S;
      if (st.box) { const x0 = Math.min(...pos.map(p => p.x)) - 24 * S, x1 = Math.max(...pos.map(p => p.x + p.w)) + 24 * S; ctx.fillStyle = st.box; if (style === 'pill') { const r = 56 * S, yy = y - 56 * S, ww = x1 - x0; ctx.beginPath(); ctx.arc(x0 + r, y, r, Math.PI / 2, Math.PI * 1.5); ctx.arc(x0 + ww - r, y, r, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill(); } else ctx.fillRect(x0, y - 56 * S, x1 - x0, 112 * S); }
      const age = t - ch[ai].t0;
      toks.forEach((tk, i) => {
        const active = i === ai && !st.noHi; let sc = 1;
        let fill = st.txt || '#fff';
        if (st.karaoke) fill = i <= ai ? st.hi : st.dim;
        else if (active) { fill = st.cols ? st.cols[(i + tk.text.length) % st.cols.length] : st.hi; if (st.pop !== false) sc = 1 + ((st.big || 1.15) - 1) * Math.max(0, 1 - age / 0.12) + 0; }
        let stroke = '#000', lw = style === 'podcast' ? 0 : (st.out || 0);
        if (st.hollow) { stroke = '#fff'; if (!active) fill = 'rgba(0,0,0,0)'; else stroke = '#000'; }
        if (st.marker && active) fill = '#000';
        ctx.save(); const cx = pos[i].x + pos[i].w / 2; ctx.translate(cx, y); if (st.rot) ctx.rotate(st.rot * Math.PI / 180); ctx.scale(sc, sc);
        ctx.font = st.font.replace('{s}', Math.round(st.size * pos.k * S));
        if (style === 'cinematic') ctx.globalAlpha = Math.min(1, (t - ch[0].t0) / 0.25, (ch[ch.length - 1].t1 + 0.25 - t) / 0.25);
        ctx.direction = rtl ? 'rtl' : 'ltr'; ctx.textAlign = 'center';
        if (st.marker && active) { ctx.fillStyle = st.hi; const pw = pos[i].w + 28 * S, ph = st.size * pos.k * S * 1.15; ctx.fillRect(-pw / 2, -ph / 2, pw, ph); lw = 0; }
        if (st.shadow) { const [sc2, dx, dy] = st.shadow; drawText(ctx, tk.text, dx * S, dy * S, sc2, sc2, st.out); }
        if (st.glow) { ctx.shadowColor = active ? st.hi : st.glow; ctx.shadowBlur = 38 * S; drawText(ctx, tk.text, 0, 0, active ? '#fff' : fill, active ? st.hi : st.glow, 3); ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; if (active) drawText(ctx, tk.text, 0, 0, st.hi, st.hi, 0); }
        else drawText(ctx, tk.text, 0, 0, fill, stroke, lw);
        ctx.restore(); ctx.textAlign = 'left'; ctx.direction = 'ltr';
      });
    }
  }
  if (st.nums) for (const w of wsOut) if (isNum(w.text) && t >= w.t0 && t < w.t1 + 0.55) {
    const a = t - w.t0, sc = a < .12 ? .4 + 0.85 * a / .12 : a < .23 ? 1.25 - .25 * (a - .12) / .11 : 1;
    ctx.save(); ctx.translate(W / 2, 760 * S); ctx.scale(sc, sc); ctx.font = '800 ' + Math.round(250 * S) + 'px "Noto Kufi Arabic",sans-serif'; ctx.textAlign = 'center';
    ctx.globalAlpha = Math.min(1, (w.t1 + .55 - t) / .2); drawText(ctx, clean(w.text), 0, 0, '#ffc828', '#000', 14); ctx.restore(); ctx.textAlign = 'left';
  }
  // progress bar and hook
  ctx.fillStyle = '#ffd700'; ctx.fillRect(0, 0, W * Math.min(t / total, 1), 14 * S);
  if (hook && t > .1 && t < 2.6) {
    const a = Math.min(1, t - .1, 2.6 - t) , sc = t < .4 ? .6 + .48 * (t - .1) / .3 : 1;
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, a * 4)); ctx.translate(W / 2, 330 * S); ctx.scale(sc, sc);
    ctx.font = '800 ' + Math.round(78 * S) + 'px "Noto Kufi Arabic",sans-serif'; ctx.textAlign = 'center'; ctx.direction = rtl ? 'rtl' : 'ltr';
    const w = ctx.measureText(hook).width; ctx.fillStyle = '#ffd700'; ctx.fillRect(-w / 2 - 26 * S, -60 * S, w + 52 * S, 120 * S); ctx.fillStyle = '#000'; ctx.fillText(hook, 0, 0); ctx.restore(); ctx.direction = 'ltr'; ctx.textAlign = 'left';
  }
}
function drawBig(ctx, text, age, st, rtl) {
  const t = Math.min(age / 0.17, 1), sc = .7 + .3 * t; const f = '800 ' + Math.round(st.size * S) + 'px "Noto Kufi Arabic",sans-serif';
  ctx.font = f; ctx.textAlign = 'center'; ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.save(); ctx.translate(W / 2, st.y * S); ctx.scale(sc, sc * (0.55 + .45 * t));
  for (let k = 9; k > 0; k--) drawText(ctx, text, k * 2 * S, k * 3 * S, `rgb(${20 + k * 4},${40 + k * 6},${120 + k * 8})`, '#000', 2);
  drawText(ctx, text, 0, 0, '#fff', '#000', 3); ctx.restore(); ctx.textAlign = 'left'; ctx.direction = 'ltr';
}

// ---------- sound effects ----------
function sfxWhoosh(ac, dest, when) {
  const n = ac.sampleRate * .35, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n) ** 1.5 * .5;
  const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = .8;
  f.frequency.setValueAtTime(300, when); f.frequency.exponentialRampToValueAtTime(3500, when + .17); f.frequency.exponentialRampToValueAtTime(400, when + .35);
  s.connect(f); f.connect(dest); s.start(when);
}
function sfxDing(ac, dest, when) {
  [1318, 1975].forEach((fr, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = fr; g.gain.setValueAtTime(.2 / (i + 1), when); g.gain.exponentialRampToValueAtTime(.001, when + .5); o.connect(g); g.connect(dest); o.start(when); o.stop(when + .5); });
}

// ---------- render ----------
async function render(file, vid, pl, wsOut, opts) {
  try { await Promise.race([Promise.all(['800 40px "Cairo"', '800 40px "Tajawal"', '400 40px "Lalezar"', '800 40px "Noto Kufi Arabic"'].map(f => document.fonts.load(f, 'جرّب Abc'))), new Promise(r => setTimeout(r, 4000))]); } catch (e) {}
  const cv = $('cv'), ctx = cv.getContext('2d'), rtl = opts.lang !== 'en';
  if (!window.__AC) { window.__AC = new AudioContext(); window.__SRC = new Map(); } const ac = window.__AC; await ac.resume();
  const au = $('au'), useVo = useVoNow(), el = useVo ? au : vid; if (!window.__SRC.has(el)) window.__SRC.set(el, ac.createMediaElementSource(el));
  const src = window.__SRC.get(el), dest = ac.createMediaStreamDestination(); src.connect(dest);
  const stream = cv.captureStream(FPS); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
  const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6 }); const parts = [];
  rec.ondataavailable = e => e.data.size && parts.push(e.data);
  const done = new Promise(r => rec.onstop = r); rec.start(250);
  const chunks = chunk(wsOut, STYLES[opts.style].n, STYLES[opts.style].dur, STYLES[opts.style].gap);
  const vw = vid.videoWidth, vh = vid.videoHeight, base = Math.max(W / vw, H / vh);
  vid.muted = useVo;
  for (let si = 0; si < pl.segs.length; si++) {
    const s = pl.segs[si];
    const seek = (el, t) => new Promise(r => { el.addEventListener('seeked', r, { once: true }); el.currentTime = t; });
    if (useVo) { await seek(au, s.a); await seek(vid, (s.a % (vid.duration || 1))); } else await seek(vid, s.a);
    if (si > 0) sfxWhoosh(ac, dest, ac.currentTime + .0);
    if (opts.style === 'numbers') wsOut.filter(w => isNum(w.text) && w.t0 >= s.o0 && w.t0 < s.o1).forEach(w => sfxDing(ac, dest, ac.currentTime + (w.t0 - s.o0)));
    if (useVo) await au.play();
    await vid.play();
    await new Promise(res => {
      const tick = () => {
        const ct = useVo ? au.currentTime : vid.currentTime, p = Math.min(Math.max((ct - s.a) / (s.b - s.a), 0), 1), z = s.z0 + (s.z1 - s.z0) * p;
        const sc = base * z, dw = vw * sc, dh = vh * sc; ctx.drawImage(vid, (W - dw) / 2, (H - dh) / 2, dw, dh);
        drawCaptions(ctx, opts.style, chunks, s.o0 + ct - s.a, rtl, wsOut, pl.total, opts.hook);
        $('prog').value = (s.o0 + ct - s.a) / pl.total;
        if (useVo && vid.ended) { vid.currentTime = 0; vid.play(); }
        if (ct >= s.b - 0.02 || (!useVo && vid.ended)) { vid.pause(); if (useVo) au.pause(); res(); } else requestAnimationFrame(tick);
      }; tick();
    });
  }
  rec.stop(); await done; try { src.disconnect(dest); } catch (e) {}
  return new Blob(parts, { type: mime.split(';')[0] });
}

// ---------- UI ----------
$('file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; $('log').textContent = '';
  $('v').src = URL.createObjectURL(f); $('pickbox').classList.add('has'); $('picktxt').textContent = '✅ ' + f.name; $('picksub').textContent = 'دوس تاني لو عايز تغيّر الفيديو'; log('تحليل الصوت... / Analysing audio...');
  videoBuf = await loadAudio(f); refreshAudio();
};
$('vo').onchange = async e => {
  const f = e.target.files[0]; voBuf = null; $('au').removeAttribute('src');
  if (f) { $('au').src = URL.createObjectURL(f); voBuf = await loadAudio(f); log('تعليق صوتي محمّل / voice-over loaded'); }
  refreshAudio();
};
function refreshAudio() {
  setMode(); audioBuf = useVoNow() ? voBuf : videoBuf; if (!audioBuf) return; speech = detectSpeech(audioBuf); words = [];
  log(`المدة ${audioBuf.duration.toFixed(1)}s، ${speech.length} مقطع كلام. / ${speech.length} speech parts`);
}
function clearResult() { const o = $('out'); o.pause(); o.removeAttribute('src'); o.load(); if (window.__reelUrl) { URL.revokeObjectURL(window.__reelUrl); window.__reelUrl = null; } $('dl').removeAttribute('href'); $('dl').hidden = true; $('result').style.display = 'none'; window.__reelDone = null; }
async function makeReel() {
  if (!audioBuf) return log('اختار فيديو الأول. / Pick a video first.');
  clearResult(); $('go').disabled = $('remake').disabled = true; $('prog').hidden = false; $('prog').value = 0; $('cvbox').style.display = 'block'; $('cvbox').scrollIntoView({ behavior: 'smooth', block: 'center' });
  try {
    const script = $('script').value.trim();
    let ws = words;
    if (timed && timed.length) { ws = timed; $('script').value = timed.map(w => w.text).join(' '); } else if (!script && !words.length && $('auto').checked) { log('بكتب الكلام من الفيديو...'); words = await whisperWords(audioBuf, $('lang').value); $('script').value = words.map(w => w.text).join(' '); ws = words; log(`تم كتابة ${words.length} كلمة. لو فيها غلط صحّحها من الإعدادات المتقدمة وأعد عمل الريل.`); } else if (script) ws = (words.length && words.map(w => w.text).join(' ') === script) ? words : alignScript(script, speech);
    if (!ws.length) throw new Error('مفيش كلام. فعّل "اكتب الكلام تلقائي" أو اكتبه في الإعدادات المتقدمة. / No script');
    const pl = plan(ws, audioBuf.duration); log(`${pl.segs.length} لقطة، المدة ${pl.total.toFixed(1)}s. بيتصدّر بالوقت الحقيقي... / rendering in real time...`);
    const wsOut = ws.map(w => ({ t0: pl.out(w.t0), t1: pl.out(w.t1), text: w.text }));
    const blob = await render(null, $('v'), pl, wsOut, { style: $('style').value, lang: $('lang').value, hook: $('hook').value.trim() });
    const url = URL.createObjectURL(blob); window.__reelUrl = url; $('out').src = url; $('result').style.display = 'block'; $('cvbox').style.display = 'none'; $('prog').hidden = true; $('result').scrollIntoView({ behavior: 'smooth' }); $('dl').href = url; $('dl').download = 'reel.' + (blob.type.includes('mp4') ? 'mp4' : 'webm'); $('dl').hidden = false;
    window.__reelDone = { size: blob.size, type: blob.type, dur: pl.total, url }; $('remake').disabled = false; log(`جاهز ✔ ${(blob.size / 1e6).toFixed(1)}MB`); $('go').textContent = '✨ اعمل الريل من الأول';
  } catch (err) { log('حصلت مشكلة: ' + err.message + ' (دوس الزر تاني، ولو اتكررت ابعتلنا اسم المتصفح والموبايل). / Error'); $('go').textContent = '🔁 جرّب تاني'; $('cvbox').style.display = 'none'; $('prog').hidden = true; console.error(err); }
  $('go').disabled = $('remake').disabled = false;
}
$('go').onclick = makeReel; $('remake').onclick = () => { $('log').textContent = ''; makeReel(); };
document.querySelectorAll('#styles .sty').forEach(b => b.onclick = () => { document.querySelectorAll('#styles .sty').forEach(x => x.classList.remove('on')); b.classList.add('on'); $('style').value = b.dataset.v; });
document.querySelectorAll('#langs .chip').forEach(b => b.onclick = () => { document.querySelectorAll('#langs .chip').forEach(x => x.classList.remove('on')); b.classList.add('on'); $('lang').value = b.dataset.v; words = []; });
$('keep').onchange = refreshAudio;
$('tsf').onchange = async e => { const f = e.target.files[0]; timed = null; if (!f) return log('تم مسح ملف التوقيت. / timed file cleared'); try { timed = parseTimed(await f.text(), f.name); $('tsftxt').textContent = '✅ ' + f.name; if (!timed.length) throw new Error('no cues'); log(`ملف التوقيت: ${timed.length} كلمة من ${timed[0].t0.toFixed(1)}s إلى ${timed[timed.length-1].t1.toFixed(1)}s. / timed file loaded`); } catch (err) { timed = null; log('تعذر قراءة ملف التوقيت / could not parse: ' + err.message); } };

// ---------- live style previews on the cards (same renderer as the real output) ----------
(async () => {
  const off = document.createElement('canvas'); off.width = W; off.height = H; const octx = off.getContext('2d');
  const sample = style => (style === 'numbers' ? [['حقق', 0], ['١٠٠٠٠', .5], ['مشاهدة', 1]] : [['جرّب', 0], ['الأداة', .45], ['دلوقتي', .9], ['وشوف', 1.35], ['النتيجة', 1.8]])
    .map(([text, t0]) => ({ text, t0, t1: t0 + .4 }));
  const cache = {};
  function simple(card) {
    const c = card.querySelector('canvas'), x = c.getContext('2d'); x.fillStyle = '#1b2a55'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.direction = 'rtl'; x.font = '800 34px Tahoma,Arial,sans-serif'; x.lineWidth = 6; x.strokeStyle = '#000'; x.strokeText('جرّب الأداة', c.width / 2, c.height * .62); x.fillText('جرّب الأداة', c.width / 2, c.height * .62);
  }
  function frame(card, t) {
    try { frame2(card, t); } catch (e) { console.warn('preview', e); try { simple(card); } catch (e2) {} }
  }
  function frame2(card, t) {
    const style = card.dataset.v; const ws = cache[style] || (cache[style] = sample(style)); const st = STYLES[style];
    const g = octx.createLinearGradient(0, 0, W * .6, H); g.addColorStop(0, '#2a4a8c'); g.addColorStop(1, '#10162e'); octx.fillStyle = g; octx.fillRect(0, 0, W, H);
    octx.fillStyle = '#c98a45'; octx.fillRect(W / 2 - 190, 840, 380, 440); octx.beginPath(); octx.arc(W / 2 - 110, 840, 80, 0, 7); octx.arc(W / 2 + 110, 840, 80, 0, 7); octx.fill(); octx.fillRect(W / 2 - 110, 760, 220, 90);
    octx.fillStyle = '#efc19b'; octx.beginPath(); octx.arc(W / 2, 640, 150, 0, 7); octx.fill(); octx.fillStyle = '#2a1f1f'; octx.beginPath(); octx.arc(W / 2, 600, 160, Math.PI, 0); octx.fill();
    drawCaptions(octx, style, chunk(ws, st.n, st.dur, st.gap), t, true, ws, 1e6, '');
    const c = card.querySelector('canvas'); c.getContext('2d').drawImage(off, 0, 0, c.width, c.height);
  }
  const cards = [...document.querySelectorAll('#styles .sty')]; const stat = { neon: .5, karaoke: 1.0, marker: .5, pill: 1.2, comic: .5, hollow: .5, hormozi: .5, mrbeast: .5, podcast: 1.4, cinematic: .6, motion3d: .2, numbers: .62 };
  const draw = () => cards.forEach(c => { if (!c.classList.contains('on')) frame(c, stat[c.dataset.v]); });
  draw(); window.__previewsReady = true;
  const fl = Promise.all(['800 40px "Noto Kufi Arabic"', '500 40px "Noto Naskh Arabic"', '800 40px "Cairo"', '800 40px "Tajawal"', '400 40px "Lalezar"'].map(f => document.fonts.load(f, 'جرّب ١٢٣')));
  Promise.race([fl, new Promise(r => setTimeout(r, 4000))]).then(draw).catch(() => {}); if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw).catch(() => {});
  const t0 = performance.now(); let last = 0;
  (function loop(now) { try { const on = document.querySelector('#styles .sty.on'); if (on && now - last > 50) { last = now; const L = on.dataset.v === 'cinematic' ? 3.4 : 2.6; frame(on, ((now - t0) / 1000) % L); } } catch (e) {} requestAnimationFrame(loop); })(t0);
  cards.forEach(c => c.addEventListener('click', () => setTimeout(draw, 0)));
})();
