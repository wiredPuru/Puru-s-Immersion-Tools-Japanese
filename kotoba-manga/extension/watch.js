// Kotoba Manga · Game window: share a game window (e.g. a visual novel), drag a box over its text,
// and every time the text in the box changes it is read with manga-ocr. The box is shown live with an
// invisible layer over each character: hover a word for the Kotoba Mine dictionary, breakdown and Anki.
// "Float over game" moves the box into an always-on-top window you can lay over the game itself.
'use strict';
const $ = s => document.querySelector(s);
const send = msg => new Promise(res => chrome.runtime.sendMessage(msg, r => res(chrome.runtime.lastError ? { error: chrome.runtime.lastError.message } : (r || {}))));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

let S = null; // settings
const W = {
  stream: null, track: null, title: '', frame: null, // latest VideoFrame from the stream
  box: null,           // {x, y, w, h} in video pixels
  paused: false, busy: false, again: false,
  prevThumb: null, stable: 0, seen: [], changedAt: 0,
  cur: null,           // the newest line: {text, words, statuses, chars:[{x0,x1,y0,y1}], crop: ImageBitmap of the box, win: JPEG Blob of the window, bd}
  view: null,          // the line shown (cur = live, or an older one picked with ← / →)
  history: [], pip: null, forceAnki: new Set(),
};
const video = $('#screen');

// ---------------- status ----------------
function status(text, err) { const s = $('#status'); s.textContent = text || ''; s.title = text || ''; s.classList.toggle('err', !!err); }
function buttons() {
  const live = !!W.stream, boxed = live && !!W.box;
  $('#btnPick').textContent = live ? 'Change window' : 'Pick window';
  $('#btnPick').classList.toggle('main', !live);
  $('#btnBox').disabled = !live;
  $('#btnBox').classList.toggle('main', live && !W.box);
  for (const id of ['#btnRead', '#btnPause', '#btnFloat']) $(id).disabled = !boxed;
  $('#btnBd').disabled = !(W.view && W.view.text);
  const list = lines(), i = Math.max(0, list.indexOf(W.view));
  $('#btnPrev').disabled = i >= list.length - 1; $('#btnNext').disabled = i <= 0;
  $('#pos').textContent = !list.length ? '' : i === 0 ? 'Live' : `${i} back`;
  $('#pos').title = `${list.length} line${list.length === 1 ? '' : 's'} kept`;
  $('#btnPause').textContent = W.paused ? '▶ Resume' : 'Pause';
  $('#btnPause').classList.toggle('on', W.paused);
  $('#btnFloat').classList.toggle('on', !!W.pip);
}

// ---------------- settings ----------------
async function loadSettings() { const r = await send({ type: 'mm-settings' }); if (!r.error) S = r; applyMarks(); }
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync' && ch.settings) loadSettings().then(() => { if (W.view) renderPanel(); }); });
function applyMarks() { if (!S) return; $('#hits').classList.toggle('mark', !!S.vnMarkNew); $('#line').classList.toggle('mark', !!S.underline); }

