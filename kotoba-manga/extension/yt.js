// Kotoba Web · YouTube: the video's Japanese subtitles as hoverable words over the video.
// Captions come from YouTube itself (yt-hook.js passes on what the player downloads): Japanese written by
// a person first, else auto-generated (setting ytAuto, on by default), else auto-translated (ytTranslate).
// Hover a word → the Kotoba Mine dictionary card. Q (or ＋ Anki on the card) → a Kotoba Mine card with the
// line's audio (kept from the video's sound as it plays; replayed when it wasn't heard yet) and a picture.
// Keys: Q card · A / D previous / next line · S replay the line.
(() => {
  'use strict';
  // the sites: YouTube, and bettermelon.ru (its own player; subtitle files passed on by sub-hook.js)
  const SITE = /(^|\.)youtube\.com$/.test(location.hostname) ? 'yt' : /(^|\.)bettermelon\.ru$/.test(location.hostname) ? 'melon' : '';
  if (window.top !== window || !SITE) return;
  const SITE_NAME = SITE === 'yt' ? 'YouTube' : 'bettermelon';
  document.dispatchEvent(new CustomEvent('kotoba-manga-yt-replaced'));
  let dead = false;
  document.addEventListener('kotoba-manga-yt-replaced', () => { dead = true; off(); });
  const alive = () => !dead && !!(globalThis.chrome && chrome.runtime && chrome.runtime.id);
  const send = msg => new Promise(res => {
    try { chrome.runtime.sendMessage(msg, r => res(chrome.runtime.lastError ? { error: chrome.runtime.lastError.message } : (r || {}))); }
    catch { res({ error: 'Kotoba Web was reloaded: refresh this page.' }); }
  });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  let S = null;            // settings
  const Y = { vid: '', title: '', track: null, cues: [], words: new Map(), stats: new Map(), pitch: new Map(), bd: new Map(), noise: { skip: {}, asked: [] }, channel: '', prepping: false, cur: -1, on: true, video: null, pausedByUs: false, busy: false,
    en: [], enTrack: null, enMap: new Map(),            // the English line (1.12.0)
    stopAt: null, ap: -1, apDone: -1,                   // stop at a line's end · pause after each line
    skipOwn: false, skipNot: -1, // skip silence (1.26.0)
    prime: null, primeDone: -1, primeMax: -1, primeBack: null, primeOwnSeek: false, // prime listening
    run: null, txQuery: '', sync: true, inAnki: new Set(), off: 0, fix: {},
    queue: [], hist: [], qBusy: null, qMsg: '', bdP: new Map(), rank: new Map(), rankOk: null, gloss: new Map() }; // Mine / Queue tabs (1.13)               // transcript: play in a row, search, follow the video
  window.__kmgYt = Y;      // for tests
  document.addEventListener('kmg-yt-test-parse', e => { try { document.documentElement.dataset.kmgParsed = JSON.stringify(parseCaptions(String(e.detail))); } catch (x) { document.documentElement.dataset.kmgParsed = 'error ' + x.message; } });

  // ---------- captions ----------
  const captured = [];     // caption files the player downloaded: { url, text }
  const siteMeta = {};      // bettermelon: show titles the page fetched, per page address (for Jimaku when the AniList number isn't enough)
  const subFiles = [];     // other sites: subtitle files the page downloaded (sub-hook.js): { url, text, page (address it came with), t }
  const waiters = [];
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || !e.data.kmgYt) return;
    if (e.data.kmgYt === 'timedtext') { captured.push({ url: e.data.url, text: e.data.text }); if (captured.length > 20) captured.shift(); waiters.splice(0).forEach(f => f()); }
    if (e.data.kmgYt === 'tracks') waiters.splice(0).forEach(f => f(e.data));
    if (e.data.kmgYt === 'meta' && e.data.page) siteMeta[e.data.page] = { titles: (e.data.titles || []).map(String).slice(0, 4) };
    if (e.data.kmgYt === 'subfile') { if (!subFiles.some(f => f.url === e.data.url && f.t === e.data.t)) { subFiles.push({ url: e.data.url, text: e.data.text, page: e.data.page || '', t: e.data.t || Date.now() }); if (subFiles.length > 40) subFiles.shift(); } waiters.splice(0).forEach(f => f()); if (SITE === 'melon' && S && Y.video) { if (!Y.cues.length) load(); else if (!Y.en.length) siteEn().then(() => { if (Y.track && Y.track.jimaku) alignToEn(); }); } }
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
  // a time: seconds, or "1:02:03.456" / "00:01,500"
  const secs = x => { if (typeof x === 'number') return x; const m = /^(?:(\d+):)?(\d+):(\d+(?:[.,]\d+)?)$/.exec(String(x).trim()); if (m) return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3].replace(',', '.'); const n = parseFloat(x); return isNaN(n) ? NaN : n; };
  const cleanSub = t => String(t).replace(/<rt>.*?<\/rt>|<rp>.*?<\/rp>/g, '').replace(/<[^>]+>/g, '').replace(/\{[^}]*\}/g, '').replace(/\\[Nn]/g, '\n').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\u200b/g, '').trim();
  // .vtt / .srt: blocks with "start --> end"
  function parseCueText(s) {
    const out = [];
    for (const b of s.replace(/\r/g, '').split(/\n{2,}/)) {
      const lines = b.split('\n'), k = lines.findIndex(l => l.includes('-->')); if (k < 0) continue;
      const m = /([\d:.,]+)\s*-->\s*([\d:.,]+)/.exec(lines[k]); if (!m) continue;
      const text = cleanSub(lines.slice(k + 1).join('\n')); if (!text) continue;
      out.push({ start: secs(m[1]), end: secs(m[2]), text });
    }
    return out;
  }
  // .ass / .ssa: Dialogue lines (Format tells where Start, End and Text are)
  function parseAss(s) {
    const out = []; let fmt = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
    for (const l of s.replace(/\r/g, '').split('\n')) {
      const f = /^Format:\s*(.*)$/i.exec(l); if (f && /text/i.test(f[1])) { fmt = f[1].split(',').map(x => x.trim().toLowerCase()); continue; }
      const d = /^Dialogue:\s*(.*)$/i.exec(l); if (!d) continue;
      const parts = d[1].split(','), head = parts.slice(0, fmt.length - 1), text = cleanSub(parts.slice(fmt.length - 1).join(','));
      const at = k => head[fmt.indexOf(k)]; if (!text) continue;
      out.push({ start: secs(at('start')), end: secs(at('end')), text });
    }
    return out;
  }
  // JSON from a site: the longest list of objects that have a Japanese (or other) text and a start time
  function parseJsonCues(j) {
    const TX = ['text', 'sentence', 'line', 'content', 'body', 'jp', 'ja', 'japanese', 'subtitle', 'value', 'transcript', 'caption', 'utf8'];
    const ST = ['start', 'startTime', 'start_time', 'begin', 'from', 'startMs', 'start_ms', 'tStartMs', 'in', 'time', 's', 't', 'timestamp'];
    const EN = ['end', 'endTime', 'end_time', 'stop', 'to', 'endMs', 'end_ms', 'out', 'e'], DU = ['duration', 'dur', 'dDurationMs', 'd', 'length'];
    const pick = (o, ks) => { for (const k of ks) if (o[k] != null && o[k] !== '') return o[k]; const lk = Object.keys(o).find(x => ks.some(k => k.toLowerCase() === x.toLowerCase())); return lk != null ? o[lk] : undefined; };
    const textOf = o => { let t = pick(o, TX); if (Array.isArray(t)) t = t.map(x => typeof x === 'string' ? x : x && (x.text || x.utf8 || x.surface || x.word || '')).join(''); if (t && typeof t === 'object') t = t.text || t.ja || t.jp || ''; if (typeof t !== 'string' && Array.isArray(o.segs)) t = o.segs.map(x => x.utf8 || '').join(''); if (typeof t !== 'string' && Array.isArray(o.words || o.tokens)) t = (o.words || o.tokens).map(x => typeof x === 'string' ? x : x && (x.surface || x.text || x.word || '')).join(''); return typeof t === 'string' ? cleanSub(t) : ''; };
    let best = [];
    const seen = new Set();
    const walk = (x, depth) => {
      if (!x || typeof x !== 'object' || depth > 7 || seen.has(x)) return; seen.add(x);
      if (Array.isArray(x)) {
        if (x.length >= 2 && x.slice(0, 5).every(o => o && typeof o === 'object' && !Array.isArray(o))) {
          const cues = [];
          for (const o of x) { const st = secs(pick(o, ST)), text = textOf(o); if (!text || isNaN(st)) continue; let en = secs(pick(o, EN)); if (isNaN(en)) { const d = secs(pick(o, DU)); en = isNaN(d) ? NaN : st + d; } cues.push({ start: st, end: en, text, ms: /ms$/i.test(Object.keys(o).find(k => ST.includes(k)) || '') }); }
          if (cues.length > best.length) best = cues;
        }
        x.forEach(o => walk(o, depth + 1));
      } else for (const k in x) walk(x[k], depth + 1);
    };
    walk(j, 0);
    if (!best.length) return [];
    // milliseconds? (keys ending in Ms, or times far past a few hours)
    const ms = best[0].ms || best[best.length - 1].start > 6 * 3600;
    best.sort((a, b) => a.start - b.start);
    return best.map((c, i) => { const k = ms ? 1000 : 1, start = c.start / k; let end = isNaN(c.end) ? NaN : c.end / k; if (isNaN(end) || end <= start) end = best[i + 1] ? Math.min(best[i + 1].start / k, start + 8) : start + 4; return { start, end, text: c.text }; });
  }
  function parseCaptions(txt) {
    let out = [];
    const s = txt.replace(/^\uFEFF/, '').trim();
    if (/^\[Script Info\]/i.test(s) || /^Dialogue:/m.test(s.slice(0, 20000)) && !s.startsWith('{')) out = parseAss(s);
    else if (/^WEBVTT/.test(s) || (/-->/.test(s.slice(0, 2000)) && !/^[{[<]/.test(s))) out = parseCueText(s);
    else if (s.startsWith('{') && !/"events"\s*:/.test(s.slice(0, 2000)) || s.startsWith('[')) out = parseJsonCues(JSON.parse(s));
    else if (s.startsWith('{')) {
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
  // words for lines (Kotoba Web's word splitter), a batch at a time around the line you're on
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
    .line.drag, .en.drag { cursor: grabbing; opacity: .85; }
    .bd, .bd .bdtop { cursor: grab; } .bd.drag, .bd.drag * { cursor: grabbing; } .bd .bdtop button { cursor: pointer; }
    .w { cursor: pointer; border-radius: 3px; }
    .w.content:hover, .w.hot { background: rgba(255,255,255,.18); }
    .w.st-new, .w.st-unknown { text-decoration: underline 2px #f2a93b; text-underline-offset: .22em; }
    .w.st-learning { text-decoration: underline 2px #4c9dff; text-underline-offset: .22em; }
    /* pitch colours, the same as Kotoba Mine's subtitles */
    .pa-heiban { color: #4c9dff; } .pa-atamadaka { color: #ff5c5c; } .pa-nakadaka { color: #ff9f40; } .pa-odaka { color: #3ccf7a; } .pa-kifuku { color: #b57bff; }
    rt { font-size: .5em; font-weight: 500; opacity: .92; }
    .bd { position: fixed; box-sizing: border-box; pointer-events: auto; transform: translateX(-50%); background: rgba(23,24,28,.96); color: #e9e9ee; border: 1px solid #3a3b44;
      border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.5); padding: 8px 32px 8px 12px; overflow: auto; text-align: left;
      font: 14px/1.45 system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; text-shadow: none; }
    .bd[hidden] { display: none; }
    .bd .x { position: absolute; top: 4px; right: 6px; background: none; border: 0; color: #a9abb6; font-size: 15px; cursor: pointer; padding: 2px 6px; }
    .bd .rp { display: inline-flex; align-items: center; gap: 4px; margin: 0 0 4px; background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; font: 600 12px system-ui, sans-serif; padding: 2px 9px; cursor: pointer; }
    .bd .rp:hover { background: #3a3b44; } .bd .rp.on { background: #1f4e86; border-color: #3a78c2; }
    .bd .bdtop { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin: 0 0 4px; } .bd .bdtop .rp { margin: 0; }
    .bd .lt { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: #a9abb6; font: 12px system-ui, sans-serif; }
    .bd .ltg { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; } .bd .ltl { margin-right: 2px; }
    .bd .lt output { min-width: 42px; text-align: center; color: #e9e9ee; font-variant-numeric: tabular-nums; }
    .bd .ltb { width: 22px; height: 20px; border-radius: 5px; border: 1px solid #44464f; background: #2c2d33; color: #eee; cursor: pointer; font: 13px/1 system-ui, sans-serif; padding: 0; }
    .bd .ltb:hover { background: #3a3b44; } .bd .ltb.rs { width: auto; padding: 0 6px; font-size: 11.5px; }
    .ask { position: fixed; z-index: 7; transform: translate(-50%, -50%); width: min(420px, 92vw); box-sizing: border-box; pointer-events: auto; background: rgba(28,28,32,.98); color: #eee; border: 1px solid #5a3b3b; border-radius: 12px; box-shadow: 0 12px 36px rgba(0,0,0,.6); padding: 14px 16px 12px; font: 13px/1.45 system-ui, -apple-system, sans-serif; text-shadow: none; text-align: left; }
    .ask[hidden] { display: none; } .ask .tt { font-weight: 700; font-size: 14.5px; color: #ffb4b4; margin-bottom: 6px; } .ask .dt { color: #c9cbd4; white-space: pre-line; overflow-wrap: anywhere; }
    .ask .acts { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
    .ask button { background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 7px; font: 600 12.5px system-ui, sans-serif; padding: 5px 12px; cursor: pointer; } .ask button.yes { background: #1f4e86; border-color: #3a78c2; }
    .bd .row { margin: 2px 0; } .bd .lab { display: inline-block; min-width: 16px; color: #8b8d99; font-weight: 700; margin-right: 6px; }
    .bd table { border-collapse: collapse; width: 100%; margin: 4px 0; } .bd td { padding: 3px 6px; border-top: 1px solid #2c2d35; vertical-align: top; }
    .bd td.c { font-size: 18px; white-space: nowrap; font-weight: 600; } .bd td.n { color: #a9abb6; font-size: 12.5px; } .bd tr.tg td { border-top: 0; padding: 0 6px 6px; } .bd-form { margin: 3px 0 0; font-size: 12px; color: #c9cad3; } .bd-form summary { cursor: pointer; color: #7cc4ff; } .bd-form div { margin: 2px 0 0 12px; } .bd-form-ex { font-style: italic; } .gm .cdl { color: inherit; opacity: .8; font-size: 12px; } .bd-form-cd, .cd-link { font-size: 12px; opacity: .8; margin: 4px 0 2px; } .bd-form-cd a, .cd-link a { color: inherit; text-decoration: underline; }
    .gram-all { margin: 4px 0 6px; padding: 3px 10px; border-radius: 6px; border: 1px solid #3a3c48; background: #23242c; color: #7cc4ff; font: 600 12px system-ui, sans-serif; cursor: pointer; } .gram-all:hover { background: #2c2e38; }
    .bd tr.hit td { background: rgba(76,157,255,.14); } .bd tr.hit td.c { box-shadow: inset 3px 0 0 #4c9dff; }
    .bd .hint { color: #8b8d99; } .bd .hint.busy::before, .busy-dot::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 7px; border-radius: 50%; border: 2px solid #6aa8ff; border-right-color: transparent; vertical-align: -1px; animation: kmgspin .8s linear infinite; } @keyframes kmgspin { to { transform: rotate(360deg); } } .bd .err { color: #ff8a8a; }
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
    .tx .r:hover { background: rgba(255,255,255,.05); } .tx .r.cur { background: rgba(76,157,255,.13); border-left-color: #4c9dff; }
    .tx .t { flex: 0 0 auto; color: #8b8d99; font-size: 11.5px; font-variant-numeric: tabular-nums; min-width: 34px; }
    .tx .j { flex: 1 1 auto; min-width: 0; font: 600 16px/1.75 "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif; overflow-wrap: anywhere; }
    .tx .j rt { font-size: .55em; font-weight: 500; }
    /* tabs: Transcript · Mine · Queue (1.13) */
    .tx .hd { padding: 6px 12px 7px 8px; }
    .tx .tabs { display: flex; gap: 2px; padding-right: 30px; flex-wrap: wrap; }
    .tx .tab { background: none; border: 0; border-bottom: 2px solid transparent; color: #a9abb6; font: 700 13.5px system-ui, sans-serif; padding: 3px 8px 4px; cursor: pointer; white-space: nowrap; }
    .tx .tab:hover { color: #fff; } .tx .tab.on { color: #fff; border-bottom-color: #4c9dff; } .tx .tab .qn { color: #8fc3ff; }
    .tx .subrow { display: flex; align-items: center; gap: 8px; margin: 4px 0 0 6px; min-width: 0; }
    .tx .subrow .sub { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tx .hd .sync { position: static; flex: 0 0 auto; }
    .tx:not([data-tab="transcript"]) :is(.tb, .fnote, .rows, .sync) { display: none !important; }
    .tx .pane { display: none; flex: 1 1 auto; min-height: 0; flex-direction: column; overflow-y: auto; overscroll-behavior: contain; }
    .tx[data-tab="mine"] .pane.mine, .tx[data-tab="queue"] .pane.queue { display: flex; }
    .tx .ph { flex: 0 0 auto; padding: 8px 12px; border-bottom: 1px solid #2c2d35; display: flex; flex-direction: column; gap: 5px; }
    .tx .pl { flex: 0 0 auto; padding: 2px 0 6px; }
    .tx .hint { color: #8b8d99; font-size: 12px; } .tx .hint.pad { padding: 12px; }
    .tx .sum { font-size: 13px; } .tx .sum .big { font-size: 18px; color: #3ccf7a; }
    .tx details > summary { cursor: pointer; color: #c9cbd4; font-weight: 600; font-size: 12.5px; }
    .tx .mf { display: flex; flex-direction: column; gap: 4px; }
    .tx .mfr { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-top: 3px; }
    .tx .mfr .lab { flex: 0 0 72px; color: #8b8d99; font-size: 11.5px; }
    .tx .mfr .chs { flex: 1 1 0; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; }
    .tx .mfr select { background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; font: 12px system-ui, sans-serif; padding: 2px 5px; }
    .menu button.bdall { background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; font: 600 12px system-ui, sans-serif; padding: 4px 10px; cursor: pointer; white-space: nowrap; } .menu button.bdall.on { background: #1f4e86; border-color: #3a78c2; }
    .menu .size button.rs { width: auto; padding: 0 6px; font-size: 11.5px; }
    .sbtn { position: fixed; width: 36px; height: 36px; border-radius: 8px; border: 0; background: rgba(8,8,12,.62); color: #fff; font: 600 18px/36px "Hiragino Sans","Noto Sans JP",sans-serif; text-align: center; padding: 0; cursor: pointer; opacity: 0; transition: opacity .25s; pointer-events: auto; }
    .sbtn.on, .sbtn:hover, .sbtn:focus-visible { opacity: 1; } .sbtn.dim { color: rgba(255,255,255,.55); } .sbtn:hover { background: rgba(30,30,38,.85); }
    .tx .chip { background: #24252b; color: #c9cbd4; border: 1px solid #3a3b44; border-radius: 11px; font: 12px system-ui, sans-serif; padding: 1px 8px; cursor: pointer; white-space: nowrap; }
    .tx .chip:hover { border-color: #5a5c66; } .tx .chip.on { background: rgba(60,207,122,.18); border-color: #3ccf7a; color: #bff3d4; } .tx .chip.off { background: rgba(255,107,107,.14); border-color: #d05555; color: #ffc4c4; text-decoration: line-through; }
    .tx .mact, .tx .qtop { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; font-size: 12.5px; }
    .tx .qtop .qn2 { margin-right: auto; }
    .tx .sb { background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; font: 600 12px system-ui, sans-serif; padding: 2px 8px; cursor: pointer; white-space: nowrap; }
    .tx .sb:hover:not(:disabled) { background: #3a3b44; } .tx .sb:disabled { opacity: .6; cursor: default; } .tx .sb.pri { background: #1f4e86; border-color: #3a78c2; } .tx .sb.on { background: #1f4e86; border-color: #3a78c2; } .tx .sb.del { padding: 2px 7px; }
    .tx .mrow { padding: 7px 12px 7px 10px; border-left: 3px solid transparent; border-bottom: 1px solid #24252b; }
    .tx .mrow:hover { background: rgba(255,255,255,.03); } .tx .qrow.dup { border-left-color: #f2a93b; } .tx .qrow.err { border-left-color: #ff6b6b; }
    .tx .mtop { display: flex; align-items: flex-start; gap: 6px; }
    .tx .mtags { flex: 1 1 auto; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
    .tx .mbtn { flex: 0 0 auto; display: flex; gap: 4px; }
    .tx .mw { font: 700 16px "Hiragino Sans", "Noto Sans JP", sans-serif; margin-right: 2px; } .tx .mw .rd { font-size: 11.5px; font-weight: 500; color: #a9abb6; margin-left: 4px; }
    .tx .bdg { font-size: 10.5px; font-weight: 700; color: #b9bbc6; background: #2a2b31; border-radius: 4px; padding: 1px 5px; white-space: nowrap; }
    .tx .bdg.i1 { color: #8fc3ff; background: rgba(76,157,255,.15); } .tx .bdg.i2 { color: #f2c27a; background: rgba(242,169,59,.14); } .tx .bdg.warn { color: #ffb0b0; background: rgba(255,107,107,.15); }
    .tx .mean { color: #9cc7ff; font-size: 12px; min-height: 0; margin: 1px 0 0; } .tx .mean:empty { display: none; }
    .tx .mline { font: 600 15px/1.75 "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif; overflow-wrap: anywhere; cursor: pointer; margin-top: 2px; }
    .tx .mline rt { font-size: .55em; font-weight: 500; } .tx .mline .tm { color: #8b8d99; font: 11px system-ui, sans-serif; margin-right: 8px; font-variant-numeric: tabular-nums; }
    .tx .mline:hover { background: rgba(255,255,255,.04); border-radius: 4px; }
    .tx .w.tgt { background: rgba(242,169,59,.22); border-radius: 3px; box-shadow: 0 0 0 1px rgba(242,169,59,.45); }
    .tx .alts { margin: 6px 0 0 8px; border-left: 2px solid #34353d; padding-left: 8px; display: flex; flex-direction: column; gap: 4px; }
    .tx .alt { display: flex; align-items: center; gap: 6px; } .tx .alt .mline { flex: 1 1 auto; min-width: 0; margin: 0; font-size: 14px; } .tx .alt.on .mline { color: #fff; } .tx .alt:not(.on) .mline { color: #c9cbd4; }
    .tx .mview { display: flex; gap: 4px; margin-bottom: 6px; } .tx .mview .sb { flex: 1 1 0; padding: 4px 8px; }
    .tx .grow .gn { font: 700 15px "Hiragino Sans", "Noto Sans JP", sans-serif; margin-right: 2px; } .tx .grow .gm { color: #9cc7ff; font-size: 12px; margin-top: 1px; }
    .tx .grow .gl { display: flex; flex-direction: column; gap: 4px; margin: 6px 0 2px 4px; border-left: 2px solid #34353d; padding-left: 8px; }
    .tx .grow .gline { display: flex; align-items: flex-start; gap: 6px; } .tx .grow .gline .mline { flex: 1 1 auto; min-width: 0; margin: 0; font-size: 14px; }
    .tx .grow.known { opacity: .5; } .tx .grow.known:hover { opacity: .8; } .tx .bdg.kn { color: #bff3d4; background: rgba(60,207,122,.15); }
    .tx .bdg.lv { color: #e7d3ff; background: rgba(160,110,255,.16); } .tx .gsrc { font-size: 11.5px; color: #8b8d99; }
    .tx .qmsg { color: #9cc7ff; font-size: 12px; } .tx .qmsg.bad { color: #ffb4b4; }
    .tx .qjob { font-size: 12px; margin: 4px 0; padding: 6px 8px; border: 1px solid rgba(156,199,255,.35); border-radius: 6px; background: rgba(156,199,255,.06); }
    .tx .qjob .qj1 { color: #fff; font-weight: 600; } .tx .qjob .qj2 { color: #9cc7ff; margin-top: 2px; } .tx .qjob .qj2::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 6px; border: 2px solid #9cc7ff; border-right-color: transparent; border-radius: 50%; animation: kmgspin .8s linear infinite; vertical-align: -1px; }
    .tx .qjob .qj3 { color: #aaa; margin-top: 2px; } .tx .qwarn { margin-top: 4px; color: #f2c94c; display: flex; gap: 8px; align-items: flex-start; flex-wrap: wrap; } .tx .qwarn span { flex: 1 1 180px; }
    .tx .qerr { color: #ffb4b4; font-size: 11px; margin-top: 3px; } .tx .bdg.busy { color: #9cc7ff; border-color: rgba(156,199,255,.5); } .tx .qrow.busy { border-left-color: #9cc7ff; background: rgba(156,199,255,.06); }
    .tx .qd { font-size: 12px; } .tx .qd[open] { padding-bottom: 4px; }
    .tx .qctx { display: flex; align-items: center; gap: 5px; margin-top: 6px; color: #c9cbd4; flex-wrap: wrap; }
    .tx .qctx input { width: 42px; background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; padding: 1px 4px; text-align: center; }
    .tx .ct-row { display: flex; align-items: center; gap: 6px; margin-top: 4px; } .tx .ct-lab { flex: 1 1 auto; min-width: 0; color: #d6d8df; display: flex; align-items: center; gap: 4px; }
    .tx .ct-deck { flex: 0 1 170px; min-width: 80px; background: #2c2d33; color: #eee; border: 1px solid #44464f; border-radius: 6px; padding: 1px 5px; font: 11.5px system-ui, sans-serif; }
    .tx .ct-hint { color: #8b8d99; margin-top: 4px; } .tx .ct-err { color: #ff8a8a; margin-top: 4px; }
    .tx .hrow { display: flex; align-items: center; gap: 6px; margin-top: 4px; } .tx .hrow .hl { flex: 1 1 auto; min-width: 0; color: #a9abb6; } .tx .hrow .hk { cursor: pointer; } .tx .hrow .w.content { cursor: pointer; }
    .tx .qd > .sb { margin-top: 5px; }
    .tx .lk { white-space: nowrap; }
    .tx .m { flex: 0 0 auto; font-size: 11px; font-weight: 700; min-width: 20px; text-align: right; } .tx .m.ok { color: #3ccf7a; } .tx .m.i1 { color: #4c9dff; }
    .menu { position: fixed; z-index: 4; box-sizing: border-box; pointer-events: auto; width: 300px; max-width: calc(100vw - 12px); overflow-y: auto; overscroll-behavior: contain;
      background: rgba(28,28,30,.96); color: #eee; border-radius: 12px; box-shadow: 0 8px 28px rgba(0,0,0,.55); padding: 10px 0 8px;
      font: 13px/1.35 system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; text-shadow: none; text-align: left; }
    .menu[hidden] { display: none; }
    .menu .hd { padding: 0 40px 6px 14px; } .menu .tt { font-weight: 700; font-size: 14px; } .menu .sub { color: #a9abb6; font-size: 12px; margin-top: 1px; } .menu .sub.bad { color: #f2c94c; }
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
    .blur { filter: blur(.32em) opacity(.6); } .blur:hover { filter: none; }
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
  const drag = { on: false, moved: false }; // dragging the line (see below)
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
    if (drag.on && drag.moved) return; // you're dragging the line: it follows the mouse
    placePanels();
    if (typeof Card !== 'undefined' && Card && Card.open && !bdEl.hidden) Card.place(); // the breakdown opened / grew under an open card: the card moves off it
    // the part of the picture we can use: left of the transcript when it sits over the video
    const lk = look(), r0 = picRect(v), size = Math.max(16, Math.min(46, r0.height * 0.052)) * (lk.size / 100);
    const r = txIn ? { ...r0, width: Math.max(160, txIn - 10 - r0.left), right: txIn - 10 } : r0;
    const sc = shadowCss(lk.shadow, size);
    lineEl.style.fontSize = size + 'px';
    lineEl.style.textShadow = sc.sh; lineEl.style.webkitTextStroke = sc.stroke + ' rgba(0,0,0,.92)';
    lineEl.style.background = `rgba(0,0,0,${Math.max(0, Math.min(90, lk.box)) / 100})`;
    // where you dragged it (ytX: centre, % of the picture's width)
    const cx = Math.max(10, Math.min(90, S.ytX != null ? +S.ytX : 50)) / 100;
    lineEl.style.left = (r.left + r.width * cx) + 'px';
    lineEl.style.maxWidth = (r.width * 0.92 * (1 - Math.abs(cx - 0.5))) + 'px';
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
    if (!bdEl.hidden && Y.bdPos) { // you dragged it: it stays there (kept fully on screen) until it closes
      const w = bdEl.offsetWidth || 420, h = bdEl.offsetHeight || 200;
      bdEl.style.bottom = 'auto'; bdEl.style.maxHeight = Math.max(120, innerHeight - 12) + 'px';
      bdEl.style.left = Math.min(Math.max(Y.bdPos.x, w / 2 + 6), innerWidth - w / 2 - 6) + 'px';
      bdEl.style.top = Math.min(Math.max(Y.bdPos.y, 6), Math.max(6, innerHeight - h - 6)) + 'px';
    } else if (!bdEl.hidden) { // over the video, just above our line (never on it)
      bdEl.style.top = 'auto';
      const lr = lineEl.getBoundingClientRect(), er = enEl.getBoundingClientRect(), w = Math.min(Math.max(420, lr.width), r.width * 0.94, innerWidth - 12);
      const tops = [lineEl.hidden ? null : lr.top, enEl.hidden ? null : er.top].filter(x => x != null);
      const top = tops.length ? Math.min(...tops) : r.top + r.height * 0.9;
      bdEl.style.width = w + 'px'; bdEl.style.left = Math.min(Math.max(r.left + r.width / 2, w / 2 + 6), innerWidth - w / 2 - 6) + 'px';
      bdEl.style.bottom = (innerHeight - top + 8) + 'px'; bdEl.style.maxHeight = Math.max(120, top - Math.max(0, r.top) - 16) + 'px';
    }
  }
  // YouTube's own captions are hidden while ours show
  const hideYT = document.createElement('style');
  hideYT.textContent = SITE === 'yt' ? '.ytp-caption-window-container, .caption-window { display: none !important; }' : 'video::cue { opacity: 0 !important; } [data-kmg-hid], [class*="group/subtitles"] { visibility: hidden !important; }';
  // the player was asked to load a track only so it downloads the file: once we have it, YouTube's captions
  // go back the way they were (off for most people). Else they show Japanese when ours hide (Shift+H, the
  // 字 switch) and YouTube keeps them on for every next video (his ask, 1.26.1).
  function ccRestore() { if (SITE === 'yt') window.postMessage({ kmgYtCmd: 'ccRestore' }, location.origin); }
  function showYT(show) {
    if (show) { hideYT.remove(); for (const n of document.querySelectorAll('[data-kmg-hid]')) delete n.dataset.kmgHid; }
    else if (!hideYT.isConnected) (document.head || document.documentElement).appendChild(hideYT);
  }
  // other sites draw their own subtitle line in the page: find it (the element on the video that holds the line's text)
  // and hide it while ours show. Their transcript or word lists elsewhere on the page stay.
  const plainText = n => { let t = ''; const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); for (let x; (x = w.nextNode());) if (!x.parentElement.closest('rt,rp,script,style')) t += x.nodeValue; return t.replace(/\s+/g, ''); };
  function hideSiteLine(i) {
    if (SITE === 'yt' || !hideYT.isConnected || !Y.video || !Y.cues[i]) return;
    const want = Y.cues[i].text.replace(/\s+/g, ''); if (want.length < 2) return;
    const head = want.slice(0, Math.min(want.length, 10)), vr = Y.video.getBoundingClientRect(), hits = [];
    for (const n of document.body.querySelectorAll('div,p,span,section,article,li,ruby')) {
      if (n === host || n.closest('[data-kmg-hid]') || n.querySelector('video')) continue;
      const tc = n.textContent; if (!tc || tc.length > want.length * 4 + 200) continue;
      const t = plainText(n); if (!t.includes(head) || t.length > want.length * 1.6 + 8) continue;
      const r = n.getBoundingClientRect(); if (!r.width || r.bottom < vr.top || r.top > vr.bottom - 4 || r.right < vr.left || r.left > vr.right) continue; // on the video only
      hits.push(n);
    }
    for (const n of hits) if (!hits.some(m => m !== n && m.contains(n))) n.dataset.kmgHid = '1'; // the outermost one
  }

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
    placeDirty = true;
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
    if (S.ytSkip) out.push('Skip silence');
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
    Y.cur = i; hover = null; if (QT.open && !qTx) QT.close('line'); txFollow(); if (i >= 0) setTimeout(() => { if (Y.cur === i) hideSiteLine(i); }, 120);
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
    if (v && Y.cues.length && Y.on) { mount(); let i = cueAt(v.currentTime);
      // a line played once stays the line (subtitle, breakdown) while paused at its end, even when the next one starts right there
      if (Y.stopAt && Y.cues[Y.stopAt.i] && v.currentTime >= Y.cues[Y.stopAt.i].start - 0.05 && v.currentTime <= Y.stopAt.t + 0.3) i = Y.stopAt.i; // playing a line once: it's the line until it stops
      else if (Y.hold != null) { const h = Y.cues[Y.hold]; if (v.paused && h && v.currentTime >= h.start - 0.05 && v.currentTime <= lineEnd(Y.hold) + 0.3) i = Y.hold; else Y.hold = null; }
      if (i !== Y.cur) setCur(i); else if (i < 0 && txBuilt && !txEl.hidden && txHere() !== Y.txAt) txFollow();
      placeIfMoved(v); }
    requestAnimationFrame(tick);
  }
  // 1.20.5: place() reads and writes the layout many times; every frame that made YouTube (and fullscreen changes) stutter.
  // Now only when the video moved or resized, after a change of ours (placeDirty), and twice a second just in case.
  let placeKey = '', placeDirty = true, placeAt = 0;
  function placeIfMoved(v) {
    const r = v.getBoundingClientRect(), now = performance.now();
    const key = r.left + ',' + r.top + ',' + r.width + ',' + r.height + ',' + innerWidth + ',' + innerHeight + ',' + v.videoWidth + ',' + (document.fullscreenElement ? 1 : 0);
    if (placeDirty || key !== placeKey || now - placeAt > 500) { placeKey = key; placeDirty = false; placeAt = now; place(); }
  }
  setInterval(() => { if (document.hidden && Y.video && Y.cues.length) setCur(cueAt(Y.video.currentTime)); }, 500); // rAF stops in background tabs

  // ---------- hover: the dictionary card; the video waits while you read ----------
  let Card = null, hover = null, pinned = false, overT = 0, pend = null; // pend: the word the mouse is on while the pop-up waits (its keys work already)
  const wordAt = t => { const s = t && t.closest ? t.closest('.w') : null; if (!s || !lineEl.contains(s)) return null; const ws = Y.words.get(Y.cur); const w = ws && ws[+s.dataset.k]; return w ? { s, w, k: +s.dataset.k, i: Y.cur } : null; };
  function openCard(h, click) {
    if (!h || !h.w.content) return;
    if (!click && QT && QT.open && qWord === h.i + ':' + h.k) return; // reading its quick translation: a small move on the same word doesn't bring the card back
    hover = h; root.querySelectorAll('.hot').forEach(x => x.classList.remove('hot')); h.s.classList.add('hot');
    Card.show(h.s, h.w, (Y.stats.get(h.i) || [])[h.k], click);
    if (click) pinned = true;
  }
  // pauses when you MOVE the mouse onto the line (a new line appearing under a resting mouse doesn't stop the video)
  function pauseForReading() { const v = Y.video; if (S.ytPause && v && !v.paused && !Y.busy && !Y.pausedByUs) { v.pause(); Y.pausedByUs = true; } }
  function resumeAfterReading() { setTimeout(() => { const v = Y.video; if (Y.pausedByUs && bdEl.hidden && v && !lineEl.matches(':hover') && !(Card && (Card.hovered || pinned)) && !Y.busy) { Y.pausedByUs = false; v.play().catch(() => {}); } }, 60); }
  // ---------- quick translation (Shift+V, 1.27.0, his ask): only the English of the line, in a small box ----------
  let QT = null, qWord = '', qHeld = false, qTx = false; // qTx: it's about a transcript row, not the line on the video
  QT = KMQuick.create({ parent: layer, onClose(why, e) {
    const go = qHeld; qHeld = false; qWord = '';
    const v = Y.video; if (!go || !v || !v.paused || Y.busy) return;
    if (why === 'breakdown') { bdPaused = true; return; } // the breakdown keeps it waiting
    if (why === 'popup' || lineEl.matches(':hover')) { Y.pausedByUs = true; return; } // still reading: leaving the line goes on
    if (why === 'line') return;
    if (why === 'click' && e.composedPath().some(x => x === v || x.id === 'movie_player' || x.localName === 'media-player')) return; // that click plays it
    v.play().catch(() => {});
  } });
  function quickLine(h) {
    const v = Y.video, m = KMQuick.mouse();
    const row0 = h && h.tx ? h.s.closest('.r') : h ? null : (root.elementFromPoint(m.x, m.y) || lineEl).closest('.tx .r'); // a transcript row counts between its words too
    const i = h ? h.i : row0 ? +row0.dataset.i : Y.cur >= 0 ? Y.cur : cueAt(v.currentTime), c = Y.cues[i]; if (!c) return;
    if (!bdEl.hidden && bdFor === i) return; // its breakdown is open: the translation is right there
    if (QT.open && QT.key === c.text) { QT.close('key'); return; }
    clearTimeout(overT); pend = null; if (Card) Card.hide(); pinned = false;
    if (!v.paused && i === Y.cur) { v.pause(); qHeld = true; } else if (Y.pausedByUs) { Y.pausedByUs = false; qHeld = true; }
    const txt = k => (Y.cues[k] ? Y.cues[k].text : null), had = Y.bd.get(i);
    QT.toggle({
      key: c.text,
      anchor: () => {
        if (row0) { const r = txRowsEl.querySelector(`.r[data-i="${i}"]`); return r ? r.getBoundingClientRect() : null; }
        const rs = [lineEl, enEl].filter(x => !x.hidden).map(x => x.getBoundingClientRect()).filter(r => r.width);
        if (!rs.length) { const r = picRect(v), b = r.top + r.height; return { left: r.left, right: r.left + r.width, top: b - 90, bottom: b - 80 }; } // hidden subtitles: where they'd be
        return { left: Math.min(...rs.map(r => r.left)), top: Math.min(...rs.map(r => r.top)), right: Math.max(...rs.map(r => r.right)), bottom: Math.max(...rs.map(r => r.bottom)) };
      },
      ask: async () => {
        if (had && had.translation && had.source !== 'google') return had.translation;
        const r = await send({ type: 'mm-quick', solo: true, sentence: c.text, before: [txt(i - 1)].filter(Boolean), after: [txt(i + 1)].filter(Boolean) });
        if (r.error) throw new Error(r.error); return r;
      },
    });
    qWord = h ? h.i + ':' + h.k : ''; qTx = !!row0;
  }
  let lastXY = '';
  lineEl.addEventListener('mousemove', e => { const xy = e.screenX + ',' + e.screenY; if (xy !== lastXY) { lastXY = xy; pauseForReading(); } });
  lineEl.addEventListener('mouseleave', () => { clearTimeout(overT); if (!pinned && Card && Card.open && !Card.hovered) Card.hideLater(Card.aiming() ? 700 : 350); resumeAfterReading(); });
  lineEl.addEventListener('mouseover', e => { const h = wordAt(e.target); if (!h) return;  clearTimeout(overT); Card.cancelHide(); if (!pinned && !(hover && hover.s === h.s && Card.open)) { pend = h; overT = Card.intent(h.s, () => openCard(h), popMs(false), e); } });
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick']) lineEl.addEventListener(t, e => {
    e.stopPropagation(); if (t !== 'mouseenter') e.preventDefault();
    if (t === 'click' && !drag.moved) { const h = wordAt(e.target); if (h) { pinned = false; openCard(h, true); } }
  });
  // drag the line anywhere on the video, like Kotoba Mine's subtitles (his ask, 1.20.0): height → ytBottom, sideways → ytX
  for (const n of [lineEl, enEl]) {
    n.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !Y.video) return;
      const lr = lineEl.getBoundingClientRect();
      Object.assign(drag, { on: true, moved: false, x: e.clientX, y: e.clientY, left: parseFloat(lineEl.style.left) || lr.left + lr.width / 2, bl: parseFloat(lineEl.style.bottom) || 0, be: parseFloat(enEl.style.bottom) || 0 });
      try { n.setPointerCapture(e.pointerId); } catch {}
    });
    n.addEventListener('pointermove', e => {
      if (!drag.on) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      if (!drag.moved) { drag.moved = true; clearTimeout(overT); if (Card && Card.open) Card.hide(); pinned = false; lineEl.classList.add('drag'); enEl.classList.add('drag'); }
      lineEl.style.left = enEl.style.left = (drag.left + dx) + 'px';
      lineEl.style.bottom = (drag.bl - dy) + 'px'; enEl.style.bottom = (drag.be - dy) + 'px';
    });
    n.addEventListener('pointerup', e => {
      if (!drag.on) return; drag.on = false;
      try { n.releasePointerCapture(e.pointerId); } catch {}
      lineEl.classList.remove('drag'); enEl.classList.remove('drag');
      if (!drag.moved) return;
      setTimeout(() => { drag.moved = false; }, 0); // the click that follows a drag isn't a word click
      const r = picRect(Y.video), lows = [lineEl, enEl].filter(x => !x.hidden).map(x => x.getBoundingClientRect());
      const low = Math.max(...lows.map(x => x.bottom)), mid = (Math.min(...lows.map(x => x.left)) + Math.max(...lows.map(x => x.right))) / 2;
      const bottom = Math.round(Math.max(0, Math.min(85, (r.top + r.height - low) / r.height * 100)));
      const patch = { ...(look().km ? ownFromKM() : {}), ytBottom: bottom, ytX: Math.round(Math.max(10, Math.min(90, (mid - r.left) / r.width * 100))) };
      Object.assign(S, patch); place(); setS(patch);
      if (!menu.hidden) buildMenu();
    });
    // right-click the line: the subtitle settings (the 字 menu), like Kotoba Mine
    n.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); openMenu(); });
  }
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
    // "Breakdown" on the card: the line the word is in (his ask, 1.20.1)
    breakdown: () => { const h = hover; const i = h && h.i >= 0 ? h.i : Y.cur >= 0 ? Y.cur : bdFor; Card.hide(); pinned = false; if (i >= 0) showBd(i, h && h.w); },
    breakdownKey: () => KMKeys.short(S.keys, 'ytBd'), keys: () => S && S.keys,
    quick: () => quickLine(hover && hover.i >= 0 && hover.s.isConnected ? hover : null), quickKey: () => KMKeys.short(S.keys, 'quickTr'), onShow: () => QT.close('popup'),
    avoid: () => { // the Japanese and the English line, and the breakdown while it's open (the card never covers it)
      const rs = [lineEl, enEl, bdEl].filter(e => !e.hidden).map(e => e.getBoundingClientRect()).filter(r => r.width); if (!rs.length) return null;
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
      const push = (pcm, lag) => { // lag: seconds (audio clock) since the block's last sample played
        const vv = Y.video; if (!vv || vv.paused || vv.seeking) return;
        const dur = pcm.length / Rec.ac.sampleRate, rate = vv.playbackRate || 1, t1 = vv.currentTime - Math.max(0, lag) * rate;
        Rec.blocks.push({ t1, t0: t1 - dur * rate, pcm, rate });
        while (Rec.blocks.length > 120 * Rec.ac.sampleRate / 4096) Rec.blocks.shift();
      };
      const hook = async () => {
        if (!stream.getAudioTracks().length || Rec.src) return;
        Rec.src = Rec.ac.createMediaStreamSource(stream);
        const mute = Rec.ac.createGain(); mute.gain.value = 0; // the recorder must be connected to run; nothing extra is heard
        // 1.20.5: record on the audio thread (AudioWorklet), so a busy page (fullscreen, YouTube's own work, card making) can't make it drop sound
        try {
          if (!Rec.worklet) Rec.worklet = Rec.ac.audioWorklet.addModule(chrome.runtime.getURL('rec-worklet.js'));
          await Rec.worklet;
          if (Rec.stream !== stream || !Rec.src) return;
          Rec.node = new AudioWorkletNode(Rec.ac, 'kmg-rec', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit' });
          Rec.node.port.onmessage = e => push(e.data.pcm, Rec.ac.currentTime - e.data.end);
          Rec.src.connect(Rec.node); Rec.node.connect(mute); mute.connect(Rec.ac.destination); Rec.how = 'worklet';
          return;
        } catch (e) { Rec.worklet = null; console.warn('Kotoba Web: audio-thread recorder not available, using the old one', e); }
        Rec.node = Rec.ac.createScriptProcessor(4096, 2, 1); Rec.how = 'script';
        Rec.node.onaudioprocess = ev => {
          const vv = Y.video; if (!vv || vv.paused || vv.seeking) return;
          const a = ev.inputBuffer.getChannelData(0), b = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : a;
          const pcm = new Float32Array(a.length); for (let i = 0; i < a.length; i++) pcm[i] = (a[i] + b[i]) / 2;
          const dur = a.length / Rec.ac.sampleRate, rate = vv.playbackRate || 1;
          Rec.blocks.push({ t1: vv.currentTime, t0: vv.currentTime - dur * rate, pcm, rate });
          while (Rec.blocks.length > 120 * Rec.ac.sampleRate / 4096) Rec.blocks.shift();
        };
        Rec.src.connect(Rec.node); Rec.node.connect(mute); mute.connect(Rec.ac.destination);
      };
      hook(); stream.addEventListener('addtrack', hook);
    } catch (e) { console.warn('Kotoba Web: no line audio', e); }
  }
  function recStop() { try { Rec.src && Rec.src.disconnect(); Rec.node && Rec.node.disconnect(); if (Rec.node && Rec.node.port) Rec.node.port.onmessage = null; } catch {} Rec.src = Rec.node = Rec.stream = null; Rec.blocks = []; }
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
  // 1.20.5 (his ask): you come first. Fullscreen on/off, a click, a key or scrolling = "you're doing something":
  // a batch waits until you've been still for a moment, and a line recording you interrupted is done again.
  let userAt = 0;
  const userActed = () => { userAt = performance.now(); };
  for (const t of ['pointerdown', 'keydown', 'wheel']) addEventListener(t, e => { if (!e.composedPath().includes(host) || t === 'keydown') userActed(); }, true);
  document.addEventListener('fullscreenchange', userActed); addEventListener('resize', userActed);
  async function userIdle(job, ms = 1200) {
    if (performance.now() - userAt >= ms) return;
    if (job) jobStep(job, 'wait');
    while (performance.now() - userAt < ms && !(job && (job.stop || job.skip))) await sleep(150);
  }
  // a line you haven't heard yet: play it once while recording (its picture is taken mid-line), then go back to where you were
  async function replayClip(t0, t1) {
    const v = Y.video; if (!v) return null;
    const back = v.currentTime, wasPaused = v.paused; Y.busy = true;
    const from = performance.now(); let pic = null;
    try {
      recStart();
      v.currentTime = Math.max(0, t0 - 0.25); await new Promise(r => { v.addEventListener('seeked', r, { once: true }); setTimeout(r, 3000); });
      await v.play().catch(() => {});
      const until = Date.now() + Math.min(40, (t1 - t0) / (v.playbackRate || 1) + 5) * 1000, mid = (t0 + t1) / 2;
      while (v.currentTime < t1 + 0.1 && Date.now() < until && !v.paused && !(Y.qBusy && Y.qBusy.skip) && userAt <= from) {
        if (pic == null && v.currentTime >= mid) pic = picture();
        await sleep(50);
      }
      if (userAt > from) return { interrupted: true }; // you did something meanwhile: done again once you're done
      v.pause();
      const snd = clip(t0, t1); if (snd) snd.pic = pic; return snd;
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

  // 1.20.8 (his ask: the card picture was where he was, not the line): each line's frame is kept as it plays (taken at
  // the middle of the line, JPEG encoded off the main thread), so a card shows the line even when you've moved on.
  const pics = new Map(); let picBusy = false;
  function keepFrame(i) {
    const v = Y.video; if (picBusy || pics.has(i) || !v || !v.videoWidth || S.ytPic === 'none') return;
    picBusy = true;
    try {
      const k = Math.min(1, 960 / v.videoWidth), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      const text = Y.cues[i] && Y.cues[i].text;
      c.toBlob(b => { picBusy = false; if (!b || !Y.cues[i] || Y.cues[i].text !== text) return; pics.set(i, b); if (pics.size > 200) pics.delete(pics.keys().next().value); }, 'image/jpeg', 0.82);
    } catch { picBusy = false; pics.set(i, null); } // a protected video gives no picture
  }
  async function frameOf(i) {
    const v = Y.video, c = Y.cues[i]; if (!v || !c || S.ytPic === 'none') return '';
    const back = v.currentTime, wasPaused = v.paused; Y.busy = true;
    try {
      if (!wasPaused) v.pause();
      v.currentTime = (c.start + c.end) / 2; await new Promise(r => { v.addEventListener('seeked', r, { once: true }); setTimeout(r, 3000); });
      await sleep(80); return picture();
    } finally { v.currentTime = back; if (!wasPaused) v.play().catch(() => {}); Y.busy = false; }
  }
  const blobURL = b => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(''); r.readAsDataURL(b); });

  // ---------- a question on the video (no browser dialog): Enter = yes, Esc = no ----------
  const askEl = el('div', 'ask'); askEl.hidden = true; root.appendChild(askEl);
  let askRes = null;
  function askUser(title, detail, yes, no) {
    if (askRes) askRes(false);
    clearTimeout(noteT); note.hidden = true;
    return new Promise(res => {
      askEl.textContent = '';
      const b1 = el('button', 'yes', yes), b2 = el('button', null, no); b1.type = b2.type = 'button';
      const acts = el('div', 'acts'); acts.append(b2, b1);
      askEl.append(el('div', 'tt', title), el('div', 'dt', detail), acts);
      askRes = v => { askRes = null; askEl.hidden = true; res(v); };
      b1.onclick = () => askRes && askRes(true); b2.onclick = () => askRes && askRes(false);
      const r = Y.video ? picRect(Y.video) : { left: 0, top: 0, width: innerWidth, height: innerHeight };
      askEl.style.left = (r.left + r.width / 2) + 'px'; askEl.style.top = (r.top + r.height / 2) + 'px'; askEl.hidden = false; b1.focus();
    });
  }
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick']) askEl.addEventListener(t, e => e.stopPropagation());
  addEventListener('keydown', e => { if (!askRes) return; if (e.key === 'Escape') { askRes(false); } else if (e.key === 'Enter') { askRes(true); } else return; e.preventDefault(); e.stopImmediatePropagation(); }, true);

  // ---------- cards (through Kotoba Mine) ----------
  const forced = new Set();
  const plainWords = ws => (ws || []).map(x => ({ surface: x.surface, reading: x.reading, base: x.base, baseReading: x.baseReading, pos: x.pos, content: x.content, furi: x.furi, fix: !!x.fix }));
  // every card carries the line's AI breakdown (his rule). No AI breakdown (AI not connected, error, only Google word by word):
  // ask before making the card; in a batch ask once, and "make them anyway" covers the rest
  async function cardBd(i, job) {
    let bd = Y.bd.get(i);
    if (bd && bd.source !== 'google') return { bd };
    if (S.bdBy === 'google') return { bd: bd || null }; // you chose Google word by word, no AI
    let r;
    if (job && job.bdSkip) r = { error: job.bdErr };
    else {
      if (!job) say('Getting the AI breakdown for the card…', 6000);
      r = await Promise.race([bdAsk(i), sleep(BD_LIMIT * 1000).then(() => ({ error: `The AI breakdown took longer than ${BD_LIMIT} s.` })),
        job ? new Promise(res => { job.onSkip = () => res({ error: 'Skipped' }); }) : new Promise(() => {})]);
      if (r.error === 'Skipped') return { cancel: true, skipped: true };
      if (!r.error && (r.translation || (r.chunks && r.chunks.length)) && r.source !== 'google') return { bd: r };
    }
    const fallback = !r.error && r.source === 'google' ? r : (bd || null);
    if (job && job.bdSkip) return { bd: fallback };
    const why = r.error || r.aiError || 'The AI is not connected (only Google word by word worked).';
    const n = job ? job.left : 1;
    jobStep(job, 'ask');
    const ok = await askUser('Unable to create the AI breakdown', `${why}\n\nThe card${n > 1 ? 's' : ''} would have ${fallback ? 'only Google\'s word-by-word breakdown' : 'no breakdown'}. Kotoba Mine's AI companion tab must be open and connected.`,
      n > 1 ? `Make all ${n} cards anyway` : 'Make the card anyway', 'Cancel');
    if (!ok) { if (job) job.stop = true; return { cancel: true }; }
    if (job) { job.bdSkip = true; job.bdErr = why; }
    return { bd: fallback };
  }
  // one AI breakdown request per line; a batch asks for the next lines ahead of time (prefetchBd), so cards don't wait one by one
  const BD_LIMIT = 90;
  // 1.20.6 (his ask): a breakdown that reads a word differently fixes that word in the line, the transcript and the card
  const rfDone = new Set();
  async function fixReadings(i) {
    const bd = Y.bd.get(i), c = Y.cues[i];
    if (!bd || !c || bd.source === 'google' || rfDone.has(c.text)) return;
    rfDone.add(c.text);
    const r = await send({ type: 'mm-readfix', text: c.text, bd });
    if (r.error || !r.words || !Object.keys(r.fixes || {}).length || !Y.cues[i] || Y.cues[i].text !== c.text) return;
    const split = !!(r.fixes && r.fixes.__parse); // 1.22.0: the breakdown also fixed where the words start and end (names too)
    Y.words.set(i, r.words); Y.pitch.delete(i);
    if (split) await statusesFor(i).catch(() => {});
    if (S.ytPitch !== 'off') await pitchFor(i).catch(() => {});
    const row = txRowsEl && txRowsEl.querySelector(`.r[data-i="${i}"]`); if (row) row.replaceWith(txRow(i));
    if (Y.cur === i) render();
  }
  function bdAsk(i) {
    if (Y.bdP.has(i)) return Y.bdP.get(i);
    const txt = k => (Y.cues[k] ? Y.cues[k].text : null), line = Y.cues[i] && Y.cues[i].text;
    const p = send({ type: 'mm-breakdown', sentence: line, before: [txt(i - 1)].filter(Boolean), after: [txt(i + 1)].filter(Boolean) }).then(r => {
      if (!r.error && (r.translation || (r.chunks && r.chunks.length)) && Y.cues[i] && Y.cues[i].text === line) { Y.bd.set(i, r); fixReadings(i); }
      Y.bdP.delete(i); // a good answer now lives in Y.bd; a failed one is asked again next time
      return r;
    });
    Y.bdP.set(i, p); return p;
  }
  function prefetchBd(lines, job) {
    const todo = lines.filter(i => { const b = Y.bd.get(i); return !(b && b.source !== 'google'); });
    if (S.bdBy === 'google' || !todo.length) return;
    job.bdTotal = todo.length; job.bdReady = 0; let k = 0;
    const worker = async () => { while (k < todo.length && !job.stop && !job.bdSkip && Y.qBusy === job) { const i = todo[k++]; await bdAsk(i); job.bdReady = (job.bdReady || 0) + 1; tickJob(); } };
    for (let n = 0; n < 3; n++) worker();
  }
  // ---------- Breakdown subtitles (1.22.0, his ask): the AI breaks down every line, and each breakdown fixes its line ----------
  // (word splits, names, readings: fixReadings), so the subtitles, transcript and cards are right. 3 at a time, from the
  // line you're on to the end, then the start. Click again = stop. Fixes are saved per line text (background readFix).
  let bdRun = null;
  function bdAllShow(only) {
    const bs = only ? [only] : root.querySelectorAll('.bdall');
    for (const b of bs) {
      const j = bdRun;
      b.textContent = j ? `■ Stop · ${j.done}/${j.n}` : '✦ Breakdown subtitles';
      b.classList.toggle('on', !!j);
      b.title = j ? `Breaking down every line with AI: ${j.done} of ${j.n} done${j.fixed ? `, ${j.fixed} fixed` : ''}. Click to stop.` : 'AI breaks down every line and fixes the subtitles with it: where words start and end, names, readings. Lines already broken down are skipped.';
    }
  }
  async function bdAll() {
    if (bdRun) { bdRun.stop = true; return; }
    if (!Y.cues.length) return;
    if (S.bdBy === 'google') { say('Breakdown subtitles needs an AI breakdown (popup › Breakdown by)', 3500); return; }
    const n = Y.cues.length, from = Math.max(0, Y.cur), order = [];
    for (let k = 0; k < n; k++) { const i = (from + k) % n, b = Y.bd.get(i); if (!(b && b.source !== 'google') && /[\u3040-\u30ff\u4e00-\u9fff]/.test(Y.cues[i].text)) order.push(i); }
    if (!order.length) { say('Every line is broken down already', 2200); return; }
    const job = bdRun = { stop: false, done: 0, n: order.length, fixed: 0, fails: 0, err: '' }, vid = Y.vid;
    bdAllShow(); say(`Breaking down ${order.length} lines…`, 1800);
    let k = 0;
    const worker = async () => {
      while (k < order.length && !job.stop && bdRun === job && Y.vid === vid) {
        const i = order[k++], before = Y.words.get(i);
        const r = await bdAsk(i).catch(e => ({ error: e.message }));
        if (r.error || r.source === 'google') { job.fails++; job.err = r.aiError || r.error || job.err; if (job.fails >= 3 && job.fails > job.done) { job.stop = true; job.why = job.err; } }
        else { rfDone.delete(Y.cues[i] && Y.cues[i].text); await fixReadings(i); if (Y.words.get(i) !== before) job.fixed++; }
        job.done++; bdAllShow();
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (bdRun === job) bdRun = null;
    bdAllShow();
    say(job.why ? 'Breakdown subtitles stopped: ' + job.why : job.stop ? `Stopped: ${job.done} of ${job.n} lines broken down` : `Done: ${job.n} lines broken down, ${job.fixed} fixed`, job.why ? 6000 : 3500);
  }
  // the step a batch card is on, with a timer (his ask 1.20.3: see where it's slow or stuck)
  const STEPS = {
    bd: ['Waiting for the AI breakdown', 45, "Is Kotoba Mine's AI companion tab open and connected? (Kotoba Mine › AI)"],
    rec: ['Recording the line audio (the line plays once)', 20, 'The video has to play here: if it is buffering or paused by the site, press play.'],
    ask: ['Waiting for your answer on the video', 1e9, ''],
    wait: ['Paused while you do something (goes on when you stop)', 1e9, ''],
    anki: ['Adding to Anki through Kotoba Mine', 40, 'Is Anki open with AnkiConnect? Kotoba Mine may also be waiting for word audio.'],
  };
  function jobStep(job, step) { if (!job) return; job.step = step; job.stepAt = Date.now(); tickJob(); }
  async function addCard(h, cur, opt = {}) {
    const i = h.i; if (i < 0 || !Y.cues[i]) return { error: 'No line.' };
    let ws = await wordsFor(i); if (!ws) return { error: 'No words.' };
    jobStep(opt.job, 'bd');
    const B = await cardBd(i, opt.job); if (B.skipped) return { error: 'Skipped (it was stuck)', skipped: true }; if (B.cancel) return { error: 'Cancelled', cancelled: true };
    if (B.bd) { await fixReadings(i); ws = Y.words.get(i) || ws; } // the right readings before it goes to Anki
    const gr = opt.grammar, w = h.w || {}; cur = gr ? { word: gr.name, reading: '' } : cur || { word: w.base || w.surface, reading: w.baseReading || '' };
    const target = gr ? spanWords(i, gr.a, gr.b) : ws.map((x, k) => x.content && (x.base || x.surface) === (w.base || w.surface) ? k : -1).filter(k => k >= 0);
    const ctx = async (from, to) => { const out = []; for (let k = from; k < to; k++) if (Y.cues[k]) { const x = await wordsFor(k); if (x && x.length) out.push(plainWords(x)); } return out; };
    const nb = Math.max(0, +S.vnCtxBefore || 0), na = Math.max(0, +S.vnCtxAfter || 0);
    const before = await ctx(Math.max(0, i - nb), i), after = await ctx(i + 1, i + 1 + na);
    let pic = null;
    const c = Y.cues[i], t0 = Math.max(0, lineStart(i) - 0.15), t1 = lineEnd(i) + 0.3;
    const noAudio = S.ytAudio === 'off'; // grammar cards too: the line's audio on the card (1.24.1, his ask), just no audio card types
    let snd = noAudio ? null : clip(t0, t1);
    for (let tries = 0; !snd && !noAudio && tries < 4; tries++) {
      if (opt.job) { await userIdle(opt.job); if (opt.job.stop || opt.job.skip) break; jobStep(opt.job, 'rec'); opt.job.recSlow = Math.round(t1 - t0 + 15); } else say('Recording the line…', 2500);
      snd = await replayClip(t0, t1);
      if (snd && snd.interrupted) { snd = null; if (!opt.job) await userIdle(null); continue; }
      break;
    }
    if (snd && snd.pic) pic = snd.pic; // replayed just now: its middle
    else if (pics.get(i)) pic = await blobURL(pics.get(i)); // kept while the line played
    if (pic == null || pic === '') { const v = Y.video, here = v && v.currentTime >= Y.cues[i].start - 0.5 && v.currentTime <= lineEnd(i) + 0.5; pic = here ? picture() : await frameOf(i); }
    if (opt.job && opt.job.skip) return { error: 'Skipped (it was stuck)', skipped: true };
    jobStep(opt.job, 'anki');
    const key = (cur.word || '') + '|' + c.text, force = forced.has(key);
    const r = await Promise.race([send({ type: 'mm-anki', card: {
      kind: gr ? 'grammar' : 'word', word: cur.word, reading: cur.reading, surface: gr ? '' : w.surface, pos: gr ? '' : w.pos, meaning: gr ? gr.meaning : '', level: gr ? gr.level : '',
      words: plainWords(ws), target, before, after, plain: c.text, translation: (B.bd || {}).translation || '', breakdown: B.bd || null,
      audio: snd ? await wavURL(snd) : '', picture: pic, source: SITE_NAME + ' · ' + (Y.title || 'video'), force } }),
      opt.job ? new Promise(res => { opt.job.onSkip = () => res({ error: 'Skipped (it was stuck)', skipped: true }); }) : new Promise(() => {})]);
    if (r.skipped) return r;
    if (r.dup) { forced.add(key); return { error: `Already in Anki (${r.dup}) · click to add anyway` }; }
    forced.delete(key);
    if (!r.error && r.kana && Object.keys(r.kana).length && Y.cues[i] && Y.cues[i].text === c.text) { // 1.25.2: the card's kana fixed readings: show them here too
      const x = await send({ type: 'mm-words', texts: [c.text] });
      if (x.words && x.words[0]) { Y.words.set(i, x.words[0]); Y.pitch.delete(i); if (S.ytPitch !== 'off') await pitchFor(i).catch(() => {}); const row = txRowsEl && txRowsEl.querySelector(`.r[data-i="${i}"]`); if (row) row.replaceWith(txRow(i)); }
    }
    if (!r.error) { await statusesFor(i); if (Y.cur === i) render(); }
    return r;
  }

  // ---------- B: breakdown of the line (Kotoba Mine's AI breakdown), the chunk with your word marked ----------
  let bdFor = -1, bdWord = null, bdPaused = false, fixT = 0;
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
    clearTimeout(fixT);
    if (bdEl.hidden) return;
    bdEl.hidden = true; bdEl.textContent = ''; bdFor = -1; bdWord = null; Y.bdPos = null;
    if (bdPaused) { bdPaused = false; const v = Y.video; if (v && v.paused && !Y.busy) v.play().catch(() => {}); }
  }
  // drag the breakdown by any empty part of it (his ask, 1.20.0); it stays where you put it until it closes
  { let d = null;
    bdEl.addEventListener('pointerdown', e => {
      const t = e.composedPath()[0];
      if (e.button !== 0 || !(t === bdEl || (t.closest && t.closest('.bdtop'))) || (t.closest && t.closest('button, a, input, select'))) return; // by its top row or empty edge (text stays selectable)
      e.preventDefault();
      const r = bdEl.getBoundingClientRect(); d = { x: e.clientX, y: e.clientY, cx: r.left + r.width / 2, top: r.top, moved: false };
      try { bdEl.setPointerCapture(e.pointerId); } catch {}
    });
    bdEl.addEventListener('pointermove', e => {
      if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 5) return;
      d.moved = true; bdEl.classList.add('drag'); if (Card && Card.open) Card.hide();
      Y.bdPos = { x: d.cx + dx, y: d.top + dy }; place();
    });
    bdEl.addEventListener('pointerup', e => { if (!d) return; try { bdEl.releasePointerCapture(e.pointerId); } catch {} bdEl.classList.remove('drag'); d = null; });
    bdEl.addEventListener('dblclick', e => { const t = e.composedPath()[0]; if (t.closest && t.closest('button, .w, td.c')) return; Y.bdPos = null; place(); }); // double-click: back to its place
  }
  // a click anywhere outside our things closes the breakdown
  document.addEventListener('mousedown', e => { if (bdEl.hidden || e.composedPath().includes(host)) return; closeBd(); }, true);
  // ▶ Replay: hear the line again while the breakdown stays open (S does the same)
  function bdReplayBtn(i) {
    const b = el('button', 'rp', '▶ Replay'); b.type = 'button'; b.title = 'Play this line again (' + KMKeys.short(S.keys, 'ytReplay') + ')';
    b.onclick = e => { e.stopPropagation(); bdReplay(i); };
    return b;
  }
  // per-line timing (his ask): this line's start / end earlier or later by 0.1 s, saved per video (storage.local ytLineFix {vid: {i: [start, end]}})
  const fmtD = d => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d).toFixed(1) + ' s';
  function bdTop(i) {
    const top = el('div', 'bdtop'); top.appendChild(bdReplayBtn(i));
    const lt = el('span', 'lt'); lt.title = 'This line only: start / end earlier (−) or later (+). Saved for this video; the line plays again after a change.';
    const part = (lab, w) => {
      const g = el('span', 'ltg'), out = el('output', null, fmtD((Y.fix[i] || [0, 0])[w]));
      const m = el('button', 'ltb', '−'), p = el('button', 'ltb', '+'); m.type = p.type = 'button';
      m.title = lab + ' 0.1 s earlier'; p.title = lab + ' 0.1 s later';
      m.onclick = e => { e.stopPropagation(); lineFix(i, w, -0.1); }; p.onclick = e => { e.stopPropagation(); lineFix(i, w, 0.1); };
      g.append(el('span', 'ltl', lab), m, out, p); return g;
    };
    lt.append(part('Start', 0), part('End', 1));
    const f = Y.fix[i]; if (f && (f[0] || f[1])) { const z = el('button', 'ltb rs', 'Reset'); z.type = 'button'; z.title = "Back to YouTube's timing for this line"; z.onclick = e => { e.stopPropagation(); lineFix(i, 0, -f[0]); lineFix(i, 1, -(Y.fix[i] || [0, 0])[1]); }; lt.appendChild(z); }
    top.appendChild(lt);
    return top;
  }
  function lineFix(i, w, d, quiet) {
    const c = Y.cues[i]; if (!c) return;
    const f = Y.fix[i] = (Y.fix[i] || [0, 0]).slice();
    const want = Math.round(Math.max(-3, Math.min(3, f[w] + d)) * 10) / 10; let dd = want - f[w];
    if (!dd) return;
    if (w === 0) { const prev = Y.cues[i - 1], lo = prev ? prev.start + 0.05 : 0; const ns = Math.min(c.end - 0.2, Math.max(lo, c.start + dd)); dd = Math.round((ns - c.start) * 100) / 100; c.start = ns; }
    else { const ne = Math.max(c.start + 0.2, c.end + dd); dd = Math.round((ne - c.end) * 100) / 100; c.end = ne; }
    f[w] = Math.round((f[w] + dd) * 10) / 10;
    if (!f[0] && !f[1]) delete Y.fix[i];
    Y.enMap.delete(i); Y.cur = -2;
    if (quiet) return;
    const vid = Y.vid, mine = Y.fix;
    chrome.storage.local.get('ytLineFix').then(({ ytLineFix: all = {} }) => { delete all[vid]; if (Object.keys(mine).length) all[vid] = mine; const ks = Object.keys(all); while (ks.length > 300) delete all[ks.shift()]; return chrome.storage.local.set({ ytLineFix: all }); }).catch(() => {});
    if (!bdEl.hidden && bdFor === i) { const old = bdEl.querySelector('.bdtop'); if (old) old.replaceWith(bdTop(i)); place(); }
    if (txBuilt && !txEl.hidden) txRefresh();
    clearTimeout(fixT); fixT = setTimeout(() => bdReplay(i), 450); // hear the change
  }
  function bdReplay(i) {
    if (i < 0 || !Y.cues[i]) return;
    playLine(i); // once: it stops at the end of the line, and closing the breakdown goes on from there
    const b = bdEl.querySelector('.rp'); if (b) { b.classList.add('on'); clearTimeout(b.__t); b.__t = setTimeout(() => b.classList.remove('on'), Math.max(600, (Y.cues[i].end - Y.cues[i].start) * 1000 + 300)); }
  }
  async function showBd(i, word) {
    if (i < 0 || !Y.cues[i]) return;
    QT.close('breakdown');
    const v = Y.video; if (v && !v.paused) { v.pause(); bdPaused = true; } else if (Y.pausedByUs) { Y.pausedByUs = false; bdPaused = true; } // the video waits while it's open
    bdFor = i; bdWord = word || null; bdEl.hidden = false; bdEl.textContent = '';
    const x = el('button', 'x', '✕'); x.title = 'Close (B / Esc)'; x.onclick = e => { e.stopPropagation(); closeBd(); };
    bdEl.append(x, bdTop(i));
    if (!Y.bd.has(i)) {
      const wait = el('div', 'hint busy', 'Breaking down…'); bdEl.appendChild(wait); place();
      const txt = k => (Y.cues[k] ? Y.cues[k].text : null);
      const ask = { sentence: Y.cues[i].text, before: [txt(i - 1)].filter(Boolean), after: [txt(i + 1)].filter(Boolean) };
      let got = false; // 1.16: the translation from a quick model shows first, the word by word fills in after it
      send({ type: 'mm-quick', ...ask }).then(q => {
        if (got || bdFor !== i || !q || !q.translation || !wait.isConnected) return;
        const r = el('div', 'row'); r.appendChild(el('span', 'lab', 'T')); r.appendChild(document.createTextNode(q.translation));
        wait.replaceWith(r); r.after(el('div', 'hint busy', 'Adding the word by word…')); place();
      });
      const r = await send({ type: 'mm-breakdown', ...ask }); got = true;
      if (bdFor !== i) return;
      if (r.error || !(r.translation || (r.chunks && r.chunks.length))) { bdEl.textContent = ''; bdEl.append(x, bdTop(i), el('div', 'err', r.error || 'No breakdown.')); place(); return; }
      Y.bd.set(i, r);
    }
    fixReadings(i);
    drawBd(i, x);
  }
  // the note, then the AI's Parts / Pattern toggles for a grammar chunk (1.17, his ask; lib/forms.js Forms.deep)
  // (in a full-width row under the chunk, so they don't squeeze into the narrow note column)
  function deepRow(t, c, cols) { const h = typeof Forms !== 'undefined' ? Forms.deep(c, undefined, 'bd-form') : ''; if (!h) return; const tr = el('tr', 'tg'), td = el('td'); td.colSpan = cols; td.innerHTML = h; tr.appendChild(td); t.appendChild(tr); return tr; }
  async function drawBd(i, x) {
    const d = Y.bd.get(i); bdEl.textContent = ''; bdEl.append(x, bdTop(i));
    const row = (lab, val) => { if (!val) return; const e = el('div', 'row'); e.appendChild(el('span', 'lab', lab)); e.appendChild(document.createTextNode(val)); bdEl.appendChild(e); };
    row('T', d.translation); row('L', d.literal);
    const cells = [];
    if (d.chunks && d.chunks.length) {
      const t = el('table'), want = bdWord ? [bdWord.surface, bdWord.base].filter(Boolean) : [];
      let hit = false;
      for (const c of d.chunks) {
        const tr = el('tr'), cc = el('td', 'c', c.chunk); cells.push([cc, c.chunk]);
        if (!hit && want.some(w => c.chunk && c.chunk.includes(w))) { tr.classList.add('hit'); hit = true; }
        tr.append(cc, el('td', null, c.meaning || ''), el('td', 'n', c.explanation || '')); t.appendChild(tr); { const g = deepRow(t, c, 3); if (g && tr.classList.contains('hit')) g.classList.add('hit'); if (g) if (typeof Forms !== 'undefined' && Forms.lazy) Forms.lazy(g, c, async c => { const r = await send({ type: 'mm-deep', chunk: c.chunk, sentence: Y.cues[i] ? Y.cues[i].text : c.chunk, name: c.gram }); if (r.error) throw new Error(r.error); return r; }, undefined, 'bd-form'); }
      }
      bdEl.appendChild(t);
      const gb = typeof Forms !== 'undefined' && Forms.grammarButton && Forms.grammarButton(t, 'gram-all'); if (gb) bdEl.appendChild(gb);
    }
    row('N', d.nuance);
    if (d.source === 'google') bdEl.appendChild(el('div', 'hint', d.aiError ? 'AI breakdown failed (' + d.aiError + '), so this is word by word from Google.' : 'Word by word from Google (no AI). Set up another breakdown in Kotoba Web settings.'));
    place();
    if (!cells.length) return;
    // the chunks get furigana, pitch colours, underlines and the hover dictionary, like the line
    const wr = await send({ type: 'mm-words', texts: cells.map(c => c[1]) });
    if (wr.error || !wr.words || bdFor !== i) return;
    // the line's reading fixes (1.20.6) apply to its chunks too
    const fx = new Map((Y.words.get(i) || []).filter(w => w.fix).map(w => [w.surface, w.reading]));
    if (fx.size) wr.words = wr.words.map(ws => (ws || []).map(w => fx.has(w.surface) ? { ...w, reading: fx.get(w.surface), furi: [[w.surface, fx.get(w.surface)]], fix: true } : w));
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
    if (!pinned) overT = Card.intent(s, () => { hover = null; bdEl.querySelectorAll('.hot').forEach(q => q.classList.remove('hot')); s.classList.add('hot'); Card.show(s, w, cell.__sts[+s.dataset.k], false); }, popMs(false), e);
  });
  bdEl.addEventListener('mouseleave', () => { clearTimeout(overT); if (!pinned && Card && Card.open && !Card.hovered) Card.hideLater(Card.aiming() ? 700 : 350); });
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel']) bdEl.addEventListener(t, e => e.stopPropagation(), { passive: true }); // not YouTube's play / pause

  // ---------- every line at once: words, statuses, and which unknown words are really names / sounds / fillers ----------
  // a word counts as ignored: IGNORED in Migaku / Kotoba Mine, an interjection or filler (part of speech), or the AI said name / sound / cry
  function effSt(w, st) {
    if (!w || !w.content) return null;
    if (st === 'IGNORED') return 'IGNORED';
    if (/感動詞|フィラー/.test(w.pos || '')) return 'IGNORED';
    if (S.ytNoiseSkip !== false && st !== 'KNOWN' && st !== 'LEARNING' && (Y.noise.skip[w.base || w.surface] || Y.noise.skip[w.surface] || localNoise(w))) return 'IGNORED';
    return st || null;
  }
  const localNoise = w => KMNoise.local(w); // lib/noise.js: names and sounds found without AI
  const noiseOf = w => Y.noise.skip[w.base || w.surface] || Y.noise.skip[w.surface] || localNoise(w);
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
        if (S.ytNoiseSkip !== false) await noiseAsk(my, S.ytNoiseAI === true);
      } while (Y.prepAgain && my === loading);
    } finally { Y.prepping = false; }
  }
  async function noiseAsk(my, useAI) {
    const key = noiseKey(), all = (await chrome.storage.local.get('ytNoise')).ytNoise || {};
    const saved = all[key] || { skip: {}, asked: [] };
    Y.noise = { skip: { ...saved.skip }, asked: saved.asked.slice() };
    const asked = new Set(Y.noise.asked), ask = new Map();
    Y.cues.forEach((c, i) => { const ws = Y.words.get(i) || [], st = Y.stats.get(i) || []; ws.forEach((w, k) => { const b = w.base || w.surface; if (w.content && st[k] === 'NEW' && !asked.has(b) && !ask.has(b) && !/感動詞|フィラー/.test(w.pos || '') && !localNoise(w)) ask.set(b, c.text); }); });
    showStats(); txRefresh(); if (Y.cur >= 0) render(); // the free scan (and what the AI said before) shows at once
    if (!useAI) return;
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
    if (en) box.textContent = en; else { box.append('No English for this line. '); const b = el('button', 'lk', 'Break it down (' + KMKeys.short(S.keys, 'ytBd') + ')'); b.type = 'button'; b.dataset.bd = i; box.appendChild(b); }
    row.querySelector('.b').appendChild(box);
  }
  function txOpt(label, node, title) { const l = el('label', 'op'); if (title) l.title = title; l.append(node, ' ' + label); return l; }
  function buildTx() {
    txEl.textContent = '';
    const x = el('button', 'x', '✕'); x.title = 'Close (' + KMKeys.short(S.keys, 'ytTx') + ')'; x.onclick = () => setS({ ytTranscript: false });
    const sync = el('button', 'sync'); sync.type = 'button'; sync.onclick = () => setSync(!Y.sync);
    const tabs = el('div', 'tabs');
    for (const [id, label, tip] of [['transcript', 'Transcript', 'Every line of the video'], ['mine', 'Mine', 'New words in this video, each with its best line to mine'], ['queue', 'Queue', 'Words waiting to become cards (' + KMKeys.short(S.keys, 'queue') + ' adds the word under the mouse)']]) {
      const b = el('button', 'tab', label); b.type = 'button'; b.dataset.tab = id; b.title = tip; if (id === 'queue') b.append(' ', el('span', 'qn')); b.onclick = () => setTab(id); tabs.appendChild(b);
    }
    const subrow = el('div', 'subrow'); subrow.append(el('div', 'sub', `${Y.track ? Y.track.how : ''} · ${Y.cues.length} lines${Y.enTrack ? ' · ' + Y.enTrack.how : ''}`), sync);
    const hd = el('div', 'hd'); hd.append(tabs, subrow);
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
    const skip = el('input'); skip.type = 'checkbox'; skip.className = 'sk'; skip.checked = S.ytNoiseSkip !== false; skip.onchange = () => setS({ ytNoiseSkip: skip.checked });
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
    const bda = el('button', 'runbtn bdall'); bda.type = 'button'; bda.onclick = () => bdAll(); bdAllShow(bda);
    tb.append(sel, q, txOpt('Skip names & sounds', skip, 'Names, sound effects and cries are not underlined and don\'t count. Found without AI; turn on "Also ask AI" in the 字 menu for the rest.'), testL, runW, bda);
    txNoteEl = el('div', 'fnote'); // (not 'fn': that's a function word)
    txRowsEl = el('div', 'rows');
    const off = () => { if (Y.sync) setSync(false); }; // you scrolled yourself: stop following
    txRowsEl.addEventListener('wheel', off, { passive: true }); txRowsEl.addEventListener('touchmove', off, { passive: true });
    txRowsEl.addEventListener('mousedown', e => { if (e.target === txRowsEl) off(); });
    const f = document.createDocumentFragment(); Y.cues.forEach((c, i) => f.appendChild(txRow(i))); txRowsEl.appendChild(f);
    mineEl = el('div', 'pane mine'); queueEl = el('div', 'pane queue'); paneHover(mineEl); paneHover(queueEl);
    txEl.append(x, hd, tb, txNoteEl, txRowsEl, mineEl, queueEl); txBuilt = true;
    setSync(Y.sync); applyFilter(); runShow(); qCount(); showTab();
    txRowsEl.addEventListener('mouseover', e => {
      const w0 = e.target.closest && e.target.closest('.w'), row = w0 && w0.closest('.r'); if (!row) return;
      const i = +row.dataset.i, k = +w0.dataset.k, w = (Y.words.get(i) || [])[k]; if (!w || !w.content) return;
      clearTimeout(overT); Card.cancelHide();
      if (!pinned && !(hover && hover.s === w0 && Card.open)) { const h = pend = { s: w0, w, k, i, tx: true }; overT = Card.intent(w0, () => openCard(h), popMs(true), e); }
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
    if (Y.run && !Y.run.fixed && (Y.run.filter !== S.ytLineFilter || Y.run.q !== Y.txQuery)) endRun();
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
      if (curTab() === 'mine') renderMine(); else if (curTab() === 'queue' && !Y.qBusy) renderQueue();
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
  // ---------- Mine and Queue tabs (like Kotoba Mine's): new words with their best line, a queue that becomes cards ----------
  let mineEl = null, queueEl = null;
  const curTab = () => ['mine', 'queue'].includes(S.ytTxTab) ? S.ytTxTab : 'transcript';
  function setTab(id) { S.ytTxTab = id; setS({ ytTxTab: id }); showTab(); }
  function showTab() {
    if (!txBuilt) return;
    const t = curTab(); txEl.dataset.tab = t;
    txEl.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    if (t === 'mine') renderMine(); else if (t === 'queue') renderQueue(); else txFollow(true);
  }
  const wkey = w => w.base || w.surface;
  const isNewSt = st => st === 'NEW' || st === 'UNKNOWN';
  // a word worth a card: not a name, number, pronoun, suffix, filler or a lone kana
  function mineable(w) {
    if (!w || !w.content) return false;
    const b = wkey(w);
    if (w.pos === '名詞' && /^(固有名詞|数|代名詞|非自立|接尾)$/.test(w.pd || '')) return false;
    if (/^(感動詞|フィラー|接頭詞|記号)$/.test(w.pos || '')) return false;
    return !/^[぀-ヿー]$/.test(b) && /[぀-ヿ一-鿿]/.test(b);
  }
  function posGroup(w) { if (w.pd === '形容動詞語幹') return 'adj'; const p = w.pos || ''; return p === '名詞' ? 'noun' : p === '動詞' ? 'verb' : /^形容/.test(p) ? 'adj' : p === '副詞' ? 'adv' : 'other'; }
  const POSN = { noun: 'noun', verb: 'verb', adj: 'adj', adv: 'adverb', other: 'other' };
  const isKata = w => /^[゠-ヿー・]+$/.test(w.surface) || /^[゠-ヿー・]+$/.test(w.base || '');
  const LV = [['N5', 800], ['N4', 1500], ['N3', 3750], ['N2', 6000], ['N1', 10000]];
  const lvOf = r => { if (r == null) return 'rare'; for (const [l, n] of LV) if (r <= n) return l; return 'rare'; };
  // "recommended sentence": 3–8 words, no filler, no names in brackets or sound effects
  function recLine(i) {
    const c = Y.cues[i], ws = Y.words.get(i);
    if (!ws || /[\[\(（【♪〈《]/.test(c.text) || ws.some(w => /^(感動詞|フィラー)$/.test(w.pos || ''))) return 0;
    const n = ws.filter(w => /[぀-ヿ一-鿿]/.test(w.surface) && w.pos !== '記号').length;
    return n >= 3 && n <= 8 ? n : 0;
  }
  // words of a line you don't know yet (unk: also learning → i+N) and the new ones worth mining (fresh)
  function lineInfo(i) {
    const ws = Y.words.get(i); if (!ws || !Y.stats.has(i)) return null;
    const st = effList(i), unk = new Map(), fresh = new Map();
    ws.forEach((w, k) => {
      const e = st[k]; if (!w.content || !e || e === 'IGNORED' || e === 'KNOWN') return;
      const key = wkey(w); if (!unk.has(key)) unk.set(key, k);
      if (isNewSt(e) && mineable(w) && !fresh.has(key)) fresh.set(key, k);
    });
    return { unk, fresh };
  }
  function mineData() {
    const ents = new Map(), lines = [];
    Y.cues.forEach((c, i) => {
      const l = lines[i] = lineInfo(i); if (!l) return;
      for (const [key, k] of l.fresh) { let e = ents.get(key); if (!e) ents.set(key, e = { key, w: Y.words.get(i)[k], cues: [] }); e.cues.push(i); }
    });
    return { ents: [...ents.values()], lines };
  }
  const lineScore = (unk, rn) => -unk * 50 + (rn ? (rn <= 6 ? 30 : 15) : 0);
  const MF0 = { rec: true, newN: [1], pos: [], posX: [], lv: [], lvX: [], kata: 0, sort: 'best' };
  function mf() { const f = { ...MF0, ...(S.ytMineF || {}) }; for (const k of ['newN', 'pos', 'posX', 'lv', 'lvX']) f[k] = Array.isArray(f[k]) ? f[k].slice() : []; return f; }
  function saveF(F) { S.ytMineF = F; setS({ ytMineF: F }); renderMine(); }
  function mineShown(F, md) {
    const out = [];
    for (const e of md.ents) {
      const pos = posGroup(e.w), rank = Y.rank.get(e.key), lv = lvOf(rank);
      if (F.pos.length && !F.pos.includes(pos)) continue;
      if (F.posX.includes(pos)) continue;
      if (F.kata && (F.kata > 0) !== isKata(e.w)) continue;
      if (Y.rankOk) { if (F.lv.length && !F.lv.includes(lv)) continue; if (F.lvX.includes(lv)) continue; }
      let best = null;
      for (const i of e.cues) {
        const l = md.lines[i], unk = l.unk.size;
        if (F.newN.length && !F.newN.includes(Math.min(unk, 3))) continue;
        const rn = recLine(i); if (F.rec && !rn) continue;
        const score = lineScore(unk, rn);
        if (!best || score > best.score) best = { i, k: l.fresh.get(e.key), unk, score };
      }
      if (best) out.push({ ent: e, ...best, pos, rank, lv });
    }
    const by = { best: (a, b) => a.unk - b.unk || b.score - a.score || b.ent.cues.length - a.ent.cues.length,
      common: (a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9), count: (a, b) => b.ent.cues.length - a.ent.cues.length || (a.rank ?? 1e9) - (b.rank ?? 1e9), time: (a, b) => a.i - b.i };
    return out.sort(by[F.sort] || by.best);
  }
  // levels: frequency ranks from Kotoba Mine's frequency list (0.41+), once per video
  async function askRanks(md) {
    if (Y.rankAsking) return; Y.rankAsking = true;
    try {
      const want = md.ents.map(e => e.key).filter(k => !Y.rank.has(k));
      if (!want.length) { if (Y.rankOk == null) Y.rankOk = false; return; }
      const r = await send({ type: 'mm-freq', words: want });
      if (r.error || !r.ranks) { Y.rankOk = false; return; }
      want.forEach((k, n) => Y.rank.set(k, r.ranks[n])); Y.rankOk = true; Y.rankDict = r.dict || '';
    } finally { Y.rankAsking = false; }
  }
  // short English gloss (first sense, a few words), quiet: it doesn't count as a lookup
  function glossText(g) { const out = []; const walk = x => { if (x == null) return; if (typeof x === 'string') out.push(x); else if (Array.isArray(x)) x.forEach(walk); else if (typeof x === 'object' && x.tag !== 'img' && x.type !== 'image') walk(x.content ?? x.text); }; walk(g); return out.join('\n'); }
  function shortEn(en) {
    if (!en || !en.length) return '';
    const txt = glossText(en[0].g).split('\n').map(s => s.trim()).filter(Boolean);
    let f = txt.find(s => /[a-z]/i.test(s) && !/^[\[(（]/.test(s)) || txt[0] || '';
    f = f.replace(/^\d+[.)]\s*/, '').split(/[;；]/)[0].replace(/\(.*?\)/g, '').trim();
    return f.split(/\s+/).slice(0, 5).join(' ');
  }
  async function fillGloss(box) {
    const els = [...box.querySelectorAll('.mean[data-gk]')].slice(0, 80);
    for (let n = 0; n < els.length; n += 6) {
      await Promise.all(els.slice(n, n + 6).map(async m => {
        const key = m.dataset.gk;
        if (!Y.gloss.has(key)) { const r = await send({ type: 'mm-lookup', word: key, reading: m.dataset.gr || '', quiet: true }); Y.gloss.set(key, r && !r.error ? shortEn(r.en) : ''); }
        m.textContent = Y.gloss.get(key) || '';
      }));
      if (!box.isConnected) return;
    }
  }
  const btn = (label, cls, fn, title) => { const b = el('button', cls, label); b.type = 'button'; if (title) b.title = title; if (fn) b.onclick = e => { e.stopPropagation(); fn(b, e); }; return b; };
  const badge = (t, cls, title) => { const b = el('span', 'bdg' + (cls ? ' ' + cls : ''), t); if (title) b.title = title; return b; };
  function wordLabel(w, key) {
    const s = el('span', 'mw'); s.lang = 'ja';
    const b = w ? wkey(w) : key, rd = w && (w.baseReading || w.reading);
    s.append(b); if (rd && /[一-鿿々]/.test(b) && JA.kataToHira(rd) !== b) s.appendChild(el('span', 'rd', JA.kataToHira(rd)));
    return s;
  }
  // a line with the word to mine marked; hover = dictionary, click = play it once
  function lineNode(i, k) {
    const n = el('div', 'mline'); n.lang = 'ja'; n.dataset.li = i;
    const ws = Y.words.get(i);
    if (ws) n.appendChild(wordsNode(ws, effList(i), Y.pitch.get(i) || [])); else n.textContent = Y.cues[i].text;
    const t = n.querySelector(`.w[data-k="${k}"]`); if (t) t.classList.add('tgt');
    n.prepend(el('span', 'tm', clock(Y.cues[i].start)));
    return n;
  }
  function paneHover(pane) {
    pane.addEventListener('mouseover', e => {
      const w0 = e.target.closest && e.target.closest('.w'), ln = w0 && w0.closest('[data-li]'); if (!ln) return;
      const i = +ln.dataset.li, k = +w0.dataset.k, w = (Y.words.get(i) || [])[k]; if (!w || !w.content) return;
      clearTimeout(overT); Card.cancelHide();
      if (!pinned && !(hover && hover.s === w0 && Card.open)) { const h = pend = { s: w0, w, k, i, tx: true }; overT = Card.intent(w0, () => openCard(h), popMs(true), e); }
    });
    pane.addEventListener('mouseleave', () => { clearTimeout(overT); if (!pinned && Card && Card.open && !Card.hovered) Card.hideLater(Card.aiming() ? 700 : 350); });
    pane.addEventListener('click', e => {
      const ln = e.target.closest('[data-li]'); if (!ln || e.target.closest('button')) return;
      const w0 = e.target.closest('.w'), hr = e.target.closest('.hrow');
      if (hr) { // Recently made: click a word = its card stays open (the line plays from the transcript or ▶ Listen)
        const i = +ln.dataset.li, k = w0 ? +w0.dataset.k : NaN, w = (Y.words.get(i) || [])[k];
        if (w && w.content) { clearTimeout(overT); pinned = false; openCard({ s: w0, w, k, i, tx: true }, true); }
        return;
      }
      if (Y.run) endRun(); playLine(+ln.dataset.li);
    });
  }
  function paneFrame(pane) {
    const keep = pane.scrollTop;
    pane.textContent = '';
    const head = el('div', 'ph'), list = el('div', 'pl'); pane.append(head, list);
    return { head, list, keep };
  }
  // Words / Grammar switch on top of the Mine tab (his ask, 1.24)
  function mineView(head) {
    const v = el('div', 'mview'), g = S.ytMineView === 'grammar';
    const set = to => { S.ytMineView = to; setS({ ytMineView: to }); renderMine(); };
    v.append(btn('Words', 'sb' + (g ? '' : ' on'), () => set('words'), 'New words to mine'), btn('Grammar', 'sb' + (g ? ' on' : ''), () => set('grammar'), 'Grammar points (N5–N1) used in this video'));
    head.appendChild(v);
  }
  function renderMine() {
    if (!mineEl || curTab() !== 'mine') return;
    const { head, list, keep } = paneFrame(mineEl);
    mineView(head);
    const c = comprehension();
    if (!c.ready) { head.appendChild(el('div', 'hint', 'Counting which words you know…')); return; }
    if (S.ytMineView === 'grammar') { renderGrammar(head, list, keep); return; }
    const md = mineData(), F = mf(), shown = Y.mineShown = mineShown(F, md);
    if (Y.rankOk == null && !Y.rankAsking) askRanks(md).then(() => renderMine());
    const sum = el('div', 'sum'); sum.append(el('b', 'big', pct(c.known, c.tot) + '%'), ' of words known ', el('span', 'hint', `(${pct(c.known + c.learning, c.tot)}% with learning)`));
    const i1w = md.ents.filter(e => e.cues.some(i => md.lines[i].unk.size === 1)).length;
    head.append(sum, el('div', 'hint', `${md.ents.length} new words · ${i1w} with an i+1 line · ${c.i1} i+1 lines`));
    // filters: chips like Kotoba Mine's (word type and level: once = only these, twice = hide these, three times = off)
    const det = el('details', 'mf'); det.open = Y.mfOpen !== false; det.ontoggle = () => { Y.mfOpen = det.open; };
    const nOn = (F.rec ? 1 : 0) + F.newN.length + F.pos.length + F.posX.length + F.lv.length + F.lvX.length + (F.kata ? 1 : 0);
    det.appendChild(el('summary', null, `Filters${nOn ? ' (' + nOn + ')' : ''}`));
    const tri = (inc, exc, v) => inc.includes(v) ? 1 : exc.includes(v) ? -1 : 0;
    const flip = (g, v) => { if (g === 'rec') F.rec = !F.rec; else if (g === 'kata') F.kata = F.kata === 0 ? 1 : F.kata === 1 ? -1 : 0;
      else if (g === 'pos' || g === 'lv') { const inc = F[g], exc = F[g + 'X'], a = inc.indexOf(v), b = exc.indexOf(v); if (a >= 0) { inc.splice(a, 1); exc.push(v); } else if (b >= 0) exc.splice(b, 1); else inc.push(v); }
      else { const a = F[g], j = a.indexOf(v); j >= 0 ? a.splice(j, 1) : a.push(v); }
      saveF(F); };
    const chip = (g, v, label, on, tip) => btn(label, 'chip' + (on === -1 ? ' off' : on ? ' on' : ''), () => flip(g, v), tip);
    const row = (lab, ...kids) => { const r = el('div', 'mfr'), c = el('div', 'chs'); c.append(...kids.filter(Boolean)); r.append(el('span', 'lab', lab), c); det.appendChild(r); };
    const TRI = 'Click: only these (green) · again: hide these (red) · again: off';
    row('Sentences', chip('rec', 1, '★ Recommended', F.rec, 'Lines of 3–8 words with no filler, names in brackets or sound effects'),
      chip('newN', 1, 'i+1', F.newN.includes(1), 'Lines with exactly one word you don\'t know'), chip('newN', 2, 'i+2', F.newN.includes(2), 'Lines with two words you don\'t know'), chip('newN', 3, 'i+3+', F.newN.includes(3), 'Lines with three or more'));
    row('Word type', ...Object.entries({ noun: 'Nouns', verb: 'Verbs', adj: 'Adjectives', adv: 'Adverbs', other: 'Other' }).map(([v, l]) => chip('pos', v, l, tri(F.pos, F.posX, v), TRI)),
      chip('kata', 1, 'Katakana', F.kata, 'Words written only in katakana (mostly loanwords). ' + TRI));
    row('Level', ...(Y.rankOk ? ['N5', 'N4', 'N3', 'N2', 'N1', 'rare'].map(v => chip('lv', v, v === 'rare' ? 'Rarer' : v, tri(F.lv, F.lvX, v), (v === 'rare' ? 'Ranked past 10,000 (or not in the list)' : `About ${v}, by frequency rank`) + (Y.rankDict ? ' (' + Y.rankDict + ')' : '') + '. ' + TRI))
      : [el('span', 'hint', Y.rankOk === false ? 'Add a frequency list in Kotoba Mine (Dictionaries) to filter by level.' : 'Loading levels…')]));
    const sort = el('select'); for (const [v, l] of [['best', 'Best sentence first'], ['common', 'Most common word first'], ['count', 'Most times in video'], ['time', 'Order in video']]) { const o = el('option', null, l); o.value = v; sort.appendChild(o); }
    sort.value = F.sort; sort.onchange = () => { F.sort = sort.value; saveF(F); };
    row('Sort', sort, nOn ? btn('Clear filters', 'lk', () => saveF({ ...F, rec: false, newN: [], pos: [], posX: [], lv: [], lvX: [], kata: 0 })) : null,
      btn('Recommended preset', 'lk', () => saveF({ ...MF0 }), '★ Recommended + i+1'));
    head.appendChild(det);
    const act = el('div', 'mact'); act.append(el('b', null, String(shown.length)), ` of ${md.ents.length} new words`);
    const todo = shown.filter(x => !Y.queue.some(q => q.key === x.ent.key)).slice(0, 50);
    if (todo.length) act.appendChild(btn(`Queue ${todo.length}`, 'sb', () => { for (const x of todo) queueAdd(x.ent.key, x.i, x.k, true); say(`Queued ${todo.length} word${todo.length === 1 ? '' : 's'}`, 2000); renderMine(); }, 'Add these words (up to 50) to the Queue'));
    head.appendChild(act);
    const LIMIT = 150;
    shown.slice(0, LIMIT).forEach((x, n) => {
      const r = el('div', 'mrow'); r.dataset.n = n;
      const top = el('div', 'mtop'), tags = el('div', 'mtags'), bs = el('div', 'mbtn');
      tags.append(...[wordLabel(x.ent.w), badge('i+' + x.unk, x.unk === 1 ? 'i1' : 'i2'), badge(POSN[x.pos]),
        Y.rankOk ? badge(x.rank != null ? '#' + x.rank.toLocaleString() + (x.lv !== 'rare' ? ' · ' + x.lv : '') : 'rare', '', 'Frequency rank') : null,
        x.ent.cues.length > 1 ? badge('×' + x.ent.cues.length, '', `Said in ${x.ent.cues.length} lines of this video`) : null].filter(Boolean));
      const queued = Y.queue.some(q => q.key === x.ent.key);
      const qb = btn(queued ? '✓ Queued' : '+ Queue', 'sb', b => { if (queueAdd(x.ent.key, x.i, x.k)) { b.textContent = '✓ Queued'; b.disabled = true; } }, 'Add to the Queue (' + KMKeys.short(S.keys, 'queue') + ' on a word does the same)'); qb.disabled = queued;
      const cb = btn('Card', 'sb pri', async b => { b.disabled = true; b.textContent = 'Making…'; const r2 = await addCard({ i: x.i, k: x.k, w: Y.words.get(x.i)[x.k] }); b.disabled = false; b.textContent = r2.cancelled ? 'Card' : r2.error ? (/Already in Anki/.test(r2.error) ? 'In Anki · again?' : 'Failed') : '✓ Added'; if (r2.error) b.title = r2.error; }, 'Make a card for this word from this line');
      bs.append(qb, cb); top.append(tags, bs);
      const mean = el('div', 'mean'); mean.dataset.gk = x.ent.key; mean.dataset.gr = x.ent.w.baseReading || '';
      r.append(top, mean, lineNode(x.i, x.k)); list.appendChild(r);
    });
    if (!shown.length) list.appendChild(el('div', 'hint pad', md.ents.length ? 'No words match these filters. Try turning some off.' : 'No new words in this video. Nice!'));
    if (shown.length > LIMIT) list.appendChild(el('div', 'hint pad', `Showing the first ${LIMIT}. Narrow the filters to see the rest.`));
    mineEl.scrollTop = keep; fillGloss(list);
  }

  // ---------- grammar points (Kotoba Mine's N5–N1 list): patterns at once, "Check with AI" once per video (saved) ----------
  // Every point shows, known or not (grammar never counts as an unknown word: i+1 still means one new WORD).
  // Points you marked "I know this" in Kotoba Mine are greyed out (not Migaku). A card = sentence cloze over the grammar part.
  const gKey = () => SITE + ':' + Y.vid;
  async function loadGrammar(ai) {
    if (Y.gramBusy) return;
    const key = gKey(), lines = Y.cues.map(c => c.text);
    Y.gramBusy = { ai, at: Date.now() }; if (ai) renderMine();
    const r = await send({ type: ai ? 'mm-grammar-ai' : 'mm-grammar', lines, key });
    Y.gramBusy = null;
    if (key !== gKey()) return;
    if (r.error) { if (ai && Y.gram) Y.gram.err = r.error; else Y.gram = { err: r.error, points: [], known: [] }; }
    else Y.gram = { ...r, known: new Set(r.known || []), err: '' };
    renderMine();
  }
  const GF0 = { lv: [], rec: false, newN: [], sort: 'level', known: true };
  function gf() { const f = { ...GF0, ...(S.ytGramF || {}) }; f.lv = Array.isArray(f.lv) ? f.lv.slice() : []; f.newN = Array.isArray(f.newN) ? f.newN.slice() : []; return f; }
  function saveGF(F) { S.ytGramF = F; setS({ ytGramF: F }); renderMine(); }
  // the words of line i that the grammar piece [a, b) of its text covers
  function spanWords(i, a, b) {
    const ws = Y.words.get(i) || [], t = Y.cues[i].text, out = []; let p = 0;
    ws.forEach((w, k) => { const at = t.indexOf(w.surface, p); if (at < 0) return; p = at + w.surface.length; if (at < b && p > a) out.push(k); });
    const real = out.filter(k => ws[k].pos !== '記号' && !/^[、。！？!?…「」『』]+$/.test(ws[k].surface)); // punctuation stays outside the cloze
    return real.length ? real : out;
  }
  function gLine(pt, h) {
    const [i, a, b] = h, n = lineNode(i, -1);
    for (const k of spanWords(i, a, b)) { const t = n.querySelector(`.w[data-k="${k}"]`); if (t) t.classList.add('tgt'); }
    return n;
  }
  function gCardBtn(pt, h) {
    return btn('Card', 'sb pri', async b => {
      b.disabled = true; b.textContent = 'Making…';
      const r2 = await addCard({ i: h[0], w: null }, null, { grammar: { ...pt, a: h[1], b: h[2] } });
      b.disabled = false; b.textContent = r2.cancelled ? 'Card' : r2.error ? 'Failed' : '✓ Added'; if (r2.error) b.title = r2.error;
      const g = r2.grammar; if (g && g.fixed && g.fixed.length) say(g.fixed.includes('point') ? `AI fixed it: this line shows ${g.name}` : 'AI fixed which part is hidden', 3500);
    }, 'Sentence cloze card with the grammar part hidden and highlighted on the back, the line\'s audio, and 1–2 AI examples');
  }
  function renderGrammar(head, list, keep) {
    if (!Y.gram && !Y.gramBusy) { loadGrammar(false); head.appendChild(el('div', 'hint', 'Finding grammar…')); return; }
    if (!Y.gram) { head.appendChild(el('div', 'hint', 'Finding grammar…')); return; }
    const G = Y.gram, F = gf(), md = mineData();
    if (G.err && !G.points.length) { head.appendChild(el('div', 'hint', G.err)); return; }
    // which lines pass the sentence filters (unknown WORDS only; grammar is never "unknown")
    const lineOk = i => { if (F.rec && !recLine(i)) return false; if (F.newN.length) { const l = md.lines[i]; if (!l || !F.newN.includes(Math.min(l.unk.size, 3))) return false; } return true; };
    const score = i => { const l = md.lines[i]; return lineScore(l ? l.unk.size : 0, recLine(i)); };
    const rows = [];
    for (const pt of G.points) {
      if (F.lv.length && !F.lv.includes(pt.level)) continue;
      const known = G.known.has(pt.id); if (known && !F.known) continue;
      const hits = pt.hits.filter(h => Y.cues[h[0]] && lineOk(h[0])).sort((x, y) => score(y[0]) - score(x[0]) || x[0] - y[0]);
      if (hits.length) rows.push({ pt, hits, known });
    }
    const LV = ['N5', 'N4', 'N3', 'N2', 'N1'];
    if (F.sort === 'count') rows.sort((a, b) => b.hits.length - a.hits.length || a.pt.order - b.pt.order);
    else if (F.sort === 'time') rows.sort((a, b) => Math.min(...a.hits.map(h => h[0])) - Math.min(...b.hits.map(h => h[0])));
    else rows.sort((a, b) => a.pt.order - b.pt.order);
    const src = el('div', 'gsrc');
    src.append(G.ai ? '✓ Checked by AI for this video. ' : 'Found by patterns (quick, can be wrong). ');
    const busy = Y.gramBusy && Y.gramBusy.ai;
    src.appendChild(btn(busy ? 'Checking with AI…' : G.ai ? '✦ Check again' : '✦ Check with AI', 'sb' + (G.ai ? '' : ' pri'), () => loadGrammar(true), 'Claude reads every line once and keeps only the grammar each line really uses. Saved for this video.'));
    if (busy) src.lastChild.disabled = true;
    if (G.err) src.appendChild(el('div', 'qmsg bad', '⚠ ' + G.err));
    head.append(el('div', 'sum', `${G.points.length} grammar points in this video`), src);
    const det = el('details', 'mf'); det.open = Y.gfOpen !== false; det.ontoggle = () => { Y.gfOpen = det.open; };
    const nOn = F.lv.length + (F.rec ? 1 : 0) + F.newN.length + (F.known ? 0 : 1);
    det.appendChild(el('summary', null, `Filters${nOn ? ' (' + nOn + ')' : ''}`));
    const flip = (g, v) => { if (g === 'rec' || g === 'known') F[g] = !F[g]; else { const a = F[g], j = a.indexOf(v); j >= 0 ? a.splice(j, 1) : a.push(v); } saveGF(F); };
    const chip = (g, v, label, on, tip) => btn(label, 'chip' + (on ? ' on' : ''), () => flip(g, v), tip);
    const row = (lab, ...kids) => { const r = el('div', 'mfr'), c = el('div', 'chs'); c.append(...kids.filter(Boolean)); r.append(el('span', 'lab', lab), c); det.appendChild(r); };
    row('Level', ...LV.map(v => chip('lv', v, v, F.lv.includes(v), 'Only ' + v + ' grammar (click again to turn off)')));
    row('Sentences', chip('rec', 1, '★ Recommended', F.rec, 'Lines of 3–8 words with no filler, names in brackets or sound effects'),
      chip('newN', 1, 'i+1', F.newN.includes(1), 'Lines with exactly one WORD you don\'t know (grammar doesn\'t count)'), chip('newN', 2, 'i+2', F.newN.includes(2), 'Two words you don\'t know'), chip('newN', 3, 'i+3+', F.newN.includes(3), 'Three or more'));
    const sort = el('select'); for (const [v, l] of [['level', 'N5 first'], ['count', 'Most lines'], ['time', 'Order in video']]) { const o = el('option', null, l); o.value = v; sort.appendChild(o); }
    sort.value = F.sort; sort.onchange = () => { F.sort = sort.value; saveGF(F); };
    row('Show', chip('known', 1, 'Known too', F.known, 'Grammar you marked "I know this" in Kotoba Mine shows greyed out; turn off to hide it'), sort,
      nOn ? btn('Clear filters', 'lk', () => saveGF({ ...GF0, sort: F.sort })) : null);
    head.appendChild(det);
    head.appendChild(el('div', 'mact', `${rows.length} of ${G.points.length} grammar points`));
    const LIMIT = 150; Y.gOpen = Y.gOpen || new Set();
    rows.slice(0, LIMIT).forEach(x => {
      const { pt, hits, known } = x, r = el('div', 'mrow grow' + (known ? ' known' : ''));
      const top = el('div', 'mtop'), tags = el('div', 'mtags'), bs = el('div', 'mbtn');
      const nm = el('span', 'gn', pt.name); nm.lang = 'ja';
      tags.append(...[nm, badge(pt.level, 'lv'), hits.length > 1 ? badge('×' + hits.length, '', `In ${hits.length} lines of this video`) : null, known ? badge('Known', 'kn', 'Marked "I know this" in Kotoba Mine') : null].filter(Boolean));
      const kb = btn(known ? 'Unmark' : 'I know this', 'sb', async b => { b.disabled = true; const r2 = await send({ type: 'mm-grammar-known', id: pt.id, known: !known }); if (!r2.error) { known ? G.known.delete(pt.id) : G.known.add(pt.id); } renderMine(); }, known ? 'Not known any more' : 'Grey it out here and in Kotoba Mine');
      bs.append(kb, gCardBtn(pt, hits[0])); top.append(tags, bs);
      const gm = el('div', 'gm', pt.meaning);
      if (typeof CureDolly !== 'undefined') CureDolly.find(pt.name).slice(0, 2).forEach(l => { // 📺 the Cure Dolly lesson for it (GRAMMAR-STYLE.md)
        const a = el('a', 'cdl', l.n ? 'Lesson ' + l.n : 'Cure Dolly video');
        a.href = l.url; a.target = '_blank'; a.rel = 'noopener'; a.title = 'Cure Dolly · ' + CureDolly.label(l);
        gm.append(el('span', 'cdl', gm.childNodes.length > 1 ? ' · ' : ' · 📺 '), a);
      });
      r.append(top, gm, gLine(pt, hits[0]));
      if (hits.length > 1) {
        const open = Y.gOpen.has(pt.id), more = btn(open ? '▾ Fewer lines' : `▸ ${hits.length - 1} more line${hits.length > 2 ? 's' : ''}`, 'lk', () => { open ? Y.gOpen.delete(pt.id) : Y.gOpen.add(pt.id); renderMine(); });
        r.appendChild(more);
        if (open) {
          const gl = el('div', 'gl');
          hits.slice(1, 30).forEach(h => { const g = el('div', 'gline'); g.append(gLine(pt, h), gCardBtn(pt, h)); gl.appendChild(g); });
          if (hits.length > 30) gl.appendChild(el('div', 'hint', `+ ${hits.length - 30} more lines`));
          r.appendChild(gl);
        }
      }
      list.appendChild(r);
    });
    if (!rows.length) list.appendChild(el('div', 'hint pad', G.points.length ? 'No grammar matches these filters. Try turning some off.' : 'No grammar points found in this video.'));
    if (rows.length > LIMIT) list.appendChild(el('div', 'hint pad', `Showing the first ${LIMIT}. Narrow the filters to see the rest.`));
    mineEl.scrollTop = keep;
  }

  // the queue: saved per video (storage.local ytQueue), cards made one after another
  let qChain = Promise.resolve();
  async function loadQueue(vid) {
    const st = await chrome.storage.local.get(['ytQueue', 'ytQueueHist']);
    Y.hist = st.ytQueueHist || [];
    if (vid !== Y.vid) return;
    Y.queue = ((st.ytQueue || {})[vid] || []).filter(q => Y.cues[q.i]); qCount();
    if (curTab() === 'queue') renderQueue();
  }
  function saveQueue() {
    qCount();
    const vid = Y.vid, list = Y.queue.map(({ key, i, k, state, err }) => ({ key, i, k, state: state || '', err: err || '' }));
    qChain = qChain.then(async () => {
      const all = (await chrome.storage.local.get('ytQueue')).ytQueue || {};
      delete all[vid]; if (list.length) all[vid] = list;
      const ks = Object.keys(all); while (ks.length > 100) delete all[ks.shift()];
      await chrome.storage.local.set({ ytQueue: all });
    }).catch(() => {});
  }
  function histAdd(it) {
    Y.hist = [{ vid: Y.vid, key: it.key, i: it.i, k: it.k, line: Y.cues[it.i].text, at: Date.now() }, ...Y.hist.filter(h => !(h.vid === Y.vid && h.i === it.i && h.key === it.key))].slice(0, 300);
    const h = Y.hist; qChain = qChain.then(() => chrome.storage.local.set({ ytQueueHist: h })).catch(() => {});
  }
  function qCount() { const n = txEl.querySelector('.tab[data-tab="queue"] .qn'); if (n) n.textContent = Y.queue.length ? `(${Y.queue.length})` : ''; }
  function queueAdd(key, i, k, quiet) {
    if (Y.queue.some(q => q.key === key)) { if (!quiet) say(`${key} is already queued`, 1500); return false; }
    Y.queue.push({ key, i, k }); saveQueue();
    if (!quiet) say(`Queued ${key}`, 1500);
    if (curTab() === 'queue') renderQueue();
    return true;
  }
  // other lines with the word, best first (fewest words you don't know, recommended length)
  function altsFor(key) {
    const out = [];
    Y.cues.forEach((c, i) => {
      const ws = Y.words.get(i); if (!ws) return;
      const k = ws.findIndex(w => w.content && wkey(w) === key); if (k < 0) return;
      const l = lineInfo(i), unk = l ? l.unk.size : 0;
      out.push({ i, k, unk, score: lineScore(unk, recLine(i)) });
    });
    return out.sort((a, b) => b.score - a.score || a.i - b.i);
  }
  function numIn(k, lo, hi) { const n = el('input'); n.type = 'number'; n.min = lo; n.max = hi; n.step = 1; n.value = +S[k] || 0; n.onchange = () => { const v = Math.min(hi, Math.max(lo, Math.round(+n.value || 0))); n.value = v; S[k] = v; setS({ [k]: v }); }; return n; }
  function renderQueue() {
    if (!queueEl || curTab() !== 'queue') return;
    const { head, list, keep } = paneFrame(queueEl);
    const q = Y.queue;
    const top = el('div', 'qtop'); top.appendChild(el('b', 'qn2', Y.qBusy ? `Making cards: ${Y.qBusy.made} of ${Y.qBusy.total} done` : `${q.length} word${q.length === 1 ? '' : 's'} queued`));
    if (Y.qBusy) top.appendChild(btn('Stop', 'sb', () => { Y.qBusy.stop = true; }));
    else if (q.length) top.append(btn('Make all cards', 'sb pri', () => makeQueue(), 'Make a card for every word here, one after another (each line plays while its audio is recorded)'),
      btn(Y.run && Y.run.queue ? '■ Stop' : '▶ Listen', 'sb qlisten', () => Y.run && Y.run.queue ? endRun() : listenQueue(), 'Hear the queued lines one after another'),
      btn('Clear', 'sb', () => { Y.queue = []; saveQueue(); renderQueue(); }));
    head.appendChild(top);
    if (Y.qBusy) head.appendChild(jobBox(Y.qBusy)); else if (Y.qMsg) head.appendChild(el('div', 'qmsg' + (/^⚠/.test(Y.qMsg) ? ' bad' : ''), Y.qMsg));
    // card types and decks: the same defaults as Kotoba Mine's C window / Settings › Cards
    const cd = el('details', 'qd'); cd.open = !!Y.qCardsOpen; cd.appendChild(el('summary', null, 'Cards: types, decks, context'));
    const box = el('div', 'ctbox'), ctx = el('div', 'qctx'); ctx.append('Context lines before ', numIn('vnCtxBefore', 0, 3), ' after ', numIn('vnCtxAfter', 0, 3));
    cd.append(box, ctx); cd.ontoggle = () => { Y.qCardsOpen = cd.open; if (cd.open) KMCardTypes.render(box, send); };
    if (cd.open) KMCardTypes.render(box, send);
    head.appendChild(cd);
    const here = Y.hist.filter(h => h.vid === Y.vid && Y.cues[h.i] && Y.cues[h.i].text === h.line), needWords = new Set();
    const hd = el('details', 'qd'); hd.open = !!Y.qHistOpen; hd.ontoggle = () => { Y.qHistOpen = hd.open; };
    hd.appendChild(el('summary', null, `Recently made (${here.length})`));
    const again = hs => { let n = 0; for (const h of hs) if (!Y.queue.some(x => x.key === h.key)) { Y.queue.push({ key: h.key, i: h.i, k: h.k }); n++; } saveQueue(); Y.qMsg = n ? `Queued ${n} again.` : 'Already in the queue.'; renderQueue(); };
    if (here.length) { hd.appendChild(btn(`Queue all ${here.length} again`, 'sb', () => again(here))); for (const h of here.slice(0, 40)) {
      // 1.20.4 (his ask): the words here work like everywhere else: hover = dictionary card (Open in Anki, 🗑 Remove), click = keep it open
      const r = el('div', 'hrow'); r.dataset.li = h.i;
      const ws = Y.words.get(h.i), w = ws && ws[h.k], key = el('b', w && w.content ? 'w content hk' : null, h.key); if (w && w.content) key.dataset.k = h.k;
      const ln = lineNode(h.i, h.k); ln.classList.add('hl'); ln.querySelector('.tm') && ln.querySelector('.tm').remove();
      r.append(key, ln, btn('Queue again', 'sb', () => again([h]))); hd.appendChild(r);
      if (!ws) needWords.add(h.i);
    } }
    else hd.appendChild(el('div', 'hint', 'Nothing made from the queue on this video yet.'));
    head.appendChild(hd);
    if (needWords.size && hd.open) Promise.all([...needWords].map(i => wordsFor(i).then(() => statusesFor(i)).catch(() => {}))).then(() => { if ([...needWords].some(i => Y.words.has(i))) renderQueue(); }); // their words, once, then draw again
    if (!q.length) list.appendChild(el('div', 'hint pad', 'Press ' + KMKeys.short(S.keys, 'queue') + ' on a word to queue it, or queue words from the Mine tab.'));
    Y.qOpen = Y.qOpen || new Set();
    q.forEach((it, n) => {
      const ws = Y.words.get(it.i) || [], w = ws[it.k], l = lineInfo(it.i), alts = altsFor(it.key), open = Y.qOpen.has(it.key) && alts.length > 1;
      const r = el('div', 'mrow qrow' + (it.state ? ' ' + it.state : '')); r.dataset.n = n;
      const top2 = el('div', 'mtop'), tags = el('div', 'mtags'), bs = el('div', 'mbtn');
      tags.append(...[wordLabel(w, it.key), l ? badge('i+' + l.unk.size, l.unk.size <= 1 ? 'i1' : 'i2') : null,
        it.state === 'dup' ? badge('already has a card', 'warn') : it.state === 'err' ? badge('failed', 'warn', it.err) : it.state === 'busy' ? badge('making…', 'busy') : null].filter(Boolean));
      if (alts.length > 1) bs.appendChild(btn(`Lines (${alts.length}) ${open ? '▴' : '▾'}`, 'sb', () => { open ? Y.qOpen.delete(it.key) : Y.qOpen.add(it.key); renderQueue(); }, 'Pick another line for this card'));
      if (it.state === 'dup') bs.appendChild(btn('Make anyway', 'sb', async b => { b.disabled = true; b.textContent = 'Making…'; const h = { i: it.i, k: it.k, w }; let r2 = await addCard(h); if (r2.error && /Already in Anki/.test(r2.error)) r2 = await addCard(h); if (!r2.error) { Y.queue.splice(Y.queue.indexOf(it), 1); histAdd(it); } else { it.state = 'err'; it.err = r2.error; } saveQueue(); renderQueue(); }));
      bs.appendChild(btn('×', 'sb del', () => { Y.queue.splice(Y.queue.indexOf(it), 1); saveQueue(); renderQueue(); }, 'Remove'));
      top2.append(tags, bs);
      const mean = el('div', 'mean'); mean.dataset.gk = it.key; mean.dataset.gr = (w && w.baseReading) || '';
      r.append(top2, mean, lineNode(it.i, it.k));
      if (it.state === 'err' && it.err) r.appendChild(el('div', 'qerr', it.err));
      if (open) {
        const ab = el('div', 'alts');
        for (const a of alts.slice(0, 12)) {
          const ar = el('div', 'alt' + (a.i === it.i ? ' on' : '')); const ln = lineNode(a.i, a.k);
          ar.append(ln, badge('i+' + a.unk, a.unk <= 1 ? 'i1' : 'i2'), a.i === it.i ? badge('this one') : btn('Use', 'sb', () => { it.i = a.i; it.k = a.k; it.state = ''; it.err = ''; saveQueue(); renderQueue(); }, 'Make the card from this line'));
          ab.appendChild(ar);
        }
        r.appendChild(ab);
      }
      list.appendChild(r);
    });
    queueEl.scrollTop = keep; fillGloss(list);
  }
  async function makeQueue() {
    if (Y.qBusy) return;
    const items = Y.queue.filter(q => q.state !== 'dup').sort((x, y) => x.i - y.i); if (!items.length) return; // in video order: less jumping around to record
    // Kotoba Mine makes the cards: say so now instead of failing on every card
    const km = await send({ type: 'mm-km-status' });
    if (km.error || !km.id) { Y.qMsg = '⚠ Can\'t make cards: ' + (km.error || 'Kotoba Mine is not reachable.') + ' Kotoba Mine makes the cards, so it must be on in this browser.'; renderQueue(); return; }
    const job = Y.qBusy = { stop: false, total: items.length, n: 0, made: 0, failed: 0, t0: Date.now(), times: [] };
    for (const it of Y.queue) if (it.state === 'err') { it.state = ''; it.err = ''; }
    endRun(); if (Y.video && !Y.video.paused) Y.video.pause();
    prefetchBd([...new Set(items.map(it => it.i))], job);
    const tick = setInterval(tickJob, 1000);
    for (const it of items) {
      if (job.stop) break; job.n++; job.cur = it; job.skip = false; job.onSkip = null;
      await userIdle(job); if (job.stop) break; job.cardAt = Date.now();
      it.state = 'busy'; renderQueue();
      const ws = await wordsFor(it.i), w = ws && ws[it.k];
      job.left = items.length - job.n + 1;
      const r = w && wkey(w) === it.key ? await addCard({ i: it.i, k: it.k, w }, null, { job }) : { error: 'That line has changed' };
      job.step = null;
      if (r.cancelled) { it.state = ''; break; }
      if (r.error && /Already in Anki/.test(r.error)) it.state = 'dup';
      else if (r.error) { it.state = 'err'; it.err = r.error; job.failed++; }
      else { job.made++; job.times.push(Date.now() - job.cardAt); Y.queue.splice(Y.queue.indexOf(it), 1); histAdd(it); }
      saveQueue();
    }
    clearInterval(tick); Y.qBusy = null; Y.bdP.clear();
    for (const it of Y.queue) if (it.state === 'busy') it.state = '';
    const dups = Y.queue.filter(q => q.state === 'dup').length, mins = Math.round((Date.now() - job.t0) / 6000) / 10;
    Y.qMsg = `${job.stop ? 'Stopped. ' : 'Done: '}${job.bdSkip ? '(no AI breakdown) ' : ''}${job.made} card${job.made === 1 ? '' : 's'} made in ${mins < 1 ? Math.round((Date.now() - job.t0) / 1000) + ' s' : mins + ' min'}${job.failed ? `, ${job.failed} failed (reason under each one)` : ''}${dups ? `, ${dups} already in Anki ("Make anyway" adds them)` : ''}.`;
    renderQueue(); if (curTab() === 'mine') renderMine();
  }
  // the live status box at the top of the Queue tab while cards are made: card N of M, its step and timer, a warning + Skip when a step is slow
  const dur = ms => { const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };
  function jobBox(job) {
    const box = el('div', 'qjob');
    const it = job.cur, st = job.step && STEPS[job.step];
    box.appendChild(el('div', 'qj1', `Card ${job.n} of ${job.total}: ${it ? it.key : ''}`));
    if (st) {
      const took = Date.now() - job.stepAt, slowAt = (job.step === 'rec' ? job.recSlow || st[1] : st[1]) * 1000 * (+S.qSlowX || 1); // qSlowX: hidden, tests only
      box.appendChild(el('div', 'qj2', `${st[0]} · ${dur(took)}`));
      if (took > slowAt) {
        const w = el('div', 'qwarn'); w.append(el('span', null, `⚠ Taking longer than usual. ${st[2]}`), btn('Skip this card', 'sb', () => { job.skip = true; if (job.onSkip) job.onSkip(); }, 'Leave this word in the queue (marked failed) and go on with the next'));
        box.appendChild(w);
      }
    } else box.appendChild(el('div', 'qj2', 'Getting the line ready…'));
    const avg = job.times.length ? job.times.reduce((a, b) => a + b, 0) / job.times.length : 0, left = job.total - job.n + (job.step ? 1 : 0);
    const parts = [`${job.made} made`]; if (job.failed) parts.push(`${job.failed} failed`);
    if (avg >= 1000) parts.push(`~${dur(avg)} per card`, `about ${dur(avg * Math.max(0, left - 0.5))} left`);
    if (job.bdTotal && !job.bdSkip) parts.push(`AI breakdowns ready ${Math.min(job.bdReady || 0, job.bdTotal)}/${job.bdTotal}`);
    if (job.bdSkip) parts.push('no AI breakdown');
    box.appendChild(el('div', 'qj3', parts.join(' · ')));
    return box;
  }
  function tickJob() {
    const job = Y.qBusy; if (!job || !queueEl || curTab() !== 'queue') return;
    const old = queueEl.querySelector('.qjob'); if (!old) { renderQueue(); return; }
    old.replaceWith(jobBox(job));
  }
  function listenQueue() {
    const list = [...new Set(Y.queue.map(q => q.i))].filter(i => Y.cues[i]);
    if (!list.length) return;
    startRun(list); renderQueue();
  }
  function panels() {
    const show = Y.on && Y.cues.length > 0;
    if (show && S.ytTranscript) {
      if (!txBuilt || txEl.hidden) { txEl.hidden = false; Y.sync = txEl.__wasOpen ? Y.sync : true; txEl.__wasOpen = true; buildTx(); txFollow(true); }
      else { // a setting changed (here or in the popup): the controls follow
        const set = (sel, prop, v) => { const n = txEl.querySelector(sel); if (n && n[prop] !== v) n[prop] = v; };
        set('.sk', 'checked', S.ytNoiseSkip !== false); set('.tst', 'checked', !!S.ytLineTest);
        applyFilter(); if (txEl.dataset.tab !== curTab()) showTab();
      }
    } else { txEl.hidden = true; txEl.__wasOpen = false; } // opened again later: it follows the video again
    if (show && S.ytStats) showStats(); else statsEl.hidden = true;
    placePanels();
  }
  // the player's box: YouTube's player; elsewhere the video itself
  function playerRect(v) { const pl = SITE === 'yt' && document.getElementById('movie_player'); return pl ? pl.getBoundingClientRect() : v.getBoundingClientRect(); }
  function placePanels() {
    const v = Y.video; if (!v) return;
    const r = picRect(v), pr = document.fullscreenElement ? r : playerRect(v);
    txIn = 0;
    if (!txEl.hidden) {
      const room = innerWidth - pr.right - 12;
      if (room >= 320 && !document.fullscreenElement) { const w = Math.min(440, room - 8); Object.assign(txEl.style, { left: (pr.right + 10) + 'px', width: w + 'px', top: Math.max(4, pr.top) + 'px', height: Math.max(260, Math.min(innerHeight - Math.max(4, pr.top) - 8, pr.height)) + 'px' }); }
      else { const w = Math.min(400, r.width * 0.45); txIn = r.right - w - 10; Object.assign(txEl.style, { left: txIn + 'px', width: w + 'px', top: (r.top + 10) + 'px', height: Math.max(180, r.height - 80) + 'px' }); }
    }
    // the bar: top middle of the picture (of the part left of the transcript), wrapping when narrow
    if (!statsEl.hidden) { const right = (txIn ? txIn - 10 : r.right) - (SITE !== 'yt' && !txIn ? 52 : 0), left = r.left + (SITE !== 'yt' && !txIn ? 52 : 0), w = right - left; statsEl.style.left = (left + w / 2) + 'px'; statsEl.style.maxWidth = Math.max(160, w - 16) + 'px'; statsEl.style.top = Math.max(4, r.top + 10) + 'px'; }
  }
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick']) for (const x of [txEl, statsEl, enEl]) x.addEventListener(t, e => e.stopPropagation());
  // typing in the search box (or a number) is not a YouTube shortcut
  for (const t of ['keydown', 'keyup', 'keypress']) txEl.addEventListener(t, e => { const g = e.composedPath()[0]; if (g && /^(INPUT|SELECT)$/.test(g.tagName) && !(t === 'keydown' && e.key === 'Escape' && g.type !== 'search')) e.stopPropagation(); });
  document.addEventListener('mousedown', e => { const d = txEl.querySelector('.ro[open]'); if (d && !e.composedPath().includes(d)) d.open = false; }, true);

  // ---------- playback, like Kotoba Mine: a line once, pause after each line, prime listening, play in a row ----------
  // play line i from its start; once: stop at its end (run: the run goes on after it)
  // line timing (his ask: YouTube's times can be a little off): start earlier / end later, for playing a line and for card audio
  const padS = () => Math.max(-1, Math.min(2, +S.ytStartPad || 0)), padE = () => Math.max(-1, Math.min(2, +S.ytStopPad || 0));
  const lineStart = i => Math.max(0, Y.cues[i].start - padS());
  const lineEnd = i => Math.max(Y.cues[i].start + 0.2, Y.cues[i].end + padE());
  // this video's subtitles earlier / later: every line moves (saved per video in storage.local ytShift)
  const shiftText = () => (Y.off > 0 ? '+' : '') + Y.off.toFixed(1) + ' s';
  function setShift(off, quiet) {
    const lim = SITE === 'yt' ? 30 : 300; off = Math.round(Math.max(-lim, Math.min(lim, off)) * 10) / 10;
    const d = off - Y.off; if (!d) return;
    for (const c of Y.cues) { c.start += d; c.end += d; }
    Y.off = off; Y.enMap.clear(); Y.cur = -2; Y.ap = Y.apDone = Y.primeDone = -1;
    if (!quiet) {
      Y.ownShift = true;
      say(`Subtitles ${off === 0 ? 'back to ' + SITE_NAME + '\'s timing' : (off > 0 ? 'later' : 'earlier') + ' by ' + Math.abs(off).toFixed(1) + ' s'}`, 1500);
      const vid = Y.vid; chrome.storage.local.get('ytShift').then(({ ytShift: all = {} }) => { delete all[vid]; if (off) all[vid] = off; const ks = Object.keys(all); while (ks.length > 300) delete all[ks.shift()]; return chrome.storage.local.set({ ytShift: all }); }).catch(() => {});
    }
    if (txBuilt && !txEl.hidden) txRefresh();
  }
  function playLine(i, once = true, run = false) {
    const v = Y.video, c = Y.cues[i]; if (!v || !c) return;
    Y.stopAt = once ? { i, t: lineEnd(i), run } : null;
    Y.primeOwnSeek = run; // a run's own lines are not "gone back to"
    v.currentTime = lineStart(i) + 0.01; v.play().catch(() => {});
  }
  function playTick() {
    const v = Y.video; if (!v || !Y.cues.length || !Y.on || Y.busy) return;
    const t = v.currentTime;
    if (Y.stopAt && !v.paused && t >= Y.stopAt.t) { const sa = Y.stopAt; Y.stopAt = null; v.pause(); Y.hold = sa.i; if (sa.run) runLineDone(); return; }
    if (v.paused || v.seeking) return;
    const i = cueAt(t);
    if (i >= 0 && !pics.has(i)) { const c = Y.cues[i]; if (t >= (c.start + c.end) / 2) keepFrame(i); }
    if (Y.prime) return;
    // pause after each line (P): just before the next line starts
    if (S.ytAutoPause && !Y.run && !Y.stopAt) {
      if (i >= 0 && i !== Y.ap) Y.ap = i;
      const c = Y.cues[Y.ap];
      if (c && Y.apDone !== Y.ap && t >= c.end - 0.06 && t < c.end + 1) { Y.apDone = Y.ap; v.pause(); return; }
    }
    if (S.ytSkip && skipTick(t)) return;
    if (S.ytListen === 'prime' || S.ytListen === 'primePlus') primeTick(i, t);
  }
  setInterval(() => { if (!dead) playTick(); }, 40); // also between frames, so a slow frame can't run past a line's end

  // skip silence (1.26.0, his ask): when nobody talks for longer than ytSkipSec (3 s), jump to just before the next line.
  // The subtitles say where the talking is, so it jumps as soon as the line before has ended (no waiting out the 3 s).
  // A gap you went into yourself (seek, ← 5 s) is left alone; after the last line nothing is skipped (endings, previews).
  const SKIP_TAIL = 0.3, SKIP_LEAD = 0.5;
  const skipSec = () => Math.max(1, Math.min(10, +S.ytSkipSec || 3));
  // the gap t is in: { from: end of the talking before, next: line after }; null while a line is on
  function gapAt(t) {
    let from = 0, next = -1;
    for (let k = 0; k < Y.cues.length; k++) {
      if (lineStart(k) > t) { next = k; break; }
      from = Math.max(from, lineEnd(k));
    }
    return t < from ? null : { from, next };
  }
  function skipTick(t) {
    if (Y.run || Y.stopAt || Y.prime || Y.busy) return false;
    const g = gapAt(t); if (!g || g.next < 0 || g.next === Y.skipNot) return false;
    const to = lineStart(g.next) - SKIP_LEAD;
    if (t < g.from + (g.from ? SKIP_TAIL : 0) || lineStart(g.next) - g.from <= skipSec() || to - t < 0.5) return false;
    Y.skipOwn = true; Y.primeOwnSeek = true;
    Y.video.currentTime = to;
    say(`⏭ Skipped ${Math.round(to - t)} s with no talking`, 1200);
    return true;
  }
  function setSkip(on, announce) {
    S.ytSkip = !!on; setS({ ytSkip: S.ytSkip }); Y.skipNot = -1;
    if (announce) say(S.ytSkip ? `Skip silence: on (jumps over ${skipSec()} s+ with no talking)` : 'Skip silence: off', 2200);
    if (Y.video) placeModes(picRect(Y.video));
  }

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
    const isName = w => S.ytNoiseSkip !== false && noiseOf(w) === 'name';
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
  function startRun(fixed) { // fixed: a list of lines (the Queue's ▶ Listen), else the transcript's filtered lines
    const list = fixed || runList();
    if (!list.length) { say(Y.txQuery || S.ytLineFilter === 'all' ? 'No lines in this list' : 'No lines in this list yet'); return; }
    const t = Y.video ? Y.video.currentTime : 0;
    let k = fixed ? 0 : list.findIndex(i => Y.cues[i].end > t + 0.1); if (k < 0) k = 0;
    Y.run = { list, k, rep: 0, filter: S.ytLineFilter, q: Y.txQuery, timer: 0, waiting: false, fixed: !!fixed, queue: !!fixed };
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
        r.list = r.fixed ? r.list : runList(); r.k = 0; if (!r.list.length) { endRun(); return; }
      }
    }
    r.waiting = true; runShow();
    r.timer = setTimeout(() => { if (Y.run === r && r.waiting) runPlay(); }, Math.max(0, Math.min(10, +S.ytRunGap || 0)) * 1000);
  }
  function endRun() { if (!Y.run) return; clearTimeout(Y.run.timer); if (Y.stopAt) Y.stopAt.run = false; Y.run = null; runShow(); }
  function runShow() {
    const tr = Y.run && !Y.run.queue, qr = Y.run && Y.run.queue;
    const b = txEl.querySelector('.runbtn:not(.bdall)'); if (b) { b.classList.toggle('on', !!tr); b.textContent = tr ? `■ Stop · ${Y.run.k + 1}/${Y.run.list.length}` : '▶ Play in a row'; }
    const qb = txEl.querySelector('.qlisten'); if (qb) { qb.classList.toggle('on', !!qr); qb.textContent = qr ? `■ Stop · ${Y.run.k + 1}/${Y.run.list.length}` : '▶ Listen'; }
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
      const t = v.currentTime, near = i => { const c = Y.cues[i]; return c && t >= Math.min(c.start, lineStart(i)) - 0.4 && t <= Math.max(c.end, lineEnd(i)) + 0.4; };
      if (Y.skipOwn) Y.skipOwn = false;
      else { const g = gapAt(t); Y.skipNot = g ? g.next : -1; } // you went into a quiet part yourself: stay there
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
  // A visible tab counts as watching, a tab in the background as listening. Sent every ~30 s through Kotoba Web → Kotoba Mine.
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
  const hoveredWord = () => hover && hover.w && hover.w.content && hover.s.isConnected && (hover.s.matches(':hover') || (Card && Card.open && Card.hovered)) ? hover : null;
  // K / L / U / I on a hovered word: Known / Learning / Unknown / Ignore (Kotoba Mine's marks; again = unmark). Only while you point at a word: otherwise they stay YouTube's
  async function markHovered(status) {
    const h = hoveredWord(); if (!h) return;
    const key = wkey(h.w), r = await send({ type: 'mm-mark', word: key, status });
    if (r.error) { say('Mark: ' + r.error, 3000); return; }
    say(r.on ? `${key}: ${({ KNOWN: 'known', LEARNING: 'learning', UNKNOWN: 'unknown', IGNORED: 'ignored' })[status]}` : `${key}: mark removed`, 1800);
    Y.stats.clear(); Y.inAnki.clear();
    await statusesFor(h.i); render();
    if (h.s.isConnected && Card && Card.open) openCard(h);
    prepAll(loading);
  }
  // keys: settings.keys (lib/hotkeys.js), Shift+letter by default, two combos each (popup › HOTKEYS)
  // a click on our buttons / tabs / toggles leaves the focus on the page again, so the site's keys (Space, arrows) keep working
  // (back to what had it before, usually the site's player, so its own keys work again)
  let pageFocus = null;
  document.addEventListener('focusin', e => { if (!e.composedPath().includes(host)) pageFocus = e.target; }, true);
  function giveBackFocus() {
    const a = root.activeElement; if (a && a.blur) a.blur();
    const v = Y.video, to = pageFocus && pageFocus.isConnected && pageFocus !== document.body ? pageFocus : v && v.closest('media-player, #movie_player, [tabindex]');
    if (to && to.focus) try { to.focus({ preventScroll: true }); } catch {}
  }
  root.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button, summary, input[type=checkbox], select'); if (b && !(askEl.contains(b)) && !(b.tagName === 'SELECT')) setTimeout(giveBackFocus, 0); }, true);
  // dictionary pop-up delay (1.21.0, his ask): the transcript waits longer so passing over a word doesn't open it
  const popMs = tx => Math.max(100, Math.round(1000 * (+(tx ? S.popDelayTx : S.popDelay) || 0)));
  const MARK_IDS = { known: 'KNOWN', learning: 'LEARNING', unknown: 'UNKNOWN', ignore: 'IGNORED' };
  addEventListener('keydown', e => {
    if (!Y.on || !Y.cues.length) return;
    // the pop-up is still waiting (delay setting): word keys (card, queue, marks, breakdown) already act on the pointed word
    if (pend && !pinned && pend.s.isConnected && pend.s.matches(':hover') && (!hover || hover.s !== pend.s) && !(Card && Card.hovered)) hover = pend;
    const t = e.composedPath()[0] || e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    // 1.20.7 (his ask: Space stopped working after mining): after you click one of our buttons the focus stays on it, so
    // the site's player never sees Space (and Space would press our button again). Space = play / pause here instead.
    // On bettermelon the player (Vidstack) only takes Space while it has the focus: a Space nobody handled (focus on the
    // page itself) plays / pauses too. YouTube and the player handle theirs first and mark it handled.
    const inHost = e.composedPath().includes(host), onPage = t === document.body || t === document.documentElement || t === document;
    if (e.key === ' ' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && Y.video && (inHost || (onPage && !e.defaultPrevented))) {
      e.preventDefault(); e.stopPropagation(); giveBackFocus();
      if (Y.video.paused) Y.video.play().catch(() => {}); else Y.video.pause();
      return;
    }
    if (KMSiteKeys.off() && e.key !== 'Escape') return; // hotkeys off on YouTube (字 menu / popup): only Esc closes our panels
    const k = e.key.toLowerCase(), v = Y.video, K = S.keys, is = id => KMKeys.match(e, K, id); let fn = null;
    const markId = Object.keys(MARK_IDS).find(is);
    if (is('card') && hover && (hover.i === Y.cur || (hover.tx && hover.s.isConnected))) fn = async () => { say('Making a card for ' + (hover.w.base || hover.w.surface) + '…', 2000); const r = await addCard(hover); say(r.cancelled ? 'No card made' : r.error ? 'Card: ' + r.error : '✓ Card added' + (r.made > 1 ? ` (${r.made})` : ''), 3000); if (!r.error) Card.ankiCheck(); };
    else if (is('ytPrev') || is('ytNext')) { const next = is('ytNext'); fn = () => {
      const now = v.currentTime; let j = -1;
      if (next) j = Y.cues.findIndex(c => c.start > now + 0.05);
      else Y.cues.forEach((c, n) => { if (c.start < now - 1) j = n; }); // back to the start of this line, or the one before when you're just in
      if (j < 0) return; Y.stopAt = null; Y.hold = null; v.currentTime = Y.cues[j].start + 0.01; v.play().catch(() => {});
    }; }
    else if (markId && hoveredWord()) fn = () => markHovered(MARK_IDS[markId]);
    else if (is('queue')) fn = () => { if (!(hover && hover.w && hover.w.content && hover.s.isConnected)) { say('Point at a word first, then ' + KMKeys.short(K, 'queue') + ' queues it', 1800); return; } queueAdd(wkey(hover.w), hover.i, hover.k); if (curTab() === 'mine') renderMine(); };
    else if (is('ytEarlier') || is('ytLater')) { const later = is('ytLater'); fn = () => { setShift(Y.off + (later ? 0.1 : -0.1)); if (!menu.hidden) buildMenu(); }; }
    else if (is('quickTr')) fn = () => quickLine(hover && (hover.i === Y.cur || hover.tx) && hover.s.isConnected && (hover.s.matches(':hover') || Card.hovered) ? hover : null);
    else if (is('ytBd')) fn = () => { if (!bdEl.hidden) closeBd(); else { const h = hover && (hover.i === Y.cur || hover.tx) && hover.s.matches(':hover') ? hover : null; showBd(h ? h.i : Y.cur >= 0 ? Y.cur : cueAt(v.currentTime), h && h.w); } };
    else if (k === 'escape' && !bdEl.hidden) fn = () => closeBd();
    else if (is('ytTx')) fn = () => setS({ ytTranscript: !S.ytTranscript });
    else if (is('ytStats')) fn = () => setS({ ytStats: !S.ytStats });
    else if (is('ytEn')) fn = () => { const o = ['show', 'blur', 'hide'], m = o[(o.indexOf(S.ytEn || 'show') + 1) % 3]; S.ytEn = m; setS({ ytEn: m }); render(); say('English subtitles: ' + m + (Y.en.length ? '' : ' (no English on this video)'), 1800); };
    else if (is('ytJa')) fn = () => { const o = ['show', 'blur', 'hide'], m = o[(o.indexOf(S.ytJa || 'show') + 1) % 3]; S.ytJa = m; setS({ ytJa: m }); render(); say('Japanese subtitles: ' + m, 1800); };
    else if (is('ytListen')) fn = () => { const o = ['normal', 'prime', 'primePlus']; setListen(o[(o.indexOf(S.ytListen || 'normal') + 1) % 3], true); };
    else if (is('ytSkip')) fn = () => setSkip(!S.ytSkip, true);
    else if (is('ytAutoPause')) fn = () => { S.ytAutoPause = !S.ytAutoPause; Y.ap = cueAt(v.currentTime); Y.apDone = -1; setS({ ytAutoPause: S.ytAutoPause }); say('Pause after each line: ' + (S.ytAutoPause ? 'on' : 'off'), 1800); placeModes(picRect(v)); };
    else if (is('ytReplay') && !bdEl.hidden) fn = () => bdReplay(bdFor);
    else if (is('ytReplay')) fn = () => { const j = Y.cur >= 0 ? Y.cur : cueAt(v.currentTime); if (j >= 0) { Y.stopAt = null; Y.hold = null; v.currentTime = Y.cues[j].start + 0.01; v.play().catch(() => {}); } };
    if (fn) { e.preventDefault(); e.stopImmediatePropagation(); fn(); }
  }, true);

  // ---------- the on / off button in YouTube's control bar ----------
  // other sites: our own 字 button in the video's top-right corner (shows while the mouse moves over the video)
  const sbtn = el('button', 'sbtn kmg-yt-btn', '字'); sbtn.type = 'button'; sbtn.hidden = true; layer.appendChild(sbtn);
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'dblclick']) sbtn.addEventListener(t, e => e.stopPropagation());
  sbtn.onclick = e => { e.stopPropagation(); e.preventDefault(); if (menu.hidden) openMenu(); else closeMenu(); };
  let sbtnT = 0;
  function placeSbtn() {
    if (SITE === 'yt') return; const v = Y.video;
    if (!v || !v.isConnected) { sbtn.hidden = true; return; }
    const r = picRect(v); if (!r.width) { sbtn.hidden = true; return; }
    sbtn.hidden = false; mount();
    sbtn.style.left = (r.right - 44) + 'px'; sbtn.style.top = (r.top + 8) + 'px';
  }
  function wakeSbtn() { sbtn.classList.add('on'); clearTimeout(sbtnT); sbtnT = setTimeout(() => { if (menu.hidden && !sbtn.matches(':hover')) sbtn.classList.remove('on'); }, 2500); }
  document.addEventListener('mousemove', e => { if (SITE === 'yt' || !Y.video) return; const r = Y.video.getBoundingClientRect(); if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { placeSbtn(); wakeSbtn(); } }, { passive: true, capture: true });
  function button() {
    if (SITE !== 'yt') { placeSbtn(); const b = sbtn; b.style.opacity = ''; b.classList.toggle('dim', !(Y.on && Y.cues.length)); b.title = 'Kotoba subtitles: settings' + (!Y.cues.length ? ' (no Japanese subtitles found on this page yet)' : Y.on ? '' : ' (off)'); b.setAttribute('aria-label', b.title); return; }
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
    ['siteOn', 'Kotoba Web on ' + SITE_NAME, 'siteon', null, 'siteToggle'],
    ['ytOn', 'Show Kotoba subtitles', 'sw'],
    ['ytTranscript', 'Transcript', 'sw', null, 'ytTx'],
    ['bdAll', 'Fix every line with AI', 'bdall'],
    ['ytStats', 'Comprehension bar', 'sw', null, 'ytStats'],
    ['ytNoiseSkip', "Skip names & sounds (they don't count, no AI)", 'sw'],
    ['ytNoiseAI', 'Also ask AI about names & sounds', 'sw'],
    ['sec', 'Subtitles'],
    ['ytNoNames', 'Hide （names） and ［sounds］ in brackets', 'sw'],
    ['ytJa', 'Japanese', [['show', 'Show'], ['blur', 'Blur'], ['hide', 'Hide']], null, 'ytJa'],
    ['ytEn', 'English', [['show', 'Show'], ['blur', 'Blur'], ['hide', 'Hide']], null, 'ytEn'],
    ['ytEnPos', 'English goes', [['below', 'Below'], ['above', 'Above']]],
    ['sec', 'Playback'],
    ['ytListen', 'Listening mode', [['normal', 'Normal'], ['prime', 'Prime'], ['primePlus', 'Prime + i+1']], null, 'ytListen'],
    ['ytPrimeSec', 'Prime: extra pause (s)', 'num', [0, 5, 0.5]],
    ['ytAutoPause', 'Pause after each line', 'sw', null, 'ytAutoPause'],
    ['ytSkip', 'Skip silence (no talking)', 'sw', null, 'ytSkip'],
    ['ytSkipSec', 'Skip silence: longer than (s)', 'num', [1, 10, 0.5]],
    ['ytTxClick', 'Click a transcript line', [['once', 'Play it once'], ['continue', 'Play on']]],
    ['ytRunGap', 'Play in a row: pause between (s)', 'num', [0, 10, 0.5]],
    ['ytRunRepeat', 'Play in a row: times per line', 'num', [1, 5, 1]],
    ['ytRunLoop', 'Play in a row: start over at the end', 'sw'],
    ['siteKeys', 'Kotoba Web hotkeys on ' + SITE_NAME, 'sitekeys'],
    ['sec', 'Line timing'],
    ['ytShift', 'Subtitles on this video', 'shift', null, 'ytEarlier'],
    ['ytStartPad', 'Lines start earlier by (s)', 'num', [-1, 2, 0.1]],
    ['ytStopPad', 'Lines end later by (s)', 'num', [-1, 2, 0.1]],
    ['sec', 'Which subtitles'],
    ['ytAuto', 'Auto-generated Japanese when there are no others', 'sw'],
    ['ytTranslate', "Auto-translated Japanese when there's no Japanese", 'sw'],
    ['jimaku', 'Japanese from Jimaku', 'jimaku'],
    ['ytJimakuAuto', 'Jimaku when bettermelon has no Japanese', 'sw'],
    ['sec', 'Dictionary pop-up'],
    ['popDelayTx', 'Wait before it opens: transcript (s)', 'num', [0, 2, 0.1]],
    ['popDelay', 'Wait before it opens: subtitles and pages (s)', 'num', [0, 2, 0.1]],
    ['sec', 'Look'],
    ['ytMatchKM', 'Same as Kotoba Mine', 'sw'],
    ['ytSize', 'Size', 'size'],
    ['ytEnSize', 'English size (of the Japanese)', 'size'],
    ['ytBottom', 'Height on screen', 'size'],
    ['ytX', 'Position (drag the line)', 'pos'],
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
  // hotkeys on / off for this site (settings.offSites, also in the popup)
  function setSiteKeys(on) { const h = location.hostname; return chrome.storage.sync.get('settings').then(({ settings = {} }) => { const l = (settings.offSites || []).filter(x => x !== h); if (!on) l.push(h); return chrome.storage.sync.set({ settings: { ...settings, offSites: l } }); }).then(() => say('Kotoba Web hotkeys ' + (on ? 'on' : 'off') + ' on this site', 1800)).catch(() => {}); }
  function setS(patch) { return chrome.storage.sync.get('settings').then(({ settings = {} }) => chrome.storage.sync.set({ settings: { ...settings, ...patch } })).catch(() => {}); }
  // why there's no Kotoba line on this page, in a few words
  function whyNoSubs() {
    if (!Y.vid) return 'Looking for Japanese subtitles…';
    if (SITE === 'yt') return 'No Japanese subtitles on this video (or YouTube didn\'t send them: turn captions on once).';
    if (!Y.video) return 'No video found on this page.';
    const here = location.pathname + location.search, n = subFiles.filter(f => f.page === here).length;
    return n ? `⚠ This page loaded ${n} subtitle file${n === 1 ? '' : 's'}, none in Japanese. Pick Japanese subtitles in the site's player.` : '⚠ No subtitle files yet: start the video (the site loads them when it plays). If it still shows nothing, refresh the page.';
  }
  function buildMenu() {
    const keep = menu.scrollTop; menu.textContent = '';
    const x = el('button', 'x', '✕'); x.title = 'Close (Esc)'; x.onclick = () => closeMenu(); menu.appendChild(x);
    const hd = el('div', 'hd'); hd.append(el('div', 'tt', 'Kotoba subtitles'), el('div', 'sub' + (Y.cues.length ? '' : ' bad'), Y.cues.length ? `${Y.track.how} · ${Y.cues.length} lines` : whyNoSubs()));
    menu.appendChild(hd);
    // cards, the dictionary and word colours come from Kotoba Mine: say it when it can't be reached (his ask 1.20.3: why doesn't it work on this page?)
    send({ type: 'mm-km-status' }).then(r => { if ((r.error || !r.id) && hd.isConnected) hd.appendChild(el('div', 'sub bad', '⚠ ' + (r.error || 'Kotoba Mine is not reachable.') + ' Cards and the dictionary need it.')); });
    for (const [key, label0, kind, , keyId] of MENU) {
      if (SITE === 'yt' ? /^(jimaku|ytJimakuAuto)$/.test(key) : /^(ytAuto|ytTranslate)$/.test(key)) continue; // each site's own sources
      if (key === 'sec') { menu.appendChild(el('div', 'sec', label0)); continue; }
      const kl = keyId ? KMKeys.label(S.keys, keyId) + (keyId === 'ytEarlier' ? ' / ' + KMKeys.label(S.keys, 'ytLater') : '') : '';
      const label = label0 + (kl ? ' (' + kl + ')' : '');
      const row = el(kind === 'jimaku' || kind === 'bdall' || kind === 'size' || kind === 'ctx' || kind === 'range' || kind === 'num' || kind === 'shift' || kind === 'pos' ? 'div' : 'label', 'row'); row.appendChild(el('span', null, label)); row.dataset.key = key;
      if (kind === 'pos') { const z = el('button', 'rs', 'Reset'); z.type = 'button'; z.title = 'Back to the middle, at the height above'; z.onclick = e => { e.preventDefault(); S.ytX = 50; place(); setS({ ytX: 50 }); }; const box = el('span', 'size'); box.append(el('output', null, (S.ytX != null ? Math.round(S.ytX) : 50) + '%'), z); row.appendChild(box); }
      else if (kind === 'sitekeys') { const c = el('input', 'sw'); c.type = 'checkbox'; c.checked = !KMSiteKeys.off(); c.title = 'Off: ' + ['card', 'ytPrev', 'ytNext', 'ytReplay'].map(id => KMKeys.short(S.keys, id)).join(', ') + '… stay ' + SITE_NAME + '\'s own keys on this site (buttons still work)'; c.onchange = () => setSiteKeys(c.checked); row.appendChild(c); }
      else if (kind === 'jimaku') { // bettermelon: this episode's Japanese from Jimaku (button), then the other files of the episode
        const box = el('span', 'size'), J = Y.jimaku || {};
        if (J.files && J.files.length > 1) { const sel = el('select'); sel.style.maxWidth = '120px'; sel.title = 'Another Jimaku file for this episode'; for (const f of J.files) { const o = el('option', null, f.length > 38 ? f.slice(0, 36) + '…' : f); o.value = f; o.title = f; sel.appendChild(o); } sel.value = J.name; sel.onchange = () => jimakuLoad(sel.value); box.appendChild(sel); }
        const b = el('button', 'rs'); b.type = 'button'; b.textContent = J.busy ? 'Getting…' : J.name ? 'Again' : 'Get'; b.disabled = !!J.busy;
        b.title = J.err ? J.err : J.name ? 'From Jimaku: ' + J.name : "Get this episode's Japanese subtitles from Jimaku (your Jimaku key in Kotoba Mine)";
        b.onclick = e => { e.preventDefault(); jimakuLoad(J.name || null); }; box.appendChild(b); row.appendChild(box);
        if (J.err) { const n = el('div', 'sub bad', '⚠ ' + J.err); setTimeout(() => row.isConnected && row.after(n)); }
      }
      else if (kind === 'bdall') { const b = el('button', 'rs bdall'); b.type = 'button'; b.onclick = e => { e.preventDefault(); bdAll(); }; bdAllShow(b); row.appendChild(b); }
      else if (kind === 'siteon') { const c = el('input', 'sw'); c.type = 'checkbox'; c.checked = !(S.siteOff || []).includes(location.hostname); c.title = 'Off: no Kotoba subtitles, transcript or hotkeys on this site (' + SITE_NAME + '\'s own captions come back). Only for this site.'; c.onchange = () => KMSiteKeys.setSite(c.checked).catch(() => {}); row.appendChild(c); }
      else if (kind === 'sw') { const c = el('input', 'sw'); c.type = 'checkbox'; c.checked = key === 'ytOn' ? S.ytOn !== false : !!S[key]; c.onchange = () => setS({ [key]: c.checked }); row.appendChild(c); }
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
      } else if (kind === 'shift') { // this video's subtitles earlier / later (saved per video)
        const box = el('span', 'size'), out = el('output', null, shiftText());
        const m = el('button', null, '−'), p = el('button', null, '+'), z = el('button', 'rs', 'Reset'); m.type = p.type = z.type = 'button';
        m.title = 'Subtitles 0.1 s earlier (' + KMKeys.short(S.keys, 'ytEarlier') + ')'; p.title = 'Subtitles 0.1 s later (' + KMKeys.short(S.keys, 'ytLater') + ')'; z.title = 'Back to YouTube\'s timing';
        m.onclick = e => { e.preventDefault(); setShift(Y.off - 0.1); out.textContent = shiftText(); }; p.onclick = e => { e.preventDefault(); setShift(Y.off + 0.1); out.textContent = shiftText(); };
        z.onclick = e => { e.preventDefault(); setShift(0); out.textContent = shiftText(); };
        box.append(m, out, p, z); row.appendChild(box);
      } else if (kind === 'ctx') {
        const box = el('span', 'size');
        for (const k of ['vnCtxBefore', 'vnCtxAfter']) { const n = el('input'); n.type = 'number'; n.min = 0; n.max = 3; n.value = +S[k] || 0; n.title = k === 'vnCtxBefore' ? 'Lines before' : 'Lines after'; n.onchange = () => setS({ [k]: Math.min(3, Math.max(0, +n.value || 0)) }); box.append(n); if (k === 'vnCtxBefore') box.append(el('span', null, '/')); }
        row.appendChild(box);
      } else { const sel = el('select'); for (const [v, t] of kind) { const o = el('option', null, t); o.value = v; sel.appendChild(o); } sel.value = S[key]; sel.onchange = () => setS({ [key]: sel.value }); row.appendChild(sel); }
      menu.appendChild(row);
    }
    { const k = id => KMKeys.short(S.keys, id); menu.appendChild(el('div', 'keys', `Hover a word · drag the line to move it · right-click it for this menu · ${k('quickTr')} quick translation · ${k('ytBd')} breakdown · ${k('card')} card · ${k('ytPrev')} / ${k('ytNext')} line · ${k('ytReplay')} replay · ${k('ytTx')} transcript · ${k('ytStats')} comprehension · ${k('ytEn')} English · ${k('ytJa')} Japanese · ${k('ytListen')} listening mode · ${k('ytAutoPause')} pause after each line · ${k('ytEarlier')} / ${k('ytLater')} subtitle timing · on a word: ${k('known')} known, ${k('learning')} learning, ${k('unknown')} unknown, ${k('ignore')} ignore, ${k('queue')} queue · all keys: toolbar popup › Hotkeys`)); }
    menu.scrollTop = keep;
  }
  function placeMenu() {
    if (menu.hidden) return;
    const b = SITE === 'yt' ? document.querySelector('#movie_player .kmg-yt-btn') : sbtn;
    const br = b && b.getBoundingClientRect().width ? b.getBoundingClientRect() : null, pr = Y.video ? playerRect(Y.video) : { right: innerWidth - 12, bottom: innerHeight - 60, top: 0 };
    const w = Math.min(300, innerWidth - 12), right = Math.min(innerWidth - 6, Math.max(w + 6, (pr.right || innerWidth) - 12));
    if (SITE !== 'yt' && br) { // our 字 sits at the top of the video: the menu opens below it
      const top = br.bottom + 6; menu.style.left = Math.max(6, Math.min(br.right, innerWidth - 6) - w) + 'px'; menu.style.bottom = ''; menu.style.top = top + 'px';
      menu.style.maxHeight = Math.max(160, innerHeight - top - 8) + 'px'; return;
    }
    const bottomAt = br ? br.top - 8 : (pr.bottom || innerHeight) - 60;
    menu.style.left = (right - w) + 'px'; menu.style.top = ''; menu.style.bottom = (innerHeight - bottomAt) + 'px';
    menu.style.maxHeight = Math.max(160, bottomAt - 6) + 'px';
  }
  function openMenu() { if (!S) return; loadKmStyle(true); buildMenu(); menu.hidden = false; mount(); placeMenu(); if (SITE !== 'yt') { clearTimeout(sbtnT); sbtn.classList.add('on'); } }
  function closeMenu() { menu.hidden = true; if (SITE !== 'yt') wakeSbtn(); }
  // clicks and keys in the menu are ours, not YouTube's (no play / pause, no shortcuts while you type a number)
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'keydown', 'keyup', 'keypress']) menu.addEventListener(t, e => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') closeMenu(); }, { passive: t === 'wheel' });
  document.addEventListener('mousedown', e => { if (menu.hidden) return; const p = e.composedPath(); if (p.includes(menu) || p.some(n => n.classList && n.classList.contains('kmg-yt-btn'))) return; closeMenu(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { closeMenu(); e.stopImmediatePropagation(); } }, true);
  addEventListener('resize', placeMenu);
  document.addEventListener('fullscreenchange', () => setTimeout(placeMenu, 200));

  function apply() { panels(); showYT(!(Y.on && Y.cues.length)); if (!Y.on) { Y.cur = -2; lineEl.hidden = true; enEl.hidden = true; modesEl.hidden = true; endRun(); if (Y.prime) endPrime(false); if (Card) Card.hide(); } button(); } // (on: the line stays; a setting change must not blink it away)

  // ---------- a new video ----------
  let loading = 0;
  function resetFor(v, vid, title, channel) {
    host.dataset.vid = vid; delete host.dataset.en; delete host.dataset.track; host.dataset.lines = 0;
    Y.vid = vid; Y.title = title || document.title; Y.video = v; Y.cues = []; pics.clear(); Y.words.clear(); Y.stats.clear(); Y.pitch.clear(); Y.bd.clear(); Y.bdP.clear(); closeBd(); Y.cur = -2; Y.track = null; Y.channel = channel || ''; Y.noise = { skip: {}, asked: [] }; txBuilt = false;
    Y.en = []; Y.enTrack = null; Y.enMap.clear(); endRun(); if (Y.prime) endPrime(false); Y.stopAt = null; Y.ap = Y.apDone = Y.primeDone = Y.primeMax = -1; Y.primeBack = null; Y.txQuery = ''; Y.sync = true; trkLines.clear(); Y.inAnki.clear();
    Y.off = 0; Y.fix = {}; Y.gram = null; Y.gramBusy = null; Y.queue = []; Y.qMsg = ''; Y.qOpen = new Set(); Y.rank.clear(); Y.rankOk = null; Y.gloss.clear();
    hookVideo(v);
    recStop();
  }
  // the lines are in: saved timing fixes, settings, the rest of the video's prep
  // （名前） speaker names and ［拍手］ sound notes some subtitles carry: hidden when ytNoNames is on (his ask, 1.20.0)
  const BRACKETS = /[（(【［\[〔《][^（()）【】［\]〔〕《》。！？\n]{1,16}[）)】］\]〕》]/g;
  const noNames = text => String(text).replace(BRACKETS, '').replace(/^[ \u3000]+|[ \u3000]+$/gm, '').replace(/^[:：]\s*/gm, '').replace(/\n{2,}/g, '\n').trim();
  async function useCues(my, t, cues, v) {
    if (S.ytNoNames !== false) cues = cues.map(c => ({ ...c, text: noNames(c.text) })).filter(c => c.text);
    Y.track = t; Y.cues = cues; host.dataset.track = t.how; host.dataset.lines = cues.length; loadKmStyle(true); loadQueue(Y.vid);
    Y.ownShift = false; Y.siteSync = []; Y.siteSynced = false;
    { const vid = Y.vid, sh = ((await chrome.storage.local.get('ytShift')).ytShift || {})[vid]; if (sh && vid === Y.vid && my === loading) { setShift(+sh, true); Y.ownShift = true; }
      const lf = ((await chrome.storage.local.get('ytLineFix')).ytLineFix || {})[vid];
      if (lf && vid === Y.vid && my === loading) for (const [k, v] of Object.entries(lf)) { const n = +k; if (Y.cues[n] && Array.isArray(v)) { lineFix(n, 0, +v[0] || 0, true); lineFix(n, 1, +v[1] || 0, true); } } }
    apply();
    say(`Kotoba: ${t.how} subtitles · ${cues.length} lines`);
    prepAll(my);
    if (!v.__kmgRec) { v.__kmgRec = true; v.addEventListener('play', () => { if (Y.video === v) recStart(); }); }
    if (!v.paused) recStart();
  }
  async function load() {
    const my = ++loading;
    if (SITE !== 'yt') return loadSite(my);
    const v = document.querySelector('#movie_player video, video.html5-main-video, video');
    if (!v || !/[?&]v=|\/shorts\/|\/live\//.test(location.href)) { off(); return; }
    let info = null;
    for (let i = 0; i < 20 && my === loading; i++) { info = await askTracks(); if (info && info.videoId && location.href.includes(info.videoId)) break; await sleep(500); }
    if (my !== loading || !info) return;
    if (info.videoId === Y.vid && Y.cues.length) return;
    resetFor(v, info.videoId, info.title, info.channel);
    const t = pickTrack(info.tracks || [], info.canTranslate);
    if (!t) { apply(); return; }
    const txt = await captionText(t);
    if (my !== loading) return;
    let cues = []; try { cues = parseCaptions(txt); } catch (e) { console.warn('Kotoba Web: captions', e); }
    if (!cues.length) { ccRestore(); apply(); say('Kotoba: could not read this video\'s Japanese subtitles.'); return; }
    await useCues(my, t, cues, v);
    loadEn(my, info, t).catch(() => {}).then(ccRestore); // YouTube's captions back off once the English is in too
  }

  // ---------- other sites (bettermelon.ru): the page's biggest video, the subtitle files it downloaded ----------
  function mainVideo() {
    let best = null, area = 0;
    for (const v of document.querySelectorAll('video')) { const r = v.getBoundingClientRect(), a = r.width * r.height; if (r.width >= 200 && a > area) { best = v; area = a; } }
    return best;
  }
  // which language a list of lines is in: Japanese (kana, or two kanji in a row) or English
  function langOf(cues) {
    const n = Math.min(cues.length, 60); let ja = 0, lat = 0;
    for (let i = 0; i < n; i++) { const t = cues[Math.floor(i * cues.length / n)].text; if (/[\u3040-\u30ff]/.test(t) || /[\u4e00-\u9fff]{2}/.test(t)) ja++; else if (/[a-z]{2}/i.test(t)) lat++; }
    return ja >= n * 0.4 ? 'ja' : lat >= n * 0.5 ? 'en' : '';
  }
  async function siteSources(v) {
    const out = [], add = (cues, how, url) => {
      if (!cues || cues.length < 3 || out.some(o => o.url === url)) return;
      // thumbnail / chapter files: their "lines" are picture addresses (…jpg#xywh=…), not words
      const n = Math.min(cues.length, 30); let pics = 0; for (let i = 0; i < n; i++) if (/#xywh=|^(https?:|\/)\S+$|\.(jpe?g|png|webp)(\?|#|$)/i.test(cues[i].text.trim())) pics++;
      if (pics >= n * 0.5) return;
      out.push({ cues, how, url, lang: langOf(cues) });
    };
    const here = location.pathname + location.search;
    for (const f of subFiles) if (f.page === here) try { add(parseCaptions(f.text), 'file', f.url); } catch {}
    for (const tr of v.querySelectorAll('track[src]')) { if (out.some(o => o.url === tr.src)) continue; try { const r = await fetch(tr.src, { credentials: 'include' }); if (r.ok) add(parseCaptions(await r.text()), 'track', tr.src); } catch {} }
    for (const [k, tt] of [...(v.textTracks || [])].entries()) try {
      if (tt.mode === 'disabled') tt.mode = 'hidden'; // its lines load (the site's own setting is put back when ours go off: hidden draws nothing)
      add([...(tt.cues || [])].map(c => ({ start: c.startTime, end: c.endTime, text: cleanSub(c.text || '') })).filter(c => c.text), 'texttrack', 'tt:' + k + ':' + (tt.label || tt.language));
    } catch {}
    for (const sc of document.querySelectorAll('script[type="application/json"], script#__NEXT_DATA__')) { const t = sc.textContent; if (t.length > 50 && t.length < 6e6 && /[\u3040-\u30ff]/.test(t)) try { add(parseJsonCues(JSON.parse(t)), 'page', 'page:' + (sc.id || '')); } catch {} }
    return out;
  }
  const most = (l, lang) => l.filter(s => s.lang === lang).sort((a, b) => b.cues.length - a.cues.length)[0] || null;
  async function loadSite(my) {
    let v = mainVideo();
    for (let i = 0; i < 20 && !v && my === loading; i++) { await sleep(1000); v = mainVideo(); }
    seenVideo = v || seenVideo;
    if (my !== loading) return;
    if (!v) { off(); return; }
    let src = [], ja = null;
    const vid = 'bm:' + location.pathname + location.search;
    for (let i = 0; i < 30 && my === loading; i++) {
      src = await siteSources(v); ja = most(src, 'ja'); if (ja) break;
      // bettermelon sometimes sends no Japanese until a refresh: after 12 s ask Jimaku (setting, on by default)
      if (i === 12 && S.ytJimakuAuto !== false && Y.vid === vid && !(Y.jimaku && Y.jimaku.tried === vid)) { Y.jimaku = { tried: vid }; jimakuLoad(null, true); }
      if (Y.vid === vid && Y.cues.length && Y.track && Y.track.jimaku) return; // Jimaku's are in
      if (i === 1 && Y.vid !== vid) { resetFor(v, vid, document.title.replace(/\s*[|\-–—]\s*bettermelon.*$/i, ''), ''); apply(); } // a new page: drop the last one's lines, 字 tells why there's none yet
      await new Promise(r => { waiters.push(r); setTimeout(r, 1000); });
    }
    if (my !== loading) return;
    if (vid === Y.vid && v === Y.video && Y.cues.length && (!ja || ja.cues.length <= Y.cues.length)) return;
    resetFor(v, vid, document.title.replace(/\s*[|\-–—]\s*bettermelon.*$/i, ''), '');
    if (!ja) { apply(); return; }
    await useCues(my, { how: 'Japanese', url: ja.url }, ja.cues, v);
    await siteEn(src);
    alignToEn();
  }
  // ---------- bettermelon: Japanese from Jimaku (Kotoba Mine finds the show by its AniList number in the address) ----------
  async function jimakuLoad(file, auto) {
    const m = /\/watch\/(\d+)\/(\d+)/.exec(location.pathname), v = Y.video || mainVideo();
    if (!m || !v) { if (!auto) say('Kotoba: open an episode first', 2500); return; }
    const vid = 'bm:' + location.pathname + location.search, here = location.pathname + location.search;
    Y.jimaku = { ...(Y.jimaku || {}), busy: true, err: '', tried: vid }; if (!menu.hidden) buildMenu();
    if (!auto) say('Kotoba: getting Japanese subtitles from Jimaku…', 4000);
    const meta = siteMeta[here] || {};
    const r = await send({ type: 'mm-jimaku', anilist: +m[1], ep: +m[2], titles: meta.titles || [], file: file || undefined });
    if (location.pathname + location.search !== here) return;
    let cues = []; try { if (r.text) cues = parseCaptions(r.text); } catch {}
    if (r.error || !cues.length) {
      Y.jimaku = { ...Y.jimaku, busy: false, err: r.error || 'Could not read the Jimaku file' + (r.name ? ' ' + r.name : '') + '.' };
      if (!auto || !/no subtitles|no file|API key/i.test(Y.jimaku.err)) say('Kotoba: ' + Y.jimaku.err, 5000);
      if (!menu.hidden) buildMenu(); return;
    }
    const my = ++loading, en = Y.vid === vid ? { cues: Y.en, track: Y.enTrack } : null;
    resetFor(v, vid, (r.entry && r.entry.title ? r.entry.title + ' · ep ' + m[2] : document.title), '');
    Y.jimaku = { busy: false, err: '', tried: vid, name: r.name, files: r.files || [r.name] };
    await useCues(my, { how: 'Japanese (Jimaku)', url: 'jimaku:' + r.name, jimaku: true }, cues, v);
    if (en && en.cues && en.cues.length) { Y.en = en.cues; Y.enTrack = en.track; Y.enMap.clear(); host.dataset.en = 'English'; render(); } else await siteEn();
    const off = alignToEn();
    say(`Kotoba: Japanese from Jimaku · ${cues.length} lines${off != null ? ` · timing matched to the English (${off > 0 ? '+' : ''}${off.toFixed(1)} s)` : ''}`, 4500);
    if (!menu.hidden) buildMenu();
  }
  // the Japanese file may be cut for another release (seconds off): line it up with the site's English, which fits this
  // video. Most common gap between Japanese and English line starts (0.25 s steps), if enough lines agree.
  function alignToEn() {
    if (Y.ownShift || !Y.en.length || Y.cues.length < 8) return null;
    const ja = Y.cues.map(c => c.start - Y.off), bins = new Map();
    for (const a of ja) for (const e of Y.en) { const d = e.start - a; if (Math.abs(d) <= 300) { const k = Math.round(d * 4); bins.set(k, (bins.get(k) || 0) + 1); } }
    let bk = 0, bn = 0; for (const [k, n] of bins) { const w = n + (bins.get(k - 1) || 0) + (bins.get(k + 1) || 0); if (w > bn) { bn = w; bk = k; } }
    if (bn < Math.max(6, Math.min(ja.length, Y.en.length) * 0.25)) return null;
    const off = Math.round(bk / 4 * 10) / 10;
    if (Math.abs(off - Y.off) >= 0.3) setShift(off, true);
    return off;
  }
  // the English line: an English file the page fetched (also one that comes after the Japanese)
  async function siteEn(src) {
    const vid = Y.vid; src = src || await siteSources(Y.video); if (vid !== Y.vid || Y.en.length) return;
    const en = most(src, 'en'); if (!en) return;
    Y.en = en.cues; Y.enTrack = { how: 'English', url: en.url }; Y.enMap.clear(); host.dataset.en = 'English'; render();
  }
  // bettermelon moves its Japanese file to match the video (the same file is often a few seconds off this video).
  // Its own line still changes (hidden) under ours: when it changes while the video plays, the line it shows tells
  // how far off the file is. Two readings that agree → our lines move the same way (unless you set your own [ / ]).
  const normLine = t => String(t).replace(/[（(][^）)]{0,20}[）)]/g, '').replace(/[\s、。，．・…―ー\-！？!?「」『』〜~♪]/g, '');
  let siteLast = '', siteSeekAt = 0;
  document.addEventListener('seeking', () => { siteSeekAt = Date.now(); }, true);
  function siteSyncTick() {
    if (SITE === 'yt' || !Y.cues.length || Y.siteSynced || Y.ownShift || !Y.video) return;
    const v = Y.video, els = [...document.querySelectorAll('[class*="group/subtitles"], [data-kmg-hid]')];
    const ja = els.map(plainText).find(t => /[\u3040-\u30ff\u4e00-\u9fff]/.test(t)) || '';
    const a = normLine(ja); if (a === siteLast) return; siteLast = a;
    if (a.length < 3 || v.paused || v.seeking || Date.now() - siteSeekAt < 1500) return;
    const t = v.currentTime, head = a.slice(0, Math.min(6, a.length));
    let best = null;
    for (const c of Y.cues) { const b = normLine(c.text); if (!b.includes(head) && !a.includes(b.slice(0, Math.min(6, b.length)))) continue; const d = t - (c.start - Y.off); if (Math.abs(d) <= 300 && (!best || Math.abs(d - Y.off) < Math.abs(best - Y.off))) best = d; }
    if (best == null) return;
    Y.siteSync.push(best); if (Y.siteSync.length > 4) Y.siteSync.shift();
    const L = Y.siteSync, agree = L.filter(x => Math.abs(x - best) < 0.6);
    if (agree.length < 2) return;
    const off = agree.reduce((p, x) => p + x, 0) / agree.length - 0.1; // (seen on average half a check late)
    Y.siteSynced = true;
    if (Math.abs(off - Y.off) >= 0.3) { setShift(off, true); say(`Kotoba: timing matched to bettermelon (${off > 0 ? '+' : ''}${(Math.round(off * 10) / 10).toFixed(1)} s)`, 2500); }
  }
  if (SITE !== 'yt') setInterval(siteSyncTick, 200);
  // a new page on a site that changes pages without reloading, or a new video element
  let lastHref = location.href, seenVideo = null;
  if (SITE !== 'yt') setInterval(() => {
    if (!S || dead) return;
    if (location.href !== lastHref) { lastHref = location.href; load(); return; }
    const v = mainVideo();
    if (v && v !== seenVideo) { seenVideo = v; if (v !== Y.video && (!Y.video || !Y.video.isConnected || !Y.cues.length)) load(); }
    else if (!v && Y.video && !Y.video.isConnected) off();
  }, 1000);
  // the English line (after the Japanese is up): a person's English, else YouTube's translation of the Japanese track
  async function loadEn(my, info, ja) {
    const e = pickEn(info.tracks || [], ja, info); if (!e) return;
    const txt = await captionText(e); if (my !== loading) return;
    let cues = []; try { cues = parseCaptions(txt); } catch {}
    if (!cues.length) return;
    Y.en = cues; Y.enTrack = e; Y.enMap.clear(); host.dataset.en = e.how;
    render(); if (txBuilt && !txEl.hidden) { const sub = txEl.querySelector('.hd .sub'); if (sub) sub.textContent = `${Y.track.how} · ${Y.cues.length} lines · ${e.how}`; applyFilter(); }
  }
  function off() { loading++; Y.cues = []; Y.cur = -1; lineEl.hidden = true; enEl.hidden = true; modesEl.hidden = true; endRun(); statsEl.hidden = true; txEl.hidden = true; showYT(true); qHeld = false; QT.close('off'); if (Card) Card.hide(); recStop(); host.remove(); }
  async function start() {
    if (SITE !== 'yt') window.postMessage({ kmgYtCmd: 'subfiles' }, location.origin); // the files the page fetched before we started
    S = await send({ type: 'mm-settings' }); if (S.error) return;
    Y.on = S.ytOn !== false && !(S.siteOff || []).includes(location.hostname);
    load();
    requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S && Y.cues.length) loadKmStyle(); }); // you may have changed Kotoba Mine's settings
  document.addEventListener('yt-navigate-finish', () => { if (S) load(); });
  addEventListener('resize', place);
  document.addEventListener('fullscreenchange', () => { mount(); place(); });
  let setSeq = 0; // quick changes (E E E): only the newest read counts, an older answer arriving late must not undo it
  chrome.storage.onChanged.addListener((ch, area) => { const my = ++setSeq; if (area === 'sync' && ch.settings && alive()) send({ type: 'mm-settings' }).then(s => { if (!s.error && my === setSeq) { const reload = S && (s.ytAuto !== S.ytAuto || s.ytTranslate !== S.ytTranslate || s.ytNoNames !== S.ytNoNames), renoise = S && (s.ytNoiseSkip !== S.ytNoiseSkip || s.ytNoiseAI !== S.ytNoiseAI); S = s; if (renoise && !reload && Y.cues.length) prepAll(loading); Y.on = S.ytOn !== false && !(S.siteOff || []).includes(location.hostname); if (Y.prime && !/prime/.test(S.ytListen || '')) endPrime(false); if (!menu.hidden) buildMenu(); if (reload) { Y.vid = ''; load(); } else { apply(); render(); if (S.ytPitch !== 'off' && Y.cur >= 0 && !Y.pitch.has(Y.cur)) pitchFor(Y.cur).then(render); } } }); });
  chrome.runtime.onMessage.addListener(msg => { if (msg && msg.type === 'mm-known-changed' && Y.cues.length) { Y.stats.clear(); Y.inAnki.clear(); (Y.cur >= 0 ? statusesFor(Y.cur).then(render) : Promise.resolve()).then(() => prepAll(loading)); } });
  start();
})();
