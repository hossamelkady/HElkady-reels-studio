// Edge read-aloud token (Sec-MS-GEC v2), ported from the open-source edge-tts project (LGPL-3.0). BigInt for exact 32-bit semantics.
const M = 0xFFFFFFFFn;
const INIT = [0x6A09E667n,0xBB67AE85n,0x3C6EF372n,0xA54FF53An,0x510E527Fn,0x9B05688Cn,0x1F83D9ABn,0x5BE0CD19n], STATE = [0xFD9FBEA2n,0x91243CE7n,0xBE499094n,0xCD2E1E0An,0x6C006F49n,0x4BD35ABn,0xFEB0A7E4n,0x3EFFBD2n], SCHED = [0xEB24BF9En,0x1558691Fn,0xA0C09EE2n,0xCFA32BAn,0xA622EE8Cn,0xD1DD9491n,0xC0DD25A0n,0xF9E70AB6n,0xF0C31573n,0x7058CE4En,0x7188E606n,0xE5AB33n,0xD258B060n,0x72766564n], RC = [0x428A2F98n,0x71374491n,0xB5C0FBCFn,0xE9B5DBA5n,0x3956C25Bn,0x59F111F1n,0x923F82A4n,0xAB1C5ED5n,0xD807AA98n,0x12835B01n,0x243185BEn,0x550C7DC3n,0x72BE5D74n,0x80DEB1FEn,0x9BDC06A7n,0xC19BF174n,0xE49B69C1n,0xEFBE4786n,0xFC19DC6n,0x240CA1CCn,0x2DE92C6Fn,0x4A7484AAn,0x5CB0A9DCn,0x76F988DAn,0x983E5152n,0xA831C66Dn,0xB00327C8n,0xBF597FC7n,0xC6E00BF3n,0xD5A79147n,0x6CA6351n,0x14292967n,0x27B70A85n,0x2E1B2138n,0x4D2C6DFCn,0x53380D13n,0x650A7354n,0x766A0ABBn,0x81C2C92En,0x92722C85n,0xA2BFE8A1n,0xA81A664Bn,0xC24B8B70n,0xC76C51A3n,0xD192E819n,0xD6990624n,0xF40E3585n,0x106AA070n,0x19A4C116n,0x1E376C08n,0x2748774Cn,0x34B0BCB5n,0x391C0CB3n,0x4ED8AA4An,0x5B9CCA4Fn,0x682E6FF3n,0x748F82EEn,0x78A5636Fn,0x84C87814n,0x8CC70208n,0x90BEFFFAn,0xA4506CEBn,0xBEF9A3F7n,0xC67178F2n];
const COEF = [[0xE82E91B1n,0xB32700D0n],[0x44DE24C6n,0x88DFF51Dn],[0x3BEB65BCn,0x29514038n],[0xC89C5933n,0xB328CBDFn],[0x8D1EC211n,0xD405B4D5n],[0x314EF5D5n,0x26E55F3Cn],[0xE92491B1n,0x607801C6n],[0xF0A5B9D5n,0x82B2C1FBn],[0x6064CF3n,0xFA51A3DAn],[0xDA79FA60n,0x207CC464n],[0xBED20560n,0x3C3C74F3n],[0x89F9C9F8n,0xD2D14B61n],[0x35FA38C6n,0xBB04A2C1n],[0xCB49E3C6n,0xC5626167n]];
const ADJ = 0xC9DC06A7n, S0A = 0x059C0B80n, S1A = 0x000B92C0n, CF = 0x82893933n, CA0 = 0xF2F90B1An, CA1 = 0x0B1A0000n;
const BC = RC.map((x, i) => i === 14 ? ADJ : x);
const rol16 = v => { v &= M; return ((v << 16n) | (v >> 16n)) & M; };
const sg0 = v => ((v >> 7n) ^ (v << 25n) ^ (v >> 18n) ^ (v << 14n) ^ (v >> 3n)) & M;
const sg1 = v => ((v >> 17n) ^ (v << 15n) ^ (v >> 19n) ^ (v << 13n) ^ (v >> 10n)) & M;
function rounds(st, w, first = 0) {
  let [a, b, c, d, e, f, g, h] = st; const K = first === 14 ? BC : RC;
  for (let i = first; i < 64; i++) {
    const re = e * 0x100000001n, ra = a * 0x100000001n;
    const t1 = h + ((re >> 6n) ^ (re >> 11n) ^ (re >> 25n)) + (g ^ (e & (f ^ g))) + K[i] + w[i];
    const t2 = ((ra >> 2n) ^ (ra >> 13n) ^ (ra >> 22n)) + ((a & b) | (c & (a | b)));
    [a, b, c, d, e, f, g, h] = [(t1 + t2) & M, a, b, c, (d + t1) & M, e, f, g];
  }
  return [a, b, c, d, e, f, g, h];
}
function expand(w, from = 16) {
  for (let i = from; i < 64; i++) { const x = w[i - 2], y = w[i - 15];
    const s1 = (x >> 17n) ^ (x << 15n) ^ (x >> 19n) ^ (x << 13n) ^ (x >> 10n), s0 = (y >> 7n) ^ (y << 25n) ^ (y >> 18n) ^ (y << 14n) ^ (y >> 3n);
    w.push((s1 + w[i - 7] + s0 + w[i - 16]) & M); }
}
const be = (u, o, n) => { let v = 0n; for (let i = 0; i < n; i++) v = (v << 8n) | BigInt(u[o + i]); return v; };
function shaInit(data) {
  const w = Array(14).fill(0n); w.push(be(data, 0, 3)); w.push(be(data, 3, 4));
  for (let i = 16; i < 30; i++) { let v = SCHED[i - 16];
    if (i - 2 >= 14) v += i === 16 ? (sg1(w[i - 2]) ^ S1A) : sg1(w[i - 2]);
    if (i - 7 >= 14) v += w[i - 7];
    if (i - 15 >= 14) v += i === 29 ? (sg0(w[i - 15]) ^ S0A) : sg0(w[i - 15]);
    w.push(v & M); }
  w.push((sg1(w[28]) + w[23] + sg0(w[15]) + w[14] + ADJ - RC[14]) & M);
  expand(w, 31);
  const wk = rounds(STATE, w, 14); return INIT.map((x, i) => (x + wk[i]) & M);
}
function shaDigest(data) {
  const length = 57 + data.length, pad = (((55 - length) % 64) + 64) % 64;
  const tail = [...data.slice(7), 0x80, ...Array(pad).fill(0)];
  const bits = BigInt(length * 8); for (let i = 7; i >= 0; i--) tail.push(Number((bits >> BigInt(i * 8)) & 0xFFn));
  let st = shaInit(data.slice(0, 7));
  for (let o = 0; o < tail.length; o += 64) { const w = []; for (let i = 0; i < 16; i++) w.push(be(tail, o + i * 4, 4)); expand(w);
    const wk = rounds(st, w); st = st.map((x, i) => (x + wk[i]) & M); }
  return st; // 8 big-endian words
}
const le4 = (u, o) => BigInt(u[o]) | (BigInt(u[o + 1]) << 8n) | (BigInt(u[o + 2]) << 16n) | (BigInt(u[o + 3]) << 24n);
function cs64(data, dig) {
  const swapLE = x => ((x & 0xFFn) << 24n) | ((x & 0xFF00n) << 8n) | ((x >> 8n) & 0xFF00n) | ((x >> 24n) & 0xFFn);
  let ka = swapLE(dig[0]) | 1n, kb = swapLE(dig[1]) | 1n;
  const fac = [(ka * CF) & M, (kb * CF) & M];
  const terms = COEF.map(([c], i) => (c * fac[i % 2]) & M), offs = COEF.map(([, o]) => o);
  const bytes = [0, ...data]; while (bytes.length % 4) bytes.push(0); const words = []; for (let i = 0; i < bytes.length; i += 4) words.push(le4(bytes, i)); if (words.length % 2) words.push(0n);
  words.forEach((wd, i) => { let t = wd * (i % 2 === 0 ? ka : kb), o = rol16(wd) * (i % 2 === 0 ? 0xEF0569FBn : 0xC31713DBn);
    if (i === 0) { t += CA0 * fac[0]; o += CA1; } terms.push(t & M); offs.push(o & M); });
  let swapAcc = 0n, swapLast = 0n, state = 0n, acc = 0n;
  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i], y = terms[i + 1];
    let t = rol16((offs[i] + x) & M), q = (t * 0x76F50F34n) & M; swapAcc += (rol16(q) * 0xC3EFEA97n + q) & M;
    t = rol16((offs[i + 1] + y) & M); q = (t * 0x1881CE3Cn) & M; swapLast = (rol16(q) * 0x35BD1EC9n + q) & M; swapAcc = (swapAcc + swapLast) & M;
    state = (state * ka + x) & M;
    for (const k of [0xCF98B111n, 0x87085B9Fn, 0x12CEB96Dn, 0x257E1D83n]) state = (rol16(state) * k) & M;
    acc += state;
    t = (state * kb + y) & M; t = (rol16(t) * 0xA27416F5n) & M; t = (rol16(t) * 0xD38396FFn) & M;
    state = (rol16((rol16(t) * 0x7C932B89n) & M) * 0xBFA49F69n) & M; acc = (acc + state) & M;
  }
  return [(swapLast ^ state) & M, (swapAcc ^ acc) & M];
}
const hex8 = x => x.toString(16).toUpperCase().padStart(8, '0');
export function secMsGec() {
  let ticks = Math.floor(Date.now() / 1000) + 11644473600; ticks -= ticks % 300;
  const s = String(BigInt(ticks) * 10000000n) + '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
  const data = [...new TextEncoder().encode(s)], dig = shaDigest(data), [a, b] = cs64(data, dig);
  const le = x => hex8(x).match(/../g).reverse().join('');
  return le(a) + le(b) + '-' + dig.map(hex8).join('');
}