// ---------------- picking the window ----------------
async function pick() {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 8, max: 10 }, cursor: 'never' }, audio: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include' });
    stop();
    W.stream = stream; W.track = stream.getVideoTracks()[0];
    // Chrome names the track after the window on some systems, and with an id ("window:123:0") on others
    const lab = W.track.label || '';
    W.title = /^(window|screen|web-contents-media-stream):/i.test(lab) || (lab.length > 30 && !/\s/.test(lab)) ? '' : lab;
    W.track.addEventListener('ended', () => { stop(); status('Window sharing stopped.'); });
    video.srcObject = stream; await video.play().catch(() => {});
    readFrames(W.track);
    $('#screenWrap').classList.add('live'); $('#empty').hidden = true;
    const surface = (W.track.getSettings && W.track.getSettings().displaySurface) || '';
    const saved = (await chrome.storage.local.get('vnBoxes')).vnBoxes || {};
    await waitSize();
    const k = boxKey();
    if (saved[k]) { const b = saved[k]; W.box = { x: b.x * video.videoWidth, y: b.y * video.videoHeight, w: b.w * video.videoWidth, h: b.h * video.videoHeight }; startReading(); status(`Watching ${boxKey()} (same box as last time)`); }
    else { drawMode(true); status(surface === 'monitor' ? 'Tip: share just the game window, so this page and the floating window are not in the picture.' : 'Drag a box over the game\'s text.'); }
    buttons();
  } catch (e) {
    if (e && e.name === 'NotAllowedError') status('Window sharing was cancelled.');
    else status('Could not share a window: ' + (e && e.message || e), true);
  }
}
function boxKey() { return String(W.title || 'the game').replace(/\s+[-–—|]\s+[^-–—|]*$/, '').slice(0, 80) || 'Game'; }
async function waitSize() { for (let i = 0; i < 50 && !video.videoWidth; i++) await sleep(100); }
function stop() {
  if (W.stream) W.stream.getTracks().forEach(t => t.stop());
  if (W.frame) { W.frame.close(); W.frame = null; }
  W.stream = W.track = null; video.srcObject = null;
  $('#screenWrap').classList.remove('live'); $('#empty').hidden = false;
  document.body.classList.remove('reading'); $('#readView').hidden = true;
  buttons();
}
// Frames come from the stream itself, so reading keeps going while this tab is in the background.
async function readFrames(track) {
  if (!('MediaStreamTrackProcessor' in self)) return; // older browsers: fall back to the <video>
  const reader = new MediaStreamTrackProcessor({ track }).readable.getReader();
  for (;;) {
    let r; try { r = await reader.read(); } catch { break; }
    if (r.done) break;
    if (W.track !== track) { r.value.close(); break; }
    if (W.frame) W.frame.close();
    W.frame = r.value;
  }
}
const source = () => W.frame || (video.videoWidth ? video : null);
const srcSize = () => W.frame ? [W.frame.displayWidth, W.frame.displayHeight] : [video.videoWidth, video.videoHeight];

// ---------------- drawing the box ----------------
let drag = null;
function drawMode(on) {
  document.body.classList.toggle('reading', !on && !!W.box);
  $('#readView').hidden = on || !W.box;
  $('#screenWrap').classList.toggle('drawing', on);
  $('#sel').hidden = !W.box && !on;
  if (on) showSel();
  $('#btnBox').textContent = on ? 'Cancel' : 'Draw box';
  $('#btnBox').dataset.on = on ? '1' : '';
}
function toVideo(e) {
  const r = video.getBoundingClientRect(), k = video.videoWidth / r.width;
  return [Math.max(0, Math.min(video.videoWidth, (e.clientX - r.left) * k)), Math.max(0, Math.min(video.videoHeight, (e.clientY - r.top) * k))];
}
function showSel(b = W.box) {
  const s = $('#sel'); if (!b) { s.hidden = true; return; }
  const r = video.getBoundingClientRect(), k = r.width / video.videoWidth;
  Object.assign(s.style, { left: b.x * k + 'px', top: b.y * k + 'px', width: b.w * k + 'px', height: b.h * k + 'px' }); s.hidden = false;
}
$('#drawLayer').addEventListener('mousedown', e => {
  if (!$('#screenWrap').classList.contains('drawing') || e.button) return;
  e.preventDefault(); const p = toVideo(e); drag = { p, b: null };
});
window.addEventListener('mousemove', e => {
  if (!drag) return;
  const [x, y] = toVideo(e), [x0, y0] = drag.p;
  drag.b = { x: Math.min(x, x0), y: Math.min(y, y0), w: Math.abs(x - x0), h: Math.abs(y - y0) };
  showSel(drag.b);
});
window.addEventListener('mouseup', async () => {
  if (!drag) return;
  const b = drag.b; drag = null;
  if (!b || b.w < 12 || b.h < 8) { showSel(); return; }
  W.box = b;
  const saved = (await chrome.storage.local.get('vnBoxes')).vnBoxes || {};
  saved[boxKey()] = { x: b.x / video.videoWidth, y: b.y / video.videoHeight, w: b.w / video.videoWidth, h: b.h / video.videoHeight, at: Date.now() };
  const keep = Object.entries(saved).sort((a, c) => c[1].at - a[1].at).slice(0, 30);
  await chrome.storage.local.set({ vnBoxes: Object.fromEntries(keep) });
  startReading(); status(`Watching ${boxKey()}`);
});

