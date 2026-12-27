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
  // every open tracker tab (0.55.1: not just the first: a stale or asleep one first in the list made "did not answer")
  function companionTabs(url) {
    try { const x = new URL(url); return chrome.tabs.query({ url: `${x.origin}${x.pathname}*` }); } catch { return Promise.resolve([]); }
  }
  // 0.55.1: the page saves each changed day one after another, which can take longer than 8 s
  function sendTab(id, msg, ms = 50000) {
    return new Promise(res => { const t = setTimeout(() => res(null), ms); chrome.tabs.sendMessage(id, msg, r => { clearTimeout(t); res(chrome.runtime.lastError ? null : r); }); });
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
  // 0.55.0 (his ask: he asks Claude through Claude Code on the Mac now, so the companion tab is usually closed): the
  // numbers still have to reach the tracker page, because only that page can save them in his Claude account (the
  // phone page and the iPhone widget read them there). With no tracker tab open, Kotoba Mine opens it for a moment
  // in a background tab (never pinned, 0.63.1), sends the days, and closes it again: at most once an hour while there is something
  // new (SYNC_EVERY), at once when he presses Update tracker. trackSync = { at, ok, why, okDay, body, opened }.
  const SYNC_EVERY = 60 * 60e3, SYNC_FAIL_WAIT = 3 * 3600e3, SYNC_WAIT = 60000, MAX_DAYS = 60, SUMMARY_WAIT = 7000;
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return s.length + ':' + h; };
  const daysAgo = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - n); return x.toLocaleDateString('en-CA'); };
  let syncing = null;
  // open: 'now' (his button), 'auto' (the background, throttled) or false (only an open tab)
  // preferTab: the tab whose "Get from Anki" asked (it is the one that answers)
  async function push(force, open = false, preferTab = 0) {
    await flush();
    const st = await chrome.storage.local.get(['track', 'trackLogs', 'settings', 'trackSync']);
    const s = st.settings || {}, sync = st.trackSync || {};
    const url = (s.companionUrl || '').trim(); if (!url) return { ok: false, why: 'no companion' };
    // every day since the last one the tracker page confirmed (it may have been closed for days), at least the last 3
    const tr = st.track || {}, all = Object.keys(tr).sort(), from = sync.okDay ? daysAgo(sync.okDay, 1) : '';
    let keys = sync.okDay ? all.filter(k => k >= from) : all.slice(-14); if (keys.length < 3) keys = all.slice(-3); keys = keys.slice(-MAX_DAYS);
    const days = Object.fromEntries(keys.map(k => [k, tr[k]]));
    const logs = st.trackLogs || [];
    const body = JSON.stringify({ days, logs });
    if (!force && body === lastSent) return { ok: true, same: true };
    let tabs = await companionTabs(url);
    if (preferTab && !tabs.some(t => t.id === preferTab)) { const t = await chrome.tabs.get(preferTab).catch(() => null); if (t) tabs.push(t); } // a tracker opened from another link
    tabs.sort((a, b) => (b.id === preferTab) - (a.id === preferTab) || (a.discarded || a.status === 'unloaded') - (b.discarded || b.status === 'unloaded'));
    let r = null;
    for (const t of tabs) { r = await send(t, days, logs, body); if (r.ok) return r; }
    // no tab answered: its link script may be a cut-off copy (Kotoba Mine was reloaded or updated): put it back, once
    for (const t of tabs.filter(t => !t.discarded && t.status !== 'unloaded').slice(0, 2)) {
      try { await chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, files: ['bridge.js'] }); } catch { continue; }
      await new Promise(res => setTimeout(res, 500));
      r = await send(t, days, logs, body); if (r.ok) return { ...r, reattached: true };
    }
    if (tabs.length && !open) return r || { ok: false, why: 'companion did not answer' };
    {
      if (!open || s.trackAutoSync === false) return { ok: false, why: 'companion tab not open' };
      if (open === 'auto') {
        if (sync.body === hash(body)) return { ok: true, same: true }; // the page already has exactly this
        if (Date.now() - (sync.opened || 0) < (sync.ok === false ? SYNC_FAIL_WAIT : SYNC_EVERY)) return { ok: false, why: 'companion tab not open', later: true };
      }
      if (syncing) return syncing;
      return (syncing = syncByTab(url, days, logs, body).finally(() => { syncing = null; }));
    }
  }
  async function send(tab, days, logs, body) {
    const r = await sendTab(tab.id, { type: 'km-track', days, logs });
    if (!r || !r.ok) return { ok: false, why: (r && r.error) || 'companion did not answer' };
    lastSent = body;
    const keys = Object.keys(days).sort();
    const prev = (await chrome.storage.local.get('trackSync')).trackSync || {};
    await chrome.storage.local.set({ trackSync: { ...prev, at: Date.now(), ok: true, why: '', okDay: keys[keys.length - 1] || prev.okDay || '', body: hash(body) } });
    // what the companion adds for today (time you logged there or on your phone, your daily goal)
    if (r.today) await chrome.storage.local.set({ trackRemote: { ...r.today, at: Date.now() } });
    if (logs.length) { // logged on the companion: drop them here
      const now = (await chrome.storage.local.get('trackLogs')).trackLogs || [];
      const sent = new Set(logs.map(l => l.id));
      await chrome.storage.local.set({ trackLogs: now.filter(l => !sent.has(l.id)) });
    }
    return { ok: true };
  }
  // open the tracker page in a background tab (0.63.1, his ask: never pinned), wait until it can save (signed in, database loaded), send, close
  async function syncByTab(url, days, logs, body) {
    const prev = (await chrome.storage.local.get('trackSync')).trackSync || {};
    const fail = async why => { await chrome.storage.local.set({ trackSync: { ...prev, opened: Date.now(), at: Date.now(), ok: false, why } }); return { ok: false, why }; };
    const wins = await chrome.windows.getAll({ windowTypes: ['normal'] }).catch(() => []);
    if (!wins.length) return { ok: false, why: 'no browser window to open the tracker in' };
    let tab;
    try { tab = await chrome.tabs.create({ url, active: false, windowId: (wins.find(w => w.focused) || wins[0]).id }); }
    catch (e) { return fail('could not open the tracker page: ' + e.message); }
    chrome.tabs.update(tab.id, { autoDiscardable: false }).catch(() => {});
    await chrome.storage.local.set({ trackSync: { ...prev, opened: Date.now() }, trackTab: tab.id }); // trackTab: see tidyTabs
    const t0 = Date.now(); let r = null, why = 'the tracker page did not answer (signed in to Claude in this browser?)';
    try {
      while (Date.now() - t0 < SYNC_WAIT) {
        await new Promise(res => setTimeout(res, 2000));
        const t = await chrome.tabs.get(tab.id).catch(() => null);
        if (!t) { why = 'the tracker tab was closed'; break; }
        if (t.status !== 'complete') continue;
        r = await send(t, days, logs, body);
        if (r.ok) { await new Promise(res => setTimeout(res, SUMMARY_WAIT)); break; } // the page writes the widget's summary 3 s after a change
        if (r.why && r.why !== 'companion did not answer' && r.why !== 'tracker not ready') why = r.why;
      }
    } finally { await chrome.tabs.remove(tab.id).catch(() => {}); await chrome.storage.local.remove('trackTab'); }
    if (r && r.ok) return { ok: true, viaTab: true };
    return fail(why);
  }
  // at most one push per 15 s: a pending one isn't pushed back by new counts (they'd keep it waiting forever while a video plays)
  function schedule(ms = 15000) { if (pushT) return; pushT = setTimeout(() => { pushT = null; refreshOthers().then(() => push(false, 'auto')).catch(() => {}); }, ms); }
  // 0.63.1 (his report: Helium keeps pinning the tracker / companion page): when the background starts, close the tab
  // a send left behind (Kotoba Mine reloaded or was stopped halfway), and once, unpin the companion tabs that
  // earlier versions pinned. A tab he pins himself after that stays pinned.
  async function tidyTabs() {
    const st = await chrome.storage.local.get(['settings', 'trackTab', 'companionUnpinned']);
    const url = ((st.settings || {}).companionUrl || '').trim(); if (!url) return;
    const tabs = await companionTabs(url);
    if (st.trackTab) {
      const left = tabs.find(t => t.id === st.trackTab && !t.active); // in front of him: his now
      if (left) await chrome.tabs.remove(left.id).catch(() => {});
      await chrome.storage.local.remove('trackTab');
    }
    if (!st.companionUnpinned) {
      for (const t of tabs.filter(t => t.pinned && t.id !== st.trackTab)) await chrome.tabs.update(t.id, { pinned: false }).catch(() => {});
      await chrome.storage.local.set({ companionUnpinned: true });
    }
  }
  function startBackground() {
    tidyTabs().catch(() => {});
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch.track || ch.trackLogs)) schedule(); });
    schedule(3000);
    // nothing counted in the browser for a while (only Anki reviews): look again every 15 min. An alarm, because
    // Chrome stops an idle background worker and its timers with it.
    try { chrome.alarms.create('km-track', { periodInMinutes: 15 }); chrome.alarms.onAlarm.addListener(a => { if (a.name === 'km-track') schedule(1000); }); } catch {}
  }

  return { day, add, set, flush, all, logTime, push, refreshOthers, startBackground, tidyTabs, EXTERNAL };
})();
