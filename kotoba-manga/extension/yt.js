// Kotoba Manga · YouTube: the video's Japanese subtitles as hoverable words over the video.
// Captions come from YouTube itself (yt-hook.js passes on what the player downloads): Japanese written by
// a person first, else auto-generated (setting ytAuto, on by default), else auto-translated (ytTranslate).
// Hover a word → the Kotoba Mine dictionary card. Q (or ＋ Anki on the card) → a Kotoba Mine card with the
// line's audio (kept from the video's sound as it plays; replayed when it wasn't heard yet) and a picture.
// Keys: Q card · A / D previous / next line · S replay the line.
(() => {
  'use strict';
  if (window.top !== window || !/(^|\.)youtube\.com$/.test(location.hostname)) return;
  document.dispatchEvent(new CustomEvent('kotoba-manga-yt-replaced'));
  let dead = false;
  document.addEventListener('kotoba-manga-yt-replaced', () => { dead = true; off(); });
  const alive = () => !dead && !!(globalThis.chrome && chrome.runtime && chrome.runtime.id);
  const send = msg => new Promise(res => {
    try { chrome.runtime.sendMessage(msg, r => res(chrome.runtime.lastError ? { error: chrome.runtime.lastError.message } : (r || {}))); }
    catch { res({ error: 'Kotoba Manga was reloaded: refresh this page.' }); }
  });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  let S = null;            // settings
  const Y = { vid: '', title: '', track: null, cues: [], words: new Map(), stats: new Map(), pitch: new Map(), bd: new Map(), noise: { skip: {}, asked: [] }, channel: '', prepping: false, cur: -1, on: true, video: null, pausedByUs: false, busy: false,
    en: [], enTrack: null, enMap: new Map(),            // the English line (1.12.0)
    stopAt: null, ap: -1, apDone: -1,                   // stop at a line's end · pause after each line
    prime: null, primeDone: -1, primeMax: -1, primeBack: null, primeOwnSeek: false, // prime listening
    run: null, txQuery: '', sync: true, inAnki: new Set() };               // transcript: play in a row, search, follow the video
  window.__kmgYt = Y;      // for tests

  // ---------- captions ----------
  const captured = [];     // caption files the player downloaded: { url, text }
  const waiters = [];
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || !e.data.kmgYt) return;
    if (e.data.kmgYt === 'timedtext') { captured.push({ url: e.data.url, text: e.data.text }); if (captured.length > 20) captured.shift(); waiters.splice(0).forEach(f => f()); }
    if (e.data.kmgYt === 'tracks') waiters.splice(0).forEach(f => f(e.data));
  });
  function askTracks() {
    return new Promise(res => {
      const id = Math.random(); const to = setTimeout(() => res(null), 3000);
      waiters.push(d => { if (d && d.kmgYt === 'tracks') { clearTimeout(to); res(d); } });
      window.postMessage({ kmgYtCmd: 'tracks', id }, location.origin);
    });
  }
  // which track: Japanese by a person > Japanese auto-generated (ytAuto) > another language auto-translated to Japanese (ytTranslate)
  function pickTrack(list, canTranslate) {
    const ja = list.filter(t => /^ja\b/i.test(t.lang));
    const human = ja.find(t => t.kind !== 'asr'), asr = ja.find(t => t.kind === 'asr');
    if (human) return { ...human, how: 'Japanese' };
    if (asr && S.ytAuto) return { ...asr, how: 'Japanese (auto-generated)' };
    if (S.ytTranslate && canTranslate) { const src = list.find(t => t.kind !== 'asr' && t.translatable) || list.find(t => t.translatable); if (src) return { ...src, translate: true, how: 'auto-translated to Japanese' }; }
    return null;
  }
  // which file a track is: { lang, kind, tlang } (tlang = YouTube's own translation into that language)
  const want = t => t.q || (t.translate ? { tlang: 'ja' } : { lang: t.lang, kind: t.kind || '' });
  const fileMatches = (url, q) => { try { const u = new URL(url), p = k => u.searchParams.get(k) || ''; return p('v') === Y.vid && (q.tlang ? p('tlang') === q.tlang && (!q.lang || p('lang').startsWith(q.lang)) : p('lang').startsWith(q.lang) && !p('tlang') && p('kind') === (q.kind || '')); } catch { return false; } };
  const got = (q, min = 1) => { const c = captured.slice().reverse().find(c => fileMatches(c.url, q) && c.text && c.text.trim().length > min); return c ? c.text : ''; };
  async function captionText(t) {
    const q = want(t);
    // 1. the player already downloaded it
    let hit = got(q); if (hit) return hit;
    // 2. a file the player downloaded for this video, with its token, asking for another language (how the English is found)
    const signed = captured.slice().reverse().find(c => { try { const u = new URL(c.url); return u.searchParams.get('v') === Y.vid && u.searchParams.get('pot'); } catch { return false; } });
    if (signed) try {
      const u = new URL(signed.url);
      if (q.lang) u.searchParams.set('lang', q.lang);
      if (q.lang) { if (q.kind) u.searchParams.set('kind', q.kind); else u.searchParams.delete('kind'); }
      if (q.tlang) u.searchParams.set('tlang', q.tlang); else u.searchParams.delete('tlang');
      u.searchParams.set('fmt', 'json3');
      const r = await fetch(u.href, { credentials: 'include' }), txt = r.ok ? await r.text() : '';
      if (txt && txt.trim().length > 20) return txt;
    } catch {}
    // 3. plain request
    try {
      const u = new URL(t.baseUrl, location.href); u.searchParams.set('fmt', 'json3'); if (q.tlang) u.searchParams.set('tlang', q.tlang);
      const r = await fetch(u.href, { credentials: 'include' }); const txt = r.ok ? await r.text() : '';
      if (txt && txt.trim().length > 20) return txt;
    } catch {}
    // 4. ask the player to load it (it signs its own request), and take what it downloads
    window.postMessage({ kmgYtCmd: 'load', lang: t.lang, kind: t.kind, tlang: q.tlang || '' }, location.origin); t.viaPlayer = true;
    for (let i = 0; i < 40; i++) {
      hit = got(q, 20); if (hit) return hit;
      await new Promise(r => { waiters.push(r); setTimeout(r, 250); });
    }
    return '';
  }
  // the English line: English written by a person > YouTube's translation of the Japanese track > English auto-generated
  function pickEn(list, ja, info) {
    const en = list.filter(t => /^en\b/i.test(t.lang)), human = en.find(t => t.kind !== 'asr');
    if (human) return { ...human, how: 'English' };
    if (!ja.translate && ja.translatable && info.canTranslateEn) return { ...ja, q: { lang: ja.lang, kind: ja.kind || '', tlang: 'en' }, how: 'English (auto-translated)' };
    const asr = en.find(t => t.kind === 'asr'); if (asr) return { ...asr, how: 'English (auto-generated)' };
    return null;
  }
  function parseCaptions(txt) {
    let out = [];
    const s = txt.trim();
    if (s.startsWith('{')) {
      const j = JSON.parse(s);
      for (const e of j.events || []) {
        if (!e.segs) continue;
        const text = e.segs.map(x => x.utf8 || '').join('').replace(/​/g, '').trim();
        if (!text) continue;
        out.push({ start: (e.tStartMs || 0) / 1000, end: ((e.tStartMs || 0) + (e.dDurationMs || 0)) / 1000, text });
      }
    } else if (s.startsWith('<')) {
      const doc = new DOMParser().parseFromString(s, 'text/xml');
      for (const p of doc.querySelectorAll('p')) { const t = +p.getAttribute('t') || 0, d = +p.getAttribute('d') || 0, text = p.textContent.trim(); if (text) out.push({ start: t / 1000, end: (t + d) / 1000, text }); }
      for (const p of doc.querySelectorAll('text')) { const t = +p.getAttribute('start') || 0, d = +p.getAttribute('dur') || 0, text = p.textContent.trim(); if (text) out.push({ start: t, end: t + d, text }); }
    }
    out.sort((a, b) => a.start - b.start);
    // auto-generated lines overlap (the next starts while the last still shows): each ends where the next starts
    for (let i = 0; i < out.length - 1; i++) if (out[i].end > out[i + 1].start) out[i].end = Math.max(out[i].start + 0.3, out[i + 1].start);
    return out;
  }
  // words for lines (Kotoba Manga's word splitter), a batch at a time around the line you're on
  async function wordsFor(i) {
    if (Y.words.has(i)) return Y.words.get(i);
    const from = Math.max(0, i - 2), to = Math.min(Y.cues.length, i + 30), idx = [];
    for (let k = from; k < to; k++) if (!Y.words.has(k)) idx.push(k);
    idx.forEach(k => Y.words.set(k, null));
    const r = await send({ type: 'mm-words', texts: idx.map(k => Y.cues[k].text) });
    idx.forEach((k, n) => { if (r.words) Y.words.set(k, r.words[n]); else Y.words.delete(k); }); // failed: try again next time
    return Y.words.get(i);
  }
  async function statusesFor(i) {
    const ws = Y.words.get(i); if (!ws) return null;
    const ask = [], at = [];
    ws.forEach((w, k) => { if (w.content) { ask.push([w.base, w.baseReading || '']); at.push(k); } });
    const out = ws.map(() => null);
    if (ask.length) { const r = await send({ type: 'mm-status', words: ask }); if (r.statuses) r.statuses.forEach((st, n) => { out[at[n]] = st || 'NEW'; }); (r.anki || []).forEach((a, n) => { if (a) Y.inAnki.add(ask[n][0]); }); }
    Y.stats.set(i, out);
    return out;
  }
  // pitch accent pattern of each content word (Kotoba Mine's pitch data), for the pitch colours; every line that has its words, in one ask
  async function pitchFor(i) {
    if (Y.pitch.has(i)) return Y.pitch.get(i);
    const lines = [...Y.words.keys()].filter(k => Y.words.get(k) && !Y.pitch.has(k));
    const ask = [], at = [];
    for (const k of lines) { const ws = Y.words.get(k); Y.pitch.set(k, ws.map(() => null)); ws.forEach((w, n) => { if (w.content) { ask.push([w.base || w.surface, w.baseReading || w.reading || '', /動詞|形容詞/.test(w.pos || '')]); at.push([k, n]); } }); }
    if (ask.length) {
      const r = await send({ type: 'mm-pitch', words: ask });
      if (!r.patterns) { lines.forEach(k => Y.pitch.delete(k)); return null; } // Kotoba Mine not there: try again next line
      r.patterns.forEach((p, n) => { if (p) Y.pitch.get(at[n][0])[at[n][1]] = p[0]; });
    }
    return Y.pitch.get(i);
  }
  const pitchOn = status => S.ytPitch === 'all' || (S.ytPitch === 'new' && status && status !== 'KNOWN' && status !== 'IGNORED');

  // ---------- the subtitle line over the video ----------
  const host = document.createElement('div');
  host.id = 'kotoba-manga-yt';
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483645;left:0;top:0;width:0;height:0;';
  const root = host.attachShadow({ mode: 'open' });
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = chrome.runtime.getURL('card.css'); root.appendChild(css);
  const st = document.createElement('style');
  st.textContent = `
    .line { position: fixed; box-sizing: border-box; pointer-events: auto; text-align: center; transform: translateX(-50%);
      padding: .1em .45em; border-radius: 8px; background: transparent; color: #fff; white-space: pre-line; paint-order: stroke fill;
      font-family: "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", sans-serif; font-weight: 600; line-height: 1.55;
      text-shadow: 0 0 4px #000, 0 0 4px #000, 0 2px 3px #000; }
    .line rt { -webkit-text-stroke: 0; }
    .line[hidden] { display: none; }
    .w { cursor: pointer; border-radius: 3px; }
    .w.content:hover, .w.hot { background: rgba(255,255,255,.18); }
    .w.st-new { text-decoration: underline 2px #f2a93b; text-underline-offset: .22em; }
    .w.st-learning { text-decoration: underline 2px #4c9dff; text-underline-offset: .22em; }
    /* pitch colours, the same as Kotoba Mine's subtitles */
    .pa-heiban { color: #4c9dff; } .pa-atamadaka { color: #ff5c5c; } .pa-nakadaka { color: #ff9f40; } .pa-odaka { color: #3ccf7a; } .pa-kifuku { color: #b57bff; }
    rt { font-size: .5em; font-weight: 500; opacity: .92; }
    .bd { position: fixed; box-sizing: border-box; pointer-events: auto; transform: translateX(-50%); background: rgba(23,24,28,.96); color: #e9e9ee; border: 1px solid #3a3b44;
      border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.5); padding: 8px 32px 8px 12px; overflow: auto; text-align: left;
      font: 14px/1.45 system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; text-shadow: none; }
    .bd[hidden] { display: none; }
    .bd .x { position: absolute; top: 4px; right: 6px; background: none; border: 0; color: #a9abb6; font-size: 15px; cursor: pointer; padding: 2px 6px; }
    .bd .row { margin: 2px 0; } .bd .lab { display: inline-block; min-width: 16px; color: #8b8d99; font-weight: 700; margin-right: 6px; }
    .bd table { border-collapse: collapse; width: 100%; margin: 4px 0; } .bd td { padding: 3px 6px; border-top: 1px solid #2c2d35; vertical-align: top; }
    .bd td.c { font-size: 18px; white-space: nowrap; font-weight: 600; } .bd td.n { color: #a9abb6; font-size: 12.5px; }
    .bd tr.hit td { background: rgba(76,157,255,.14); } .bd tr.hit td.c { box-shadow: inset 3px 0 0 #4c9dff; }
    .bd .hint { color: #8b8d99; } .bd .err { color: #ff8a8a; }
    .stats { position: fixed; transform: translateX(-50%); pointer-events: auto; display: flex; flex-direction: column; gap: 4px; padding: 6px 12px 7px; border-radius: 10px;
      background: rgba(16,16,20,.78); color: #eee; font: 12.5px/1.3 system-ui, -apple-system, "Hiragino Sans", sans-serif; text-shadow: none; max-width: 96vw; box-sizing: border-box; }
    .stats .nums > span { white-space: nowrap; }
    .stats[hidden] { display: none; }
    .stats .nums { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px 14px; }
    .stats b { font-weight: 700; font-variant-numeric: tabular-nums; } .stats .lab { color: #a9abb6; }
    .stats .bar { display: flex; height: 4px; border-radius: 2px; overflow: hidden; background: rgba(255,255,255,.12); }
    .stats .bar i { display: block; height: 100%; } .stats .k { background: #3ccf7a; } .stats .l { background: #4c9dff; } .stats .n { background: #f2a93b; }
    .tx { position: fixed; box-sizing: border-box; pointer-events: auto; display: flex; flex-direction: column; background: rgba(20,20,24,.94); color: #e9e9ee;
      border: 1px solid #34353d; border-radius: 12px; box-shadow: 0 8px 28px rgba(0,0,0,.45); font: 13px/1.4 system-ui, -apple-system, sans-serif; text-shadow: none; overflow: hidden; }
    .tx[hidden] { display: none; }
    .tx .hd { flex: 0 0 auto; padding: 9px 40px 8px 14px; border-bottom: 1px solid #2c2d35; } .tx .tt { font-weight: 700; font-size: 14px; } .tx .sub { color: #a9abb6; font-size: 12px; }
    .tx .x { position: absolute; top: 7px; right: 8px; background: none; border: 0; color: #a9abb6; font-size: 15px; cursor: pointer; padding: 2px 6px; border-radius: 6px; } .tx .x:hover { background: rgba(255,255,255,.1); color: #fff; }
    .tx .rows { flex: 1 1 auto; overflow-y: auto; overscroll-behavior: contain; padding: 4px 0; position: relative; }
    .tx .hd .sync { position: absolute; top: 8px; right: 38px; background: none; border: 1px solid #3a3b44; color: #a9abb6; border-radius: 10px; font: 600 11.5px system-ui, sans-serif; padding: 2px 8px; cursor: pointer; }
    .tx .hd .sync.on { color: #8fc3ff; border-color: #2f5b8f; background: rgba(76,157,255,.12); }
    .tx .tb { flex: 0 0 auto; position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; padding: 7px 12px; border-bottom: 1px solid #2c2d35; font-size: 12.5px; }
    .tx .tb select, .tx .tb input[type=search] { background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; font: 12.5px system-ui, sans-serif; padding: 3px 6px; }
    .tx .tb input[type=search] { flex: 1 1 110px; min-width: 90px; }
    .tx .op { display: inline-flex; align-items: center; gap: 4px; color: #c9cbd4; cursor: pointer; white-space: nowrap; } .tx .op input { margin: 0; accent-color: #3ea6ff; }
    .tx .op[hidden], .tx .runw[hidden], .tx .fnote[hidden] { display: none; }
    .tx .runw { display: inline-flex; align-items: center; gap: 4px; }
    .tx .runbtn { background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; font: 600 12px system-ui, sans-serif; padding: 3px 9px; cursor: pointer; white-space: nowrap; }
    .tx .runbtn.on { background: #1f4e86; border-color: #3a78c2; }
    .tx .ro summary { list-style: none; cursor: pointer; padding: 1px 7px; border-radius: 6px; color: #a9abb6; font-weight: 700; } .tx .ro summary::-webkit-details-marker { display: none; }
    .tx .ro summary:hover { background: rgba(255,255,255,.08); color: #fff; }
    .tx .rm { position: absolute; right: 10px; top: calc(100% - 2px); /* under the tool row, inside the panel */ z-index: 2; width: 230px; background: #26272d; border: 1px solid #3a3b44; border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; box-shadow: 0 6px 18px rgba(0,0,0,.45); }
    .tx .rm label { display: flex; align-items: center; justify-content: space-between; gap: 6px; color: #d6d8df; }
    .tx .rm input[type=number] { width: 46px; background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; padding: 2px 4px; text-align: center; }
    .tx .rm .op { justify-content: flex-start; }
    .tx .fnote { flex: 0 0 auto; padding: 6px 12px; color: #a9abb6; font-size: 12px; border-bottom: 1px solid #2c2d35; }
    .tx.filtered .r.out { display: none; }
    .tx .b { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; }
    .tx .b .j { width: 100%; }
    .tx .chk { display: none; background: transparent; border: 1px solid #44464f; color: #a9abb6; border-radius: 10px; font: 11px system-ui, sans-serif; padding: 1px 8px; cursor: pointer; }
    .tx.testing .chk { display: inline-block; }
    .tx.testing .r rt { visibility: hidden; } .tx.testing .r:hover rt { visibility: visible; }
    .tx .cen { color: #9cc7ff; font-size: 13px; line-height: 1.4; }
    .tx .lk { background: none; border: 0; color: #8fc3ff; text-decoration: underline; cursor: pointer; font: inherit; padding: 0; }
    .tx .r { display: flex; gap: 8px; align-items: baseline; padding: 5px 12px 5px 10px; border-left: 3px solid transparent; cursor: pointer; }
    .tx .r:hover { background: rgba(255,255,255,.05); } .tx .r.cur { background: rgba(76,157,255,.13); border-left-color: #4c9dff; } .tx .r.cur.gap { background: rgba(76,157,255,.07); }
    .tx .t { flex: 0 0 auto; color: #8b8d99; font-size: 11.5px; font-variant-numeric: tabular-nums; min-width: 34px; }
    .tx .j { flex: 1 1 auto; min-width: 0; font: 600 16px/1.75 "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif; overflow-wrap: anywhere; }
    .tx .j rt { font-size: .55em; font-weight: 500; }
    .tx .m { flex: 0 0 auto; font-size: 11px; font-weight: 700; min-width: 20px; text-align: right; } .tx .m.ok { color: #3ccf7a; } .tx .m.i1 { color: #4c9dff; }
    .menu { position: fixed; z-index: 4; box-sizing: border-box; pointer-events: auto; width: 300px; max-width: calc(100vw - 12px); overflow-y: auto; overscroll-behavior: contain;
      background: rgba(28,28,30,.96); color: #eee; border-radius: 12px; box-shadow: 0 8px 28px rgba(0,0,0,.55); padding: 10px 0 8px;
      font: 13px/1.35 system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; text-shadow: none; text-align: left; }
    .menu[hidden] { display: none; }
    .menu .hd { padding: 0 40px 6px 14px; } .menu .tt { font-weight: 700; font-size: 14px; } .menu .sub { color: #a9abb6; font-size: 12px; margin-top: 1px; }
    .menu .x { position: absolute; top: 6px; right: 8px; background: none; border: 0; color: #a9abb6; font-size: 15px; cursor: pointer; padding: 2px 6px; border-radius: 6px; }
    .menu .x:hover { background: rgba(255,255,255,.1); color: #fff; }
    .menu .sec { color: #8b8d99; font-size: 11px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; padding: 8px 14px 2px; border-top: 1px solid rgba(255,255,255,.08); margin-top: 4px; }
    .menu .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 5px 14px; min-height: 26px; cursor: pointer; }
    .menu label.row:hover { background: rgba(255,255,255,.06); }
    .menu .row > span:first-child { flex: 1 1 auto; min-width: 0; }
    .menu select, .menu input[type=number] { flex: 0 0 auto; background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; font: 12.5px system-ui, sans-serif; padding: 3px 4px; max-width: 175px; }
    .menu input[type=number] { width: 44px; text-align: center; }
    .menu .sw { flex: 0 0 auto; appearance: none; -webkit-appearance: none; width: 32px; height: 18px; border-radius: 9px; background: #55575f; position: relative; cursor: pointer; margin: 0; transition: background .15s; }
    .menu .sw::after { content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left .15s; }
    .menu .sw:checked { background: #3ea6ff; } .menu .sw:checked::after { left: 16px; }
    .menu .size { display: flex; align-items: center; gap: 4px; flex: 0 0 auto; }
    .menu .size button { width: 26px; height: 24px; border-radius: 6px; border: 1px solid #44464f; background: #2c2d33; color: #eee; cursor: pointer; font: 14px/1 system-ui, sans-serif; }
    .menu .size output { min-width: 42px; text-align: center; font-variant-numeric: tabular-nums; }
    .menu .rg { width: 96px; accent-color: #3ea6ff; margin: 0; }
    .menu .keys { color: #8b8d99; font-size: 11.5px; padding: 6px 14px 0; border-top: 1px solid rgba(255,255,255,.08); margin-top: 6px; }
    .en { position: fixed; box-sizing: border-box; pointer-events: auto; text-align: center; transform: translateX(-50%); padding: .1em .45em; border-radius: 6px;
      color: #f3f3f3; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-weight: 500; line-height: 1.35; white-space: pre-line; paint-order: stroke fill; transition: filter .15s; }
    .en[hidden] { display: none; }
    .blur { filter: blur(7px); } .blur:hover { filter: none; }
    .line.prime-hide { visibility: hidden; }
    .modes { position: fixed; pointer-events: none; padding: 3px 9px; border-radius: 8px; background: rgba(16,16,20,.72); color: #dfe3ea; font: 600 12px/1.3 system-ui, -apple-system, sans-serif;
      text-shadow: none; white-space: nowrap; display: flex; align-items: center; gap: 6px; }
    .modes[hidden] { display: none; }
    .modes i { width: 7px; height: 7px; border-radius: 50%; background: #4c9dff; display: inline-block; }
    .note { position: fixed; transform: translateX(-50%); pointer-events: none; padding: 4px 10px; border-radius: 6px; background: rgba(8,8,12,.78); color: #eee;
      font: 13px/1.4 system-ui, -apple-system, sans-serif; transition: opacity .4s; }
    .note[hidden] { display: none; }`;
  root.appendChild(st);
  const layer = el('div'); root.appendChild(layer);
  const lineEl = el('div', 'line'); lineEl.hidden = true; lineEl.setAttribute('lang', 'ja'); layer.appendChild(lineEl);
  const enEl = el('div', 'en'); enEl.hidden = true; enEl.setAttribute('lang', 'en'); layer.appendChild(enEl);
  const modesEl = el('div', 'modes'); modesEl.hidden = true; layer.appendChild(modesEl);
  const menu = el('div', 'menu'); menu.hidden = true; layer.appendChild(menu);
  const statsEl = el('div', 'stats'); statsEl.hidden = true; layer.appendChild(statsEl);
  const txEl = el('div', 'tx'); txEl.hidden = true; layer.appendChild(txEl);
  const bdEl = el('div', 'bd'); bdEl.hidden = true; bdEl.setAttribute('lang', 'ja'); layer.appendChild(bdEl);
  const note = el('div', 'note'); note.hidden = true; layer.appendChild(note);
  let noteT = 0;
  function say(text, ms = 3500) { note.textContent = text; note.hidden = false; note.style.opacity = '1'; clearTimeout(noteT); noteT = setTimeout(() => { note.style.opacity = '0'; setTimeout(() => { note.hidden = true; }, 400); }, ms); place(); }

  function mount() { const parent = document.fullscreenElement || document.documentElement; if (host.parentNode !== parent) parent.appendChild(host); }
  function picRect(v) {
    const r = v.getBoundingClientRect(), vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh || !r.width || !r.height) return r;
    const k = Math.min(r.width / vw, r.height / vh), w = vw * k, h = vh * k;
    return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h, bottom: r.top + (r.height + h) / 2, right: r.left + (r.width + w) / 2 };
  }
  // how the line looks: Kotoba Mine's subtitle settings (size, height, shadow / outline, dark box), or our own (ytMatchKM off)
  let kmStyle = null, kmStyleAt = 0;
  async function loadKmStyle(force) {
    if (!force && Date.now() - kmStyleAt < 15000) return;
    kmStyleAt = Date.now();
    const r = await send({ type: 'mm-sub-style' });
    if (r && !r.error && r.subSize) { const same = JSON.stringify(r) === JSON.stringify(kmStyle); kmStyle = r; if (!same) { place(); if (!menu.hidden) buildMenu(); } }
  }
  function look() {
    if (S.ytMatchKM !== false && kmStyle) return { size: kmStyle.subSize / 34 * 100, bottom: kmStyle.subBottom, shadow: kmStyle.subShadow, box: kmStyle.subBox, enSize: (kmStyle.subEnSize || 24) / kmStyle.subSize * 100, km: true };
    return { size: +S.ytSize || 100, bottom: S.ytBottom != null ? +S.ytBottom : 7, shadow: S.ytShadow != null ? +S.ytShadow : 4, box: +S.ytBox || 0, enSize: Math.max(40, Math.min(150, +S.ytEnSize || 70)), km: false };
  }
  // the same shadow / outline Kotoba Mine draws (player.js subShadowVars)
  function shadowCss(L, size) {
    L = Math.max(0, Math.min(10, L)); const a = Math.min(1, 0.55 + L * 0.05), blur = (1.5 + L * 0.7).toFixed(1);
    const sh = L === 0 ? 'none' : [...Array(1 + Math.ceil(L / 2))].map(() => `0 0 ${blur}px rgba(0,0,0,${a})`).concat(`0 ${Math.round(1 + L / 3)}px ${Math.round(2 + L / 2)}px rgba(0,0,0,${a})`).join(',');
    return { sh, stroke: (L <= 3 ? 0 : (L - 3) * 0.55 * (size / 34)).toFixed(2) + 'px' };
  }
  function place() {
    const v = Y.video; if (!v) return;
    placePanels();
    // the part of the picture we can use: left of the transcript when it sits over the video
    const lk = look(), r0 = picRect(v), size = Math.max(16, Math.min(46, r0.height * 0.052)) * (lk.size / 100);
    const r = txIn ? { ...r0, width: Math.max(160, txIn - 10 - r0.left), right: txIn - 10 } : r0;
    const sc = shadowCss(lk.shadow, size);
    lineEl.style.fontSize = size + 'px';
    lineEl.style.textShadow = sc.sh; lineEl.style.webkitTextStroke = sc.stroke + ' rgba(0,0,0,.92)';
    lineEl.style.background = `rgba(0,0,0,${Math.max(0, Math.min(90, lk.box)) / 100})`;
    lineEl.style.left = (r.left + r.width / 2) + 'px';
    lineEl.style.maxWidth = (r.width * 0.92) + 'px';
    // the English line: the same look, its own size (Kotoba Mine's English size, or yours)
    const enSize = Math.max(11, size * lk.enSize / 100), L = Math.max(0, Math.min(10, lk.shadow));
    enEl.style.fontSize = enSize + 'px'; enEl.style.textShadow = sc.sh; enEl.style.webkitTextStroke = (L <= 3 ? 0 : (L - 3) * 0.4 * (enSize / 24)).toFixed(2) + 'px rgba(0,0,0,.92)';
    enEl.style.background = lineEl.style.background; enEl.style.left = lineEl.style.left; enEl.style.maxWidth = lineEl.style.maxWidth;
    // height from the bottom of the picture, but always above YouTube's control bar; English below (or above) the Japanese
    const B = Math.max(4, innerHeight - (r.top + r.height) + Math.max(r.height * Math.max(0, Math.min(85, lk.bottom)) / 100, 54));
    const jaOn = !lineEl.hidden, enOn = !enEl.hidden;
    if (jaOn && enOn && S.ytEnPos === 'above') { lineEl.style.bottom = B + 'px'; enEl.style.bottom = (B + lineEl.offsetHeight + 2) + 'px'; }
    else if (jaOn && enOn) { enEl.style.bottom = B + 'px'; lineEl.style.bottom = (B + enEl.offsetHeight + 2) + 'px'; }
    else lineEl.style.bottom = enEl.style.bottom = B + 'px';
    placeModes(r);
    note.style.left = (r.left + r.width / 2) + 'px'; note.style.top = (statsEl.hidden ? r.top + 12 : statsEl.getBoundingClientRect().bottom + 6) + 'px';
    if (!bdEl.hidden) { // over the video, just above our line (never on it)
      const lr = lineEl.getBoundingClientRect(), er = enEl.getBoundingClientRect(), w = Math.min(Math.max(420, lr.width), r.width * 0.94, innerWidth - 12);
      const tops = [lineEl.hidden ? null : lr.top, enEl.hidden ? null : er.top].filter(x => x != null);
      const top = tops.length ? Math.min(...tops) : r.top + r.height * 0.9;
      bdEl.style.width = w + 'px'; bdEl.style.left = Math.min(Math.max(r.left + r.width / 2, w / 2 + 6), innerWidth - w / 2 - 6) + 'px';
      bdEl.style.bottom = (innerHeight - top + 8) + 'px'; bdEl.style.maxHeight = Math.max(120, top - Math.max(0, r.top) - 16) + 'px';
    }
  }
  // YouTube's own captions are hidden while ours show
  const hideYT = document.createElement('style');
  hideYT.textContent = '.ytp-caption-window-container, .caption-window { display: none !important; }';
  function showYT(show) { if (show) hideYT.remove(); else if (!hideYT.isConnected) (document.head || document.documentElement).appendChild(hideYT); }

  const furiOn = (w, status) => S.ytFuri === 'on' || (S.ytFuri !== 'off' && w.content && status !== 'KNOWN');
  // a run of words as spans: furigana, new / learning underline, pitch colours (the line, and breakdown chunks)
  function wordsNode(ws, sts, pas) {
    const f = document.createDocumentFragment();
    ws.forEach((w, k) => {
      const s = el('span', 'w ' + (w.content ? 'content' : 'fn') + (sts[k] && sts[k] !== 'KNOWN' && sts[k] !== 'IGNORED' && S.ytUnderline !== false ? ' st-' + String(sts[k]).toLowerCase() : '')
        + (pas[k] && pitchOn(sts[k]) ? ' pa-' + pas[k] : ''));
      s.dataset.k = k;
      if (furiOn(w, sts[k]) && /[一-鿿々]/.test(w.surface)) {
        for (const [txt, rd] of (w.furi || [[w.surface, w.reading]])) {
          if (rd && /[一-鿿々]/.test(txt)) for (const [a, b] of JA.rubyParts(txt, rd)) { if (b) { const r = el('ruby'); r.append(a, el('rt', null, b)); s.appendChild(r); } else s.append(a); }
          else s.append(txt);
        }
      } else s.textContent = w.surface;
      f.appendChild(s);
    });
    return f;
  }
  function render() {
    const i = Y.cur, ws = i >= 0 ? Y.words.get(i) : null;
    if (i < 0 || !Y.on) { lineEl.hidden = true; lineEl.textContent = ''; renderEn(); return; }
    lineEl.textContent = '';
    if (!ws) lineEl.textContent = Y.cues[i].text;
    else {
      lineEl.appendChild(wordsNode(ws, effList(i), Y.pitch.get(i) || []));
    }
    // Japanese: show / blur (hover to read) / hide. Prime listening hides it while the English shows first.
    const pr = Y.prime && Y.prime.i === i ? Y.prime : null;
    lineEl.hidden = S.ytJa === 'hide' && !(pr && pr.plus);
    lineEl.classList.toggle('blur', S.ytJa === 'blur' && !(pr && pr.plus));
    lineEl.classList.toggle('prime-hide', !!pr && !pr.plus);
    renderEn(); place();
  }
  // the English of line i: the English lines that overlap it (YouTube's translation has the same timing; a person's English may not)
  function enFor(i) {
    if (Y.enMap.has(i)) return Y.enMap.get(i);
    const c = Y.cues[i]; if (!c || !Y.en.length) return '';
    const ov = e => Math.min(e.end, c.end) - Math.max(e.start, c.start);
    let hits = Y.en.filter(e => { const o = ov(e); return o > 0 && (o >= (e.end - e.start) * 0.5 || o >= (c.end - c.start) * 0.5); });
    if (!hits.length) { let best = null; for (const e of Y.en) if (ov(e) > 0.15 && (!best || ov(e) > ov(best))) best = e; if (best) hits = [best]; }
    const txt = hits.map(e => e.text).join(' ').replace(/[ \t]+/g, ' ').trim();
    Y.enMap.set(i, txt); return txt;
  }
  function renderEn() {
    const i = Y.cur, pr = Y.prime && Y.prime.i === i ? Y.prime : null;
    const txt = Y.on && i >= 0 && !(pr && pr.plus) ? enFor(i) : '';
    const mode = pr ? 'show' : S.ytEn || 'show';
    if (enEl.textContent !== txt) enEl.textContent = txt;
    enEl.hidden = !txt || mode === 'hide';
    enEl.classList.toggle('blur', mode === 'blur');
  }
  // the small tag top left of the picture: which playback mode is on
  function modesText() {
    const out = [];
    if (S.ytListen === 'prime') out.push('Prime listening'); else if (S.ytListen === 'primePlus') out.push('Prime + i+1');
    if (S.ytAutoPause) out.push('Pause after each line');
    if (Y.run) out.push(`In a row ${Y.run.k + 1}/${Y.run.list.length}`);
    return out.join(' · ');
  }
  function placeModes(r) {
    const t = Y.on && Y.cues.length ? modesText() : '';
    if (!t) { modesEl.hidden = true; return; }
    if (modesEl.__t !== t) { modesEl.textContent = ''; modesEl.append(el('i'), t); modesEl.__t = t; }
    modesEl.hidden = false; modesEl.style.left = (r.left + 10) + 'px'; modesEl.style.top = (r.top + 10) + 'px';
    if (!statsEl.hidden) { // never on the comprehension bar: under it when they'd meet
      const a = modesEl.getBoundingClientRect(), b = statsEl.getBoundingClientRect();
      if (!(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) modesEl.style.top = (b.bottom + 6) + 'px';
    }
  }
  async function setCur(i) {
    if (i === Y.cur) return;
    Y.cur = i; hover = null; txFollow();
    if (!bdEl.hidden && i >= 0 && i !== bdFor) showBd(i, null);
    if (!(Card && Card.open && (Card.hovered || pinned))) { Card && Card.hide(); pinned = false; }
    if (i < 0) { render(); return; }
    render();
    const ws = await wordsFor(i); if (Y.cur !== i || !ws) return;
    if (Y.video && !Y.video.paused && !trkLines.has(i)) { trkLines.add(i); trk.words += ws.filter(w => w.content).length; } // words heard, for the tracker
    render();
    if (!Y.stats.has(i)) { await statusesFor(i); if (Y.cur === i) render(); }
    if (S.ytPitch !== 'off' && !Y.pitch.has(i)) { await pitchFor(i); if (Y.cur === i) render(); }
  }
  const cueAt = t => { const c = Y.cues; let lo = 0, hi = c.length - 1, at = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (c[m].start <= t) { at = m; lo = m + 1; } else hi = m - 1; } return at >= 0 && t < c[at].end + 0.05 ? at : -1; };
  function tick() {
    if (dead) return;
    const v = Y.video;
    if (v && Y.cues.length && Y.on) { mount(); const i = cueAt(v.currentTime); if (i !== Y.cur) setCur(i); else if (i < 0 && txBuilt && !txEl.hidden && txHere() !== Y.txAt) txFollow(); place(); }
    requestAnimationFrame(tick);
  }
  setInterval(() => { if (document.hidden && Y.video && Y.cues.length) setCur(cueAt(Y.video.currentTime)); }, 500); // rAF stops in background tabs

  // ---------- hover: the dictionary card; the video waits while you read ----------
  let Card = null, hover = null, pinned = false, overT = 0;
  const wordAt = t => { const s = t && t.closest ? t.closest('.w') : null; if (!s || !lineEl.contains(s)) return null; const ws = Y.words.get(Y.cur); const w = ws && ws[+s.dataset.k]; return w ? { s, w, k: +s.dataset.k, i: Y.cur } : null; };
  function openCard(h, click) {
    if (!h || !h.w.content) return;
    hover = h; root.querySelectorAll('.hot').forEach(x => x.classList.remove('hot')); h.s.classList.add('hot');
    Card.show(h.s, h.w, (Y.stats.get(h.i) || [])[h.k], click);
    if (click) pinned = true;
  }
  // pauses when you MOVE the mouse onto the line (a new line appearing under a resting mouse doesn't stop the video)
  function pauseForReading() { const v = Y.video; if (S.ytPause && v && !v.paused && !Y.busy && !Y.pausedByUs) { v.pause(); Y.pausedByUs = true; } }
  function resumeAfterReading() { setTimeout(() => { const v = Y.video; if (Y.pausedByUs && bdEl.hidden && v && !lineEl.matches(':hover') && !(Card && (Card.hovered || pinned)) && !Y.busy) { Y.pausedByUs = false; v.play().catch(() => {}); } }, 60); }
  let lastXY = '';
  lineEl.addEventListener('mousemove', e => { const xy = e.screenX + ',' + e.screenY; if (xy !== lastXY) { lastXY = xy; pauseForReading(); } });
  lineEl.addEventListener('mouseleave', () => { clearTimeout(overT); if (!pinned && Card && Card.open && !Card.hovered) Card.hideLater(Card.aiming() ? 700 : 350); resumeAfterReading(); });
  lineEl.addEventListener('mouseover', e => { const h = wordAt(e.target); if (!h) return;  clearTimeout(overT); Card.cancelHide(); if (!pinned && !(hover && hover.s === h.s && Card.open)) overT = Card.intent(h.s, () => openCard(h), 100, e); });
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick']) lineEl.addEventListener(t, e => {
    e.stopPropagation(); if (t !== 'mouseenter') e.preventDefault();
    if (t === 'click') { const h = wordAt(e.target); if (h) { pinned = false; openCard(h, true); } }
  });
  document.addEventListener('mousemove', e => {
    if (!Y.pausedByUs || Y.busy || pinned) return;
    const p = e.composedPath(); if (p.includes(lineEl) || (Card && (Card.hovered || Card.contains(p[0])))) return;
    resumeAfterReading();
  }, { capture: true, passive: true });
  document.addEventListener('mousedown', e => { const p = e.composedPath(); if (p.includes(host)) return; if (Card && Card.open) { Card.hide(); pinned = false; resumeAfterReading(); } }, true);
  Card = KMCard.create({
    layer, send,
    onLeave: () => resumeAfterReading(),
    onMarked: async () => { const i = Y.cur; if (i >= 0) { await statusesFor(i); render(); } },
    avoid: () => { // the Japanese and the English line
      const rs = [lineEl, enEl].filter(e => !e.hidden).map(e => e.getBoundingClientRect()).filter(r => r.width); if (!rs.length) return null;
      const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top)), rr = Math.max(...rs.map(r => r.right)), b = Math.max(...rs.map(r => r.bottom));
      return { left: l, top: t, width: rr - l, height: b - t };
    },
    anki: (w, cur) => addCard(hover && hover.w === w ? hover : { w, k: (Y.words.get(Y.cur) || []).indexOf(w), i: Y.cur }, cur),
  });

  // ---------- the line's sound: kept from the video as it plays (about 2 minutes) ----------
  const Rec = { ac: null, node: null, src: null, stream: null, blocks: [], sr: 24000 };
  function recStart() {
    const v = Y.video; if (!v || S.ytAudio === 'off') return;
    try {
      if (!Rec.ac) Rec.ac = new AudioContext({ sampleRate: Rec.sr });
      if (Rec.ac.state === 'suspended') Rec.ac.resume().catch(() => {});
      if (Rec.stream && Rec.stream.__v === v && Rec.src) return;
      const stream = v.captureStream ? v.captureStream() : null; if (!stream) return;
      stream.__v = v; Rec.stream = stream;
      const hook = () => {
        if (!stream.getAudioTracks().length || Rec.src) return;
        Rec.src = Rec.ac.createMediaStreamSource(stream);
        Rec.node = Rec.ac.createScriptProcessor(4096, 2, 1);
        Rec.node.onaudioprocess = ev => {
          const vv = Y.video; if (!vv || vv.paused || vv.seeking) return;
          const a = ev.inputBuffer.getChannelData(0), b = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : a;
          const pcm = new Float32Array(a.length); for (let i = 0; i < a.length; i++) pcm[i] = (a[i] + b[i]) / 2;
          const dur = a.length / Rec.ac.sampleRate, rate = vv.playbackRate || 1;
          Rec.blocks.push({ t1: vv.currentTime, t0: vv.currentTime - dur * rate, pcm, rate });
          while (Rec.blocks.length > 120 * Rec.ac.sampleRate / 4096) Rec.blocks.shift();
        };
        const mute = Rec.ac.createGain(); mute.gain.value = 0; // the processor must be connected to run; nothing extra is heard
        Rec.src.connect(Rec.node); Rec.node.connect(mute); mute.connect(Rec.ac.destination);
      };
      hook(); stream.addEventListener('addtrack', hook);
    } catch (e) { console.warn('Kotoba Manga: no line audio', e); }
  }
  function recStop() { try { Rec.src && Rec.src.disconnect(); Rec.node && Rec.node.disconnect(); } catch {} Rec.src = Rec.node = Rec.stream = null; Rec.blocks = []; }
  // the newest run of blocks that covers t0..t1 (a seek starts a new run)
  function clip(t0, t1) {
    const got = [];
    for (let k = Rec.blocks.length - 1; k >= 0; k--) {
      const b = Rec.blocks[k], next = Rec.blocks[k + 1];
      if (next && Math.abs(next.t0 - b.t1) > 0.4) { if (got.length) break; }
      if (b.t1 > t0 && b.t0 < t1) got.unshift(b);
    }
    if (!got.length) return null;
    const have = Math.min(t1, got[got.length - 1].t1) - Math.max(t0, got[0].t0);
    if (have < (t1 - t0) * 0.85 || got[0].t0 > t0 + 0.3 || got[got.length - 1].t1 < t1 - 0.3) return null;
    const sr = Rec.ac.sampleRate, out = [];
    for (const b of got) {
      const per = (b.t1 - b.t0) / b.pcm.length; // video seconds per sample
      const a = Math.max(0, Math.floor((t0 - b.t0) / per)), z = Math.min(b.pcm.length, Math.ceil((t1 - b.t0) / per));
      if (z > a) out.push(b.pcm.subarray(a, z));
    }
    const n = out.reduce((s, x) => s + x.length, 0), pcm = new Float32Array(n); let p = 0; for (const x of out) { pcm.set(x, p); p += x.length; }
    return [pcm, sr];
  }
  // a line you haven't heard yet: play it once while recording, then go back to where you were
  async function replayClip(t0, t1) {
    const v = Y.video; if (!v) return null;
    const back = v.currentTime, wasPaused = v.paused; Y.busy = true;
    try {
      recStart();
      v.currentTime = Math.max(0, t0 - 0.25); await new Promise(r => { v.addEventListener('seeked', r, { once: true }); setTimeout(r, 3000); });
      await v.play().catch(() => {});
      const until = Date.now() + Math.min(40, (t1 - t0) / (v.playbackRate || 1) + 5) * 1000;
      while (v.currentTime < t1 + 0.1 && Date.now() < until && !v.paused) await sleep(50);
      v.pause();
      return clip(t0, t1);
    } finally {
      v.currentTime = back; if (!wasPaused) v.play().catch(() => {}); Y.busy = false;
    }
  }
  function wavURL([pcm, sr]) {
    const buf = new ArrayBuffer(44 + pcm.length * 2), d = new DataView(buf), w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
    return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([buf], { type: 'audio/wav' })); });
  }
  function picture() {
    const v = Y.video; if (!v || !v.videoWidth || S.ytPic === 'none') return '';
    try {
      const k = Math.min(1, 960 / v.videoWidth), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.82);
    } catch { return ''; } // a protected video gives no picture
  }

  // ---------- cards (through Kotoba Mine) ----------
  const forced = new Set();
  const plainWords = ws => (ws || []).map(x => ({ surface: x.surface, reading: x.reading, base: x.base, baseReading: x.baseReading, pos: x.pos, content: x.content, furi: x.furi, fix: false }));
  async function addCard(h, cur) {
    const i = h.i; if (i < 0 || !Y.cues[i]) return { error: 'No line.' };
    const ws = await wordsFor(i); if (!ws) return { error: 'No words.' };
    const w = h.w; cur = cur || { word: w.base || w.surface, reading: w.baseReading || '' };
    const target = ws.map((x, k) => x.content && (x.base || x.surface) === (w.base || w.surface) ? k : -1).filter(k => k >= 0);
    const ctx = async (from, to) => { const out = []; for (let k = from; k < to; k++) if (Y.cues[k]) { const x = await wordsFor(k); if (x && x.length) out.push(plainWords(x)); } return out; };
    const nb = Math.max(0, +S.vnCtxBefore || 0), na = Math.max(0, +S.vnCtxAfter || 0);
    const before = await ctx(Math.max(0, i - nb), i), after = await ctx(i + 1, i + 1 + na);
    const pic = picture();
    const c = Y.cues[i], t0 = Math.max(0, c.start - 0.15), t1 = c.end + 0.3;
    let snd = S.ytAudio === 'off' ? null : clip(t0, t1);
    if (!snd && S.ytAudio !== 'off') { say('Recording the line…', 2500); snd = await replayClip(t0, t1); }
    const key = (cur.word || '') + '|' + c.text, force = forced.has(key);
    const r = await send({ type: 'mm-anki', card: {
      kind: 'word', word: cur.word, reading: cur.reading, surface: w.surface, pos: w.pos, meaning: '',
      words: plainWords(ws), target, before, after, plain: c.text, translation: (Y.bd.get(i) || {}).translation || '', breakdown: Y.bd.get(i) || null,
      audio: snd ? await wavURL(snd) : '', picture: pic, source: 'YouTube · ' + (Y.title || 'video'), force } });
    if (r.dup) { forced.add(key); return { error: `Already in Anki (${r.dup}) · click to add anyway` }; }
    forced.delete(key);
    if (!r.error) { await statusesFor(i); if (Y.cur === i) render(); }
    return r;
  }

  // ---------- B: breakdown of the line (Kotoba Mine's AI breakdown), the chunk with your word marked ----------
  let bdFor = -1, bdWord = null, bdPaused = false;
  async function askStatuses(ws) {
    const ask = [], at = [], out = ws.map(() => null);
    ws.forEach((w, k) => { if (w.content) { ask.push([w.base, w.baseReading || '']); at.push(k); } });
    if (ask.length) { const r = await send({ type: 'mm-status', words: ask }); if (r.statuses) r.statuses.forEach((st, n) => { out[at[n]] = st || 'NEW'; }); }
    return out;
  }
  async function askPitch(ws) {
    const ask = [], at = [], out = ws.map(() => null);
    if (S.ytPitch === 'off') return out;
    ws.forEach((w, k) => { if (w.content) { ask.push([w.base || w.surface, w.baseReading || w.reading || '', /動詞|形容詞/.test(w.pos || '')]); at.push(k); } });
    if (ask.length) { const r = await send({ type: 'mm-pitch', words: ask }); if (r.patterns) r.patterns.forEach((p, n) => { out[at[n]] = p ? p[0] : null; }); }
    return out;
  }
  function closeBd() {
    if (bdEl.hidden) return;
    bdEl.hidden = true; bdEl.textContent = ''; bdFor = -1; bdWord = null;
    if (bdPaused) { bdPaused = false; const v = Y.video; if (v && v.paused && !Y.busy) v.play().catch(() => {}); }
  }
  async function showBd(i, word) {
    if (i < 0 || !Y.cues[i]) return;
    const v = Y.video; if (v && !v.paused) { v.pause(); bdPaused = true; } else if (Y.pausedByUs) { Y.pausedByUs = false; bdPaused = true; } // the video waits while it's open
    bdFor = i; bdWord = word || null; bdEl.hidden = false; bdEl.textContent = '';
    const x = el('button', 'x', '✕'); x.title = 'Close (B / Esc)'; x.onclick = e => { e.stopPropagation(); closeBd(); };
    bdEl.appendChild(x);
    if (!Y.bd.has(i)) {
      bdEl.appendChild(el('div', 'hint', 'Asking Kotoba Mine…')); place();
      const txt = k => (Y.cues[k] ? Y.cues[k].text : null);
      const r = await send({ type: 'mm-breakdown', sentence: Y.cues[i].text, before: [txt(i - 1)].filter(Boolean), after: [txt(i + 1)].filter(Boolean) });
      if (bdFor !== i) return;
      if (r.error || !(r.translation || (r.chunks && r.chunks.length))) { bdEl.textContent = ''; bdEl.append(x, el('div', 'err', r.error || 'No breakdown.')); place(); return; }
      Y.bd.set(i, r);
    }
    drawBd(i, x);
  }
  async function drawBd(i, x) {
    const d = Y.bd.get(i); bdEl.textContent = ''; bdEl.appendChild(x);
    const row = (lab, val) => { if (!val) return; const e = el('div', 'row'); e.appendChild(el('span', 'lab', lab)); e.appendChild(document.createTextNode(val)); bdEl.appendChild(e); };
    row('T', d.translation); row('L', d.literal);
    const cells = [];
    if (d.chunks && d.chunks.length) {
      const t = el('table'), want = bdWord ? [bdWord.surface, bdWord.base].filter(Boolean) : [];
      let hit = false;
      for (const c of d.chunks) {
        const tr = el('tr'), cc = el('td', 'c', c.chunk); cells.push([cc, c.chunk]);
        if (!hit && want.some(w => c.chunk && c.chunk.includes(w))) { tr.classList.add('hit'); hit = true; }
        tr.append(cc, el('td', null, c.meaning || ''), el('td', 'n', c.explanation || '')); t.appendChild(tr);
      }
      bdEl.appendChild(t);
    }
    row('N', d.nuance);
    if (d.source === 'google') bdEl.appendChild(el('div', 'hint', 'Word by word from Google (no AI). Set up another breakdown in Kotoba Manga settings.'));
    place();
    if (!cells.length) return;
    // the chunks get furigana, pitch colours, underlines and the hover dictionary, like the line
    const wr = await send({ type: 'mm-words', texts: cells.map(c => c[1]) });
    if (wr.error || !wr.words || bdFor !== i) return;
    for (let n = 0; n < cells.length; n++) {
      const ws = wr.words[n] || [], [sts, pas] = await Promise.all([askStatuses(ws), askPitch(ws)]);
      if (bdFor !== i) return;
      const cell = cells[n][0]; cell.textContent = ''; cell.appendChild(wordsNode(ws, sts, pas));
      cell.__words = ws; cell.__sts = sts;
    }
    place();
  }
  bdEl.addEventListener('mouseover', e => {
    const s = e.target.closest && e.target.closest('.w'); const cell = s && s.closest('td.c'); if (!cell || !cell.__words) return;
    const w = cell.__words[+s.dataset.k]; if (!w || !w.content) return;
    clearTimeout(overT); Card.cancelHide();
    if (!pinned) overT = Card.intent(s, () => { hover = null; bdEl.querySelectorAll('.hot').forEach(q => q.classList.remove('hot')); s.classList.add('hot'); Card.show(s, w, cell.__sts[+s.dataset.k], false); }, 100, e);
  });
  bdEl.addEventListener('mouseleave', () => { clearTimeout(overT); if (!pinned && Card && Card.open && !Card.hovered) Card.hideLater(Card.aiming() ? 700 : 350); });
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel']) bdEl.addEventListener(t, e => e.stopPropagation(), { passive: true }); // not YouTube's play / pause

  // ---------- every line at once: words, statuses, and which unknown words are really names / sounds / fillers ----------
  // a word counts as ignored: IGNORED in Migaku / Kotoba Mine, an interjection or filler (part of speech), or the AI said name / sound / cry
  function effSt(w, st) {
    if (!w || !w.content) return null;
    if (st === 'IGNORED') return 'IGNORED';
    if (/感動詞|フィラー/.test(w.pos || '') || Y.noise.skip[w.base || w.surface] || Y.noise.skip[w.surface]) return 'IGNORED';
    return st || null;
  }
  const effList = i => { const ws = Y.words.get(i) || [], st = Y.stats.get(i) || []; return ws.map((w, k) => effSt(w, st[k])); };
  const noiseKey = () => 'yt:' + (Y.channel || Y.vid);
  async function prepAll(my) {
    if (Y.prepping) { Y.prepAgain = true; return; }
    Y.prepping = true;
    try {
      do {
        Y.prepAgain = false;
        // 1. words of every line, 60 lines at a time
        for (let from = 0; from < Y.cues.length; from += 60) {
          if (my !== loading) return;
          const idx = []; for (let k = from; k < Math.min(Y.cues.length, from + 60); k++) if (!Y.words.get(k)) idx.push(k);
          if (!idx.length) continue;
          const r = await send({ type: 'mm-words', texts: idx.map(k => Y.cues[k].text) });
          if (r.words) idx.forEach((k, n) => Y.words.set(k, r.words[n]));
          else return;
        }
        // 2. statuses, one ask for every word of the video
        const need = [], keys = new Map();
        Y.cues.forEach((c, i) => { if (Y.stats.has(i)) return; need.push(i); (Y.words.get(i) || []).forEach(w => { if (w.content) { const key = w.base + '|' + (w.baseReading || ''); if (!keys.has(key)) keys.set(key, [w.base, w.baseReading || '']); } }); });
        if (need.length) {
          const list = [...keys.values()], r = list.length ? await send({ type: 'mm-status', words: list }) : { statuses: [] };
          if (my !== loading || !r.statuses) return;
          const st = new Map(list.map((x, n) => [x[0] + '|' + x[1], r.statuses[n] || 'NEW']));
          (r.anki || []).forEach((a, n) => { if (a) Y.inAnki.add(list[n][0]); }); // words with an Anki card (Kotoba Mine 0.40.2+)
          for (const i of need) Y.stats.set(i, (Y.words.get(i) || []).map(w => w.content ? st.get(w.base + '|' + (w.baseReading || '')) || 'NEW' : null));
        }
        if (S.ytPitch !== 'off') { const miss = Y.cues.findIndex((c, i) => Y.words.get(i) && !Y.pitch.has(i)); if (miss >= 0) await pitchFor(miss); }
        showStats(); txRefresh(); if (Y.cur >= 0) render();
        // 3. names / sound effects / fillers (AI through Kotoba Mine, once per word per channel)
        if (S.ytNoiseAI !== false) await noiseAsk(my);
      } while (Y.prepAgain && my === loading);
    } finally { Y.prepping = false; }
  }
  async function noiseAsk(my) {
    const key = noiseKey(), all = (await chrome.storage.local.get('ytNoise')).ytNoise || {};
    const saved = all[key] || { skip: {}, asked: [] };
    Y.noise = { skip: { ...saved.skip }, asked: saved.asked.slice() };
    const asked = new Set(Y.noise.asked), ask = new Map();
    Y.cues.forEach((c, i) => { const ws = Y.words.get(i) || [], st = Y.stats.get(i) || []; ws.forEach((w, k) => { const b = w.base || w.surface; if (w.content && st[k] === 'NEW' && !asked.has(b) && !ask.has(b) && !/感動詞|フィラー/.test(w.pos || '')) ask.set(b, c.text); }); });
    if (Object.keys(Y.noise.skip).length) { showStats(); txRefresh(); if (Y.cur >= 0) render(); }
    if (!ask.size || Y.noiseFail && Date.now() - Y.noiseFail < 300000) return;
    Y.noiseBusy = true; showStats();
    try {
      const list = [...ask].slice(0, 400);
      const r = await send({ type: 'mm-noise', words: list, title: Y.title, channel: Y.channel });
      if (r.error || !r.skip) { Y.noiseFail = Date.now(); Y.noiseErr = r.error || 'no answer'; return; }
      if (my !== loading) return;
      Object.assign(Y.noise.skip, r.skip); Y.noise.asked.push(...list.map(x => x[0]));
      const all2 = (await chrome.storage.local.get('ytNoise')).ytNoise || {};
      all2[key] = { skip: Y.noise.skip, asked: Y.noise.asked.slice(-5000) };
      const ks = Object.keys(all2); if (ks.length > 300) delete all2[ks[0]];
      await chrome.storage.local.set({ ytNoise: all2 });
      Y.noiseErr = '';
    } finally { Y.noiseBusy = false; showStats(); txRefresh(); if (Y.cur >= 0) render(); }
  }
  // the numbers: words known (each time a word is said), lines you know every word of, i+1 lines, new words
  function comprehension() {
    let tot = 0, known = 0, learning = 0, lines = 0, full = 0, i1 = 0, done = 0;
    const fresh = new Set(), ign = new Set();
    Y.cues.forEach((c, i) => {
      if (!Y.stats.has(i)) return; done++;
      const ws = Y.words.get(i) || [], st = effList(i); let n = 0, unk = 0;
      ws.forEach((w, k) => {
        const e = st[k]; if (!w.content || e == null) return;
        if (e === 'IGNORED') { ign.add(w.base || w.surface); return; }
        n++; tot++;
        if (e === 'KNOWN') known++; else { unk++; if (e === 'LEARNING') learning++; else fresh.add(w.base || w.surface); }
      });
      if (n) { lines++; if (!unk) full++; else if (unk === 1) i1++; }
    });
    return { tot, known, learning, lines, full, i1, fresh: fresh.size, ign, ready: done === Y.cues.length };
  }
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  function showStats() {
    if (!(S.ytStats && Y.on && Y.cues.length)) { statsEl.hidden = true; return; }
    const c = comprehension(); statsEl.textContent = '';
    const nums = el('div', 'nums');
    const item = (lab, val, title) => { const d = el('span'); d.append(el('span', 'lab', lab + ' '), el('b', null, val)); if (title) d.title = title; nums.appendChild(d); };
    if (!c.ready && !c.tot) item('Counting', '…');
    else {
      item('Words known', pct(c.known, c.tot) + '%', `${c.known} of ${c.tot} words said (names, sounds and fillers not counted)`);
      item('Learning', pct(c.learning, c.tot) + '%');
      item('Lines known', pct(c.full, c.lines) + '%', `${c.full} of ${c.lines} lines have no word you don't know`);
      item('i+1 lines', String(c.i1), 'Lines with exactly one word you don\'t know');
      item('New words', String(c.fresh));
      item('Ignored', Y.noiseBusy ? '…' : String(c.ign.size), Y.noiseBusy ? 'Asking AI which words are names, sounds or fillers…' : (c.ign.size ? 'Not counted: ' + [...c.ign].slice(0, 40).join('、') : 'Nothing ignored') + (Y.noiseErr ? '\nAI: ' + Y.noiseErr : ''));
    }
    const bar = el('div', 'bar'); const seg = (cls, n) => { const i = el('i', cls); i.style.width = pct(n, c.tot) + '%'; bar.appendChild(i); };
    seg('k', c.known); seg('l', c.learning); seg('n', c.tot - c.known - c.learning);
    statsEl.append(nums, bar); statsEl.hidden = false; placePanels();
  }

  // ---------- G: the transcript beside the video (or over its right side when there's no room) ----------
  let txBuilt = false, txRowsEl = null, txNoteEl = null, txIn = 0;
  const clock = t => { t = Math.max(0, Math.floor(t)); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s2 = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s2).padStart(2, '0'); };
  function lineMark(i) {
    const ws = Y.words.get(i); if (!ws || !Y.stats.has(i)) return '';
    const st = effList(i); let n = 0, unk = 0; ws.forEach((w, k) => { if (w.content && st[k] && st[k] !== 'IGNORED') { n++; if (st[k] !== 'KNOWN') unk++; } });
    return !n ? '' : !unk ? 'ok' : unk === 1 ? 'i1' : '';
  }
  // the filter (All / Known lines / i+1 lines) and the search: Japanese, its reading in kana, or the English
  const lineFilter = () => ['known', 'i1', 'learning', 'anki'].includes(S.ytLineFilter) ? S.ytLineFilter : 'all';
  // lines to review what you study: a word you're learning / a word that has an Anki card
  function lineHas(i, kind) {
    const ws = Y.words.get(i); if (!ws || !Y.stats.has(i)) return false;
    const st = effList(i);
    return ws.some((w, k) => w.content && st[k] && st[k] !== 'IGNORED' && (kind === 'learning' ? st[k] === 'LEARNING' : Y.inAnki.has(w.base || w.surface)));
  }
  function lineMatches(i, q) {
    if (!q) return true;
    const c = Y.cues[i]; if (!c) return false;
    if (c.text.includes(q)) return true;
    const ws = Y.words.get(i), h = JA.kataToHira(q);
    if (ws && ws.map(w => JA.kataToHira(w.reading || w.surface)).join('').includes(h)) return true;
    const en = enFor(i); return !!en && en.toLowerCase().includes(q.toLowerCase());
  }
  function lineKept(i) {
    const f = lineFilter(), ok = f === 'all' || (f === 'learning' || f === 'anki' ? lineHas(i, f) : lineMark(i) === (f === 'known' ? 'ok' : 'i1'));
    return ok && lineMatches(i, (Y.txQuery || '').trim());
  }
  function txRow(i) {
    const r = el('div', 'r'); r.dataset.i = i;
    const j = el('div', 'j'); j.lang = 'ja'; const ws = Y.words.get(i);
    if (ws) j.appendChild(wordsNode(ws, effList(i), Y.pitch.get(i) || [])); else j.textContent = Y.cues[i].text;
    const mk = lineMark(i), m = el('span', 'm' + (mk ? ' ' + mk : ''), mk === 'ok' ? '✓' : mk === 'i1' ? '+1' : '');
    if (mk) m.title = mk === 'ok' ? 'You know every word' : 'One word you don\'t know';
    const body = el('div', 'b'); body.appendChild(j);
    const chk = el('button', 'chk', 'Check'); chk.type = 'button'; chk.title = 'Show the English for this line'; body.appendChild(chk);
    r.append(el('span', 't', clock(Y.cues[i].start)), body, m);
    if (i === Y.cur) r.classList.add('cur');
    if (!lineKept(i)) r.classList.add('out');
    return r;
  }
  // Test myself (Known lines): furigana hidden until you hover; Check shows the English
  function lineCheck(i, row) {
    let box = row.querySelector('.cen'); if (box) { box.remove(); return; }
    const en = enFor(i) || (Y.bd.get(i) || {}).translation || '';
    box = el('div', 'cen');
    if (en) box.textContent = en; else { box.append('No English for this line. '); const b = el('button', 'lk', 'Break it down (B)'); b.type = 'button'; b.dataset.bd = i; box.appendChild(b); }
    row.querySelector('.b').appendChild(box);
  }
  function txOpt(label, node, title) { const l = el('label', 'op'); if (title) l.title = title; l.append(node, ' ' + label); return l; }
  function buildTx() {
    txEl.textContent = '';
    const x = el('button', 'x', '✕'); x.title = 'Close (G)'; x.onclick = () => setS({ ytTranscript: false });
    const sync = el('button', 'sync'); sync.type = 'button'; sync.onclick = () => setSync(!Y.sync);
    const hd = el('div', 'hd'); hd.append(el('div', 'tt', 'Transcript'), el('div', 'sub', `${Y.track ? Y.track.how : ''} · ${Y.cues.length} lines${Y.enTrack ? ' · ' + Y.enTrack.how : ''}`), sync);
    // the filter row: like Kotoba Mine's transcript
    const tb = el('div', 'tb');
    const sel = el('select', 'flt'); sel.title = 'Show all lines, lines where you know every word (to test your reading), i+1 lines, or lines with a word you are learning / a word that has an Anki card (to review them)';
    for (const [v, t] of [['all', 'All lines'], ['known', 'Known lines'], ['i1', 'i+1 lines'], ['learning', 'Learning words'], ['anki', 'Words in Anki']]) { const o = el('option', null, t); o.value = v; sel.appendChild(o); }
    sel.value = lineFilter(); sel.onchange = () => { S.ytLineFilter = sel.value; setS({ ytLineFilter: sel.value }); applyFilter(); };
    const q = el('input', 'q'); q.type = 'search'; q.placeholder = 'Search lines'; q.autocomplete = 'off'; q.value = Y.txQuery || '';
    q.title = 'Search the transcript: Japanese, kana reading or English. Enter plays the first match, Esc clears.';
    q.addEventListener('input', () => { clearTimeout(q.__t); q.__t = setTimeout(() => { Y.txQuery = q.value; applyFilter(); }, 120); });
    q.addEventListener('keydown', e => {
      if (e.key === 'Escape') { q.value = ''; Y.txQuery = ''; applyFilter(); q.blur(); }
      if (e.key === 'Enter') { const r = txRowsEl.querySelector('.r:not(.out)'); if (r) { r.scrollIntoView({ block: 'center' }); playLine(+r.dataset.i); } }
    });
    const skip = el('input'); skip.type = 'checkbox'; skip.className = 'sk'; skip.checked = S.ytNoiseAI !== false; skip.onchange = () => setS({ ytNoiseAI: skip.checked });
    const test = el('input'); test.type = 'checkbox'; test.className = 'tst'; test.checked = !!S.ytLineTest; test.onchange = () => { S.ytLineTest = test.checked; setS({ ytLineTest: test.checked }); applyFilter(); };
    const testL = txOpt('Test myself', test, 'Test yourself: furigana hidden until you hover, and Check shows the English'); testL.classList.add('testw');
    const run = el('button', 'runbtn', '▶ Play in a row'); run.type = 'button'; run.title = 'Play the lines in this list one after another'; run.onclick = () => Y.run ? endRun() : startRun();
    const opts = el('details', 'ro'), sm = el('summary', null, '⋯'); sm.title = 'Play-in-a-row options'; opts.appendChild(sm);
    const om = el('div', 'rm'), num = (k, lo, hi, st) => { const n = el('input'); n.type = 'number'; n.min = lo; n.max = hi; n.step = st; n.value = S[k]; n.onchange = () => { const v = Math.min(hi, Math.max(lo, +n.value || 0)); n.value = v; S[k] = v; setS({ [k]: v }); }; return n; };
    const lp = el('input'); lp.type = 'checkbox'; lp.checked = !!S.ytRunLoop; lp.onchange = () => { S.ytRunLoop = lp.checked; setS({ ytRunLoop: lp.checked }); };
    const lab = (t, n, t2) => { const l = el('label'); l.append(t + ' ', n); if (t2) l.append(' ' + t2); return l; };
    om.append(lab('Pause between lines (s)', num('ytRunGap', 0, 10, 0.5)), lab('Play each line', num('ytRunRepeat', 1, 5, 1), 'time(s)'), txOpt('Start over at the end', lp));
    opts.appendChild(om);
    const runW = el('span', 'runw'); runW.append(run, opts);
    tb.append(sel, q, txOpt('Skip names & sounds', skip, 'Names, sound effects and cries (found by AI) are not underlined and don\'t count'), testL, runW);
    txNoteEl = el('div', 'fnote'); // (not 'fn': that's a function word)
    txRowsEl = el('div', 'rows');
    const off = () => { if (Y.sync) setSync(false); }; // you scrolled yourself: stop following
    txRowsEl.addEventListener('wheel', off, { passive: true }); txRowsEl.addEventListener('touchmove', off, { passive: true });
    txRowsEl.addEventListener('mousedown', e => { if (e.target === txRowsEl) off(); });
    const f = document.createDocumentFragment(); Y.cues.forEach((c, i) => f.appendChild(txRow(i))); txRowsEl.appendChild(f);
    txEl.append(x, hd, tb, txNoteEl, txRowsEl); txBuilt = true;
    setSync(Y.sync); applyFilter(); runShow();
    txRowsEl.addEventListener('mouseover', e => {
      const w0 = e.target.closest && e.target.closest('.w'), row = w0 && w0.closest('.r'); if (!row) return;
      const i = +row.dataset.i, k = +w0.dataset.k, w = (Y.words.get(i) || [])[k]; if (!w || !w.content) return;
      clearTimeout(overT); Card.cancelHide();
      if (!pinned && !(hover && hover.s === w0 && Card.open)) overT = Card.intent(w0, () => openCard({ s: w0, w, k, i, tx: true }), 100, e);
    });
    txRowsEl.addEventListener('mouseleave', () => { clearTimeout(overT); if (!pinned && Card && Card.open && !Card.hovered) Card.hideLater(Card.aiming() ? 700 : 350); });
    txRowsEl.addEventListener('click', e => {
      const row = e.target.closest('.r'); if (!row || !Y.video) return;
      const i = +row.dataset.i;
      if (e.target.closest('.chk')) { lineCheck(i, row); return; }
      if (e.target.closest('[data-bd]')) { showBd(i, null); return; }
      if (e.target.closest('.cen')) return;
      setSync(false); // you picked a line: the list stays where it is (Sync follows again)
      if (Y.run) endRun();
      if (S.ytTxClick === 'continue') playLine(i, false); else playLine(i);
    });
  }
  function applyFilter() {
    if (!txBuilt) return;
    const f = lineFilter(), q = (Y.txQuery || '').trim(), m = comprehension();
    txEl.classList.toggle('filtered', f !== 'all' || !!q);
    txEl.classList.toggle('testing', f === 'known' && !!S.ytLineTest);
    txEl.querySelector('.testw').hidden = f !== 'known';
    txEl.querySelector('.runw').hidden = f === 'all' && !q;
    const sel = txEl.querySelector('.flt'); if (sel.value !== f) sel.value = f;
    if (Y.run && (Y.run.filter !== S.ytLineFilter || Y.run.q !== Y.txQuery)) endRun();
    let hits = 0; txRowsEl.querySelectorAll('.r').forEach(r => { const k = lineKept(+r.dataset.i); r.classList.toggle('out', !k); if (k) hits++; });
    txNoteEl.hidden = f === 'all' && !q;
    const pl = n => `${n} line${n === 1 ? '' : 's'}`;
    txNoteEl.textContent = q ? `${pl(hits)} with “${q}”${({ known: ' (known lines)', i1: ' (i+1 lines)', learning: ' (learning words)', anki: ' (words in Anki)' })[f] || ''}.`
      : !m.ready ? 'Counting which words you know…'
      : f === 'known' ? `${m.full} line${m.full === 1 ? '' : 's'} where you know every word.${S.ytLineTest ? ' Read each one, then click Check to see the English.' : ''}`
      : f === 'i1' ? `${m.i1} line${m.i1 === 1 ? '' : 's'} with exactly one new word.`
      : f === 'learning' ? `${pl(hits)} with a word you're learning (blue underline).`
      : f === 'anki' ? (Y.inAnki.size ? `${pl(hits)} with a word that has an Anki card.` : 'No words here have an Anki card (Kotoba Mine 0.40.2 or newer knows them after its Anki sync).') : '';
    txFollow(true);
  }
  function txRefresh() {
    if (txBuilt && !txEl.hidden) {
      const keep = txRowsEl.scrollTop; txRowsEl.textContent = ''; const f = document.createDocumentFragment(); Y.cues.forEach((c, i) => f.appendChild(txRow(i))); txRowsEl.appendChild(f);
      txRowsEl.scrollTop = keep; applyFilter();
    } else txBuilt = false;
  }
  // Sync: keep the line being played near the top (the line before it above). Scrolling or clicking a line turns it off.
  function setSync(on) {
    Y.sync = !!on;
    const b = txEl.querySelector('.sync'); if (b) { b.classList.toggle('on', Y.sync); b.textContent = Y.sync ? '⟳ Synced' : '⟳ Sync'; b.title = Y.sync ? 'Following the video. Scrolling or clicking a line turns this off.' : 'Click to follow the video again'; }
    if (Y.sync) txFollow(true);
  }
  // where we are: the line playing, else (between lines) the last one that started; in a filtered list the nearest line shown before it
  const cueBefore = t => { const c = Y.cues; let lo = 0, hi = c.length - 1, at = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (c[m].start <= t) { at = m; lo = m + 1; } else hi = m - 1; } return at; };
  function txHere() {
    if (!Y.cues.length) return -1;
    let i = Y.cur >= 0 ? Y.cur : Math.max(0, cueBefore(Y.video ? Y.video.currentTime : 0));
    if (lineKept(i)) return i;
    for (let j = i - 1; j >= 0; j--) if (lineKept(j)) return j;
    for (let j = i + 1; j < Y.cues.length; j++) if (lineKept(j)) return j;
    return -1;
  }
  // now = jump at once (Sync pressed, list opened or filtered); else a smooth scroll when the line changes
  function txFollow(now) {
    if (txEl.hidden || !txRowsEl || !txBuilt) return;
    const i = txHere(), old = txRowsEl.querySelector('.r.cur');
    if (old && +old.dataset.i !== i) old.classList.remove('cur');
    const r = i >= 0 && txRowsEl.querySelector(`.r[data-i="${i}"]`); Y.txAt = i; if (!r) return;
    r.classList.add('cur'); r.classList.toggle('gap', Y.cur !== i);
    if (!Y.sync) return;
    let t = r.previousElementSibling; while (t && t.classList.contains('out') && txEl.classList.contains('filtered')) t = t.previousElementSibling; t = t || r;
    const want = Math.max(0, t.offsetTop - 4);
    if (Math.abs(txRowsEl.scrollTop - want) > 4) txRowsEl.scrollTo({ top: want, behavior: now ? 'auto' : 'smooth' });
  }
  function panels() {
    const show = Y.on && Y.cues.length > 0;
    if (show && S.ytTranscript) {
      if (!txBuilt || txEl.hidden) { txEl.hidden = false; Y.sync = txEl.__wasOpen ? Y.sync : true; txEl.__wasOpen = true; buildTx(); txFollow(true); }
      else { // a setting changed (here or in the popup): the controls follow
        const set = (sel, prop, v) => { const n = txEl.querySelector(sel); if (n && n[prop] !== v) n[prop] = v; };
        set('.sk', 'checked', S.ytNoiseAI !== false); set('.tst', 'checked', !!S.ytLineTest);
        applyFilter();
      }
    } else { txEl.hidden = true; txEl.__wasOpen = false; } // opened again later: it follows the video again
    if (show && S.ytStats) showStats(); else statsEl.hidden = true;
    placePanels();
  }
  function placePanels() {
    const v = Y.video; if (!v) return;
    const r = picRect(v), pl = document.getElementById('movie_player'), pr = pl && !document.fullscreenElement ? pl.getBoundingClientRect() : r;
    txIn = 0;
    if (!txEl.hidden) {
      const room = innerWidth - pr.right - 12;
      if (room >= 320 && !document.fullscreenElement) { const w = Math.min(440, room - 8); Object.assign(txEl.style, { left: (pr.right + 10) + 'px', width: w + 'px', top: Math.max(4, pr.top) + 'px', height: Math.max(260, Math.min(innerHeight - Math.max(4, pr.top) - 8, pr.height)) + 'px' }); }
      else { const w = Math.min(400, r.width * 0.45); txIn = r.right - w - 10; Object.assign(txEl.style, { left: txIn + 'px', width: w + 'px', top: (r.top + 10) + 'px', height: Math.max(180, r.height - 80) + 'px' }); }
    }
    // the bar: top middle of the picture (of the part left of the transcript), wrapping when narrow
    if (!statsEl.hidden) { const right = txIn ? txIn - 10 : r.right, w = right - r.left; statsEl.style.left = (r.left + w / 2) + 'px'; statsEl.style.maxWidth = Math.max(160, w - 16) + 'px'; statsEl.style.top = Math.max(4, r.top + 10) + 'px'; }
  }
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick']) for (const x of [txEl, statsEl, enEl]) x.addEventListener(t, e => e.stopPropagation());
  // typing in the search box (or a number) is not a YouTube shortcut
  for (const t of ['keydown', 'keyup', 'keypress']) txEl.addEventListener(t, e => { const g = e.composedPath()[0]; if (g && /^(INPUT|SELECT)$/.test(g.tagName) && !(t === 'keydown' && e.key === 'Escape' && g.type !== 'search')) e.stopPropagation(); });
  document.addEventListener('mousedown', e => { const d = txEl.querySelector('.ro[open]'); if (d && !e.composedPath().includes(d)) d.open = false; }, true);

  // ---------- playback, like Kotoba Mine: a line once, pause after each line, prime listening, play in a row ----------
  // play line i from its start; once: stop at its end (run: the run goes on after it)
  function playLine(i, once = true, run = false) {
    const v = Y.video, c = Y.cues[i]; if (!v || !c) return;
    Y.stopAt = once ? { i, t: c.end, run } : null;
    Y.primeOwnSeek = run; // a run's own lines are not "gone back to"
    v.currentTime = c.start + 0.01; v.play().catch(() => {});
  }
  function playTick() {
    const v = Y.video; if (!v || !Y.cues.length || !Y.on || Y.busy) return;
    const t = v.currentTime;
    if (Y.stopAt && !v.paused && t >= Y.stopAt.t) { const sa = Y.stopAt; Y.stopAt = null; v.pause(); if (sa.run) runLineDone(); return; }
    if (v.paused || v.seeking || Y.prime) return;
    const i = cueAt(t);
    // pause after each line (P): just before the next line starts
    if (S.ytAutoPause && !Y.run && !Y.stopAt) {
      if (i >= 0 && i !== Y.ap) Y.ap = i;
      const c = Y.cues[Y.ap];
      if (c && Y.apDone !== Y.ap && t >= c.end - 0.06 && t < c.end + 1) { Y.apDone = Y.ap; v.pause(); return; }
    }
    if (S.ytListen === 'prime' || S.ytListen === 'primePlus') primeTick(i, t);
  }
  setInterval(() => { if (!dead) playTick(); }, 40); // also between frames, so a slow frame can't run past a line's end

  // prime listening (Kotoba Mine 0.29.7): each line's English shows first, paused, for a short pause plus reading time;
  // then the line plays. Prime + i+1: on a line with one word you don't know it stops on the Japanese, that word's card open, until you press play.
  function primeTick(i, t) {
    if (i < 0 || i === Y.primeDone || Y.run) return;
    const c = Y.cues[i];
    if (t > c.start + Math.min(1.5, Math.max(0.35, (c.end - c.start) * 0.4))) { Y.primeDone = i; return; } // caught late: let it play
    Y.primeDone = i;
    const full = Y.primeBack != null && i <= Y.primeBack; // a line you went back to: the full prime
    if (Y.primeBack != null && i > Y.primeBack) Y.primeBack = null;
    Y.primeMax = Math.max(Y.primeMax, i);
    const plus = S.ytListen === 'primePlus' && lineMark(i) === 'i1';
    const en = plus ? '' : enFor(i);
    if (!plus && !en) return; // no English for this line: just play it
    const ms = plus ? 0 : primeWait(i, en, full);
    if (!plus && !ms) return; // nothing new to read: just play it
    const v = Y.video; v.pause();
    Y.prime = { i, plus }; Y.primeOwnSeek = true;
    v.currentTime = c.start + 0.02;
    const card = () => { if (plus && Y.prime && Y.prime.i === i) primeCard(i); };
    if (Y.cur !== i) setCur(i).then(card); else { render(); card(); }
    if (!plus) Y.primeTimer = setTimeout(() => { if (Y.prime && Y.prime.i === i) endPrime(true); }, ms);
  }
  function primeWords(i, full) {
    const skip = w => !w.content || /感動詞|フィラー/.test(w.pos || '');
    const isName = w => Y.noise.skip[w.base || w.surface] === 'name';
    const words = (Y.words.get(i) || []).filter(w => !skip(w));
    if (full) return { all: words.length, count: words };
    const N = 40, recent = new Set(), names = new Set(); let n = 0;
    for (let k = i - 1; k >= 0 && (n < N || k > i - 400); k--) for (const w of (Y.words.get(k) || []).slice().reverse()) {
      if (skip(w)) continue;
      if (n < N) { recent.add(w.base || w.surface); n++; }
      if (isName(w)) names.add(w.base || w.surface);
    }
    const seen = new Set(), count = [];
    for (const w of words) { const b = w.base || w.surface; if (seen.has(b) || recent.has(b) || (isName(w) && names.has(b))) continue; seen.add(b); count.push(w); }
    return { all: words.length, count };
  }
  // the pause: ytPrimeSec + the English words at 200 a minute, scaled to the part of the line that's new; 0 = nothing new
  function primeWait(i, en, full) {
    const { all, count } = primeWords(i, full);
    if (!count.length && !full) return 0;
    const read = String(en || '').split(/\s+/).filter(Boolean).length * (all ? count.length / all : 1) / 200 * 60000;
    return Math.round(Math.min(10000, Math.max(0, +S.ytPrimeSec || 0) * 1000 + read));
  }
  function primeCard(i) {
    const st = effList(i), k = st.findIndex(x => x && x !== 'KNOWN' && x !== 'IGNORED'), w = (Y.words.get(i) || [])[k];
    const s2 = k >= 0 && lineEl.querySelector(`.w[data-k="${k}"]`);
    if (s2 && w) { pinned = false; openCard({ s: s2, w, k, i }); }
  }
  function endPrime(play) {
    clearTimeout(Y.primeTimer);
    const was = Y.prime; Y.prime = null;
    if (was) render();
    if (play && Y.video) Y.video.play().catch(() => {});
  }

  // play in a row (transcript): the lines of the list one after another, each ytRunRepeat times, ytRunGap s between them
  function runList() { return Y.cues.map((c, i) => i).filter(lineKept); }
  function startRun() {
    const list = runList();
    if (!list.length) { say(Y.txQuery || S.ytLineFilter === 'all' ? 'No lines in this list' : 'No lines in this list yet'); return; }
    const t = Y.video ? Y.video.currentTime : 0;
    let k = list.findIndex(i => Y.cues[i].end > t + 0.1); if (k < 0) k = 0;
    Y.run = { list, k, rep: 0, filter: S.ytLineFilter, q: Y.txQuery, timer: 0, waiting: false };
    if (Y.prime) endPrime(false);
    runPlay();
  }
  function runPlay() { const r = Y.run; if (!r) return; r.waiting = false; playLine(r.list[r.k], true, true); runShow(); }
  function runLineDone() {
    const r = Y.run; if (!r) return;
    r.last = r.list[r.k];
    if (++r.rep >= Math.max(1, Math.min(5, +S.ytRunRepeat || 1))) {
      r.rep = 0;
      if (++r.k >= r.list.length) {
        if (!S.ytRunLoop) { say(`Played ${r.list.length} line${r.list.length > 1 ? 's' : ''}`, 2500); endRun(); return; }
        r.list = runList(); r.k = 0; if (!r.list.length) { endRun(); return; }
      }
    }
    r.waiting = true; runShow();
    r.timer = setTimeout(() => { if (Y.run === r && r.waiting) runPlay(); }, Math.max(0, Math.min(10, +S.ytRunGap || 0)) * 1000);
  }
  function endRun() { if (!Y.run) return; clearTimeout(Y.run.timer); if (Y.stopAt) Y.stopAt.run = false; Y.run = null; runShow(); }
  function runShow() {
    const b = txEl.querySelector('.runbtn'); if (b) { b.classList.toggle('on', !!Y.run); b.textContent = Y.run ? `■ Stop · ${Y.run.k + 1}/${Y.run.list.length}` : '▶ Play in a row'; }
    if (Y.video) placeModes(picRect(Y.video));
  }
  function hookVideo(v) {
    if (v.__kmgPlay) return; v.__kmgPlay = true;
    v.addEventListener('play', () => {
      if (Y.prime) endPrime(false); // you pressed play: go on
      if (Y.run && Y.run.waiting) { clearTimeout(Y.run.timer); runPlay(); } // during the pause between lines: the next one now
    });
    v.addEventListener('seeking', () => {
      if (Y.busy) return;
      const t = v.currentTime, near = i => { const c = Y.cues[i]; return c && t >= c.start - 0.4 && t <= c.end + 0.4; };
      if (Y.primeOwnSeek) Y.primeOwnSeek = false;
      else { Y.primeDone = -1; if (Y.primeMax >= 0) Y.primeBack = Math.max(Y.primeBack ?? -1, Y.primeMax); } // you jumped: prime that line again, fully
      if (Y.prime && !near(Y.prime.i)) endPrime(false);
      if (Y.stopAt && !near(Y.stopAt.i)) Y.stopAt = null;
      if (Y.run && !near(Y.run.list[Y.run.k]) && !near(Y.run.last)) endRun(); // you went somewhere else yourself: stop
      Y.ap = cueAt(t); Y.apDone = -1;
    });
  }
  function setListen(m, announce) {
    m = ['normal', 'prime', 'primePlus'].includes(m) ? m : 'normal';
    if (Y.prime) endPrime(false); Y.primeDone = -1;
    setS({ ytListen: m }); S.ytListen = m;
    if (announce) say(m === 'normal' ? 'Listening mode: normal' : m === 'prime' ? 'Prime listening: each line\'s English shows first, then the line plays' + (Y.en.length ? '' : ' (no English on this video)') : 'Prime + i+1: English first; on i+1 lines it stops on the Japanese until you press play', 3500);
    if (Y.video) placeModes(picRect(Y.video));
  }

  // ---------- immersion tracker (Kotoba Mine 0.40+): time watched with these subtitles, words of the lines that played ----------
  // A visible tab counts as watching, a tab in the background as listening. Sent every ~30 s through Kotoba Manga → Kotoba Mine.
  const trk = { act: 0, pas: 0, words: 0, last: 0, playing: false }, trkLines = new Set();
  function trkTick() {
    const now = Date.now(), v = Y.video, on = !!(v && !v.paused && !v.ended && Y.on && Y.cues.length && !Y.busy && !dead);
    if (on && trk.playing && trk.last) { const dt = Math.min(70, (now - trk.last) / 1000); if (document.hidden) trk.pas += dt; else trk.act += dt; }
    trk.playing = on; trk.last = now;
    if (trk.act + trk.pas >= 30 || trk.words >= 300) trkFlush();
  }
  function trkFlush() {
    const add = {}, a = Math.floor(trk.act), p = Math.floor(trk.pas);
    if (a) add['yt.activeSec'] = a; if (p) add['yt.passiveSec'] = p; if (trk.words) add['yt.words'] = trk.words;
    if (!Object.keys(add).length || !alive()) return;
    trk.act -= a; trk.pas -= p; trk.words = 0;
    send({ type: 'mm-track', add });
  }
  setInterval(trkTick, 1000);
  document.addEventListener('visibilitychange', () => { trkTick(); trkFlush(); });
  addEventListener('pagehide', () => { trkTick(); trkFlush(); });

  // ---------- keys: Q card · A / D previous / next line · S replay ----------
  globalThis.__kmgYtOwns = e => !dead && Y.on && Y.cues.length > 0 && !e.metaKey && !e.ctrlKey && !e.altKey && ((!e.shiftKey && /^[qadsbgenp]$/i.test(e.key)) || (e.shiftKey && /^[xj]$/i.test(e.key)));
  addEventListener('keydown', e => {
    if (!Y.on || !Y.cues.length || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.composedPath()[0] || e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = e.key.toLowerCase(), v = Y.video; let fn = null;
    if (k === 'q' && !e.shiftKey && hover && (hover.i === Y.cur || (hover.tx && hover.s.isConnected))) fn = async () => { say('Making a card for ' + (hover.w.base || hover.w.surface) + '…', 2000); const r = await addCard(hover); say(r.error ? 'Card: ' + r.error : '✓ Card added' + (r.made > 1 ? ` (${r.made})` : ''), 3000); if (!r.error) Card.ankiCheck(); };
    else if (k === 'a' || k === 'd') fn = () => {
      const now = v.currentTime; let j = -1;
      if (k === 'd') j = Y.cues.findIndex(c => c.start > now + 0.05);
      else Y.cues.forEach((c, n) => { if (c.start < now - 1) j = n; }); // back to the start of this line, or the one before when you're just in
      if (j < 0) return; v.currentTime = Y.cues[j].start + 0.01; v.play().catch(() => {});
    };
    else if (k === 'b') fn = () => { if (!bdEl.hidden) closeBd(); else { const h = hover && (hover.i === Y.cur || hover.tx) && hover.s.matches(':hover') ? hover : null; showBd(h ? h.i : Y.cur >= 0 ? Y.cur : cueAt(v.currentTime), h && h.w); } };
    else if (k === 'escape' && !bdEl.hidden) fn = () => closeBd();
    else if (k === 'g' && !e.shiftKey) fn = () => setS({ ytTranscript: !S.ytTranscript });
    else if (k === 'x' && e.shiftKey) fn = () => setS({ ytStats: !S.ytStats });
    else if (k === 'e' && !e.shiftKey) fn = () => { const o = ['show', 'blur', 'hide'], m = o[(o.indexOf(S.ytEn || 'show') + 1) % 3]; S.ytEn = m; setS({ ytEn: m }); render(); say('English subtitles: ' + m + (Y.en.length ? '' : ' (no English on this video)'), 1800); };
    else if (k === 'j' && e.shiftKey) fn = () => { const o = ['show', 'blur', 'hide'], m = o[(o.indexOf(S.ytJa || 'show') + 1) % 3]; S.ytJa = m; setS({ ytJa: m }); render(); say('Japanese subtitles: ' + m, 1800); };
    else if (k === 'n' && !e.shiftKey) fn = () => { const o = ['normal', 'prime', 'primePlus']; setListen(o[(o.indexOf(S.ytListen || 'normal') + 1) % 3], true); };
    else if (k === 'p' && !e.shiftKey) fn = () => { S.ytAutoPause = !S.ytAutoPause; Y.ap = cueAt(v.currentTime); Y.apDone = -1; setS({ ytAutoPause: S.ytAutoPause }); say('Pause after each line: ' + (S.ytAutoPause ? 'on' : 'off'), 1800); placeModes(picRect(v)); };
    else if (k === 's') fn = () => { const j = Y.cur >= 0 ? Y.cur : cueAt(v.currentTime); if (j >= 0) { v.currentTime = Y.cues[j].start + 0.01; v.play().catch(() => {}); } };
    if (fn) { e.preventDefault(); e.stopImmediatePropagation(); fn(); }
  }, true);

  // ---------- the on / off button in YouTube's control bar ----------
  function button() {
    const bar = document.querySelector('#movie_player .ytp-right-controls'); if (!bar) return;
    let b = bar.querySelector('.kmg-yt-btn');
    if (!b) {
      b = document.createElement('button'); b.className = 'ytp-button kmg-yt-btn';
      b.style.cssText = 'font: 600 17px/1 "Hiragino Sans","Noto Sans JP",sans-serif; color:#fff; text-align:center; vertical-align:top;';
      b.textContent = '字';
      b.onclick = e => { e.stopPropagation(); e.preventDefault(); if (menu.hidden) openMenu(); else closeMenu(); };
      bar.prepend(b);
    }
    b.style.opacity = Y.on && Y.cues.length ? '1' : '.45';
    b.title = 'Kotoba subtitles: settings' + (!Y.cues.length ? ' (no Japanese subtitles on this video)' : Y.on ? '' : ' (off)');
    b.setAttribute('aria-label', b.title);
  }
  // ---------- 字: the subtitle settings, on the video (the same settings as the popup's YOUTUBE part) ----------
  const MENU = [
    ['ytOn', 'Show Kotoba subtitles', 'sw'],
    ['ytTranscript', 'Transcript (G)', 'sw'],
    ['ytStats', 'Comprehension bar (Shift+X)', 'sw'],
    ['ytNoiseAI', 'AI skips names, sounds and fillers', 'sw'],
    ['sec', 'Subtitles'],
    ['ytJa', 'Japanese (Shift+J)', [['show', 'Show'], ['blur', 'Blur'], ['hide', 'Hide']]],
    ['ytEn', 'English (E)', [['show', 'Show'], ['blur', 'Blur'], ['hide', 'Hide']]],
    ['ytEnPos', 'English goes', [['below', 'Below'], ['above', 'Above']]],
    ['sec', 'Playback'],
    ['ytListen', 'Listening mode (N)', [['normal', 'Normal'], ['prime', 'Prime'], ['primePlus', 'Prime + i+1']]],
    ['ytPrimeSec', 'Prime: extra pause (s)', 'num', [0, 5, 0.5]],
    ['ytAutoPause', 'Pause after each line (P)', 'sw'],
    ['ytTxClick', 'Click a transcript line', [['once', 'Play it once'], ['continue', 'Play on']]],
    ['ytRunGap', 'Play in a row: pause between (s)', 'num', [0, 10, 0.5]],
    ['ytRunRepeat', 'Play in a row: times per line', 'num', [1, 5, 1]],
    ['ytRunLoop', 'Play in a row: start over at the end', 'sw'],
    ['sec', 'Which subtitles'],
    ['ytAuto', 'Auto-generated Japanese when there are no others', 'sw'],
    ['ytTranslate', "Auto-translated Japanese when there's no Japanese", 'sw'],
    ['sec', 'Look'],
    ['ytMatchKM', 'Same as Kotoba Mine', 'sw'],
    ['ytSize', 'Size', 'size'],
    ['ytEnSize', 'English size (of the Japanese)', 'size'],
    ['ytBottom', 'Height on screen', 'size'],
    ['ytShadow', 'Shadow / outline', 'range'],
    ['ytBox', 'Dark box behind', 'range'],
    ['ytFuri', 'Furigana', [['new', "Words you don't know"], ['on', 'All'], ['off', 'Off']]],
    ['ytPitch', 'Pitch colours', [['all', 'All words'], ['new', "Words you don't know"], ['off', 'Off']]],
    ['ytUnderline', 'Underline new / learning words', 'sw'],
    ['ytPause', 'Pause while the mouse is on them', 'sw'],
    ['sec', 'Cards'],
    ['ytAudio', 'Line audio', [['line', 'The line'], ['off', 'Off']]],
    ['ytPic', 'Picture', [['frame', 'The video frame'], ['none', 'None']]],
    ['ctx', 'Lines before / after', 'ctx'],
  ];
  // leaving "Same as Kotoba Mine": your own values start from Kotoba Mine's
  const ownFromKM = () => { const lk = look(); return { ytSize: Math.round(lk.size), ytBottom: Math.round(lk.bottom), ytShadow: Math.round(lk.shadow), ytBox: Math.round(lk.box), ytEnSize: Math.round(lk.enSize), ytMatchKM: false }; };
  function setS(patch) { return chrome.storage.sync.get('settings').then(({ settings = {} }) => chrome.storage.sync.set({ settings: { ...settings, ...patch } })).catch(() => {}); }
  function buildMenu() {
    const keep = menu.scrollTop; menu.textContent = '';
    const x = el('button', 'x', '✕'); x.title = 'Close (Esc)'; x.onclick = () => closeMenu(); menu.appendChild(x);
    const hd = el('div', 'hd'); hd.append(el('div', 'tt', 'Kotoba subtitles'), el('div', 'sub', Y.cues.length ? `${Y.track.how} · ${Y.cues.length} lines` : Y.vid ? 'No Japanese subtitles on this video' : 'Looking for Japanese subtitles…'));
    menu.appendChild(hd);
    for (const [key, label, kind] of MENU) {
      if (key === 'sec') { menu.appendChild(el('div', 'sec', label)); continue; }
      const row = el(kind === 'size' || kind === 'ctx' || kind === 'range' || kind === 'num' ? 'div' : 'label', 'row'); row.appendChild(el('span', null, label)); row.dataset.key = key;
      if (kind === 'sw') { const c = el('input', 'sw'); c.type = 'checkbox'; c.checked = key === 'ytOn' ? S.ytOn !== false : !!S[key]; c.onchange = () => setS({ [key]: c.checked }); row.appendChild(c); }
      else if (kind === 'size') {
        // Size % / Height %: show Kotoba Mine's value while "Same as Kotoba Mine" is on; a change switches to your own values
        const lim = { ytSize: [50, 250, 10], ytEnSize: [40, 150, 5], ytBottom: [0, 85, 1] }[key], prop = { ytSize: 'size', ytEnSize: 'enSize', ytBottom: 'bottom' }[key];
        const v = () => Math.round(look()[prop]), box = el('span', 'size'), out = el('output', null, v() + '%');
        const step = d => { const n = Math.min(lim[1], Math.max(lim[0], v() + d * lim[2])); const patch = look().km ? { ...ownFromKM(), [key]: n } : { [key]: n }; Object.assign(S, patch); out.textContent = n + '%'; place(); setS(patch); };
        const m = el('button', null, '−'), p = el('button', null, '+'); m.type = p.type = 'button'; m.title = 'Smaller'; p.title = 'Bigger';
        m.onclick = e => { e.preventDefault(); step(-1); }; p.onclick = e => { e.preventDefault(); step(1); };
        box.append(m, out, p); row.appendChild(box);
      } else if (kind === 'range') {
        const lk = look(), k = key === 'ytShadow' ? 'shadow' : 'box', max = k === 'shadow' ? 10 : 90, box = el('span', 'size');
        const rg = el('input', 'rg'); rg.type = 'range'; rg.min = 0; rg.max = max; rg.step = k === 'shadow' ? 1 : 5; rg.value = Math.round(lk[k]);
        const out = el('output', null, rg.value + (k === 'box' ? '%' : ''));
        rg.oninput = () => { const patch = look().km ? { ...ownFromKM(), [key]: +rg.value } : { [key]: +rg.value }; Object.assign(S, patch); out.textContent = rg.value + (k === 'box' ? '%' : ''); place(); };
        rg.onchange = () => setS({ ytMatchKM: S.ytMatchKM, ytSize: S.ytSize, ytBottom: S.ytBottom, ytShadow: S.ytShadow, ytBox: S.ytBox });
        box.append(rg, out); row.appendChild(box);
      } else if (kind === 'num') {
        const [lo, hi, st] = MENU.find(m => m[0] === key)[3], n = el('input'); n.type = 'number'; n.min = lo; n.max = hi; n.step = st; n.value = S[key];
        n.onchange = () => { const x = Math.min(hi, Math.max(lo, +n.value || 0)); n.value = x; S[key] = x; setS({ [key]: x }); }; row.appendChild(n);
      } else if (kind === 'ctx') {
        const box = el('span', 'size');
        for (const k of ['vnCtxBefore', 'vnCtxAfter']) { const n = el('input'); n.type = 'number'; n.min = 0; n.max = 3; n.value = +S[k] || 0; n.title = k === 'vnCtxBefore' ? 'Lines before' : 'Lines after'; n.onchange = () => setS({ [k]: Math.min(3, Math.max(0, +n.value || 0)) }); box.append(n); if (k === 'vnCtxBefore') box.append(el('span', null, '/')); }
        row.appendChild(box);
      } else { const sel = el('select'); for (const [v, t] of kind) { const o = el('option', null, t); o.value = v; sel.appendChild(o); } sel.value = S[key]; sel.onchange = () => setS({ [key]: sel.value }); row.appendChild(sel); }
      menu.appendChild(row);
    }
    menu.appendChild(el('div', 'keys', 'Hover a word · B breakdown · Q card · A / D line · S replay · G transcript · Shift+X comprehension · E English · Shift+J Japanese · N listening mode · P pause after each line'));
    menu.scrollTop = keep;
  }
  function placeMenu() {
    if (menu.hidden) return;
    const b = document.querySelector('#movie_player .kmg-yt-btn'), pl = document.getElementById('movie_player');
    const br = b && b.getBoundingClientRect().width ? b.getBoundingClientRect() : null, pr = pl ? pl.getBoundingClientRect() : { right: innerWidth - 12, bottom: innerHeight - 60, top: 0 };
    const w = Math.min(300, innerWidth - 12), right = Math.min(innerWidth - 6, Math.max(w + 6, (pr.right || innerWidth) - 12));
    const bottomAt = br ? br.top - 8 : (pr.bottom || innerHeight) - 60;
    menu.style.left = (right - w) + 'px'; menu.style.top = ''; menu.style.bottom = (innerHeight - bottomAt) + 'px';
    menu.style.maxHeight = Math.max(160, bottomAt - 6) + 'px';
  }
  function openMenu() { if (!S) return; loadKmStyle(true); buildMenu(); menu.hidden = false; mount(); placeMenu(); }
  function closeMenu() { menu.hidden = true; }
  // clicks and keys in the menu are ours, not YouTube's (no play / pause, no shortcuts while you type a number)
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'keydown', 'keyup', 'keypress']) menu.addEventListener(t, e => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') closeMenu(); }, { passive: t === 'wheel' });
  document.addEventListener('mousedown', e => { if (menu.hidden) return; const p = e.composedPath(); if (p.includes(menu) || p.some(n => n.classList && n.classList.contains('kmg-yt-btn'))) return; closeMenu(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { closeMenu(); e.stopImmediatePropagation(); } }, true);
  addEventListener('resize', placeMenu);
  document.addEventListener('fullscreenchange', () => setTimeout(placeMenu, 200));

  function apply() { panels(); showYT(!(Y.on && Y.cues.length)); if (!Y.on) { Y.cur = -2; lineEl.hidden = true; enEl.hidden = true; modesEl.hidden = true; endRun(); if (Y.prime) endPrime(false); if (Card) Card.hide(); } button(); } // (on: the line stays; a setting change must not blink it away)

  // ---------- a new video ----------
  let loading = 0;
  async function load() {
    const my = ++loading;
    const v = document.querySelector('#movie_player video, video.html5-main-video, video');
    if (!v || !/[?&]v=|\/shorts\/|\/live\//.test(location.href)) { off(); return; }
    let info = null;
    for (let i = 0; i < 20 && my === loading; i++) { info = await askTracks(); if (info && info.videoId && location.href.includes(info.videoId)) break; await sleep(500); }
    if (my !== loading || !info) return;
    if (info.videoId === Y.vid && Y.cues.length) return;
    Y.vid = info.videoId; Y.title = info.title || document.title; Y.video = v; Y.cues = []; Y.words.clear(); Y.stats.clear(); Y.pitch.clear(); Y.bd.clear(); closeBd(); Y.cur = -2; Y.track = null; Y.channel = info.channel || ''; Y.noise = { skip: {}, asked: [] }; txBuilt = false;
    Y.en = []; Y.enTrack = null; Y.enMap.clear(); endRun(); if (Y.prime) endPrime(false); Y.stopAt = null; Y.ap = Y.apDone = Y.primeDone = Y.primeMax = -1; Y.primeBack = null; Y.txQuery = ''; Y.sync = true; trkLines.clear(); Y.inAnki.clear();
    hookVideo(v);
    recStop();
    const t = pickTrack(info.tracks || [], info.canTranslate);
    if (!t) { apply(); return; }
    const txt = await captionText(t);
    if (my !== loading) return;
    let cues = []; try { cues = parseCaptions(txt); } catch (e) { console.warn('Kotoba Manga: captions', e); }
    if (!cues.length) { apply(); say('Kotoba: could not read this video\'s Japanese subtitles.'); return; }
    Y.track = t; Y.cues = cues; host.dataset.track = t.how; loadKmStyle(true);
    apply();
    say(`Kotoba: ${t.how} subtitles · ${cues.length} lines`);
    prepAll(my);
    loadEn(my, info, t);
    v.addEventListener('play', recStart);
    if (!v.paused) recStart();
  }
  // the English line (after the Japanese is up): a person's English, else YouTube's translation of the Japanese track
  async function loadEn(my, info, ja) {
    const e = pickEn(info.tracks || [], ja, info); if (!e) return;
    const txt = await captionText(e); if (my !== loading) return;
    let cues = []; try { cues = parseCaptions(txt); } catch {}
    if (e.viaPlayer) window.postMessage({ kmgYtCmd: 'load', lang: ja.lang, kind: ja.kind, tlang: ja.translate ? 'ja' : '' }, location.origin); // the player back on the Japanese
    if (!cues.length) return;
    Y.en = cues; Y.enTrack = e; Y.enMap.clear(); host.dataset.en = e.how;
    render(); if (txBuilt && !txEl.hidden) { const sub = txEl.querySelector('.hd .sub'); if (sub) sub.textContent = `${Y.track.how} · ${Y.cues.length} lines · ${e.how}`; applyFilter(); }
  }
  function off() { loading++; Y.cues = []; Y.cur = -1; lineEl.hidden = true; enEl.hidden = true; modesEl.hidden = true; endRun(); statsEl.hidden = true; txEl.hidden = true; showYT(true); if (Card) Card.hide(); recStop(); host.remove(); }
  async function start() {
    S = await send({ type: 'mm-settings' }); if (S.error) return;
    Y.on = S.ytOn !== false;
    load();
    requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S && Y.cues.length) loadKmStyle(); }); // you may have changed Kotoba Mine's settings
  document.addEventListener('yt-navigate-finish', () => { if (S) load(); });
  addEventListener('resize', place);
  document.addEventListener('fullscreenchange', () => { mount(); place(); });
  let setSeq = 0; // quick changes (E E E): only the newest read counts, an older answer arriving late must not undo it
  chrome.storage.onChanged.addListener((ch, area) => { const my = ++setSeq; if (area === 'sync' && ch.settings && alive()) send({ type: 'mm-settings' }).then(s => { if (!s.error && my === setSeq) { const reload = S && (s.ytAuto !== S.ytAuto || s.ytTranslate !== S.ytTranslate); S = s; Y.on = S.ytOn !== false; if (Y.prime && !/prime/.test(S.ytListen || '')) endPrime(false); if (!menu.hidden) buildMenu(); if (reload) { Y.vid = ''; load(); } else { apply(); render(); if (S.ytPitch !== 'off' && Y.cur >= 0 && !Y.pitch.has(Y.cur)) pitchFor(Y.cur).then(render); } } }); });
  chrome.runtime.onMessage.addListener(msg => { if (msg && msg.type === 'mm-known-changed' && Y.cues.length) { Y.stats.clear(); Y.inAnki.clear(); (Y.cur >= 0 ? statusesFor(Y.cur).then(render) : Promise.resolve()).then(() => prepAll(loading)); } });
  start();
})();