// ---------------- watching for new text ----------------
function startReading() {
  drawMode(false);
  W.cur = null; W.seen = []; W.prevThumb = null; W.stable = 0;
  const cv = $('#lensCv'); cv.width = Math.round(W.box.w); cv.height = Math.round(W.box.h);
  $('#hits').textContent = '';
  buttons();
}
// A worker ticks for us: timers in a background tab are slowed to once a second (or a minute),
// a worker's are not.
const ticker = new Worker('ticker.js');
let tickN = 0;
ticker.onmessage = () => { tickN++; tick(); };
const thumbCv = new OffscreenCanvas(1, 1);
function thumb() {
  const src = source(); if (!src || !W.box) return null;
  const tw = 160, th = Math.max(8, Math.round(160 * W.box.h / W.box.w));
  if (thumbCv.width !== tw || thumbCv.height !== th) { thumbCv.width = tw; thumbCv.height = th; }
  const g = thumbCv.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, W.box.x, W.box.y, W.box.w, W.box.h, 0, 0, tw, th);
  const d = g.getImageData(0, 0, tw, th).data, out = new Uint8Array(tw * th);
  for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
  return out;
}
// share of pixels that clearly changed
function diff(a, b) {
  if (!a || !b || a.length !== b.length) return 1;
  let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 24) n++;
  return n / a.length;
}
function tick() {
  if (!W.box || !source()) return;
  // the box, live
  if (live()) { const cv = $('#lensCv'); try { cv.getContext('2d').drawImage(source(), W.box.x, W.box.y, W.box.w, W.box.h, 0, 0, cv.width, cv.height); } catch {} }
  if (W.paused || tickN % 2) return;
  const t = thumb(); if (!t) return;
  const moved = diff(t, W.prevThumb);
  W.prevThumb = t;
  // still typing out (a new character is ~1% of a text box; a blinking ▼ is less than half that)
  if (moved > 0.005) { W.stable = 0; W.changedAt = Date.now(); if (W.cur && !W.seen.some(x => diff(t, x) < 0.003)) $('#hits').classList.add('busy'); return; }
  W.stable++;
  // still for ~0.5 s and unlike every picture that gave the current text (a blinking ▼ has several)
  if (W.stable >= 2 && !W.seen.some(x => diff(t, x) < 0.003)) { W.seen.push(t); if (W.seen.length > 8) W.seen.shift(); readNow(t); }
  else if (W.stable >= 2 && !W.busy) $('#hits').classList.remove('busy');
}

