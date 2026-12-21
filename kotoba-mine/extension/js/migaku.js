// Migaku word statuses: sync from study.migaku.com, store locally, look up.
'use strict';

const Migaku = (() => {
  let map = new Map();      // dictForm -> status (KNOWN | LEARNING | UNKNOWN | IGNORED)
  let readings = new Map(); // dictForm -> reading
  let meta = null;
  let raw = [];
  let migakuOnly = new Map();
  let cards = new Set();    // forms that have a Migaku card
  // Other sources merged into the same lookup
  let anki = new Map();     // word -> { status, ivl, due, cards }
  let ankiMeta = null;
  let marks = new Map();    // word -> KNOWN | IGNORED, marked in Kotoba Mine
  const RANK = { KNOWN: 3, IGNORED: 3, LEARNING: 2, UNKNOWN: 1 };
  const better = (a, b) => (RANK[a] || 0) >= (RANK[b] || 0) ? a : b;
  // Migaku may keep furigana in brackets (食[た]べる) or spaces: strip them
  const norm = f => String(f || '').replace(/\[[^\]]*\]/g, '').replace(/[\s\u3000]/g, '');
  const normReading = (sec, form) => {
    const m = String(form || '').match(/\[[^\]]*\]/g);
    const r = sec ? String(sec) : m ? String(form).replace(/([^\[\]\s]+)\[([^\]]*)\]/g, (_, k, f) => f.split(';')[0]) : '';
    return JP.kataToHira(r.replace(/[^\u3040-\u30ffー]/g, ''));
  };

  async function load() {
    const st = await chrome.storage.local.get(['migakuWords', 'migakuMeta', 'minedWords', 'ankiWords', 'ankiMeta', 'wordMarks']);
    map = new Map(); readings = new Map(); raw = [];
    cards = new Set();
    for (const [form0, status, sec0, hasCard] of st.migakuWords || []) {
      const form = norm(form0), sec = normReading(sec0, form0);
      if (!form) continue;
      if (hasCard) cards.add(form);
      raw.push([form, status, sec]);
      if (!map.has(form) || (RANK[status] || 0) > (RANK[map.get(form)] || 0)) map.set(form, status);
      const r = sec ? JP.kataToHira(String(sec).replace(/[^\u3040-\u30ffー]/g, '')) : '';
      if (r) readings.set(r, readings.has(r) && readings.get(r) !== status ? 'MIXED' : status);
    }
    meta = st.migakuMeta || null;
    migakuOnly = new Map(map);
    // Anki: mature (21+ days) = known, reviewed = learning
    anki = new Map(); ankiMeta = st.ankiMeta || null;
    for (const [w, status, ivl, due] of st.ankiWords || []) {
      const prev = anki.get(w);
      anki.set(w, { status: prev ? better(status, prev.status) : status, ivl: Math.max(ivl, prev ? prev.ivl : 0), due: due || (prev && prev.due), cards: (prev ? prev.cards : 0) + 1 });
      if (status) map.set(w, map.has(w) ? better(map.get(w), status) : status);
    }
    for (const w of st.minedWords || []) if (!map.has(w) || map.get(w) === 'UNKNOWN') map.set(w, 'LEARNING');
    marks = new Map(Object.entries(st.wordMarks || {}));
    for (const [w, m] of marks) map.set(w, m);
    return meta;
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  async function findOrOpenTab(onStatus) {
    let [tab] = await chrome.tabs.query({ url: 'https://study.migaku.com/*' });
    if (!tab) {
      onStatus && onStatus('Opening Migaku…');
      tab = await chrome.tabs.create({ url: 'https://study.migaku.com/', active: false });
      for (let i = 0; i < 60; i++) { await sleep(500); const t = await chrome.tabs.get(tab.id); if (t.status === 'complete') break; }
      await sleep(4000); // let Migaku write its database
    }
    return tab;
  }

  // Raw rows of Migaku's word table (for the "teach write-back" capture diff)
  async function readRows() {
    const tab = await findOrOpenTab();
    let res = null;
    try { res = await chrome.tabs.sendMessage(tab.id, { type: 'km-migaku-read' }); } catch {}
    if (!res || !res.ok) return null;
    const raw = Uint8Array.from(atob(res.b64), c => c.charCodeAt(0));
    let bytes = raw;
    if (raw[0] === 0x1f && raw[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const SQL = await initSqlJs({ locateFile: f => chrome.runtime.getURL('lib/' + f) });
    const db = new SQL.Database(bytes);
    try {
      const tables = db.exec("SELECT name, sql FROM sqlite_master WHERE type='table'")[0];
      const r = db.exec("SELECT * FROM WordList WHERE language='ja'")[0];
      const q = sql => { try { const x = db.exec(sql)[0]; return x ? { cols: x.columns, rows: x.values } : { cols: [], rows: [] }; } catch (e) { return { error: e.message }; } };
      return { tables: tables ? tables.values : [], cols: r ? r.columns : [], rows: r ? r.values : [],
        extra: { wordHistory: q("SELECT * FROM wordHistory ORDER BY mod DESC LIMIT 30"), LocalSync: q("SELECT * FROM LocalSync"),
          keyValue: q("SELECT key, mod, serverMod, del, length(entry) AS len, serverVersion, isPendingEnqueue, isPendingApply FROM keyValue"),
          local_data: q("SELECT * FROM local_data"), localKeys: q("SELECT key, length(entry) AS len FROM localKeyValue"),
          pending: q("SELECT 'WordList' t, count(*) n FROM WordList WHERE isPendingApply=1 OR isPendingEnqueue=1 UNION ALL SELECT 'wordHistory', count(*) FROM wordHistory WHERE isPendingApply=1 OR isPendingEnqueue=1 UNION ALL SELECT 'card', count(*) FROM card WHERE isPendingApply=1 OR isPendingEnqueue=1") } };
    } finally { db.close(); }
  }
  async function sync(onStatus) {
    const tab = await findOrOpenTab(onStatus);
    onStatus && onStatus('Reading your Migaku words…');
    let res = null;
    for (let i = 0; i < 6 && !res; i++) {
      try { res = await chrome.tabs.sendMessage(tab.id, { type: 'km-migaku-read' }); }
      catch (e) {
        // tab was open before the extension loaded: inject the reader
        try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['migaku-sync.js'] }); } catch {}
        await sleep(1000);
      }
    }
    if (!res) throw new Error('Could not talk to the Migaku tab. Reload study.migaku.com and try again.');
    if (!res.ok) throw new Error(res.error);
    onStatus && onStatus('Opening the database…');
    const raw = Uint8Array.from(atob(res.b64), c => c.charCodeAt(0));
    let bytes = raw;
    if (raw[0] === 0x1f && raw[1] === 0x8b) {
      const ds = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes = new Uint8Array(await new Response(ds).arrayBuffer());
    }
    const SQL = await initSqlJs({ locateFile: f => chrome.runtime.getURL('lib/' + f) });
    const db = new SQL.Database(bytes);
    let rows;
    try {
      let r;
      try { r = db.exec("SELECT dictForm, secondary, knownStatus, del, hasCard FROM WordList WHERE language='ja'"); }
      catch { r = db.exec("SELECT dictForm, secondary, knownStatus, del, 0 FROM WordList WHERE language='ja'"); }
      rows = r.length ? r[0].values : [];
    } finally { db.close(); }
    const words = [];
    const counts = { KNOWN: 0, LEARNING: 0, UNKNOWN: 0, IGNORED: 0 };
    for (const [form, sec, status, del, hasCard] of rows) {
      if (del) continue;
      words.push([form, status, sec || '', hasCard ? 1 : 0]);
      counts[status] = (counts[status] || 0) + 1;
    }
    meta = { at: Date.now(), counts };
    await chrome.storage.local.set({ migakuWords: words, migakuMeta: meta });
    await load();
    return meta;
  }

  // status of one word: tries the dictionary form, the surface, then (for words
  // written in kana) a kana reading that maps to a single status
  async function unmarkMined(form) {
    const st = await chrome.storage.local.get('minedWords');
    await chrome.storage.local.set({ minedWords: (st.minedWords || []).filter(w => w !== form) });
    await load();
  }
  function status(form, surface) {
    if (map.has(form)) return map.get(form);
    if (surface && map.has(surface)) return map.get(surface);
    const k = JP.kataToHira(form || '');
    if (/^[\u3040-\u309fー]+$/.test(k)) {
      if (map.has(k)) return map.get(k);
      const r = readings.get(k);
      if (r && r !== 'MIXED') return r;
    }
    return null;
  }
  function has() { return !!meta || !!ankiMeta; } // only after a real sync
  // Mark a word known / ignored in Kotoba Mine (same status again = unmark)
  async function setMark(form, status) {
    const st = await chrome.storage.local.get('wordMarks');
    const m = st.wordMarks || {};
    const on = m[form] !== status;
    if (on) m[form] = status; else delete m[form];
    await chrome.storage.local.set({ wordMarks: m });
    await load();
    return on;
  }
  // Anki: words from the cards matching `query`, read from the first matching field
  async function syncAnki(query, fieldList, onStatus) {
    const fields = fieldList.split(',').map(f => f.trim()).filter(Boolean);
    onStatus && onStatus('Finding your Anki cards…');
    const ids = await Anki.invoke('findCards', { query: `(${query}) -is:suspended` });
    const due = new Set(await Anki.invoke('findCards', { query: `(${query}) is:due -is:suspended` }));
    const words = []; const counts = { KNOWN: 0, LEARNING: 0, NEW: 0, DUE: 0, cards: ids.length };
    for (let i = 0; i < ids.length; i += 400) {
      onStatus && onStatus(`Reading Anki cards ${i.toLocaleString()} / ${ids.length.toLocaleString()}…`);
      const info = await Anki.invoke('cardsInfo', { cards: ids.slice(i, i + 400) });
      for (const c of info) {
        const f = fields.find(n => c.fields[n] && c.fields[n].value.trim());
        if (!f) continue;
        const w = norm(c.fields[f].value.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').split(/[、,;／/]/)[0]);
        if (!w || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(w)) continue;
        const status = c.interval >= 21 ? 'KNOWN' : c.type === 0 ? '' : 'LEARNING';
        counts[status || 'NEW']++;
        if (due.has(c.cardId)) counts.DUE++;
        words.push([w, status, c.interval, due.has(c.cardId) ? 1 : 0]);
      }
    }
    const m = { at: Date.now(), counts, query };
    await chrome.storage.local.set({ ankiWords: words, ankiMeta: m });
    await load();
    return m;
  }
  // Combined known count across Migaku, Anki and your marks (each word once)
  function combined() {
    const known = new Set(), learning = new Set();
    const add = (w, s) => { if (s === 'KNOWN') known.add(w); else if (s === 'LEARNING') learning.add(w); };
    for (const [w, s] of migakuOnly) add(w, s);
    for (const [w, a] of anki) add(w, a.status);
    for (const [w, s] of marks) add(w, s === 'KNOWN' || s === 'LEARNING' ? s : '');
    for (const w of known) learning.delete(w);
    let mk = 0, ak = 0;
    for (const s of migakuOnly.values()) if (s === 'KNOWN') mk++;
    for (const a of anki.values()) if (a.status === 'KNOWN') ak++;
    return { known: known.size, learning: learning.size, migakuKnown: mk, ankiKnown: ak, marked: [...marks.values()].filter(s => s === 'KNOWN').length };
  }
  // 0.56.0: up to n words you know (Migaku, mature Anki cards, your marks), shuffled, short everyday ones first:
  // the example-sentence prompt asks Claude to build its sentences from them
  function knownSample(n = 300) {
    const out = [];
    for (const [w, s] of map) if (s === 'KNOWN' && w.length >= 2 && w.length <= 5 && /[\u3040-\u30ff\u4e00-\u9fff]/.test(w) && !/[a-zA-Z0-9０-９]/.test(w)) out.push(w);
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out.sort((a, b) => (a.length > 3) - (b.length > 3)).slice(0, n);
  }
  async function markMined(form) {
    if (!form) return;
    const st = await chrome.storage.local.get('minedWords');
    const list = new Set(st.minedWords || []); list.add(form);
    await chrome.storage.local.set({ minedWords: [...list] });
    if (!map.has(form) || map.get(form) === 'UNKNOWN') map.set(form, 'LEARNING');
  }

  return { load, sync, readRows, findOrOpenTab, syncAnki, setMark, combined, knownSample, ankiInfo: f => anki.get(f) || null, mark: f => marks.get(f) || null, get ankiMeta() { return ankiMeta; },
    migakuStatus: f => migakuOnly.get(f) || null, status, has, markMined, unmarkMined, entries: () => raw, exact: f => map.get(f) || null, hasCard: f => cards.has(f), get meta() { return meta; } };
})();
