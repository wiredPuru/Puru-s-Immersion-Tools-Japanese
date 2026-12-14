// Video + subtitle folders: find episodes, match subtitles to them by name.
'use strict';

const Folders = (() => {
  const VIDEO = /\.(mkv|mp4|m4v|webm|mov)$/i, SUB = /\.(srt|ass|ssa|vtt)$/i;
  // ---------- remembered folder handles (File System Access API) ----------
  let dbp = null;
  function db() {
    return dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('kotoba-folders', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('h');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
  }
  const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function saveHandles(v) { const d = await db(); return reqP(d.transaction('h', 'readwrite').objectStore('h').put(v, 'set')); }
  // where episode clips are saved (a folder you picked)
  async function saveOut(h) { const d = await db(); return reqP(d.transaction('h', 'readwrite').objectStore('h').put(h, 'clipOut')); }
  async function saveKey(k, h) { const d = await db(); return reqP(d.transaction('h', 'readwrite').objectStore('h').put(h, k)); }
  async function loadKey(k) { const d = await db(); return (await reqP(d.transaction('h').objectStore('h').get(k))) || null; }
  async function loadOut() { const d = await db(); return (await reqP(d.transaction('h').objectStore('h').get('clipOut'))) || null; }
  // shows you saved: [{ name, handle, at, opened }]
  async function loadSaved() { const d = await db(); return (await reqP(d.transaction('h').objectStore('h').get('saved'))) || []; }
  async function saveSaved(list) { const d = await db(); return reqP(d.transaction('h', 'readwrite').objectStore('h').put(list, 'saved')); }
  async function loadHandles() { const d = await db(); return (await reqP(d.transaction('h').objectStore('h').get('set'))) || { video: null, subs: [] }; }

  // ---------- reading folders ----------
  async function walk(dir, depth = 0, path = '') {
    const out = [];
    for await (const [name, h] of dir.entries()) {
      if (name.startsWith('.')) continue;
      if (h.kind === 'file' && (VIDEO.test(name) || SUB.test(name))) out.push({ name, path: path + name, handle: h });
      else if (h.kind === 'directory' && depth < 3) out.push(...await walk(h, depth + 1, path + name + '/'));
    }
    return out;
  }
  const fromInput = files => [...files].filter(f => VIDEO.test(f.name) || SUB.test(f.name)).map(f => ({ name: f.name, path: f.webkitRelativePath || f.name, file: f }));
  async function fileOf(e) { return e.file || e.handle.getFile(); }

  // ---------- episode numbers from file names ----------
  const tidy = n => n.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_.]+/g, ' ');
  function parseEp(name) {
    let n = tidy(name), m, season = null, ep = null;
    if ((m = n.match(/\bS(\d{1,2})\s*E(\d{1,4})\b/i))) return { season: +m[1], ep: +m[2] };
    if ((m = n.match(/\b(\d{1,2})x(\d{2,3})\b/))) return { season: +m[1], ep: +m[2] };
    if ((m = n.match(/(?:season|シーズン)\s*(\d{1,2})|\b(\d)(?:st|nd|rd|th) season|第(\d+)期/i))) season = +(m[1] || m[2] || m[3]);
    else if ((m = n.match(/\bS(\d{1,2})\b/))) season = +m[1];
    const clean = n.replace(/\[[0-9A-F]{8}\]/gi, ' ').replace(/\b(19|20)\d{2}\b/g, ' ')
      .replace(/\b\d{3,4}p\b|\b[xh]\.?26[45]\b|\b10 ?bit\b|\b\d\.\d\b|\b(?:AAC|FLAC|DDP?|AC3)\s?\d(?:\.\d)?\b|\bv\d\b/gi, ' ');
    if ((m = clean.match(/第\s*(\d{1,4})\s*[話回]/))) ep = +m[1];
    else if ((m = clean.match(/\b(?:EP?|Episode|Ep\.)\s*(\d{1,4})\b/i))) ep = +m[1];
    else if ((m = clean.match(/(?:^|\s)-\s*(\d{1,4})(?:v\d)?(?:\s|$|\[|\()/))) ep = +m[1];
    else if ((m = clean.match(/\[(\d{1,4})(?:v\d)?\]/))) ep = +m[1];
    else if ((m = clean.match(/#(\d{1,4})\b/))) ep = +m[1];
    else { const all = [...clean.replace(/\bS\d{1,2}\b/g, ' ').matchAll(/(?:^|[^\d])(\d{1,4})(?![\d])/g)].map(x => +x[1]); if (all.length) ep = all[all.length - 1]; }
    return { season, ep };
  }
  const base = n => tidy(n).replace(/\b(ja|jp|jpn|japanese|en|eng|english|日本語|英語)\b/gi, '').replace(/\s+/g, ' ').trim().toLowerCase();
  // language from the name, else from the text
  function langFromName(n) {
    if (/(^|[\s._\-\[(])(ja|jp|jpn|japanese|日本語)([\s._\-\])]|$)/i.test(n)) return 'ja';
    if (/(^|[\s._\-\[(])(en|eng|english|英語)([\s._\-\])]|$)/i.test(n)) return 'en';
    return null;
  }
  async function langOf(e) {
    const byName = langFromName(e.path || e.name); if (byName) return byName;
    const f = await fileOf(e);
    const buf = await f.slice(0, 24000).arrayBuffer();
    let t = new TextDecoder('utf-8').decode(buf);
    if (t.includes('�')) { try { t = new TextDecoder('shift_jis').decode(buf); } catch {} }
    t = t.replace(/^\[[\s\S]*?\[Events\]/i, '').replace(/[\d:,.\->\s]+/g, '');
    if (t.length < 20) return 'ja'; // couldn't read it: assume Japanese (you can change it in the list)
    const jp = (t.match(/[぀-ヿ一-鿿]/g) || []).length;
    return jp / Math.max(1, t.length) > 0.05 ? 'ja' : 'en';
  }
  // Pair every video with its best Japanese and English subtitle
  async function build(videos, subs) {
    for (const s of subs) if (!s.lang) s.lang = await langOf(s).catch(() => 'ja');
    const eps = videos.map(v => ({ ...v, ...parseEp(v.name) }));
    const sb = subs.map(s => ({ ...s, ...parseEp(s.name) }));
    const seasons = new Set(eps.map(e => e.season).filter(x => x != null));
    const pick = (v, lang) => {
      const list = sb.filter(s => s.lang === lang);
      let m = list.filter(s => base(s.name) === base(v.name));
      if (!m.length && v.ep != null) m = list.filter(s => s.ep === v.ep && (s.season == null || v.season == null || s.season === v.season || seasons.size <= 1));
      if (m.length > 1 && v.season != null) m = m.filter(s => s.season === v.season).concat(m.filter(s => s.season !== v.season));
      return m[0] || null;
    };
    eps.sort((a, b) => ((a.season || 0) - (b.season || 0)) || ((a.ep ?? 1e9) - (b.ep ?? 1e9)) || a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const e of eps) { e.ja = pick(e, 'ja'); e.en = pick(e, 'en'); }
    return eps;
  }
  return { VIDEO, SUB, walk, fromInput, fileOf, parseEp, langOf, build, saveHandles, loadHandles, saveOut, loadOut, saveKey, loadKey, loadSaved, saveSaved };
})();