// ---------------- finding the lines and characters in the box ----------------
// Text has many sharp light/dark edges; the box background has few. Rows with many edges are lines
// of text, and inside a line, the first and last columns with edges are where the text starts and ends.
function findLines(img, segChars, oneLine) {
  const { data: d, width: w, height: h } = img;
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const E = new Uint8Array(w * h);
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x;
    if (Math.abs(L[i + 1] - L[i]) + Math.abs(L[i + w] - L[i]) > 60) E[i] = 1;
  }
  const rows = new Float32Array(h);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) s += E[y * w + x]; rows[y] = s; }
  const med = a => { const s = Array.from(a).sort((p, q) => p - q); return s[s.length >> 1] || 0; };
  const rowThr = med(rows) + Math.max(2, w * 0.01);
  let bands = [];
  for (let y = 0, start = -1; y <= h; y++) {
    const on = y < h && rows[y] > rowThr;
    if (on && start < 0) start = y;
    if (!on && start >= 0) { bands.push([start, y]); start = -1; }
  }
  // join bands split by a thin gap (e.g. the middle of 三 or 二)
  const merged = [];
  for (const b of bands) { const last = merged[merged.length - 1]; if (last && b[0] - last[1] <= Math.max(2, (b[1] - b[0]) * 0.25)) last[1] = b[1]; else merged.push(b.slice()); }
  bands = merged.filter(([a, b]) => b - a >= 6);
  if (oneLine && bands.length) bands = [[bands[0][0], bands[bands.length - 1][1]]];
  const lines = [];
  let ink = 0; for (let i = 0; i < E.length; i++) ink += E[i];
  ink /= E.length;
  for (const [y0, y1] of bands) {
    const bh = y1 - y0;
    const cols = new Float32Array(w);
    for (let x = 0; x < w; x++) { let s = 0; for (let y = y0; y < y1; y++) s += E[y * w + x]; cols[x] = s; }
    const colThr = Math.max(0, med(cols));
    let x0 = 0; while (x0 < w && cols[x0] <= colThr) x0++;
    let x1 = w - 1; while (x1 > x0 && cols[x1] <= colThr) x1--;
    x1++;
    if (x1 - x0 < Math.max(6, bh * 0.4)) continue; // a speck, not text
    // pieces of about segChars characters, cut where there is a gap between characters
    const segs = []; const maxW = Math.max(bh * 2, segChars * bh);
    let s0 = x0;
    while (x1 - s0 > maxW * 1.25) {
      let cut = -1;
      for (let x = Math.round(s0 + maxW); x > s0 + maxW * 0.55; x--) if (cols[x] <= colThr && cols[x - 1] <= colThr) { cut = x; break; }
      if (cut < 0) cut = Math.round(s0 + maxW);
      segs.push([s0, cut]); s0 = cut;
      while (s0 < x1 && cols[s0] <= colThr) s0++;
    }
    segs.push([s0, x1]);
    lines.push({ y0, y1, x0, x1, segs });
  }
  return { lines, ink };
}
async function cropURL(src, sx, sy, sw, sh, invert) {
  const c = new OffscreenCanvas(Math.max(1, Math.round(sw)), Math.max(1, Math.round(sh)));
  const g = c.getContext('2d');
  if (invert) g.filter = 'invert(1)';
  g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  const blob = await c.convertToBlob({ type: 'image/png' });
  return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
}
function meanLum(img, x0, y0, x1, y1) {
  let s = 0, n = 0; const { data: d, width: w } = img;
  for (let y = Math.max(0, y0); y < Math.min(img.height, y1); y += 2) for (let x = Math.max(0, x0); x < Math.min(w, x1); x += 2) { const i = (y * w + x) * 4; s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; }
  return n ? s / n : 255;
}

