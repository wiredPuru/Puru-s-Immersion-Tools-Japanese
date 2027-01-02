// Kotoba Web · text layer on the page you share with the Game window (e.g. a YouTube playthrough).
// The Game window reads the text box; this script puts invisible characters, each sized and placed
// over a character in the video, so you hover the game's own text. The dictionary card and the
// breakdown open beside the text box (never on top of it). The characters are plain page text,
// so Yomitan / Migaku can read them too. Clicks on a character don't reach the video player.
(() => {
  'use strict';
  if (window.top !== window) return;
  document.dispatchEvent(new CustomEvent('kotoba-manga-vn-replaced'));
  let dead = false;
  const alive = () => !dead && !!(globalThis.chrome && chrome.runtime && chrome.runtime.id);
  const send = msg => new Promise(res => {
    try { chrome.runtime.sendMessage(msg, r => res(chrome.runtime.lastError ? { error: chrome.runtime.lastError.message } : (r || {}))); }
    catch { res({ error: 'Kotoba Web was reloaded: refresh this page.' }); }
  });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // Lets the Game window find this tab when you share it (getCaptureHandle on the shared track)
  const handle = 'kmg-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  try { navigator.mediaDevices.setCaptureHandleConfig({ handle, exposeOrigin: false, permittedOrigins: ['*'] }); } catch {}

  let Card = null, focusWi = null;
  let S = null, on = false, rel = null, vid = null, last = '', line = null, pinned = false, overT = null, overLast = null, bdOpen = false;
  // the characters: plain page text (light DOM), invisible
  const textHost = document.createElement('div');
  textHost.id = 'kotoba-manga-vn';
  textHost.setAttribute('lang', 'ja');
  textHost.style.cssText = 'all:initial;position:fixed;z-index:2147483645;left:0;top:0;width:0;height:0;pointer-events:none;';
  // the card + breakdown: our own styles (shadow DOM)
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483646;left:0;top:0;width:0;height:0;';
  const root = host.attachShadow({ mode: 'open' }); host.id = 'kotoba-manga-vn-ui';
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = chrome.runtime.getURL('card.css'); root.appendChild(css);
  const st = document.createElement('style');
  st.textContent = `
    .bd { position: fixed; box-sizing: border-box; pointer-events: auto; background: #17181c; color: #e9e9ee; border: 1px solid #3a3b44; border-radius: 10px;
      box-shadow: 0 10px 30px rgba(0,0,0,.5); padding: 8px 30px 8px 12px; font: 13px/1.45 system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; overflow: auto; }
    .bd[hidden] { display: none; }
    .bd .x { position: absolute; top: 4px; right: 6px; background: none; border: 0; color: #a9abb6; font-size: 15px; cursor: pointer; padding: 2px 6px; }
    .bd .row { margin: 2px 0; } .bd .lab { display: inline-block; min-width: 16px; color: #8b8d99; font-weight: 700; margin-right: 4px; }
    .bd table { border-collapse: collapse; width: 100%; margin: 4px 0; } .bd td { padding: 2px 6px; border-top: 1px solid #2c2d35; vertical-align: top; }
    .bd td.c { font-size: 16px; white-space: nowrap; } .bd td.n { color: #a9abb6; font-size: 12px; } .bd tr.tg td { border-top: 0; padding: 0 6px 6px; } .bd-form { margin: 3px 0 0; font-size: 12px; color: #c9cad3; } .bd-form summary { cursor: pointer; color: #7cc4ff; } .bd-form div { margin: 2px 0 0 12px; } .bd-form-ex { font-style: italic; } .bd-form-cd, .cd-link { font-size: 12px; opacity: .8; margin: 4px 0 2px; } .bd-form-cd a, .cd-link a { color: inherit; text-decoration: underline; }
    .bd .hint { color: #8b8d99; } .bd .hint.busy::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 7px; border-radius: 50%; border: 2px solid #6aa8ff; border-right-color: transparent; vertical-align: -1px; animation: kmgspin .8s linear infinite; } @keyframes kmgspin { to { transform: rotate(360deg); } } .bd .err { color: #ff8a8a; } .bd .sent { font-size: 15px; margin-bottom: 4px; }`;
  root.appendChild(st);
  const layer = el('div'); root.appendChild(layer);
  const bd = el('div', 'bd'); bd.hidden = true; layer.appendChild(bd);
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;pointer-events:none;';
  textHost.appendChild(box);
  // optional thin strip with the line just under (or over) the text box: exact words to hover when a
  // character on the video doesn't line up (setting vnStrip)
  const strip = document.createElement('div');
  strip.style.cssText = 'position:absolute;box-sizing:border-box;pointer-events:auto;display:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'
    + 'height:20px;line-height:20px;padding:0 8px;max-width:100vw;transform:translateX(-50%);border-radius:4px;background:rgba(10,10,16,.45);color:rgba(255,255,255,.82);'
    + 'font:14px/20px "Hiragino Sans","Noto Sans JP",sans-serif;text-align:center;';
  textHost.appendChild(strip);
  // faint outline around each word it read, so you can see what was recognised (setting vnOutline)
  const outl = document.createElement('div');
  outl.style.cssText = 'position:absolute;pointer-events:none;';
  textHost.appendChild(outl);

  document.addEventListener('kotoba-manga-vn-replaced', () => { dead = true; off(); });

  // fullscreen hides everything outside the fullscreen element: live inside it
  function mount() {
    const parent = document.fullscreenElement || document.documentElement;
    if (textHost.parentNode !== parent) parent.appendChild(textHost);
    if (host.parentNode !== parent) parent.appendChild(host);
  }
  function off() { QT.close('off'); on = false; rel = null; vid = null; line = null; textHost.remove(); host.remove(); box.textContent = ''; bd.hidden = true; if (Card) Card.hide(); }

  // the picture inside a <video> can be letterboxed: the box follows the picture, not the element
  function picRect(v) {
    const r = v.getBoundingClientRect(), vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh || !r.width || !r.height) return r;
    const fit = getComputedStyle(v).objectFit;
    if (fit === 'fill') return r;
    const k = Math.min(r.width / vw, r.height / vh), w = vw * k, h = vh * k;
    return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h };
  }
  function videoAt(x, y) {
    let best = null, area = 0;
    for (const v of document.querySelectorAll('video')) {
      const r = picRect(v);
      if (x >= r.left && x <= r.left + r.width && y >= r.top && y <= r.top + r.height && r.width * r.height > area) { best = v; area = r.width * r.height; }
    }
    return best;
  }
  // box in viewport px now
  function boxRect() {
    if (!rel) return null;
    if (vid && vid.isConnected) { const r = picRect(vid); return { left: r.left + rel.x * r.width, top: r.top + rel.y * r.height, width: rel.w * r.width, height: rel.h * r.height }; }
    return { left: rel.x * innerWidth, top: rel.y * innerHeight, width: rel.w * innerWidth, height: rel.h * innerHeight };
  }
  function layout() {
    if (!on || dead) return;
    mount();
    const r = boxRect(); if (!r) return;
    Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    Object.assign(outl.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', display: S && S.vnOutline === 'off' ? 'none' : 'block' });
    const showStrip = !!(line && line.text) && !(S && S.vnStrip === 'off');
    strip.style.display = showStrip ? 'block' : 'none';
    if (showStrip) {
      const below = r.top + r.height + 3;
      Object.assign(strip.style, { left: (r.left + r.width / 2) + 'px', maxWidth: r.width + 'px', top: (below + 20 <= innerHeight - 2 ? below : Math.max(0, r.top - 23)) + 'px' });
    }
    for (const s of box.children) s.style.fontSize = Math.max(6, Math.round(parseFloat(s.dataset.h) * r.height * 0.85)) + 'px';
    // the Game window reads the shared picture: tell it where the box is now (fullscreen, theater mode…)
    const g = [r.left / innerWidth, r.top / innerHeight, r.width / innerWidth, r.height / innerHeight].map(n => +n.toFixed(4)).join(',');
    if (g !== last) { last = g; send({ type: 'vnl-geom', box: g.split(',').map(Number) }); }
    if (Card && Card.open) Card.place();
    if (!bd.hidden) placeBd();
  }
  addEventListener('resize', layout); addEventListener('scroll', layout, true);
  document.addEventListener('fullscreenchange', () => setTimeout(layout, 50));
  setInterval(layout, 500);

  function render() {
    box.textContent = ''; strip.textContent = ''; outl.textContent = '';
    if (!line) { layout(); return; }
    // one outline per word per text row
    let g = null;
    const flush = () => { if (!g) return; const w = line.words[g.wi] || {}, d = document.createElement('div');
      d.style.cssText = `position:absolute;box-sizing:border-box;left:${g.x0 * 100}%;top:${g.y0 * 100}%;width:${(g.x1 - g.x0) * 100}%;height:${(g.y1 - g.y0) * 100}%;border-radius:3px;`
        + (w.content ? 'border:1px solid rgba(255,255,255,.4);background:rgba(120,170,255,.10);' : 'border:1px solid rgba(255,255,255,.16);');
      outl.appendChild(d); g = null; };
    for (const c of line.chars) {
      if (g && (c.wi !== g.wi || Math.abs(c.y - g.y0) > c.h / 2)) flush();
      if (!g) g = { wi: c.wi, x0: c.x, y0: c.y, x1: c.x + c.w, y1: c.y + c.h };
      else { g.x0 = Math.min(g.x0, c.x); g.x1 = Math.max(g.x1, c.x + c.w); g.y1 = Math.max(g.y1, c.y + c.h); }
    }
    flush();
    line.words.forEach((w, wi) => { const s = document.createElement('span'); s.textContent = w.surface; s.dataset.wi = wi; if (w.content) s.style.cursor = 'pointer'; s.style.borderRadius = '2px'; strip.appendChild(s); });
    for (const c of line.chars) {
      const w = line.words[c.wi] || {};
      const s = document.createElement('span');
      s.textContent = c.t; s.dataset.wi = c.wi; s.dataset.h = c.h;
      s.style.cssText = `position:absolute;left:${c.x * 100}%;top:${c.y * 100}%;width:${c.w * 100}%;height:${c.h * 100}%;color:transparent;background:transparent;display:flex;align-items:center;justify-content:center;line-height:1;white-space:nowrap;overflow:visible;user-select:text;pointer-events:auto;border-radius:2px;font-family:"Hiragino Sans","Noto Sans JP",sans-serif;` + (w.content ? 'cursor:pointer;' : '');
      box.appendChild(s);
    }
    layout();
  }
  function hot(wi) { for (const s of [...box.children, ...strip.children]) s.style.boxShadow = wi != null && +s.dataset.wi === wi ? 'inset 0 -2px 0 rgba(76,157,255,.7)' : ''; }

  // ---------------- hover / click a character ----------------
  function wordAt(t) { const s = t && t.closest && t.closest('#kotoba-manga-vn span'); return s && line ? { s, wi: +s.dataset.wi, w: line.words[+s.dataset.wi] } : null; }
  // the row of text the hovered word is on, in viewport px (the card goes just under or over it)
  let curRow = null;
  function rowOf(s) {
    const y = parseFloat(s.style.top), h = parseFloat(s.style.height);
    const rs = [...box.children].filter(x => Math.abs(parseFloat(x.style.top) - y) < h / 2).map(x => x.getBoundingClientRect());
    const b = box.getBoundingClientRect(), top = Math.min(...rs.map(q => q.top)), bottom = Math.max(...rs.map(q => q.bottom));
    return { left: b.left, top, width: b.width, height: bottom - top };
  }
  function open(hit, click) {
    if (!hit || !hit.w || !hit.w.content) return;
    if (!click && QT.open && qWi === hit.wi) return; // reading its quick translation
    const rowEl = box.contains(hit.s) ? hit.s : null;
    curRow = rowEl ? () => rowOf(rowEl) : null;
    focusWi = hit.wi;
    hot(hit.wi); Card.show(hit.s, hit.w, (line.statuses || [])[hit.wi], click);
    if (click) pinned = true;
  }
  textHost.addEventListener('mouseover', e => {
    const hit = wordAt(e.target); if (!hit) return;
    clearTimeout(overT); overLast = hit; Card.cancelHide();
    if (pinned) return;
    if (S && S.vnHover === 'shift') { if (e.shiftKey) open(hit); } else overT = Card.intent(hit.s, () => open(hit), Math.max(120, Math.round(1000 * (+(S && S.popDelay) || 0))), e);
  });
  textHost.addEventListener('mouseout', () => { clearTimeout(overT); if (!pinned && Card.open && !Card.hovered) Card.hideLater(); });
  // the video player must not get clicks meant for a word (play / pause / seek)
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick']) {
    textHost.addEventListener(t, e => {
      const hit = wordAt(e.target); if (!hit) return;
      e.stopPropagation(); e.preventDefault();
      if (t === 'click') { pinned = false; open(hit, true); }
    });
    host.addEventListener(t, e => e.stopPropagation());
  }
  document.addEventListener('mousedown', e => {
    const p = e.composedPath(); if (p.includes(host) || p.includes(textHost)) return;
    if (Card && Card.open) { Card.hide(); pinned = false; hot(null); }
  }, true);

  Card = KMCard.create({
    layer, send,
    onMarked: () => send({ type: 'vnl-refresh' }),
    avoid: () => { // + the breakdown while it's open (the card never covers it, 1.20.0)
      const a = avoidBox(); if (!a || bd.hidden) return a;
      const q = bd.getBoundingClientRect(); if (!q.width) return a;
      const l = Math.min(a.left, q.left), t = Math.min(a.top, q.top);
      return { left: l, top: t, width: Math.max(a.left + a.width, q.right) - l, height: Math.max(a.top + a.height, q.bottom) - t };
    },
    anki: (w, cur) => send({ type: 'vnl-anki', w, cur, wi: focusWi }),
    breakdown: () => { Card.hide(); pinned = false; showBd(); },
    breakdownKey: () => KMKeys.short(S && S.keys, 'vnBd'), keys: () => S && S.keys,
    quick: () => showQuick(), quickKey: () => KMKeys.short(S && S.keys, 'vnQuick'), onShow: () => QT.close('popup'),
  });
  function avoidBox() { // the text box (a big box: just the row of the word) and the strip
      let r = boxRect(); if (!r) return null;
      if (r.height > innerHeight * 0.3 && curRow) return curRow();
      if (strip.style.display === 'none') return r;
      const q = strip.getBoundingClientRect(), top = Math.min(r.top, q.top), bottom = Math.max(r.top + r.height, q.bottom);
      return { left: r.left, top, width: r.width, height: bottom - top };
  }

  // ---------------- quick translation (Shift+V, 1.27.0): only the English of the sentence ----------------
  const QT = KMQuick.create({ parent: layer });
  let qWi = null;
  function showQuick() {
    if (!line || !line.text || bdOpen) return;
    const wi = overLast ? overLast.wi : focusWi, ws = line.words || [];
    let a = wi != null ? wi : ws.length - 1; while (a > 0 && !/[。！？!?…」』]$/.test((ws[a - 1] || {}).surface || '')) a--; // where the sentence starts
    clearTimeout(overT); Card.hide(); pinned = false; hot(null);
    QT.toggle({
      key: line.text + '#' + a,
      anchor: () => { const r = avoidBox(); return r && { left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height }; },
      ask: async () => { const r = await send({ type: 'vnl-quick', wi }); if (r.error) throw new Error(r.error); return r; },
    });
    qWi = wi;
  }

  // ---------------- breakdown beside the box ----------------
  function placeBd() {
    const r = boxRect(); if (!r) return;
    const w = Math.min(Math.max(r.width, 360), innerWidth - 12);
    bd.style.width = w + 'px'; bd.style.left = Math.min(Math.max(6, r.left + r.width / 2 - w / 2), innerWidth - w - 6) + 'px';
    // beside the box; when there's no room for it there (a tall box), beside the row being read, over the rest of the box
    bd.style.maxHeight = 'none'; bd.style.top = '0px'; bd.style.bottom = '';
    const need = Math.min(bd.scrollHeight + 2, 260);
    let top = r.top, bottom = r.top + r.height;
    if (Math.max(top, innerHeight - bottom) - 8 < need) { const q = readRow(); if (q) { top = q.top; bottom = q.top + q.height; } }
    const above = top - 8, below = innerHeight - bottom - 8;
    if (above >= below) { bd.style.maxHeight = Math.max(80, above - 6) + 'px'; bd.style.top = ''; bd.style.bottom = (innerHeight - top + 8) + 'px'; }
    else { bd.style.maxHeight = Math.max(80, below - 6) + 'px'; bd.style.bottom = ''; bd.style.top = (bottom + 8) + 'px'; }
  }
  // the row the breakdown is about: the hovered one, else the first row of the focused word, else the first row
  function readRow() {
    if (curRow) return curRow();
    const s = (focusWi != null && box.querySelector(`span[data-wi="${focusWi}"]`)) || box.firstElementChild;
    return s ? rowOf(s) : null;
  }
  function closeBd() { bd.hidden = true; bdOpen = false; }
  async function showBd() {
    if (!line || !line.text) return;
    QT.close('breakdown'); bdOpen = true; bd.hidden = false; bd.textContent = '';
    const x = el('button', 'x', '✕'); x.title = 'Close (B / Esc)'; x.onclick = closeBd; bd.appendChild(x);
    bd.appendChild(el('div', 'hint busy', 'Breaking down…')); placeBd();
    const forText = line.text, r = await send({ type: 'vnl-bd', wi: overLast ? overLast.wi : focusWi });
    if (!bdOpen || !line || line.text !== forText) return;
    bd.textContent = ''; bd.appendChild(x);
    if (r.error || !r.bd) { bd.appendChild(el('div', 'err', r.error || 'No breakdown.')); placeBd(); return; }
    const d = r.bd, row = (lab, val) => { if (!val) return; const e = el('div', 'row'); e.appendChild(el('span', 'lab', lab)); e.appendChild(document.createTextNode(val)); bd.appendChild(e); };
    if (r.sentence) { const e = el('div', 'sent', r.sentence); e.lang = 'ja'; bd.appendChild(e); }
    row('T', d.translation); row('L', d.literal);
    if (d.chunks && d.chunks.length) {
      const t = el('table');
      for (const c of d.chunks) { const tr = el('tr'); tr.append(el('td', 'c', c.chunk), el('td', null, c.meaning), el('td', 'n', c.explanation || '')); t.appendChild(tr); const h = typeof Forms !== 'undefined' ? Forms.deep(c, undefined, 'bd-form') : ''; if (h) { const g = el('tr', 'tg'), td = el('td'); td.colSpan = 3; td.innerHTML = h; g.appendChild(td); t.appendChild(g); if (typeof Forms !== 'undefined' && Forms.lazy) Forms.lazy(g, c, async c => { const q = await send({ type: 'mm-deep', chunk: c.chunk, sentence: r.sentence || line.text, name: c.gram }); if (q.error) throw new Error(q.error); return q; }, undefined, 'bd-form'); } }
      bd.appendChild(t);
    }
    row('N', d.nuance);
    placeBd();
  }

  // ---------------- keys (only while the layer is on) ----------------
  addEventListener('keydown', e => {
    if (!on || !line || KMSiteKeys.off() || KMSiteKeys.siteOff()) return;
    const t = e.composedPath()[0] || e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.key === 'Shift') { if (!e.repeat && S && S.vnHover === 'shift' && overLast && overLast.s.matches(':hover') && !pinned) open(overLast); return; }
    let fn = null;
    if (S && KMKeys.match(e, S.keys, 'vnQuick')) fn = showQuick;
    else if (S && KMKeys.match(e, S.keys, 'vnBd')) fn = () => (bdOpen ? closeBd() : showBd());
    else if (e.key === 'Escape' && (Card.open || bdOpen)) fn = () => { Card.hide(); pinned = false; hot(null); closeBd(); };
    if (fn) { e.preventDefault(); e.stopImmediatePropagation(); fn(); }
  }, true);

  // ---------------- messages from the Game window ----------------
  async function loadSettings() { const r = await send({ type: 'mm-settings' }); if (!r.error) S = r; }
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync' && ch.settings && alive()) loadSettings().then(layout); });
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || !/^vnl-/.test(msg.type) || dead) return false;
    if (msg.type === 'vnl-hello') { reply({ ok: !msg.handle || msg.handle === handle, handle }); return false; }
    if (msg.type === 'vnl-box') {
      // box as fractions of the shared picture = fractions of this tab's viewport
      const [fx, fy, fw, fh] = msg.box, x = fx * innerWidth, y = fy * innerHeight, w = fw * innerWidth, h = fh * innerHeight;
      vid = videoAt(x + w / 2, y + h / 2);
      if (vid) { const r = picRect(vid); rel = { x: (x - r.left) / r.width, y: (y - r.top) / r.height, w: w / r.width, h: h / r.height }; }
      else rel = { x: fx, y: fy, w: fw, h: fh };
      on = true; last = msg.box.map(n => +n.toFixed(4)).join(','); loadSettings(); layout();
      reply({ ok: true, video: !!vid }); return false;
    }
    if (msg.type === 'vnl-line') {
      const same = line && msg.line && line.text === msg.line.text;
      line = msg.line; render();
      if (!same) { QT.close('line'); closeBd(); if (!pinned) Card.hide(); hot(null); focusWi = null; overLast = null; }
      reply({ ok: true }); return false;
    }
    if (msg.type === 'vnl-off') { off(); reply({ ok: true }); return false; }
    return false;
  });
})();
