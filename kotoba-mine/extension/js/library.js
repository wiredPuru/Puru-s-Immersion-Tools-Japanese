// Episode library (subtitles you've opened or added), daily stats, and
// condensed-audio export. Everything stays in this browser.
'use strict';

const Library = (() => {
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('kotoba-lib', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('eps', { keyPath: 'name' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function get(name) { const db = await open(); return reqP(db.transaction('eps').objectStore('eps').get(name)); }
  async function put(ep) { const db = await open(); return reqP(db.transaction('eps', 'readwrite').objectStore('eps').put(ep)); }
  async function all() { const db = await open(); return reqP(db.transaction('eps').objectStore('eps').getAll()); }
  async function remove(name) { const db = await open(); return reqP(db.transaction('eps', 'readwrite').objectStore('eps').delete(name)); }

  // Save an episode's lines (called whenever subtitles are opened or added)
  async function remember(name, cues, opened = true) {
    if (!name || !cues.length) return;
    const old = await get(name);
    const ep = old || { name, added: Date.now(), cards: 0, pos: 0, dur: 0 };
    ep.cues = cues.map(c => [c.start, c.end, c.text]);
    if (opened) ep.opened = Date.now();
    delete ep.comp; // lines may have changed
    await put(ep);
  }
  async function update(name, patch) {
    const ep = await get(name); if (!ep) return;
    Object.assign(ep, typeof patch === 'function' ? patch(ep) : patch);
    await put(ep);
  }
  const toCues = ep => ep.cues.map(([start, end, text]) => ({ start, end, text }));

  // ---------- daily stats ----------
  const today = () => new Date().toLocaleDateString('en-CA');
  let pending = {};
  async function stat(key, n = 1) {
    pending[key] = (pending[key] || 0) + n;
    clearTimeout(stat.t); stat.t = setTimeout(flush, 1500);
  }
  async function flush() {
    const p = pending; pending = {};
    if (!Object.keys(p).length) return;
    const st = (await chrome.storage.local.get('stats')).stats || {};
    const d = st[today()] || (st[today()] = {});
    for (const [k, v] of Object.entries(p)) d[k] = Math.max(0, (d[k] || 0) + v);
    await chrome.storage.local.set({ stats: st });
  }
  // a value for today that replaces the old one (e.g. how many words you know), not added to it
  async function setStat(key, v) {
    await flush();
    const st = (await chrome.storage.local.get('stats')).stats || {};
    (st[today()] = st[today()] || {})[key] = v;
    await chrome.storage.local.set({ stats: st });
  }
  async function stats() { await flush(); return (await chrome.storage.local.get('stats')).stats || {}; }

  // ---------- condensed audio: only the spoken lines, back to back ----------
  async function decode(file, onProgress, sampleRate) {
    onProgress('Reading the video file…');
    const buf = await file.arrayBuffer();
    onProgress('Decoding the audio (this can take a minute for a full episode)…');
    const ctx = sampleRate ? new AudioContext({ sampleRate }) : new AudioContext();
    try { return await ctx.decodeAudioData(buf); } finally { ctx.close(); }
  }
  // spoken lines → [start, end] segments in video time, close lines merged
  function lineSegments(cues, offset, dur = Infinity) {
    const segs = [];
    for (const c of cues) {
      const a = Math.max(0, c.start + offset - 0.25), b = Math.min(dur, c.end + offset + 0.35);
      if (b <= a) continue;
      const last = segs[segs.length - 1];
      if (last && a - last[1] < 0.6) last[1] = Math.max(last[1], b); else segs.push([a, b]);
    }
    return segs;
  }
  async function encode(audio, segs, onProgress, gapSec = 0.35) {
    const rate = audio.sampleRate;
    const chs = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, c) => audio.getChannelData(c));
    const step = rate >= 44100 ? 2 : 1; // downsample 48k/44.1k to 24k/22.05k for a smaller file
    const outRate = rate / step;
    const gap = Math.round(outRate * gapSec);
    let total = 0; for (const [a, b] of segs) total += Math.round((Math.min(b, audio.duration) - a) / step * rate) + gap;
    const out = new Float32Array(Math.max(0, total));
    let o = 0;
    for (const [a, b] of segs) {
      const s0 = Math.floor(a * rate), s1 = Math.min(audio.length, Math.floor(b * rate));
      for (let s = s0; s < s1 && o < total; s += step) {
        let v = 0; for (const ch of chs) v += ch[s]; out[o++] = v / chs.length;
      }
      o += gap;
    }
    // encode in slices so the page stays responsive
    const enc = new lamejs.Mp3Encoder(1, outRate, 96);
    const parts = [];
    const BLOCK = 1152 * 200;
    for (let i = 0; i < out.length; i += BLOCK) {
      const f = out.subarray(i, i + BLOCK), i16 = new Int16Array(f.length);
      for (let k = 0; k < f.length; k++) { const v = Math.max(-1, Math.min(1, f[k])); i16[k] = v < 0 ? v * 0x8000 : v * 0x7fff; }
      for (let k = 0; k < i16.length; k += 1152) { const b = enc.encodeBuffer(i16.subarray(k, k + 1152)); if (b.length) parts.push(b); }
      onProgress(`Encoding MP3… ${Math.round(100 * i / out.length)}%`);
      await new Promise(r => setTimeout(r, 0));
    }
    const end = enc.flush(); if (end.length) parts.push(end);
    return { blob: new Blob(parts, { type: 'audio/mpeg' }), seconds: out.length / outRate, full: audio.duration };
  }
  async function condensed(file, cues, offset, onProgress) {
    const audio = await decode(file, onProgress);
    return encode(audio, lineSegments(cues, offset, audio.duration), onProgress);
  }

  return { remember, update, get, all, remove, toCues, stat, setStat, stats, flush, condensed, decode, encode, lineSegments, today };
})();