// ---------------- reading ----------------
async function readNow(t) {
  if (W.busy) { W.again = true; return; }
  const src = source(); if (!src || !W.box) return;
  W.busy = true; W.reads = (W.reads || 0) + 1; $('#hits').classList.add('busy');
  try {
    const box = { ...W.box };
    // one still picture of the whole window: OCR, the card picture and the char layout all use it
    const snap = await createImageBitmap(src);
    try {
    const c = new OffscreenCanvas(Math.round(box.w), Math.round(box.h));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(snap, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
    const img = g.getImageData(0, 0, c.width, c.height);
    const found = S.vnLines === 'off' ? { lines: [], ink: 1 } : findLines(img, +S.vnSeg || 10, S.vnLines === 'one');
    const lines = found.lines;
    if (!lines.length) {
      // nothing like lines of text: an empty box clears the text; a busy one (or line finding off) is read whole
      if (found.ink < 0.004) { if (W.cur) setLine(null); status(`Watching ${boxKey()}`); return; }
      lines.push({ y0: 0, y1: c.height, x0: 0, x1: c.width, segs: [[0, c.width]], whole: true });
    }
    const images = [], where = [];
    for (const ln of lines) {
      const bh = ln.y1 - ln.y0, py = Math.round(bh * 0.18), px = Math.round(bh * 0.3);
      for (const [a, b] of ln.segs) {
        const y0 = Math.max(0, ln.y0 - py), y1 = Math.min(c.height, ln.y1 + py), x0 = Math.max(0, a - px), x1 = Math.min(c.width, b + px);
        const invert = meanLum(img, a, ln.y0, b, ln.y1) < 110; // light text on a dark box: manga-ocr reads dark on light best
        images.push(await cropURL(c, x0, y0, x1 - x0, y1 - y0, invert));
        where.push({ line: ln, a, b });
      }
    }
    if (images.length > 40) { images.length = 40; where.length = 40; }
    status(`Reading ${images.length} piece${images.length > 1 ? 's' : ''}…`);
    const r = await send({ type: 'mm-ocr', images });
    if (r.error) throw new Error(r.error);
    // characters spread evenly over the piece they were read from
    let text = ''; const chars = [];
    r.results.forEach((o, i) => {
      const t = (o.text || '').replace(/\s+/g, '');
      if (!t) return;
      const { line, a, b } = where[i]; const n = t.length, cw = (b - a) / n;
      for (let k = 0; k < n; k++) chars.push({ x0: a + k * cw, x1: a + (k + 1) * cw, y0: line.y0, y1: line.y1 });
      text += t;
    });
    if (!text) { setLine(null); status(`Watching ${boxKey()} · no text found in the box`); return; }
    if (W.cur && W.cur.text === text) { status(`Watching ${boxKey()}`); return; }
    W.seen = t ? [t] : [];
    // keep what an older line needs: the box picture (shown again with ← / →) and a small JPEG of the window (card picture)
    const line = { text, chars, box, w: c.width, h: c.height, at: Date.now(), crop: await createImageBitmap(c), win: await jpeg(snap, 0, 0, snap.width, snap.height) };
    const wr = await send({ type: 'mm-words', texts: [text] });
    if (!wr.error) line.words = wr.words[0];
    line.statuses = line.words ? await statusesFor(line.words) : null;
    setLine(line);
    status(`Watching ${boxKey()}`);
    if (S.vnAutoBd) renderBreakdown(line);
    } finally { snap.close(); }
  } catch (e) {
    status(e.message, true);
  } finally {
    W.busy = false; $('#hits').classList.remove('busy');
    if (W.again) { W.again = false; W.seen = []; }
  }
}
async function statusesFor(words) {
  const ask = [], idx = [];
  words.forEach((w, i) => { if (w.content) { ask.push([w.base, w.baseReading || '']); idx.push(i); } });
  if (!ask.length) return words.map(() => null);
  const r = await send({ type: 'mm-status', words: ask });
  const out = words.map(() => null);
  if (r.statuses) r.statuses.forEach((st, k) => { out[idx[k]] = st || 'NEW'; });
  return out;
}
function setLine(line) {
  const following = live();
  if (W.cur && W.cur.text && (!line || line.text !== W.cur.text)) {
    W.history.unshift(W.cur);
    while (W.history.length > Math.max(1, +S.vnHistory || 50)) { const old = W.history.pop(); if (old === W.view) W.view = W.history[W.history.length - 1]; if (old.crop) old.crop.close(); }
  }
  W.cur = line;
  if (following) { W.view = line; pinned = false; renderHits(); renderPanel(); }
  renderHistory(); buttons();
}

// ---------------- the invisible layer over the box ----------------
function renderHits() {
  const box = $('#hits'); box.textContent = '';
  const L = W.view; if (!L) return;
  const words = L.words || [{ surface: L.text, content: false }];
  let p = 0;
  words.forEach((w, wi) => {
    const st = (L.statuses || [])[wi];
    for (let k = 0; k < w.surface.length; k++, p++) {
      const ch = L.chars[p]; if (!ch) continue;
      const s = el('span', (w.content ? 'w ws-' + String(st || 'new').toLowerCase() : 'nw'), w.surface[k]);
      s.dataset.wi = wi;
      Object.assign(s.style, { left: ch.x0 / L.w * 100 + '%', top: ch.y0 / L.h * 100 + '%', width: (ch.x1 - ch.x0) / L.w * 100 + '%', height: (ch.y1 - ch.y0) / L.h * 100 + '%', fontSize: Math.round((ch.y1 - ch.y0) * 0.8) + 'px' });
      box.appendChild(s);
    }
  });
}
let overT = null;
function hot(wi) {
  const doc = $('#hits').ownerDocument;
  doc.querySelectorAll('.hot').forEach(e => e.classList.remove('hot'));
  if (wi == null) return;
  doc.querySelectorAll(`#hits span[data-wi="${wi}"], #line .w[data-wi="${wi}"]`).forEach(e => e.classList.add('hot'));
}
// Hover shows a word; a click pins it, so moving down to the card's buttons doesn't switch words.
let pinned = false;
function wordHover(e, list, statuses, line, click) {
  const t = e.target.closest && e.target.closest('.w'); if (!t) return;
  const wi = +t.dataset.wi; const w = list[wi]; if (!w || !w.content) return;
  clearTimeout(overT);
  if (pinned && !click) return;
  const go = () => { if (line === W.view) hot(t.closest('#hits, #line') ? wi : null); Card.show(t, w, (statuses || [])[wi], false, $('#dict')); Card.line = line; };
  if (click) { pinned = true; go(); } else overT = setTimeout(go, 120);
}
function unpin() { pinned = false; }
for (const [sel, L] of [['#hits', () => W.view], ['#line', () => W.view]]) {
  $(sel).addEventListener('mouseover', e => { const l = L(); if (l && l.words) wordHover(e, l.words, l.statuses, l); });
  $(sel).addEventListener('mouseout', () => clearTimeout(overT));
  $(sel).addEventListener('click', e => { const l = L(); if (!l || !l.words) return; if (!e.target.closest('.w')) { unpin(); return; } wordHover(e, l.words, l.statuses, l, true); });
}

// ---------------- panel: the line, breakdown, dictionary ----------------
function furiSpan(span, w) {
  for (const [surf, rd] of w.furi) for (const [txt, furi] of JA.rubyParts(surf, rd)) {
    if (furi) { const r = el('ruby'); r.appendChild(document.createTextNode(txt)); r.appendChild(el('rt', null, furi)); span.appendChild(r); }
    else span.appendChild(document.createTextNode(txt));
  }
}
function wordsNode(words, statuses, mode) {
  const wrap = el('span');
  words.forEach((w, i) => {
    const st = (statuses || [])[i];
    const span = el('span', w.content ? 'w ws-' + String(st || 'new').toLowerCase() : 'nw');
    span.dataset.wi = i;
    const furiOn = mode === 'on' || (mode === 'new' && w.content && st !== 'KNOWN' && st !== 'IGNORED');
    if (furiOn && w.furi) furiSpan(span, w); else span.textContent = w.surface;
    wrap.appendChild(span);
  });
  return wrap;
}
function renderPanel() {
  const L = W.view, line = $('#line');
  line.textContent = ''; $('#bd').textContent = '';
  if (!L) { Card.hide(); $('#dict').textContent = ''; return; }
  if (L.words) line.appendChild(wordsNode(L.words, L.statuses, S.modalFuri || 'on')); else line.textContent = L.text;
  if (L.bd) drawBreakdown(L);
}
function renderHistory() {
  const ol = $('#hist'); ol.textContent = '';
  $('#histBox').hidden = !W.history.length;
  W.history.forEach(h => { const li = el('li', null, h.text); li.onclick = () => showLine(h); ol.appendChild(li); });
}
async function renderBreakdown(L = W.view) {
  if (!L || !L.text) return;
  if (W.view !== L) { W.view = L; renderPanel(); }
  const box = $('#bd');
  if (!L.bd) {
    box.textContent = ''; box.appendChild(el('div', 'hint', 'Asking Kotoba Mine…'));
    const all = [W.cur, ...W.history].filter(Boolean); const at = all.indexOf(L);
    const r = await send({ type: 'mm-breakdown', sentence: L.text, before: all.slice(at + 1, at + 3).reverse().map(x => x.text), after: [] });
    if (W.view !== L) return;
    if (r.error) { box.textContent = ''; box.appendChild(el('div', 'merr', r.error)); return; }
    L.bd = r;
  }
  drawBreakdown(L);
}
async function drawBreakdown(L) {
  const box = $('#bd'), d = L.bd; box.textContent = '';
  const row = (lab, val) => { if (!val) return; const r = el('div', 'row'); r.appendChild(el('span', 'lab', lab)); r.appendChild(document.createTextNode(val)); box.appendChild(r); };
  row('T', d.translation); row('L', d.literal);
  const cells = [];
  if (d.chunks && d.chunks.length) {
    const t = el('table');
    for (const c of d.chunks) { const tr = el('tr'); const cc = el('td', 'c', c.chunk); cells.push([cc, c.chunk]); tr.append(cc, el('td', null, c.meaning), el('td', 'n', c.explanation || '')); t.appendChild(tr); }
    box.appendChild(t);
  }
  row('N', d.nuance);
  if (d.source === 'google') box.appendChild(el('div', 'hint', 'Word by word from Google (no AI).'));
  if (!cells.length) return;
  const wr = await send({ type: 'mm-words', texts: cells.map(c => c[1]) });
  if (wr.error || W.view !== L) return;
  for (let i = 0; i < cells.length; i++) {
    const words = wr.words[i], st = await statusesFor(words);
    const n = wordsNode(words, st, S.modalFuri || 'on');
    n.addEventListener('mouseover', e => wordHover(e, words, st, L));
    n.addEventListener('click', e => wordHover(e, words, st, L, true));
    cells[i][0].textContent = ''; cells[i][0].appendChild(n);
  }
}

// ---------------- dictionary card + Anki ----------------
const Card = KMCard.create({
  layer: $('#dict'), send,
  onMarked: async () => { for (const L of [W.cur, W.view]) if (L && L.words) L.statuses = await statusesFor(L.words); renderHits(); renderPanel(); },
  placeSlot: () => {},
  anki: (w, cur) => addToAnki(w, cur),
});
async function addToAnki(w, cur) {
  const L = Card.line || W.view;
  if (!L) return { error: 'No line.' };
  const words = L.words || [];
  const target = new Set(words.map((x, i) => x.content && (x.base || x.surface) === (w.base || w.surface) ? i : -1).filter(i => i >= 0));
  let text = '';
  words.forEach((x, i) => {
    const span = el('span'); if (x.furi) furiSpan(span, x); else span.textContent = x.surface;
    const inT = target.has(i), open = inT && !target.has(i - 1), close = inT && !target.has(i + 1);
    text += (open ? '{{c1::' : '') + span.innerHTML + (close ? '}}' : '');
  });
  if (!target.size) text = `${text} ({{c1::${cur.word.replace(/[<>&]/g, '')}}})`;
  const chunk = L.bd && (L.bd.chunks || []).find(c => c.chunk && c.chunk.includes(w.surface));
  const key = cur.word + '|' + L.text, force = W.forceAnki.has(key);
  const r = await send({ type: 'mm-anki', card: {
    word: cur.word, reading: cur.reading, surface: w.surface, pos: w.pos, text, plain: L.text,
    words: words.map(x => ({ surface: x.surface, reading: x.reading, base: x.base, baseReading: x.baseReading, pos: x.pos, content: x.content, furi: x.furi })), target: [...target],
    meaning: chunk ? chunk.meaning : '', translation: (L.bd && L.bd.translation) || '', breakdown: L.bd || null,
    picture: await picture(L), source: W.title ? boxKey() : 'Game', force } });
  if (r.dup) { W.forceAnki.add(key); return { error: `Already in Anki (${r.dup}) · click to add anyway` }; }
  W.forceAnki.delete(key);
  if (!r.error) { L.statuses = await statusesFor(words); if (L === W.view) renderHits(); }
  return r;
}
async function jpeg(src, sx, sy, sw, sh) {
  const k = Math.min(1, 1280 / sw);
  const c = new OffscreenCanvas(Math.round(sw * k), Math.round(sh * k));
  c.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
}
async function picture(L) {
  const what = S.vnPic || 'window'; if (what === 'none') return '';
  const blob = what === 'box' ? (L.crop && await jpeg(L.crop, 0, 0, L.crop.width, L.crop.height)) : L.win;
  if (!blob) return '';
  return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
}

// ---------------- older lines: ← / → ----------------
const lines = () => [W.cur, ...W.history].filter(Boolean);
const live = () => !W.view || W.view === W.cur;
function showLine(L) {
  if (!L) return;
  W.view = L; pinned = false; Card.hide(); $('#dict').textContent = '';
  if (L !== W.cur && L.crop) { const cv = $('#lensCv'); cv.getContext('2d').drawImage(L.crop, 0, 0, cv.width, cv.height); }
  renderHits(); renderPanel(); buttons();
}
function step(d) { // d = +1 older, -1 newer
  const list = lines(); if (!list.length) return;
  const i = Math.max(0, list.indexOf(W.view));
  showLine(list[Math.min(list.length - 1, Math.max(0, i + d))]);
}

// ---------------- floating window (always on top) ----------------
async function float() {
  if (W.pip) { W.pip.close(); return; }
  if (!('documentPictureInPicture' in window)) { status('This browser can\'t open a floating window (needs Chrome / Helium 116 or newer).', true); return; }
  const k = 1 / (devicePixelRatio || 1);
  const width = Math.round(Math.min(1400, Math.max(360, W.box.w * k)));
  const height = Math.round(width * W.box.h / W.box.w + 240);
  let pip;
  try { pip = await documentPictureInPicture.requestWindow({ width, height }); }
  catch (e) { status('Could not open the floating window: ' + e.message, true); return; }
  W.pip = pip;
  // the floating window is a blank page: copy this page's styles into it as text
  const css = [...document.styleSheets].map(sh => { try { return [...sh.cssRules].map(r => r.cssText).join('\n'); } catch { return ''; } }).join('\n');
  const st = pip.document.createElement('style'); st.textContent = css; pip.document.head.appendChild(st);
  pip.document.title = 'Kotoba Manga · ' + boxKey();
  pip.document.body.className = 'pip';
  pip.document.body.appendChild($('#lensWrap'));
  pip.document.addEventListener('keydown', onKey, true);
  pip.addEventListener('pagehide', () => {
    W.pip = null;
    document.querySelector('#readView').appendChild(pip.document.querySelector('#lensWrap'));
    buttons();
  });
  buttons();
}
// $() must find nodes that moved into the floating window too
const _q = document.querySelector.bind(document);
document.querySelector = s => _q(s) || (W.pip ? W.pip.document.querySelector(s) : null);

// ---------------- buttons + keys ----------------
$('#btnPick').onclick = pick;
$('#btnBox').onclick = () => drawMode(!$('#btnBox').dataset.on);
$('#btnRead').onclick = () => { W.seen = []; if (W.cur) { W.cur.text = ''; showLine(W.cur); } readNow(); };
$('#btnBd').onclick = () => renderBreakdown();
$('#btnPrev').onclick = () => step(1);
$('#btnNext').onclick = () => step(-1);
$('#btnFloat').onclick = float;
$('#btnPause').onclick = () => { W.paused = !W.paused; status(W.paused ? 'Paused: not reading new text' : `Watching ${boxKey()}`); buttons(); };
$('#btnSet').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?full=1#game') });
function onKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase(); let fn = null;
  if (k === 'r' && W.box) fn = () => $('#btnRead').click();
  else if ((k === 'b' || k === 'arrowup') && W.view) fn = () => renderBreakdown();
  else if (k === 'arrowleft' && W.cur) fn = () => step(1);
  else if (k === 'arrowright' && W.cur) fn = () => step(-1);
  else if (k === 'f' && W.box) fn = float;
  else if (k === 'p' && W.box) fn = () => $('#btnPause').click();
  else if (k === 'escape' && $('#btnBox').dataset.on && W.box) fn = () => drawMode(false);
  else if (k === 'escape' && pinned) fn = unpin;
  if (fn) { e.preventDefault(); fn(); }
}
document.addEventListener('keydown', onKey, true);
chrome.runtime.onMessage.addListener(msg => {
  if (msg && msg.type === 'mm-progress') {
    if (msg.stage === 'download') status(`Downloading manga-ocr (once): ${Math.round(msg.got / 1e6)} / ${Math.round((msg.total || 0) / 1e6)} MB`);
    else if (msg.stage === 'init') status('Starting manga-ocr…');
  } else if (msg && msg.type === 'mm-known-changed' && W.view && W.view.words) { const L = W.view; statusesFor(L.words).then(st => { L.statuses = st; renderHits(); renderPanel(); }); }
});
window.addEventListener('resize', () => { if ($('#screenWrap').classList.contains('drawing')) showSel(); });

loadSettings().then(buttons);
