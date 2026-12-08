// Kotoba Manga page script: draw shapes over Japanese text in images, read them all at once,
// and lay the translation over each one. Hover the Japanese for the Kotoba Mine dictionary.
(() => {
  'use strict';
  // A tab opened before the extension was reloaded keeps the old copy of this script, which can no
  // longer talk to the extension. The toolbar buttons then inject a fresh copy; it retires the old one.
  const prev = window.__kotobaManga;
  if (prev && typeof prev.alive === 'function' && prev.alive()) return;
  document.dispatchEvent(new CustomEvent('kotoba-manga-replaced'));
  document.querySelectorAll('#kotoba-manga-host, #kotoba-manga-text').forEach(e => e.remove());
  let dead = false;
  window.__kotobaManga = { alive: () => !dead && !!(globalThis.chrome && chrome.runtime && chrome.runtime.id) };

  const send = msg => new Promise(res => {
    try { chrome.runtime.sendMessage(msg, r => res(chrome.runtime.lastError ? { error: 'Kotoba Manga was reloaded: refresh this page.' } : (r || {}))); }
    catch { res({ error: 'Kotoba Manga was reloaded: refresh this page.' }); }
  });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const frame = () => new Promise(r => requestAnimationFrame(() => r()));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  let S = null; // settings
  const state = { drawing: false, tool: 'rect', shapes: [], sel: null, hidden: false, running: false, url: pageKey() };

  // ---------------- host / shadow DOM ----------------
  const host = document.createElement('div');
  host.id = 'kotoba-manga-host';
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483646;top:0;left:0;width:0;height:0;';
  const root = host.attachShadow({ mode: 'closed' });
  for (const f of ['overlay.css', 'card.css']) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = chrome.runtime.getURL(f); root.appendChild(l); }
  const layer = el('div', 'layer'); root.appendChild(layer);
  const svg = svgEl('svg', { class: 'shapes' }); layer.appendChild(svg);
  const ovBox = el('div', 'ovs'); layer.appendChild(ovBox);
  const toasts = el('div', 'toasts'); layer.appendChild(toasts);
  let mounted = false;
  // Japanese-only mode: plain text in the normal page (not our closed shadow DOM), so immersion
  // extensions like Migaku or Yomitan can see, parse and pop up on it.
  const plainBox = document.createElement('div');
  plainBox.id = 'kotoba-manga-text';
  plainBox.setAttribute('lang', 'ja');
  plainBox.style.cssText = 'all:initial;position:fixed;z-index:2147483645;top:0;left:0;width:0;height:0;';
  document.addEventListener('kotoba-manga-replaced', () => { dead = true; S = null; host.remove(); plainBox.remove(); });
  function mount() {
    if (dead) return;
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (!plainBox.isConnected) (document.body || document.documentElement).appendChild(plainBox);
    mounted = true;
  }
  const jpOnly = () => !!(S && S.jpOnly);

  // ---------------- settings / storage ----------------
  function pageKey() { return location.origin + location.pathname + location.search; }
  async function loadSettings() { S = await send({ type: 'mm-settings' }); if (S.error) S = null; }
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'sync' && ch.settings) loadSettings().then(() => { renderAll(); });
  });

  async function savePage() {
    const key = 'p:' + state.url;
    const shapes = state.shapes.map(s => ({ id: s.id, kind: s.kind, anchor: s.anchor, g: s.g, res: s.res || null }));
    const { pageIndex = {} } = await chrome.storage.local.get('pageIndex');
    if (!shapes.length) { delete pageIndex[state.url]; await chrome.storage.local.remove(key); await chrome.storage.local.set({ pageIndex }); return; }
    pageIndex[state.url] = Date.now();
    const keep = Math.max(1, +(S && S.maxPages) || 50);
    const order = Object.entries(pageIndex).sort((a, b) => b[1] - a[1]);
    const drop = order.slice(keep).map(([u]) => u);
    for (const u of drop) delete pageIndex[u];
    await chrome.storage.local.set({ [key]: { shapes, at: Date.now() }, pageIndex });
    if (drop.length) await chrome.storage.local.remove(drop.map(u => 'p:' + u));
  }
  async function loadPage() {
    const key = 'p:' + state.url;
    const got = (await chrome.storage.local.get(key))[key];
    state.shapes = got && got.shapes ? got.shapes.map(s => ({ ...s, el: null })) : [];
    if (state.shapes.length) {
      mount();
      const { pageIndex = {} } = await chrome.storage.local.get('pageIndex');
      pageIndex[state.url] = Date.now(); chrome.storage.local.set({ pageIndex });
      refreshStatuses();
    }
    renderAll();
  }

  // ---------------- anchors: keep shapes on their image ----------------
  const MEDIA = new Set(['IMG', 'CANVAS', 'VIDEO', 'PICTURE', 'svg']);
  function bgUrl(e) { const b = getComputedStyle(e).backgroundImage; const m = b && b.match(/url\(["']?(.*?)["']?\)/); return m ? m[1] : null; }
  function anchorAt(cx, cy) {
    const prev = catcher.style.pointerEvents; catcher.style.pointerEvents = 'none';
    const list = document.elementsFromPoint(cx, cy).filter(e => e !== host);
    catcher.style.pointerEvents = prev;
    for (const e of list) {
      const r = e.getBoundingClientRect();
      if (r.width < 60 || r.height < 60) continue;
      if (e.tagName === 'IMG' && (e.currentSrc || e.src)) return { el: e, a: { type: 'img', src: e.currentSrc || e.src } };
      if (e.tagName === 'CANVAS') return { el: e, a: { type: 'canvas', idx: [...document.querySelectorAll('canvas')].indexOf(e), w: e.width, h: e.height } };
      if (e.tagName === 'VIDEO') return { el: e, a: { type: 'video', idx: [...document.querySelectorAll('video')].indexOf(e) } };
      const bu = bgUrl(e);
      if (bu && !/gradient/.test(bu)) return { el: e, a: { type: 'bg', src: bu } };
      if (MEDIA.has(e.tagName)) break;
    }
    return { el: null, a: { type: 'doc' } };
  }
  function findAnchor(a) {
    if (a.type === 'img') {
      for (const i of document.images) if ((i.currentSrc || i.src) === a.src) return i;
      for (const i of document.images) if (i.src === a.src || i.getAttribute('data-src') === a.src) return i;
      return null;
    }
    if (a.type === 'canvas') { const cs = document.querySelectorAll('canvas'); return cs[a.idx] || null; }
    if (a.type === 'video') return document.querySelectorAll('video')[a.idx] || null;
    if (a.type === 'bg') { for (const e of document.querySelectorAll('[style*="background"]')) if (bgUrl(e) === a.src) return e; return null; }
    return null;
  }
  // fractions of the anchor box -> viewport box (or document px for "doc")
  function anchorBox(s) {
    if (s.anchor.type === 'doc') return { x: -scrollX, y: -scrollY, w: 1, h: 1, doc: true };
    if (!s.ael || !s.ael.isConnected) s.ael = findAnchor(s.anchor);
    if (!s.ael) return null;
    const r = s.ael.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  function toView(s) {
    const b = anchorBox(s); if (!b) return null;
    const g = s.g;
    const box = { x: b.x + g.x * b.w, y: b.y + g.y * b.h, w: g.w * b.w, h: g.h * b.h };
    if (s.kind === 'free') box.pts = g.pts.map(([x, y]) => [b.x + x * b.w, b.y + y * b.h]);
    return box;
  }
  function toAnchor(a, ael, box) {
    let b;
    if (a.type === 'doc') b = { x: -scrollX, y: -scrollY, w: 1, h: 1 };
    else { const r = ael.getBoundingClientRect(); b = { x: r.left, y: r.top, w: r.width, h: r.height }; }
    const g = { x: (box.x - b.x) / b.w, y: (box.y - b.y) / b.h, w: box.w / b.w, h: box.h / b.h };
    if (box.pts) g.pts = box.pts.map(([x, y]) => [+((x - b.x) / b.w).toFixed(5), +((y - b.y) / b.h).toFixed(5)]);
    return g;
  }

  // ---------------- drawing ----------------
  const catcher = el('div', 'catcher');
  const pill = el('div', 'pill');
  const TOOLS = [['rect', '▭', 'rect'], ['ellipse', '◯', 'circle'], ['free', '✎', 'free']];
  function keyLabel(k) { if (!k) return ''; return (k.ctrl ? 'Ctrl+' : '') + (k.alt ? 'Alt+' : '') + (k.meta ? '⌘' : '') + (k.shift ? 'Shift+' : '') + (k.key.length === 1 ? k.key.toUpperCase() : k.key); }
  function buildPill() {
    pill.textContent = '';
    for (const [t, icon, k] of TOOLS) {
      const b = el('button', state.tool === t ? 'on' : '', icon + ' ' + keyLabel(S.keys[k]));
      b.onclick = e => { e.stopPropagation(); setTool(t); };
      pill.appendChild(b);
    }
    pill.appendChild(el('span', 'sep'));
    const run = el('button', '', '▶ ' + keyLabel(S.keys.run)); run.onclick = e => { e.stopPropagation(); runAll(); };
    const done = el('button', '', '✕'); done.onclick = e => { e.stopPropagation(); setDrawing(false); };
    pill.append(run, done);
  }
  function setTool(t) { state.tool = t; if (state.drawing) buildPill(); }
  function setDrawing(on) {
    if (on === state.drawing) return;
    state.drawing = on; mount();
    layer.classList.toggle('drawing', on);
    if (on) { closeModal(); buildPill(); layer.append(catcher, pill); }
    else { catcher.remove(); pill.remove(); state.sel = null; cur = null; }
    renderAll();
  }

  let cur = null; // shape being drawn
  let edit = null; // { s, mode: 'move' | handle id, b0, x0, y0 } while moving / resizing the selected shape
  const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const CURSORS = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', move: 'move' };
  function handlePoints(b) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = b.x + b.w, d = b.y + b.h;
    return { nw: [b.x, b.y], n: [cx, b.y], ne: [r, b.y], e: [r, cy], se: [r, d], s: [cx, d], sw: [b.x, d], w: [b.x, cy] };
  }
  function editTarget(x, y) {
    const s = state.sel && state.shapes.find(q => q.id === state.sel); if (!s) return null;
    const b = toView(s); if (!b) return null;
    const hp = handlePoints(b);
    for (const h of HANDLES) if (Math.abs(hp[h][0] - x) <= 8 && Math.abs(hp[h][1] - y) <= 8) return { s, mode: h, b };
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return { s, mode: 'move', b };
    return null;
  }
  function editedBox(ed, x, y) {
    const { b0, mode } = ed; const dx = x - ed.x0, dy = y - ed.y0;
    let l = b0.x, t = b0.y, r = b0.x + b0.w, d = b0.y + b0.h;
    if (mode === 'move') { l += dx; r += dx; t += dy; d += dy; }
    else {
      if (mode.includes('w')) l = Math.min(l + dx, r - 10);
      if (mode.includes('e')) r = Math.max(r + dx, l + 10);
      if (mode.includes('n')) t = Math.min(t + dy, d - 10);
      if (mode.includes('s')) d = Math.max(d + dy, t + 10);
    }
    const box = { x: l, y: t, w: r - l, h: d - t };
    if (ed.s.kind === 'free') box.pts = b0.pts.map(([px, py]) => [l + (px - b0.x) / b0.w * box.w, t + (py - b0.y) / b0.h * box.h]);
    return box;
  }
  catcher.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    const tgt = editTarget(e.clientX, e.clientY);
    if (tgt) { edit = { s: tgt.s, mode: tgt.mode, b0: tgt.b, x0: e.clientX, y0: e.clientY, moved: false }; return; }
    cur = { x0: e.clientX, y0: e.clientY, pts: [[e.clientX, e.clientY]], moved: false };
  });
  window.addEventListener('mousemove', e => {
    if (edit) {
      if (Math.hypot(e.clientX - edit.x0, e.clientY - edit.y0) > 2) edit.moved = true;
      if (edit.moved) { const box = editedBox(edit, e.clientX, e.clientY); edit.s.g = toAnchor(edit.s.anchor, edit.s.ael, box); renderAll(); }
      return;
    }
    if (state.drawing && !cur) { const t = editTarget(e.clientX, e.clientY); catcher.style.cursor = t ? CURSORS[t.mode] : 'crosshair'; }
    if (!cur) return;
    cur.x1 = e.clientX; cur.y1 = e.clientY;
    if (Math.hypot(cur.x1 - cur.x0, cur.y1 - cur.y0) > 4) cur.moved = true;
    if (state.tool === 'free') { const l = cur.pts[cur.pts.length - 1]; if (Math.hypot(l[0] - e.clientX, l[1] - e.clientY) > 3) cur.pts.push([e.clientX, e.clientY]); }
    drawPreview();
  }, true);
  window.addEventListener('mouseup', e => {
    if (edit) {
      const ed = edit; edit = null;
      if (ed.moved) {
        // the spot changed: keep the old reading on screen, but read it again on the next run
        if (ed.s.res && (ed.s.res.text || ed.s.res.error)) ed.s.res.stale = true;
        if (modal.s === ed.s) closeModal();
        renderAll(); savePage();
      } else selectAt(e.clientX, e.clientY);
      return;
    }
    if (!cur) return;
    const c = cur; cur = null; drawPreview();
    if (!c.moved) { selectAt(e.clientX, e.clientY); return; }
    let box;
    if (state.tool === 'free') {
      const xs = c.pts.map(p => p[0]), ys = c.pts.map(p => p[1]);
      box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), pts: c.pts };
    } else {
      box = { x: Math.min(c.x0, c.x1), y: Math.min(c.y0, c.y1), w: Math.abs(c.x1 - c.x0), h: Math.abs(c.y1 - c.y0) };
    }
    if (box.w < 8 || box.h < 8) return;
    const { el: ael, a } = anchorAt(box.x + box.w / 2, box.y + box.h / 2);
    const s = { id: Math.random().toString(36).slice(2, 9), kind: state.tool, anchor: a, ael, g: null, res: null };
    s.g = toAnchor(a, ael, box);
    state.shapes.push(s); state.sel = null;
    renderAll(); savePage();
  }, true);
  catcher.addEventListener('wheel', e => {
    // let the page underneath scroll (manga readers often scroll inside a box, not the window)
    catcher.style.pointerEvents = 'none';
    let t = document.elementFromPoint(e.clientX, e.clientY);
    catcher.style.pointerEvents = '';
    while (t && t !== document.documentElement) {
      const cs = getComputedStyle(t);
      if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (t.scrollHeight > t.clientHeight + 2 || t.scrollWidth > t.clientWidth + 2)) break;
      t = t.parentElement;
    }
    if (t && t !== document.documentElement) t.scrollBy(e.deltaX, e.deltaY); else window.scrollBy(e.deltaX, e.deltaY);
    e.preventDefault();
  }, { passive: false });
  let preview = null;
  function drawPreview() {
    if (preview) { preview.remove(); preview = null; }
    if (!cur || !cur.moved) return;
    if (state.tool === 'free') preview = svgEl('polyline', { class: 'sh', points: cur.pts.map(p => p.join(',')).join(' ') });
    else {
      const x = Math.min(cur.x0, cur.x1), y = Math.min(cur.y0, cur.y1), w = Math.abs(cur.x1 - cur.x0), h = Math.abs(cur.y1 - cur.y0);
      preview = state.tool === 'ellipse' ? svgEl('ellipse', { class: 'sh', cx: x + w / 2, cy: y + h / 2, rx: w / 2, ry: h / 2 }) : svgEl('rect', { class: 'sh', x, y, width: w, height: h, rx: 4 });
    }
    svg.appendChild(preview);
  }
  function selectAt(x, y) {
    let hit = null;
    for (const s of state.shapes) { const b = toView(s); if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) hit = s; }
    state.sel = hit ? hit.id : null; renderAll();
  }
  function removeShape(id) {
    if (modal.s && modal.s.id === id) closeModal();
    state.shapes = state.shapes.filter(s => s.id !== id);
    if (state.sel === id) state.sel = null;
    renderAll(); savePage();
  }

  // ---------------- rendering ----------------
  function shapeEl(s, b) {
    const cls = 'sh' + (s.res && !s.res.error ? ' done' : '') + (s.res && s.res.error ? ' err' : '') + (s.busy ? ' busy' : '') + (state.sel === s.id ? ' sel' : '');
    if (s.kind === 'ellipse') return svgEl('ellipse', { class: cls, cx: b.x + b.w / 2, cy: b.y + b.h / 2, rx: b.w / 2, ry: b.h / 2 });
    if (s.kind === 'free') return svgEl('polygon', { class: cls, points: b.pts.map(p => p.join(',')).join(' ') });
    return svgEl('rect', { class: cls, x: b.x, y: b.y, width: b.w, height: b.h, rx: 4 });
  }
  function renderShapes() {
    for (const n of [...svg.childNodes]) if (n !== preview) n.remove();
    const order = readingOrder(state.shapes);
    order.forEach((s, i) => {
      const b = toView(s); s.view = b;
      if (!b) return;
      const hasOv = s.res && (s.res.text || s.res.error) && !state.hidden;
      if (hasOv && !state.drawing && !s.busy) return; // the overlay covers it
      svg.appendChild(shapeEl(s, b));
      if (state.drawing && state.sel === s.id) {
        if (s.kind !== 'rect') svg.appendChild(svgEl('rect', { class: 'bbox', x: b.x, y: b.y, width: b.w, height: b.h }));
        const hp = handlePoints(b);
        for (const h of HANDLES) svg.appendChild(svgEl('rect', { class: 'hd', x: hp[h][0] - 4, y: hp[h][1] - 4, width: 8, height: 8 }));
      }
      if (state.drawing || s.busy) {
        const g = svgEl('g', {});
        g.appendChild(svgEl('circle', { class: 'numbg', cx: b.x + b.w - 2, cy: b.y + 2, r: 9 }));
        const t = svgEl('text', { class: 'num', x: b.x + b.w - 2, y: b.y + 6, 'text-anchor': 'middle' }); t.textContent = i + 1;
        g.appendChild(t); svg.appendChild(g);
      }
    });
    if (preview) svg.appendChild(preview);
  }
  function renderAll() {
    if (!mounted && !state.shapes.length) return;
    if (!S) return;
    renderShapes();
    layer.classList.toggle('hidden-ov', state.hidden);
    const seen = new Set();
    for (const s of state.shapes) {
      if (!s.res || !(s.res.text || s.res.error)) { if (s.ov) { s.ov.remove(); s.ov = null; } continue; }
      seen.add(s.id);
      if (!s.ov || s.ovKey !== ovKey(s)) buildOverlay(s);
      placeOverlay(s);
    }
    for (const o of [...ovBox.children, ...plainBox.children]) if (!seen.has(o.dataset.id) || (o.parentNode === plainBox) !== jpOnly()) o.remove();
    plainBox.style.display = state.hidden ? 'none' : '';
    for (const o of plainBox.children) { o.style.pointerEvents = state.drawing ? 'none' : 'auto'; o.style.opacity = state.drawing ? '.25' : '1'; }
  }
  const ovKey = s => [jpOnly() ? 'jp' : '', s.res.text, s.res.en, s.res.error, s.viewMode || S.show, S.theme, S.furigana, S.underline, (s.res.statuses || []).join(','), s.res.breakdown ? 1 : 0, s.busy ? 1 : 0].join('|');

  function viewOf(s) { return s.viewMode || S.show || 'en'; }
  // words -> spans with furigana; interactive spans get class "w" and data-k (pop-up) for the dictionary
  function furiParts(span, w) {
    for (const [surf, rd] of w.furi) for (const [txt, furi] of JA.rubyParts(surf, rd)) {
      if (furi) { const r = el('ruby'); r.appendChild(document.createTextNode(txt)); r.appendChild(el('rt', null, furi)); span.appendChild(r); }
      else span.appendChild(document.createTextNode(txt));
    }
  }
  function modalWords(words, statuses, furiMode) {
    const wrap = el('span', 'ja');
    words.forEach((w, i) => {
      const st = (statuses || [])[i];
      const live = w.content && kmLink.ok;
      const span = el('span', (live ? 'w' : 'nw') + (w.content && kmLink.ok ? ' ws-' + (st ? st.toLowerCase() : 'new') : ''));
      if (live) { span.dataset.k = modal.words.length; modal.words.push([w, st]); }
      const furiOn = furiMode === 'on' || (furiMode === 'new' && w.content && st !== 'KNOWN' && st !== 'IGNORED');
      if (furiOn) furiParts(span, w); else span.textContent = w.surface;
      wrap.appendChild(span);
    });
    return wrap;
  }
  // Is Kotoba Mine reachable from this tab? If not, the pop-up shows furigana only.
  const kmLink = { ok: true, at: 0 };
  async function checkKM() {
    if (Date.now() - kmLink.at < 60e3) return kmLink.ok;
    kmLink.at = Date.now();
    const r = await send({ type: 'mm-km-status' });
    kmLink.ok = !!(r && r.version);
    return kmLink.ok;
  }
  async function statusesFor(words) {
    const ask = []; const idx = [];
    words.forEach((w, i) => { if (w.content) { ask.push([w.base, w.baseReading || '']); idx.push(i); } });
    if (!ask.length || !kmLink.ok) return words.map(() => null);
    const r = await send({ type: 'mm-status', words: ask });
    const out = words.map(() => null);
    if (r.statuses) r.statuses.forEach((st, k) => { out[idx[k]] = st || 'NEW'; });
    return out;
  }

  function jaNode(s, vertical) {
    const wrap = el('span', 'ja');
    const words = s.res.words;
    if (!words) { wrap.textContent = s.res.text; return wrap; }
    words.forEach((w, i) => {
      const st = (s.res.statuses || [])[i];
      const span = el('span', 'w' + (w.content ? ' ws-' + (st ? st.toLowerCase() : 'new') : ''));
      span.dataset.i = i;
      const furiOn = S.furigana === 'on' || (S.furigana === 'new' && w.content && st !== 'KNOWN' && st !== 'IGNORED');
      if (furiOn && !vertical) {
        for (const [surf, rd] of w.furi) for (const [txt, furi] of JA.rubyParts(surf, rd)) {
          if (furi) { const r = el('ruby'); r.appendChild(document.createTextNode(txt)); r.appendChild(el('rt', null, furi)); span.appendChild(r); }
          else span.appendChild(document.createTextNode(txt));
        }
      } else span.textContent = w.surface;
      wrap.appendChild(span);
    });
    return wrap;
  }
  function buildPlain(s) {
    const dark = S.theme === 'dark';
    const ov = document.createElement('div');
    ov.dataset.id = s.id;
    ov.style.cssText = `all:initial;position:fixed;box-sizing:border-box;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden;
      border-radius:${s.kind === 'ellipse' ? '50%' : '10px'};background:${dark ? '#141418' : '#fff'};color:${dark ? '#f4f4f6' : '#121214'};
      border:1.5px solid ${dark ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.22)'};box-shadow:0 2px 10px rgba(0,0,0,.28);cursor:text;`;
    const txt = document.createElement('div');
    txt.className = 'txt';
    txt.style.cssText = 'all:initial;display:block;width:100%;text-align:center;max-height:100%;overflow:hidden;overflow-wrap:anywhere;line-height:1.35;font-weight:500;color:inherit;user-select:text;-webkit-user-select:text;font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic UI","Noto Sans JP",system-ui,sans-serif;';
    txt.textContent = s.res.text || s.res.error || '';
    ov.appendChild(txt);
    plainBox.appendChild(ov);
    s.ov = ov; s.ovKey = ovKey(s); s.fitFor = null;
  }
  function buildOverlay(s) {
    if (s.ov) s.ov.remove();
    if (jpOnly()) return buildPlain(s);
    const ov = el('div', 'ov' + (s.kind === 'ellipse' ? ' ellipse' : '') + (S.theme === 'dark' ? ' dark' : '') + (S.underline ? ' under' : '') + (s.busy ? ' busy' : ''));
    ov.dataset.id = s.id;
    const txt = el('div', 'txt');
    const v = viewOf(s);
    const b = s.view || toView(s) || { w: 100, h: 100 };
    if (s.res.error && !s.res.text) txt.appendChild(el('span', 'err', s.res.error));
    else if (v === 'ja' || !s.res.en) {
      txt.appendChild(jaNode(s, false));
      if (!s.res.en && s.res.enError) { txt.appendChild(el('br')); txt.appendChild(el('span', 'err', s.res.enError)); }
    } else if (v === 'both') {
      const j = jaNode(s, false); j.classList.add('both-ja'); txt.appendChild(j);
      txt.appendChild(document.createTextNode(s.res.en));
    } else txt.textContent = s.res.en;
    ov.appendChild(txt);
    const tools = el('div', 'tools');
    const tb = (label, title, fn) => { const x = el('button', '', label); x.title = title; x.onclick = e => { e.stopPropagation(); fn(); }; tools.appendChild(x); };
    tb(v === 'en' ? 'あ' : v === 'ja' ? 'A+あ' : 'A', 'Switch Japanese / English', () => { s.viewMode = v === 'en' ? 'ja' : v === 'ja' ? 'both' : 'en'; renderAll(); });
    tb('Breakdown', 'Kotoba Mine breakdown', () => openModal(s, { pin: true, breakdown: true, force: true }));
    tb('⧉', 'Copy the Japanese', () => { navigator.clipboard.writeText(s.res.text || '').then(() => toast('Copied 「' + (s.res.text || '').slice(0, 20) + '」')); });
    tb('↻', 'Read this one again', () => { s.res = null; runAll([s]); });
    tb('✕', 'Delete this shape', () => removeShape(s.id));
    if (modalWhat() === 'off') ov.appendChild(tools); // otherwise the pop-up has these buttons
    ov.addEventListener('mouseover', onWordOver);
    ov.addEventListener('mouseout', onWordOut);
    ov.addEventListener('click', e => { const w = e.target.closest('.w'); if (w) { e.stopPropagation(); showCardFor(s, +w.dataset.i, w, true); } });
    ovBox.appendChild(ov);
    s.ov = ov; s.ovKey = ovKey(s); s.fitFor = null;
  }
  function placeOverlay(s) {
    const b = s.view;
    if (!b || b.w < 4) { s.ov.style.display = 'none'; return; }
    s.ov.style.display = s.ov.parentNode === plainBox ? 'flex' : '';
    const pad = s.kind === 'ellipse' ? `${Math.round(b.h * 0.13)}px ${Math.round(b.w * 0.12)}px` : `${Math.min(6, b.h * 0.06)}px ${Math.min(8, b.w * 0.06)}px`;
    Object.assign(s.ov.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', padding: pad });
    const fk = Math.round(b.w) + 'x' + Math.round(b.h);
    if (s.fitFor !== fk) { s.fitFor = fk; fit(s.ov); }
  }
  // largest font size that still fits the shape
  function fit(ov) {
    const t = ov.querySelector('.txt');
    let lo = 7, hi = Math.max(8, +(S.fontMax) || 26), best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      t.style.fontSize = mid + 'px';
      const ok = t.scrollHeight <= t.clientHeight + 1 && t.scrollWidth <= t.clientWidth + 1 && t.offsetHeight <= ov.clientHeight + 1;
      if (ok) { best = mid; lo = mid + 1; } else hi = mid - 1;
    }
    t.style.fontSize = Math.max(7, best) + 'px';
    return best;
  }
  let raf = 0;
  const schedule = () => { if (!raf && !dead) raf = requestAnimationFrame(() => { raf = 0; if (state.shapes.length || state.drawing) renderAll(); Card.place(); }); };
  window.addEventListener('scroll', schedule, true);
  window.addEventListener('resize', schedule);
  setInterval(schedule, 700);

  // ---------------- reading order ----------------
  function readingOrder(list) {
    const items = list.map(s => ({ s, b: s.view || toView(s) })).filter(x => x.b);
    const rest = list.filter(s => !items.some(x => x.s === s));
    items.sort((a, b) => a.b.y - b.b.y);
    const rows = [];
    for (const it of items) {
      const row = rows[rows.length - 1];
      if (row && it.b.y < row.bottom - Math.min(it.b.h, row.minH) * 0.35) { row.items.push(it); row.bottom = Math.max(row.bottom, it.b.y + it.b.h); row.minH = Math.min(row.minH, it.b.h); }
      else rows.push({ items: [it], bottom: it.b.y + it.b.h, minH: it.b.h });
    }
    const rtl = (S && S.order) !== 'ltr';
    const out = [];
    for (const r of rows) { r.items.sort((a, b) => rtl ? (b.b.x + b.b.w) - (a.b.x + a.b.w) : a.b.x - b.b.x); out.push(...r.items.map(x => x.s)); }
    return out.concat(rest);
  }

  // ---------------- toasts ----------------
  function toast(text, opts = {}) {
    mount();
    const t = el('div', 'toast' + (opts.err ? ' err' : ''));
    const msg = el('div', null, text); t.appendChild(msg);
    let bar = null;
    if (opts.progress) { bar = el('div', 'bar'); bar.appendChild(el('i')); t.appendChild(bar); }
    toasts.appendChild(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    const api = {
      set(txt, frac) { msg.textContent = txt; if (bar && frac != null) bar.firstChild.style.width = Math.round(frac * 100) + '%'; },
      done(after = 2500) { setTimeout(() => t.remove(), after); },
    };
    if (!opts.progress) api.done(opts.ms || (opts.err ? 7000 : 2800));
    return api;
  }

  // ---------------- capture + crop ----------------
  function fullyVisible(b) { return b.x >= 0 && b.y >= 0 && b.x + b.w <= innerWidth && b.y + b.h <= innerHeight; }
  function scroller(e) {
    while (e && e !== document.body && e !== document.documentElement) {
      const cs = getComputedStyle(e);
      if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2)) return e;
      e = e.parentElement;
    }
    return window;
  }
  const touched = new Map(); // scroll boxes we moved, to put back afterwards
  async function bringIntoView(s) {
    const b = toView(s); if (!b) return;
    const sc = s.ael ? scroller(s.ael) : window;
    if (!touched.has(sc)) touched.set(sc, sc === window ? [scrollX, scrollY] : [sc.scrollLeft, sc.scrollTop]);
    const dy = b.y + b.h / 2 - innerHeight / 2, dx = (b.x < 0 || b.x + b.w > innerWidth) ? b.x + b.w / 2 - innerWidth / 2 : 0;
    sc.scrollBy({ left: dx, top: dy, behavior: 'instant' });
    await sleep(250);
  }
  async function captureNow() {
    host.style.visibility = 'hidden'; plainBox.style.visibility = 'hidden';
    await frame(); await frame(); await sleep(30);
    const r = await send({ type: 'mm-capture' });
    host.style.visibility = ''; plainBox.style.visibility = '';
    if (r.error || !r.url) throw new Error(r.error || 'Could not take a screenshot of this tab.');
    const blob = await (await fetch(r.url)).blob();
    return createImageBitmap(blob);
  }
  function crop(bmp, s, b) {
    const k = bmp.width / innerWidth;
    const x0 = Math.max(0, b.x), y0 = Math.max(0, b.y), x1 = Math.min(innerWidth, b.x + b.w), y1 = Math.min(innerHeight, b.y + b.h);
    const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
    let scale = k; const maxSide = 1200;
    if (Math.max(w, h) * scale > maxSide) scale = maxSide / Math.max(w, h);
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.save();
    if (s.kind !== 'rect') {
      g.beginPath();
      if (s.kind === 'ellipse') g.ellipse((b.x + b.w / 2 - x0) * scale, (b.y + b.h / 2 - y0) * scale, b.w / 2 * scale, b.h / 2 * scale, 0, 0, Math.PI * 2);
      else b.pts.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo']((px - x0) * scale, (py - y0) * scale));
      g.closePath(); g.clip();
    }
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, x0 * k, y0 * k, w * k, h * k, 0, 0, c.width, c.height);
    g.restore();
    return c.toDataURL('image/png');
  }

  // ---------------- translation ----------------
  let builtin = null;
  async function builtinTranslator(interactive) {
    if (builtin) return builtin;
    if (!('Translator' in self)) return null;
    const opts = { sourceLanguage: 'ja', targetLanguage: 'en' };
    const av = await Translator.availability(opts).catch(() => 'unavailable');
    if (av === 'unavailable') return null;
    if (av !== 'available' && !interactive) return null;
    let tt = null;
    builtin = await Translator.create({ ...opts, monitor(m) { m.addEventListener('downloadprogress', e => { tt = tt || toast('Downloading the browser\'s Japanese→English model…', { progress: true }); tt.set('Downloading the browser\'s Japanese→English model…', e.loaded); }); } });
    if (tt) tt.done(800);
    return builtin;
  }
  async function translateAll(lines, interactive) {
    let p = S.translator;
    if (p === 'auto' || p === 'builtin') {
      try {
        const t = await builtinTranslator(interactive);
        if (t) { const out = []; for (const l of lines) out.push(await t.translate(l)); return out; }
      } catch (e) { if (p === 'builtin') throw new Error('Built-in translation failed: ' + e.message); }
      if (p === 'builtin') throw new Error('This browser has no built-in Japanese→English translation. Pick another translator in Kotoba Manga settings.');
      p = S.deeplKey ? 'deepl' : 'google';
    }
    const r = await send({ type: 'mm-translate', lines, provider: p });
    if (r.error) throw new Error(r.error);
    return r.lines;
  }

  // ---------------- the batch run ----------------
  let prog = null;
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (dead) return;
    if (msg.type === 'mm-ping') { reply({ ok: !!S }); return; }
    if (msg.type === 'mm-progress' && prog) {
      if (msg.stage === 'download') prog.set(`Downloading manga-ocr (one time) ${Math.round(msg.got / 1e6)} / ${Math.round(msg.total / 1e6)} MB`, msg.got / msg.total);
      else if (msg.stage === 'init') prog.set('Starting manga-ocr…', null);
      else if (msg.stage === 'ocr') prog.set(`Reading ${msg.i + 1} of ${msg.n}…`, (msg.i + 1) / msg.n);
    } else if (msg.type === 'mm-cmd') command(msg.cmd);
    else if (msg.type === 'mm-known-changed') refreshStatuses();
  });

  async function runAll(only) {
    if (state.running) return;
    const pending = readingOrder(only || state.shapes.filter(s => !s.res || s.res.error || s.res.stale));
    const untranslated = only ? [] : readingOrder(state.shapes.filter(s => s.res && s.res.text && !s.res.en));
    if (!pending.length && untranslated.length && !jpOnly()) { // read before, translation failed: translate only
      const t = toast('Translating ' + untranslated.length + '…', { progress: true });
      try {
        const lines = await translateAll(untranslated.map(s => s.res.text), false);
        untranslated.forEach((s, i) => { s.res.en = lines[i] || ''; delete s.res.enError; });
        t.set('Translated ' + untranslated.length + '.', 1);
      } catch (e) { t.set(e.message, 1); }
      t.done(2000); renderAll(); savePage(); return;
    }
    if (!pending.length) { toast(state.shapes.length ? 'Everything here is already read. Draw more shapes, or press ↻ on one to read it again.' : 'Draw some shapes first (' + keyLabel(S.keys.draw) + ').'); return; }
    const userGesture = navigator.userActivation && navigator.userActivation.isActive;
    if ((S.translator === 'auto' || S.translator === 'builtin') && userGesture) builtinTranslator(true).catch(() => {}); // needs the key press to download
    state.running = true;
    setDrawing(false);
    prog = toast(`Reading ${pending.length} shape${pending.length > 1 ? 's' : ''}…`, { progress: true });
    try {
      pending.forEach(s => { s.busy = true; });
      renderAll();
      // 1. screenshots, grouped by what fits on screen
      const images = new Map();
      let left = pending.slice(), guard = 0;
      while (left.length && guard++ < 60) {
        let vis = left.filter(s => { const b = toView(s); return b && fullyVisible(b); });
        if (!vis.length) {
          await bringIntoView(left[0]);
          vis = left.filter(s => { const b = toView(s); return b && fullyVisible(b); });
          if (!vis.length) vis = [left[0]]; // bigger than the screen: take what shows
        }
        const bmp = await captureNow();
        for (const s of vis) { const b = toView(s); if (b) images.set(s.id, crop(bmp, s, b)); }
        left = left.filter(s => !vis.includes(s));
      }
      for (const [sc, [x, y]] of touched) sc.scrollTo({ left: x, top: y, behavior: 'instant' });
      touched.clear();
      const todo = pending.filter(s => images.has(s.id));
      pending.filter(s => !images.has(s.id)).forEach(s => { s.res = { error: 'Could not find this spot on the page.' }; });
      // 2. manga-ocr, all at once
      prog.set(`Reading ${todo.length}…`, 0);
      const r = await send({ type: 'mm-ocr', images: todo.map(s => images.get(s.id)) });
      if (r.error) throw new Error(r.error);
      todo.forEach((s, i) => {
        const o = r.results[i];
        s.res = o.error ? { error: 'OCR failed: ' + o.error } : o.text ? { text: o.text } : { error: 'No text found here.' };
      });
      const ok = todo.filter(s => s.res.text);
      // 3. words (for the hover dictionary)
      const wr = await send({ type: 'mm-words', texts: ok.map(s => s.res.text) });
      if (!wr.error) ok.forEach((s, i) => { s.res.words = wr.words[i]; }); else console.warn('Kotoba Manga: word split failed', wr.error);
      await refreshStatuses(ok);
      // 4. translation: plain, or Kotoba Mine breakdown
      const all = readingOrder(state.shapes).filter(s => s.res && s.res.text);
      if (jpOnly()) { /* Japanese only: no translation */ }
      else if (S.mode === 'breakdown') {
        let failed = null;
        for (let i = 0; i < ok.length; i++) {
          const s = ok[i]; const at = all.indexOf(s);
          prog.set(`Breaking down ${i + 1} of ${ok.length} with Kotoba Mine…`, (i + 1) / ok.length);
          const b = await send({ type: 'mm-breakdown', sentence: s.res.text, before: all.slice(Math.max(0, at - 2), at).map(x => x.res.text), after: all.slice(at + 1, at + 3).map(x => x.res.text) });
          if (b.error) { failed = b.error; break; }
          s.res.breakdown = b; s.res.en = b.translation || '';
          renderAll();
        }
        if (failed) { toast('Breakdown failed, using plain translation: ' + failed, { err: true }); }
      }
      const need = jpOnly() ? [] : ok.filter(s => !s.res.en);
      if (need.length) {
        prog.set('Translating…', null);
        try {
          const lines = await translateAll(need.map(s => s.res.text), userGesture);
          need.forEach((s, i) => { s.res.en = lines[i] || ''; delete s.res.enError; });
        } catch (e) { need.forEach(s => { s.res.enError = e.message; }); toast(e.message, { err: true }); }
      }
      prog.set(`Done: ${ok.length} read${todo.length - ok.length ? `, ${todo.length - ok.length} empty` : ''}.`, 1);
    } catch (e) {
      pending.forEach(s => { if (!s.res) s.res = { error: e.message }; });
      prog.set(e.message, 1);
    } finally {
      pending.forEach(s => { s.busy = false; });
      state.running = false; prog.done(2500); prog = null;
      renderAll(); savePage();
    }
  }

  async function refreshStatuses(list) {
    list = (list || state.shapes).filter(s => s.res && s.res.words);
    if (!list.length) return;
    const words = []; const where = [];
    list.forEach(s => s.res.words.forEach((w, i) => { if (w.content) { words.push([w.base, w.baseReading || '']); where.push([s, i]); } }));
    const r = await send({ type: 'mm-status', words });
    if (!r.statuses) return;
    list.forEach(s => { s.res.statuses = s.res.words.map(() => null); });
    r.statuses.forEach((st, k) => { const [s, i] = where[k]; s.res.statuses[i] = st || 'NEW'; });
    renderAll();
  }

  // ---------------- hover pop-up in the middle of the screen ----------------
  // One panel per shape: Japanese (hover words), English, then the breakdown and the
  // dictionary entry open INSIDE it. Clicking anything in it keeps it open (pinned).
  const modal = { el: null, s: null, over: false, pinned: false, t: null, dict: null, bd: null };
  function modalWhat() { return (S && S.modal) || 'both'; }
  function openModal(s, opts = {}) {
    clearTimeout(modal.t);
    if (modal.s === s && modal.el) { if (opts.pin) modal.pinned = true; if (opts.breakdown) renderBreakdown(s); return; }
    if (modalWhat() === 'off' && !opts.force) return;
    closeModal();
    const what = modalWhat() === 'off' ? 'both' : modalWhat();
    const m = el('div', 'modal' + (S.underline ? ' under' : '')); m.dataset.id = s.id;
    const bar = el('div', 'mbar');
    const btn = (label, title, fn) => { const b = el('button', '', label); b.title = title; b.onclick = e => { e.stopPropagation(); modal.pinned = true; fn(); }; bar.appendChild(b); };
    btn('Breakdown', 'Kotoba Mine breakdown', () => renderBreakdown(s));
    btn('⧉', 'Copy the Japanese', () => navigator.clipboard.writeText(s.res.text || '').then(() => toast('Copied 「' + (s.res.text || '').slice(0, 20) + '」')));
    btn('↻', 'Read this one again', () => { closeModal(); s.res = null; runAll([s]); });
    btn('✕', 'Close (Esc)', () => closeModal());
    m.appendChild(bar);
    modal.words = [];
    if (s.res.text && (what !== 'en' || !s.res.en)) {
      const j = el('div', 'mjp');
      if (s.res.words) j.appendChild(modalWords(s.res.words, s.res.statuses, S.modalFuri || 'on')); else j.textContent = s.res.text;
      m.appendChild(j);
      if (s.res.words && Date.now() - kmLink.at >= 60e3) checkKM().then(ok => { // link changed: redraw the line
        if (modal.s !== s || !modal.el) return;
        const fresh = el('div', 'mjp'); modal.words = []; fresh.appendChild(modalWords(s.res.words, s.res.statuses, S.modalFuri || 'on')); j.replaceWith(fresh); placeModal();
        if (s.res.breakdown) renderBreakdown(s);
      });
    }
    if (s.res.en && what !== 'ja') m.appendChild(el('div', 'men', s.res.en));
    else if (!s.res.en && s.res.enError && what !== 'ja') m.appendChild(el('div', 'merr', s.res.enError));
    if (s.res.error && !s.res.text) m.appendChild(el('div', 'merr', s.res.error));
    modal.bd = el('div', 'mbd'); m.appendChild(modal.bd);
    modal.dict = el('div', 'mdict'); m.appendChild(modal.dict);
    m.addEventListener('mouseenter', () => { modal.over = true; clearTimeout(modal.t); });
    m.addEventListener('mouseleave', () => { modal.over = false; laterCloseModal(); });
    m.addEventListener('mouseover', onWordOver);
    m.addEventListener('click', e => {
      modal.pinned = true;
      const w = e.target.closest('.w'); const it = w && modal.words[+w.dataset.k];
      if (it) { e.stopPropagation(); clearTimeout(overT); Card.show(w, it[0], it[1], true, modal.dict); }
    });
    layer.appendChild(m);
    modal.el = m; modal.s = s; modal.pinned = !!opts.pin; modal.over = false;
    placeModal();
    if (s.res.breakdown || opts.breakdown) renderBreakdown(s);
  }
  // middle of the screen, but never on top of the shape it belongs to
  function placeModal() {
    const m = modal.el, b = modal.s && modal.s.view; if (!m) return;
    const w = m.offsetWidth, h = m.offsetHeight;
    if (m.dataset.placed) { // already open: stay put, only nudge up if it grew past the bottom
      const top = parseFloat(m.style.top) || 8;
      if (top + h > innerHeight - 8) m.style.top = Math.max(8, innerHeight - h - 8) + 'px';
      return;
    }
    m.dataset.placed = '1';
    let x = (innerWidth - w) / 2, y = (innerHeight - h) / 2;
    if (b && !(b.x + b.w < x || b.x > x + w || b.y + b.h < y || b.y > y + h)) {
      const above = b.y - 12 - h, below = b.y + b.h + 12;
      if (b.y + b.h / 2 > innerHeight / 2 && above >= 8) y = above;
      else if (below + h <= innerHeight - 8) y = below;
      else if (above >= 8) y = above;
      else { // no room above or below: beside it
        const left = b.x - 12 - w, right = b.x + b.w + 12;
        if (right + w <= innerWidth - 8) x = right; else if (left >= 8) x = left;
        y = Math.min(Math.max(8, y), innerHeight - h - 8);
      }
    }
    m.style.left = Math.max(8, x) + 'px'; m.style.top = Math.max(8, y) + 'px';
  }
  function closeModal() { clearTimeout(modal.t); Card.hide(); if (modal.el) modal.el.remove(); modal.el = null; modal.s = null; modal.over = false; modal.pinned = false; }
  function laterCloseModal() {
    clearTimeout(modal.t);
    modal.t = setTimeout(() => { if (!modal.over && !modal.pinned) closeModal(); }, 350);
  }
  function shapeAt(x, y) {
    let hit = null;
    for (const s of state.shapes) {
      const b = s.view; if (!b || !s.res || !(s.res.text || s.res.error) || s.busy) continue;
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) hit = s;
    }
    return hit;
  }
  let mmRaf = 0, mx = 0, my = 0;
  document.addEventListener('mousemove', e => {
    mx = e.clientX; my = e.clientY;
    if (mmRaf) return;
    mmRaf = requestAnimationFrame(() => {
      mmRaf = 0;
      if (!S || state.drawing || jpOnly() || modalWhat() === 'off' || !state.shapes.length) return;
      if (modal.over || modal.pinned) return;
      const s = shapeAt(mx, my);
      if (s) openModal(s); else if (modal.el) laterCloseModal();
    });
  }, { passive: true, capture: true });

  async function renderBreakdown(s) {
    const box = modal.bd; if (!box || modal.s !== s) return;
    box.textContent = '';
    if (!s.res.breakdown) {
      box.appendChild(el('div', 'hint', 'Asking Kotoba Mine…')); placeModal();
      const all = readingOrder(state.shapes).filter(q => q.res && q.res.text); const at = all.indexOf(s);
      const r = await send({ type: 'mm-breakdown', sentence: s.res.text, before: all.slice(Math.max(0, at - 2), at).map(q => q.res.text), after: all.slice(at + 1, at + 3).map(q => q.res.text) });
      if (modal.bd !== box) return;
      box.textContent = '';
      if (r.error) { box.appendChild(el('div', 'merr', r.error)); placeModal(); return; }
      s.res.breakdown = r; if (!s.res.en && r.translation) s.res.en = r.translation; savePage();
    }
    const d = s.res.breakdown;
    const row = (lab, val) => { if (!val) return; const r = el('div', 'row'); r.appendChild(el('span', 'lab', lab)); r.appendChild(document.createTextNode(val)); box.appendChild(r); };
    if (d.translation && d.translation !== s.res.en) row('T', d.translation);
    row('L', d.literal);
    let cells = [];
    if (d.chunks && d.chunks.length) {
      const t = el('table');
      for (const c of d.chunks) { const tr = el('tr'); const cc = el('td', 'c', c.chunk); cells.push([cc, c.chunk]); tr.append(cc, el('td', null, c.meaning), el('td', 'n', c.explanation || '')); t.appendChild(tr); }
      box.appendChild(t);
    }
    row('N', d.nuance);
    if (d.source === 'google') box.appendChild(el('div', 'hint', 'Word by word from Google (no AI). Set up another breakdown in Kotoba Manga settings.'));
    placeModal();
    if (cells.length) { // furigana + dictionary on the chunks too
      const wr = await send({ type: 'mm-words', texts: cells.map(c => c[1]) });
      if (wr.error || modal.bd !== box) return;
      for (let i = 0; i < cells.length; i++) {
        const st = await statusesFor(wr.words[i]);
        if (modal.bd !== box) return;
        cells[i][0].textContent = ''; cells[i][0].appendChild(modalWords(wr.words[i], st, S.modalFuri || 'on'));
      }
      placeModal();
    }
  }

  // ---------------- hover dictionary (Kotoba Mine) ----------------
  let overT = null, outTimer = null;
  function onWordOver(e) {
    const w = e.target.closest && e.target.closest('.w'); if (!w) return;
    if (w.closest('.modal')) {
      const it = modal.words[+w.dataset.k]; if (!it) return;
      clearTimeout(outTimer); clearTimeout(overT);
      overT = setTimeout(() => Card.show(w, it[0], it[1], false, modal.dict), 140);
      return;
    }
    const ov = w.closest('.ov'); const s = ov && state.shapes.find(x => x.id === ov.dataset.id); if (!s) return;
    if (ov.classList.contains('ov') && modalWhat() !== 'off') return; // the pop-up shows it instead
    clearTimeout(outTimer); clearTimeout(overT);
    overT = setTimeout(() => showCardFor(s, +w.dataset.i, w, false), 140);
  }
  function onWordOut(e) {
    clearTimeout(overT);
    if (!Card.sticky && !Card.inModal) { clearTimeout(outTimer); outTimer = setTimeout(() => Card.hide(), 350); }
  }
  function showCardFor(s, i, w, sticky) {
    const word = s.res.words && s.res.words[i]; if (!word || !word.content) return;
    Card.show(w, word, (s.res.statuses || [])[i], sticky, w.closest('.modal') ? modal.dict : null);
  }

  const Card = (() => {
    let box = null, cur = null, curEl = null, seq = 0, sticky = false, hovered = false, inModal = false;
    const PAT = { heiban: '平板 heiban', atamadaka: '頭高 atamadaka', nakadaka: '中高 nakadaka', odaka: '尾高 odaka', kifuku: '起伏 kifuku' };
    function ensure() {
      if (box) return;
      box = el('div', 'card'); box.hidden = true; box.style.pointerEvents = 'auto';
      layer.appendChild(box);
      box.addEventListener('mouseenter', () => { hovered = true; clearTimeout(outTimer); clearTimeout(modal.t); });
      box.addEventListener('mouseleave', () => { hovered = false; if (!sticky && !inModal) { clearTimeout(outTimer); outTimer = setTimeout(() => hide(), 350); } if (modal.el && !modal.over) laterCloseModal(); });
    }
    function rubyEl(form, reading) {
      const s = el('span', 'hw');
      for (const [txt, furi] of JA.rubyParts(form, reading)) {
        if (furi) { const r = el('ruby'); r.appendChild(document.createTextNode(txt)); r.appendChild(el('rt', null, furi)); s.appendChild(r); }
        else s.appendChild(document.createTextNode(txt));
      }
      return s;
    }
    function pitchGraph(reading, accent) {
      const ms = JA.morae(reading); const g = el('span', 'pg');
      ms.forEach((mo, i) => {
        const n = i + 1;
        let high = accent === 0 ? n !== 1 : accent === 1 ? n === 1 : n !== 1 && n <= accent;
        if (ms.length === 1 && accent === 0) high = false;
        g.appendChild(el('span', 'pg-m ' + (high ? 'pg-h' : 'pg-l') + (accent > 0 && n === accent ? ' pg-d' : ''), mo));
      });
      if (accent > 0 && accent >= ms.length) g.appendChild(el('span', 'pg-m pg-l pg-tail', '​'));
      return g;
    }
    const ALLOWED = new Set(['span', 'div', 'ol', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'ruby', 'rt', 'rp', 'br', 'details', 'summary', 'b', 'i', 'sup', 'sub']);
    function sc(node) {
      if (node == null) return document.createTextNode('');
      if (typeof node === 'string') return document.createTextNode(node);
      if (Array.isArray(node)) { const f = document.createDocumentFragment(); node.forEach(n => f.appendChild(sc(n))); return f; }
      if (typeof node !== 'object') return document.createTextNode(String(node));
      if (node.type === 'structured-content') return sc(node.content);
      if (node.type === 'text') return document.createTextNode(node.text || '');
      if (node.type === 'image' || node.tag === 'img') return document.createTextNode('');
      const e = document.createElement(ALLOWED.has(node.tag) ? node.tag : 'span');
      if (node.style && typeof node.style === 'object') { if (node.style.fontWeight === 'bold') e.style.fontWeight = 'bold'; if (node.style.fontStyle === 'italic') e.style.fontStyle = 'italic'; }
      if (node.content != null) e.appendChild(sc(node.content));
      return e;
    }
    function gloss(g) {
      const wrap = el('div', 'gloss'); const list = Array.isArray(g) ? g : [g];
      if (list.every(x => typeof x === 'string')) { const ul = el('ul'); list.forEach(x => ul.appendChild(el('li', null, x))); wrap.appendChild(ul); }
      else list.forEach(x => { const d = el('div'); d.appendChild(sc(x)); wrap.appendChild(d); });
      return wrap;
    }
    function section(title, rows) {
      const sec = el('div', 'sec'); sec.appendChild(el('h4', null, title));
      for (const r of rows) {
        const d = el('div', 'entry'); const h = el('div', 'ehead');
        h.appendChild(el('span', 'ehw', r.e)); if (r.r && r.r !== r.e) h.appendChild(document.createTextNode('【' + r.r + '】'));
        h.appendChild(el('span', 'src', r.d)); d.appendChild(h); d.appendChild(gloss(r.g)); sec.appendChild(d);
      }
      return sec;
    }
    const statusText = st => st === 'KNOWN' ? 'Known' : st === 'LEARNING' ? 'Learning' : st === 'IGNORED' ? 'Ignored' : 'New';

    async function show(wEl, w, status, isSticky, slot) {
      ensure();
      if (curEl === wEl && !box.hidden) { if (isSticky) { sticky = !sticky || isSticky; } return; }
      inModal = !!slot;
      if (slot) { if (box.parentNode !== slot) slot.appendChild(box); } else if (box.parentNode !== layer) layer.appendChild(box);
      curEl = wEl; sticky = !!isSticky;
      const dict = w.base || w.surface;
      const reading = w.baseReading || (w.base === w.surface ? w.reading : '');
      cur = { word: dict, reading, verbOrAdj: w.pos === '動詞' || w.pos === '形容詞' };
      const my = ++seq;
      box.textContent = ''; box.className = 'card' + (inModal ? ' inmodal' : '');
      const head = el('div', 'head');
      const hw = rubyEl(dict, reading); head.appendChild(hw);
      const pgWrap = el('span', 'read'); head.appendChild(pgWrap);
      const pat = el('span', 'pat'); head.appendChild(pat);
      const say = el('button', 'say', '🔊'); say.title = 'Hear the word'; say.onclick = () => sayWord(); head.appendChild(say);
      box.appendChild(head);
      if (w.surface !== dict) box.appendChild(el('div', 'sub', 'as written: ' + w.surface));
      const meta = el('div', 'meta'); box.appendChild(meta);
      const stat = el('span', 'badge st-' + String(status || 'new').toLowerCase(), statusText(status)); meta.appendChild(stat);
      const freq = el('span', 'freq'); meta.appendChild(freq);
      const body = el('div', 'body', 'Loading from Kotoba Mine…'); box.appendChild(body);
      const acts = el('div', 'acts');
      const mk = (label, st) => { const b = el('button', 'btn' + (st === 'LEARNING' ? ' ghost' : ''), label); b.onclick = async () => { b.disabled = true; const r = await send({ type: 'mm-mark', word: dict, status: st }); b.disabled = false; b.textContent = r.error ? r.error : (r.on ? '✓ ' : '') + label; if (!r.error) refreshStatuses(); }; return b; };
      acts.append(mk('Known', 'KNOWN'), mk('Learning', 'LEARNING'));
      box.appendChild(acts);
      box.hidden = false; place();
      const k = await send({ type: 'mm-lookup', word: dict, reading, verbOrAdj: cur.verbOrAdj });
      if (my !== seq) return;
      body.textContent = '';
      if (k.error) { body.appendChild(el('div', 'hint', k.error)); place(); return; }
      const p = k.pitch;
      if (p) {
        pgWrap.appendChild(pitchGraph(p.reading, p.accent));
        const name = JA.patternName ? (JA.patternName(p.accent, JA.morae(p.reading).length, cur.verbOrAdj) || p.pattern) : p.pattern;
        pgWrap.className = 'read pa-' + name; pat.className = 'pat pa-' + name; pat.textContent = (PAT[name] || name || '') + ' [' + p.accent + ']';
        hw.className = 'hw pa-' + name; cur.accent = p.accent; if (!cur.reading) cur.reading = p.reading;
      } else if (reading) pgWrap.textContent = reading;
      stat.textContent = statusText(k.status || status) + (k.anki ? ` · Anki ${k.anki.ivl}d` : '') + (k.mark ? ' · marked' : '');
      stat.className = 'badge st-' + String(k.status || status || 'new').toLowerCase();
      if (k.freq && k.freq.length) freq.textContent = k.freq.slice(0, 2).map(f => `${String(f.dict).replace(/\s*\(.*\)/, '')} #${f.rank}`).join(' · ');
      if (k.en && k.en.length) body.appendChild(section('ENGLISH', k.en));
      if (k.ja && k.ja.length) { const sct = section('国語辞典', k.ja); sct.classList.add('ja'); body.appendChild(sct); }
      if (!(k.en && k.en.length) && !(k.ja && k.ja.length)) body.appendChild(el('div', 'hint', k.dictCount ? 'Not in your Kotoba Mine dictionaries.' : 'No dictionaries in Kotoba Mine yet (open Kotoba Mine → Dictionaries).'));
      place();
    }
    async function sayWord() {
      if (!cur) return;
      const b = box.querySelector('.say'); if (b) b.classList.add('busy');
      const r = await send({ type: 'mm-audio', word: cur.word, reading: cur.reading, accent: cur.accent });
      if (b) { b.classList.remove('busy'); if (r.none || r.error) { b.textContent = '🔇'; b.title = r.error || 'No recording for this word'; } }
    }
    function place() {
      if (!box || box.hidden || !curEl) return;
      if (!curEl.isConnected) { hide(); return; }
      if (inModal) { box.style.left = box.style.top = ''; placeModal(); return; }
      const r = curEl.getBoundingClientRect(); const bw = box.offsetWidth, bh = box.offsetHeight;
      const left = Math.min(Math.max(6, r.left + r.width / 2 - bw / 2), innerWidth - bw - 6);
      let top = r.bottom + 8; if (top + bh > innerHeight - 6 && r.top - bh - 8 > 6) top = r.top - bh - 8;
      box.style.left = left + 'px'; box.style.top = Math.max(6, top) + 'px';
    }
    function hide() { if (box) box.hidden = true; cur = null; curEl = null; sticky = false; seq++; }
    return { show, hide, place, get inModal() { return inModal && !!box && !box.hidden; }, get hovered() { return hovered; }, get sticky() { return sticky; }, get open() { return !!(box && !box.hidden); }, contains: t => !!box && box.contains(t) };
  })();
  document.addEventListener('mousedown', e => {
    if (e.composedPath().includes(host)) return;
    if (Card.open) Card.hide();
    closeModal();
  }, true);

  // ---------------- hotkeys ----------------
  const matches = (e, k) => k && e.key && e.key.toLowerCase() === String(k.key).toLowerCase() && !!e.shiftKey === !!k.shift && !!e.altKey === !!k.alt && !!e.ctrlKey === !!k.ctrl && !!e.metaKey === !!k.meta;
  function editable(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  function command(cmd) {
    if (!S) return;
    if (cmd === 'draw') setDrawing(!state.drawing);
    else if (/^draw:/.test(cmd)) { setTool(cmd.slice(5)); setDrawing(true); }
    else if (cmd === 'run') runAll();
    else if (cmd === 'jponly') {
      const on = !S.jpOnly;
      chrome.storage.sync.get('settings').then(({ settings = {} }) => chrome.storage.sync.set({ settings: { ...settings, jpOnly: on } }));
      S.jpOnly = on; closeModal(); Card.hide(); mount(); renderAll();
      toast(on ? 'Japanese only: plain page text for Migaku / Yomitan, no translation' : 'Translation back on', { ms: 2200 });
    }
    else if (cmd === 'hide') { state.hidden = !state.hidden; renderAll(); }
    else if (cmd === 'view') { const next = { en: 'ja', ja: 'both', both: 'en' }[state.globalView || S.show] || 'en'; state.globalView = next; state.shapes.forEach(s => { s.viewMode = next; }); renderAll(); toast(next === 'en' ? 'English' : next === 'ja' ? 'Japanese' : 'Japanese + English', { ms: 900 }); }
    else if (cmd === 'clear') { state.shapes = []; Card.hide(); closeModal(); renderAll(); savePage(); toast('Cleared this page.'); }
  }
  window.addEventListener('keydown', e => {
    if (!S || editable(e.composedPath()[0] || e.target)) return;
    const K = S.keys; let handled = true;
    if (matches(e, K.run)) runAll();
    else if (matches(e, K.draw)) setDrawing(!state.drawing);
    else if (state.drawing && matches(e, K.rect)) setTool('rect');
    else if (state.drawing && matches(e, K.circle)) setTool('ellipse');
    else if (state.drawing && matches(e, K.free)) setTool('free');
    else if (state.drawing && matches(e, K.undo)) { const last = [...state.shapes].reverse().find(s => !s.res); if (last) removeShape(last.id); }
    else if (state.drawing && (e.key === 'Delete' || e.key === 'Backspace') && state.sel) removeShape(state.sel);
    else if (state.drawing && e.key === 'Escape') setDrawing(false);
    else if (!state.drawing && e.key === 'Escape' && (Card.open || modal.el)) { Card.hide(); closeModal(); }
    else if (matches(e, K.jpOnly)) command('jponly');
    else if (state.shapes.some(s => s.res) && matches(e, K.view)) command('view');
    else if (state.shapes.some(s => s.res) && matches(e, K.hide)) command('hide');
    else handled = false;
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // ---------------- page changes (single-page readers) ----------------
  setInterval(() => {
    if (dead) return;
    const k = pageKey();
    if (k === state.url) return;
    state.url = k; state.sel = null; Card.hide(); closeModal();
    for (const s of state.shapes) if (s.ov) s.ov.remove();
    loadPage();
  }, 800);

  loadSettings().then(loadPage).then(() => { if (state.shapes.length) checkKM(); });
})();
