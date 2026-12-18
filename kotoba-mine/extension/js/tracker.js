// Immersion tracker (0.38.0): daily counts from Kotoba Mine, Kotoba Everywhere, Kotoba Manga and Anki,
// kept in chrome.storage.local `track` { 'YYYY-MM-DD': { km: {...}, ke: {...}, manga: {...}, anki: {...}, migakuKnown, migakuLearning } }.
// A day ends at 4 AM (like Anki). The background sends the last days to the companion artifact,
// which saves them in its database so the tracker page works on your phone too.
// Loaded by the player page and by the background (importScripts).
'use strict';

const Tracker = (() => {
  const DAY_START_H = 4;
  const day = (t = Date.now()) => new Date(t - DAY_START_H * 3600e3).toLocaleDateString('en-CA');
  // keys other extensions may add to (see external.js)
  // yt.*: YouTube with Kotoba Manga's subtitles (0.40.0): seconds watched (tab in front) / listened (tab behind), words of lines played, lookups
  const EXTERNAL = new Set(['ke.shown', 'ke.hovered', 'manga.lines', 'manga.lookups', 'yt.activeSec', 'yt.passiveSec', 'yt.words', 'yt.lookups']);
  let pend = {}, timer = null;

  function add(path, n = 1) {
    if (!n || !/^[a-z]+\.[A-Za-z]+$/.test(path)) return;
    pend[path] = (pend[path] || 0) + n;
    clearTimeout(timer); timer = setTimeout(flush, 1500);
  }
  async function flush() {
    const p = pend; pend = {}; clearTimeout(timer);
    if (!Object.keys(p).length) return;
    const st = (await chrome.storage.local.get('track')).track || {};
    const d = st[day()] || (st[day()] = {});
    for (const [path, n] of Object.entries(p)) {
      const [src, key] = path.split('.');
      const o = d[src] || (d[src] = {});
      o[key] = Math.round((Math.max(0, (o[key] || 0) + n)) * 10) / 10;
    }
    prune(st);
    await chrome.storage.local.set({ track: st });
  }
  // a value that replaces the old one (Anki reviews today, Migaku known words)
  async function set(path, v) {
    await flush();
    const st = (await chrome.storage.local.get('track')).track || {};
    const d = st[day()] || (st[day()] = {});
    const [src, key] = path.split('.');
    if (key) { const o = d[src] || (d[src] = {}); if (o[key] === v) return; o[key] = v; }
    else { if (d[src] === v) return; d[src] = v; }
    await chrome.storage.local.set({ track: st });
  }
  function prune(st) { const keys = Object.keys(st).sort(); while (keys.length > 800) delete st[keys.shift()]; }
  async function all() { await flush(); return (await chrome.storage.local.get('track')).track || {}; }
  // manual time logged in Kotoba Mine, waiting to reach the companion: [{ id, day, min, type, note, at }]
  async function logTime(min, type, note, onDay = day()) {
    const st = await chrome.storage.local.get('trackLogs');
    const list = st.trackLogs || [];
    list.push({ id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), day: onDay, min: +min, type, note: note || '', at: Date.now() });
    await chrome.storage.local.set({ trackLogs: list });
  }

  // ---------- background: refresh Anki / Migaku numbers and send the last days to the companion ----------
  let pushT = null, lastSent = '';
  function companionTab(url) {
    try { const x = new URL(url); return chrome.tabs.query({ url: `${x.origin}${x.pathname}*` }).then(t => t[0] || null); } catch { return Promise.resolve(null); }
  }
  function sendTab(id, msg) {
    return new Promise(res => { const t = setTimeout(() => res(null), 8000); chrome.tabs.sendMessage(id, msg, r => { clearTimeout(t); res(chrome.runtime.lastError ? null : r); }); });
  }
  // Anki: reviews and new cards today, per deck and per card type, and how long they took (Anki's own timing per answer).
  // A card is NEW today when its first answer ever was today; the others are reviews. Kotoba Mine makes several
  // cards from one word (sentence cloze + word audio…), so newWords counts the words of today's new cards once.
  // It asks Anki for every card answered today, so it runs at most every 5 minutes.
  const TYPE_NAMES = { 'Kotoba Mine': 'Sentence cloze', 'Kotoba Mine Listening Cloze': 'Listening cloze', 'Kotoba Mine Listening': 'Listening',
    'Kotoba Mine Word': 'Word', 'Kotoba Mine Word Listening': 'Word audio', 'Kotoba Mine Production': 'Production', 'Kotoba Mine Pitch': 'Pitch', 'Kotoba Mine Clip': 'Clip' };
  const plain = v => String(v || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
  const infoOf = new Map(); let decksAt = 0, decksCache = null;
  async function ankiDecks() {
    if (decksCache && Date.now() - decksAt < 5 * 60e3) return decksCache;
    const start = new Date(day() + 'T00:00:00').getTime() + DAY_START_H * 3600e3; // today 4 AM
    const cards = (await Anki.invoke('findCards', { query: 'rated:2' })) || []; // today + yesterday: the 4 AM day can span both
    const need = cards.filter(c => !infoOf.has(c));
    for (let i = 0; i < need.length; i += 200) for (const c of (await Anki.invoke('cardsInfo', { cards: need.slice(i, i + 200) })) || []) {
      const f = c.fields || {}, first = Object.values(f).sort((x, y) => (x.order || 0) - (y.order || 0))[0];
      infoOf.set(c.cardId, { deck: c.deckName || '?', type: TYPE_NAMES[c.modelName] || c.modelName || '?', word: plain((f.Word || first || {}).value) });
    }
    const decks = {}, types = {}, words = new Set();
    for (let i = 0; i < cards.length; i += 200) {
      const revs = (await Anki.invoke('getReviewsOfCards', { cards: cards.slice(i, i + 200).map(Number) })) || {}; // ids as NUMBERS: real AnkiConnect silently returns empty lists for string ids
      for (const [cid, list] of Object.entries(revs)) {
        const today = (list || []).filter(r => r.id >= start); if (!today.length) continue;
        const isNew = (list || []).every(r => r.id >= start), inf = infoOf.get(+cid) || { deck: '?', type: '?', word: '' };
        const o = decks[inf.deck] || (decks[inf.deck] = { n: 0, sec: 0, nw: 0, rv: 0 }), t = types[inf.type] || (types[inf.type] = { n: 0, sec: 0, nw: 0, rv: 0 });
        for (const x of [o, t]) { x.n += today.length; x.sec += today.reduce((a, r) => a + Math.min(60, (+r.time || 0) / 1000), 0); if (isNew) x.nw++; else x.rv++; } // Anki caps an answer at 60 s by default
        if (isNew && inf.word) words.add(inf.word);
      }
    }
    for (const x of [...Object.values(decks), ...Object.values(types)]) x.sec = Math.round(x.sec);
    decksAt = Date.now(); decksCache = { decks, types, newWords: words.size };
    return decksCache;
  }
  async function refreshOthers(force) {
    let anki = null; // true: Anki answered; an error text: it didn't (shown by the companion's Get from Anki button)
    if (force) decksCache = null;
    try {
      if (typeof Anki !== 'undefined') {
        const reviews = await Anki.invoke('getNumCardsReviewedToday');
        const fresh = await Anki.invoke('findCards', { query: 'introduced:1' });
        let by = null; try { by = await ankiDecks(); } catch {}
        const d = ((await chrome.storage.local.get('track')).track || {})[day()] || {};
        const a = d.anki || {}, nu = { reviews: +reviews || 0, newCards: (fresh || []).length, decks: by ? by.decks : a.decks || {} };
        if (by) { nu.types = by.types; nu.newWords = by.newWords; } else if (a.types) { nu.types = a.types; nu.newWords = a.newWords; }
        nu.sec = Object.values(nu.decks).reduce((x, o) => x + o.sec, 0);
        if (JSON.stringify(a) !== JSON.stringify(nu)) await set('anki', nu);
        anki = true;
      }
    } catch (e) { anki = (e && e.message) || 'Anki did not answer'; } // Anki closed: keep what we had
    try {
      if (typeof Migaku !== 'undefined') { await Migaku.load(); if (Migaku.has()) { const c = Migaku.combined(); await set('migakuKnown', c.known); await set('migakuLearning', c.learning); } }
    } catch {}
    return { anki };
  }
  async function push(force) {
    await flush();
    const st = await chrome.storage.local.get(['track', 'trackLogs', 'settings']);
    const s = st.settings || {};
    const url = (s.companionUrl || '').trim(); if (!url) return { ok: false, why: 'no companion' };
    const tab = await companionTab(url); if (!tab) return { ok: false, why: 'companion tab not open' };
    const tr = st.track || {}, keys = Object.keys(tr).sort().slice(-3);
    const days = Object.fromEntries(keys.map(k => [k, tr[k]]));
    const logs = st.trackLogs || [];
    const body = JSON.stringify({ days, logs });
    if (!force && body === lastSent) return { ok: true, same: true };
    const r = await sendTab(tab.id, { type: 'km-track', days, logs });
    if (!r || !r.ok) return { ok: false, why: (r && r.error) || 'companion did not answer' };
    lastSent = body;
    // what the companion adds for today (time you logged there or on your phone, your daily goal)
    if (r.today) await chrome.storage.local.set({ trackRemote: { ...r.today, at: Date.now() } });
    if (logs.length) { // logged on the companion: drop them here
      const now = (await chrome.storage.local.get('trackLogs')).trackLogs || [];
      const sent = new Set(logs.map(l => l.id));
      await chrome.storage.local.set({ trackLogs: now.filter(l => !sent.has(l.id)) });
    }
    return { ok: true };
  }
  // at most one push per 15 s: a pending one isn't pushed back by new counts (they'd keep it waiting forever while a video plays)
  function schedule(ms = 15000) { if (pushT) return; pushT = setTimeout(() => { pushT = null; refreshOthers().then(() => push()).catch(() => {}); }, ms); }
  function startBackground() {
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch.track || ch.trackLogs)) schedule(); });
    schedule(3000);
  }

  return { day, add, set, flush, all, logTime, push, refreshOthers, startBackground, EXTERNAL };
})();
