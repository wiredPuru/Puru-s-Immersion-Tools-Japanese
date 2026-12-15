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
  const Y = { vid: '', title: '', track: null, cues: [], words: new Map(), stats: new Map(), pitch: new Map(), bd: new Map(), cur: -1, on: true, video: null, pausedByUs: false, busy: false };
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
  const fileMatches = (url, t) => { try { const u = new URL(url); return u.searchParams.get('v') === Y.vid && (t.translate ? u.searchParams.get('tlang') === 'ja' : (u.searchParams.get('lang') || '').startsWith(t.lang) && !u.searchParams.get('tlang') && ((u.searchParams.get('kind') || '') === (t.kind || ''))); } catch { return false; } };
  async function captionText(t) {
    // 1. the player already downloaded it
    let hit = captured.slice().reverse().find(c => fileMatches(c.url, t) && c.text);
    if (hit) return hit.text;
    // 2. plain request
    try {
      const u = new URL(t.baseUrl, location.href); u.searchParams.set('fmt', 'json3'); if (t.translate) u.searchParams.set('tlang', 'ja');
      const r = await fetch(u.href, { credentials: 'include' }); const txt = r.ok ? await r.text() : '';
      if (txt && txt.trim().length > 20) return txt;
    } catch {}
    // 3. ask the player to load it (it signs its own request), and take what it downloads
    window.postMessage({ kmgYtCmd: 'load', lang: t.lang, kind: t.kind, translate: !!t.translate }, location.origin);
    for (let i = 0; i < 40; i++) {
      hit = captured.slice().reverse().find(c => fileMatches(c.url, t) && c.text && c.text.trim().length > 20);
      if (hit) return hit.text;
      await new Promise(r => { waiters.push(r); setTimeout(r, 250); });
    }
    return '';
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
    if (ask.length) { const r = await send({ type: 'mm-status', words: ask }); if (r.statuses) r.statuses.forEach((st, n) => { out[at[n]] = st || 'NEW'; }); }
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
    .menu { position: fixed; box-sizing: border-box; pointer-events: auto; width: 300px; max-width: calc(100vw - 12px); overflow-y: auto; overscroll-behavior: contain;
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
    .note { position: fixed; transform: translateX(-50%); pointer-events: none; padding: 4px 10px; border-radius: 6px; background: rgba(8,8,12,.78); color: #eee;
      font: 13px/1.4 system-ui, -apple-system, sans-serif; transition: opacity .4s; }
    .note[hidden] { display: none; }`;
  root.appendChild(st);
  const layer = el('div'); root.appendChild(layer);
  const lineEl = el('div', 'line'); lineEl.hidden = true; lineEl.setAttribute('lang', 'ja'); layer.appendChild(lineEl);
  const menu = el('div', 'menu'); menu.hidden = true; layer.appendChild(menu);
  const bdEl = el('div', 'bd'); bdEl.hidden = true; bdEl.setAttribute('lang', 'ja'); layer.appendChild(bdEl);
  const note = el('div', 'note'); note.hidden = true; layer.appendChild(note);
  let noteT = 0;
  function say(text, ms = 3500) { note.textContent = text; note.hidden = false; note.style.opacity = '1'; clearTimeout(noteT); noteT = setTimeout(() => { note.style.opacity = '0'; setTimeout(() => { note.hidden = true; }, 400); }, ms); place(); }

  function mount() { const parent = document.fullscreenElement || document.documentElement; if (host.parentNode !== parent) parent.appendChild(host); }
  function picRect(v) {
    const r = v.getBoundingClientRect(), vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh || !r.width || !r.height) return r;
    const k = Math.min(r.width / vw, r.height / vh), w = vw * k, h = vh * k;
    return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h, bottom: r.top + (r.height + h) / 2 };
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
    if (S.ytMatchKM !== false && kmStyle) return { size: kmStyle.subSize / 34 * 100, bottom: kmStyle.subBottom, shadow: kmStyle.subShadow, box: kmStyle.subBox, km: true };
    return { size: +S.ytSize || 100, bottom: S.ytBottom != null ? +S.ytBottom : 7, shadow: S.ytShadow != null ? +S.ytShadow : 4, box: +S.ytBox || 0, km: false };
  }
  // the same shadow / outline Kotoba Mine draws (player.js subShadowVars)
  function shadowCss(L, size) {
    L = Math.max(0, Math.min(10, L)); const a = Math.min(1, 0.55 + L * 0.05), blur = (1.5 + L * 0.7).toFixed(1);
    const sh = L === 0 ? 'none' : [...Array(1 + Math.ceil(L / 2))].map(() => `0 0 ${blur}px rgba(0,0,0,${a})`).concat(`0 ${Math.round(1 + L / 3)}px ${Math.round(2 + L / 2)}px rgba(0,0,0,${a})`).join(',');
    return { sh, stroke: (L <= 3 ? 0 : (L - 3) * 0.55 * (size / 34)).toFixed(2) + 'px' };
  }
  function place() {
    const v = Y.video; if (!v) return;
    const lk = look(), r = picRect(v), size = Math.max(16, Math.min(46, r.height * 0.052)) * (lk.size / 100);
    const sc = shadowCss(lk.shadow, size);
    lineEl.style.fontSize = size + 'px';
    lineEl.style.textShadow = sc.sh; lineEl.style.webkitTextStroke = sc.stroke + ' rgba(0,0,0,.92)';
    lineEl.style.background = `rgba(0,0,0,${Math.max(0, Math.min(90, lk.box)) / 100})`;
    lineEl.style.left = (r.left + r.width / 2) + 'px';
    lineEl.style.maxWidth = (r.width * 0.92) + 'px';
    // height from the bottom of the picture, but always above YouTube's control bar
    lineEl.style.bottom = Math.max(4, innerHeight - (r.top + r.height) + Math.max(r.height * Math.max(0, Math.min(85, lk.bottom)) / 100, 54)) + 'px';
    note.style.left = (r.left + r.width / 2) + 'px'; note.style.top = (r.top + 12) + 'px';
    if (!bdEl.hidden) { // over the video, just above our line (never on it)
      const lr = lineEl.getBoundingClientRect(), w = Math.min(Math.max(420, lr.width), r.width * 0.94, innerWidth - 12);
      const top = lineEl.hidden ? r.top + r.height * 0.9 : lr.top;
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
    if (i < 0 || !Y.on) { lineEl.hidden = true; lineEl.textContent = ''; return; }
    lineEl.textContent = '';
    if (!ws) lineEl.textContent = Y.cues[i].text;
    else {
      lineEl.appendChild(wordsNode(ws, Y.stats.get(i) || [], Y.pitch.get(i) || []));
    }
    lineEl.hidden = false; place();
  }
  async function setCur(i) {
    if (i === Y.cur) return;
    Y.cur = i; hover = null;
    if (!bdEl.hidden && i >= 0 && i !== bdFor) showBd(i, null);
    if (!(Card && Card.open && (Card.hovered || pinned))) { Card && Card.hide(); pinned = false; }
    if (i < 0) { render(); return; }
    render();
    const ws = await wordsFor(i); if (Y.cur !== i || !ws) return;
    render();
    if (!Y.stats.has(i)) { await statusesFor(i); if (Y.cur === i) render(); }
    if (S.ytPitch !== 'off' && !Y.pitch.has(i)) { await pitchFor(i); if (Y.cur === i) render(); }
  }
  const cueAt = t => { const c = Y.cues; let lo = 0, hi = c.length - 1, at = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (c[m].start <= t) { at = m; lo = m + 1; } else hi = m - 1; } return at >= 0 && t < c[at].end + 0.05 ? at : -1; };
  function tick() {
    if (dead) return;
    const v = Y.video;
    if (v && Y.cues.length && Y.on) { mount(); const i = cueAt(v.currentTime); if (i !== Y.cur) setCur(i); place(); }
    requestAnimationFrame(tick);
  }
  setInterval(() => { if (document.hidden && Y.video && Y.cues.length) setCur(cueAt(Y.video.currentTime)); }, 500); // rAF stops in background tabs

  // ---------- hover: the dictionary card; the video waits while you read ----------
  let Card = null, hover = null, pinned = false, overT = 0;
  const wordAt = t => { const s = t && t.closest ? t.closest('.w') : null; if (!s || !lineEl.contains(s)) return null; const ws = Y.words.get(Y.cur); const w = ws && ws[+s.dataset.k]; return w ? { s, w, k: +s.dataset.k, i: Y.cur } : null; };
  function openCard(h, click) {
    if (!h || !h.w.content) return;
    hover = h; lineEl.querySelectorAll('.hot').forEach(x => x.classList.remove('hot')); h.s.classList.add('hot');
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
    avoid: () => { const r = lineEl.getBoundingClientRect(); return r.width ? { left: r.left, top: r.top, width: r.width, height: r.height } : null; },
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

  // ---------- keys: Q card · A / D previous / next line · S replay ----------
  globalThis.__kmgYtOwns = e => !dead && Y.on && Y.cues.length > 0 && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && /^[qadsb]$/i.test(e.key);
  addEventListener('keydown', e => {
    if (!Y.on || !Y.cues.length || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.composedPath()[0] || e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = e.key.toLowerCase(), v = Y.video; let fn = null;
    if (k === 'q' && hover && hover.i === Y.cur) fn = async () => { say('Making a card for ' + (hover.w.base || hover.w.surface) + '…', 2000); const r = await addCard(hover); say(r.error ? 'Card: ' + r.error : '✓ Card added' + (r.made > 1 ? ` (${r.made})` : ''), 3000); };
    else if (k === 'a' || k === 'd') fn = () => {
      const now = v.currentTime; let j = -1;
      if (k === 'd') j = Y.cues.findIndex(c => c.start > now + 0.05);
      else Y.cues.forEach((c, n) => { if (c.start < now - 1) j = n; }); // back to the start of this line, or the one before when you're just in
      if (j < 0) return; v.currentTime = Y.cues[j].start + 0.01; v.play().catch(() => {});
    };
    else if (k === 'b') fn = () => { if (!bdEl.hidden) closeBd(); else { const h = hover && hover.i === Y.cur && hover.s.matches(':hover') ? hover : null; showBd(Y.cur >= 0 ? Y.cur : cueAt(v.currentTime), h && h.w); } };
    else if (k === 'escape' && !bdEl.hidden) fn = () => closeBd();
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
    ['sec', 'Which subtitles'],
    ['ytAuto', 'Auto-generated Japanese when there are no others', 'sw'],
    ['ytTranslate', "Auto-translated Japanese when there's no Japanese", 'sw'],
    ['sec', 'Look'],
    ['ytMatchKM', 'Same as Kotoba Mine', 'sw'],
    ['ytSize', 'Size', 'size'],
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
  const ownFromKM = () => { const lk = look(); return { ytSize: Math.round(lk.size), ytBottom: Math.round(lk.bottom), ytShadow: Math.round(lk.shadow), ytBox: Math.round(lk.box), ytMatchKM: false }; };
  function setS(patch) { return chrome.storage.sync.get('settings').then(({ settings = {} }) => chrome.storage.sync.set({ settings: { ...settings, ...patch } })).catch(() => {}); }
  function buildMenu() {
    const keep = menu.scrollTop; menu.textContent = '';
    const x = el('button', 'x', '✕'); x.title = 'Close (Esc)'; x.onclick = () => closeMenu(); menu.appendChild(x);
    const hd = el('div', 'hd'); hd.append(el('div', 'tt', 'Kotoba subtitles'), el('div', 'sub', Y.cues.length ? `${Y.track.how} · ${Y.cues.length} lines` : Y.vid ? 'No Japanese subtitles on this video' : 'Looking for Japanese subtitles…'));
    menu.appendChild(hd);
    for (const [key, label, kind] of MENU) {
      if (key === 'sec') { menu.appendChild(el('div', 'sec', label)); continue; }
      const row = el(kind === 'size' || kind === 'ctx' || kind === 'range' ? 'div' : 'label', 'row'); row.appendChild(el('span', null, label)); row.dataset.key = key;
      if (kind === 'sw') { const c = el('input', 'sw'); c.type = 'checkbox'; c.checked = key === 'ytOn' ? S.ytOn !== false : !!S[key]; c.onchange = () => setS({ [key]: c.checked }); row.appendChild(c); }
      else if (kind === 'size') {
        // Size % / Height %: show Kotoba Mine's value while "Same as Kotoba Mine" is on; a change switches to your own values
        const isSize = key === 'ytSize', lim = isSize ? [50, 250, 10] : [0, 85, 1];
        const v = () => Math.round(isSize ? look().size : look().bottom), box = el('span', 'size'), out = el('output', null, v() + '%');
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
      } else if (kind === 'ctx') {
        const box = el('span', 'size');
        for (const k of ['vnCtxBefore', 'vnCtxAfter']) { const n = el('input'); n.type = 'number'; n.min = 0; n.max = 3; n.value = +S[k] || 0; n.title = k === 'vnCtxBefore' ? 'Lines before' : 'Lines after'; n.onchange = () => setS({ [k]: Math.min(3, Math.max(0, +n.value || 0)) }); box.append(n); if (k === 'vnCtxBefore') box.append(el('span', null, '/')); }
        row.appendChild(box);
      } else { const sel = el('select'); for (const [v, t] of kind) { const o = el('option', null, t); o.value = v; sel.appendChild(o); } sel.value = S[key]; sel.onchange = () => setS({ [key]: sel.value }); row.appendChild(sel); }
      menu.appendChild(row);
    }
    menu.appendChild(el('div', 'keys', 'Hover a word · B breakdown · Q card · A / D line · S replay'));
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

  function apply() { showYT(!(Y.on && Y.cues.length)); if (!Y.on) { Y.cur = -2; lineEl.hidden = true; if (Card) Card.hide(); } else { Y.cur = -2; } button(); }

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
    Y.vid = info.videoId; Y.title = info.title || document.title; Y.video = v; Y.cues = []; Y.words.clear(); Y.stats.clear(); Y.pitch.clear(); Y.bd.clear(); closeBd(); Y.cur = -2; Y.track = null;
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
    v.addEventListener('play', recStart);
    if (!v.paused) recStart();
  }
  function off() { loading++; Y.cues = []; Y.cur = -1; lineEl.hidden = true; showYT(true); if (Card) Card.hide(); recStop(); host.remove(); }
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
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync' && ch.settings && alive()) send({ type: 'mm-settings' }).then(s => { if (!s.error) { const reload = S && (s.ytAuto !== S.ytAuto || s.ytTranslate !== S.ytTranslate); S = s; Y.on = S.ytOn !== false; if (!menu.hidden) buildMenu(); if (reload) { Y.vid = ''; load(); } else { apply(); render(); if (S.ytPitch !== 'off' && Y.cur >= 0 && !Y.pitch.has(Y.cur)) pitchFor(Y.cur).then(render); } } }); });
  chrome.runtime.onMessage.addListener(msg => { if (msg && msg.type === 'mm-known-changed' && Y.cur >= 0) { Y.stats.clear(); statusesFor(Y.cur).then(render); } });
  start();
})();
