// Kotoba Web · Game window: share a game window (e.g. a visual novel), drag a box over its text,
// and every time the text in the box changes it is read with manga-ocr. The box is shown live with an
// invisible layer over each character: hover a word for the Kotoba Mine dictionary, breakdown and Anki.
// Sharing a Chrome tab (a YouTube playthrough): the same invisible characters are also laid over the text in that
// tab (vnlayer.js), so you hover the game's own text there.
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
  history: [], forceAnki: new Set(),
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
  for (const id of ['#btnRead', '#btnPause']) $(id).disabled = !boxed;
  $('#btnBd').disabled = !(W.view && W.view.text);
  const list = lines(), i = Math.max(0, list.indexOf(W.view));
  $('#btnPrev').disabled = i >= list.length - 1; $('#btnNext').disabled = i <= 0;
  $('#pos').textContent = !list.length ? '' : i === 0 ? 'Live' : `${i} back`;
  $('#pos').title = `${list.length} line${list.length === 1 ? '' : 's'} kept`;
  $('#btnPause').textContent = W.paused ? '▶ Resume' : 'Pause';
  $('#btnPause').classList.toggle('on', W.paused);
  renderRecBtn(); renderTabBtn();
}

// ---------------- settings ----------------
async function loadSettings() { const r = await send({ type: 'mm-settings' }); if (!r.error) S = r; applyMarks(); renderRecBtn(); keyTitles(); }
// the keys in the buttons' tips follow the hotkey settings (popup › HOTKEYS)
function keyTitles() {
  if (!S) return;
  for (const [id, k] of [['btnRead', 'vnRead'], ['btnRec', 'vnRec'], ['btnPrev', 'vnOlder'], ['btnNext', 'vnNewer'], ['btnBd', 'vnBd'], ['btnPic', 'vnPic'], ['btnPause', 'vnPause']]) {
    const b = document.getElementById(id); if (b) b.title = b.title.replace(/\([^)]*\)/, '(' + KMKeys.label(S.keys, k) + ')');
  }
}
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync' && ch.settings) loadSettings().then(() => { if (W.view) renderPanel(); }); });
function applyMarks() {
  if (!S) return; $('#hits').classList.toggle('mark', !!S.vnMarkNew); $('#line').classList.toggle('mark', !!S.underline);
  // the picture of the text box can be hidden (you're already looking at the game): hover the line text instead
  const noPic = S.vnShowPic === false;
  document.body.classList.toggle('nopic', noPic);
  $('#btnPic').textContent = noPic ? 'Show picture' : 'Hide picture';
}
async function togglePic() {
  if (!S) return;
  const show = S.vnShowPic === false;
  S.vnShowPic = show; applyMarks();
  const { settings = {} } = await chrome.storage.sync.get('settings');
  await chrome.storage.sync.set({ settings: { ...settings, vnShowPic: show } });
}

// ---------------- picking the window ----------------
async function pick() {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 8, max: 10 }, cursor: 'never' }, audio: { suppressLocalAudioPlayback: false }, systemAudio: 'include', selfBrowserSurface: 'exclude', surfaceSwitching: 'include' });
    stop();
    W.stream = stream; W.track = stream.getVideoTracks()[0];
    const withSound = await startAudio(stream).catch(e => { console.warn('Kotoba Web: no line audio', e); return false; });
    // Chrome names the track after the window on some systems, and with an id ("window:123:0") on others
    const lab = W.track.label || '';
    W.title = /^(window|screen|web-contents-media-stream):/i.test(lab) || (lab.length > 30 && !/\s/.test(lab)) ? '' : lab;
    loadFixes(); // reading fixes for this game (by window name)
    findTab();
    W.track.addEventListener('ended', () => { stop(); status('Window sharing stopped.'); });
    video.srcObject = stream; await video.play().catch(() => {});
    readFrames(W.track);
    $('#screenWrap').classList.add('live'); $('#empty').hidden = true;
    const surface = (W.track.getSettings && W.track.getSettings().displaySurface) || '';
    const saved = (await chrome.storage.local.get('vnBoxes')).vnBoxes || {};
    await waitSize();
    const k = boxKey();
    if (saved[k]) { const b = saved[k]; W.box = { x: b.x * video.videoWidth, y: b.y * video.videoHeight, w: b.w * video.videoWidth, h: b.h * video.videoHeight }; startReading(); status(`Watching ${boxKey()} (same box as last time)`); }
    else { drawMode(true); status(surface === 'monitor' ? 'Tip: share just the game window, so this page is not in the picture.' : 'Drag a box over the game\'s text.'); }
    buttons();
  } catch (e) {
    if (e && e.name === 'NotAllowedError') status('Window sharing was cancelled.');
    else status('Could not share a window: ' + (e && e.message || e), true);
  }
}
function boxKey() { return String(W.title || 'the game').replace(/\s+[-–—|]\s+[^-–—|]*$/, '').slice(0, 80) || 'Game'; }
async function waitSize() { for (let i = 0; i < 50 && !video.videoWidth; i++) await sleep(100); }
function stop() {
  tabOff();
  if (W.stream) W.stream.getTracks().forEach(t => t.stop());
  if (W.frame) { W.frame.close(); W.frame = null; }
  W.stream = W.track = null; video.srcObject = null; stopAudio();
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
  buttons(); tabBox();
}

// ---------------- text layer on the shared tab (vnlayer.js) ----------------
// When the shared surface is a Chrome tab, the same invisible characters go over the text in that tab.
// The tab is found by its capture handle (set by vnlayer.js), else as the one tab playing sound.
const OV = { tab: null, finding: null };
const toTab = msg => OV.tab == null ? Promise.resolve(null) : chrome.tabs.sendMessage(OV.tab, msg).catch(() => null);
function findTab() { return (OV.finding = findTab1().finally(() => { OV.finding = null; })); }
async function findTab1() {
  tabOff();
  const track = W.track; if (!track || (S && S.vnOverlay === false)) return;
  const surface = (track.getSettings && track.getSettings().displaySurface) || '';
  if (surface && surface !== 'browser') { renderTabBtn(); return; }
  let handle = ''; try { const h = track.getCaptureHandle && track.getCaptureHandle(); handle = (h && h.handle) || ''; } catch {}
  const tabs = await pageTabs();
  const hello = id => chrome.tabs.sendMessage(id, { type: 'vnl-hello', handle }).then(r => !!(r && r.ok), () => false);
  let id = null;
  if (/^kmg-/.test(handle)) for (const t of tabs) if (await hello(t.id)) { id = t.id; break; }
  // no handle (the tab was open before Kotoba Web was (re)loaded): the visible tab whose shape matches the shared picture
  if (id == null) {
    for (let i = 0; i < 50 && !srcSize()[0]; i++) await sleep(100);
    const [fw, fh] = srcSize();
    if (fw && fh) {
      const cand = [];
      for (const t of tabs) {
        if (t.discarded) continue;
        try {
          const [{ result: r } = {}] = await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => [innerWidth, innerHeight, document.visibilityState] });
          if (r && r[2] === 'visible' && r[1]) cand.push({ id: t.id, ar: r[0] / r[1], audible: t.audible });
        } catch {}
      }
      let m = cand.filter(c => Math.abs(c.ar - fw / fh) / (fw / fh) < 0.02);
      if (m.length > 1) m = m.filter(c => c.audible);
      if (m.length === 1) id = m[0].id;
    }
  }
  if (id != null && W.track === track) await connectTab(id, true);
  renderTabBtn();
}
// tabs a page layer can go on (not this one, not browser pages)
async function pageTabs() {
  const me = await chrome.tabs.getCurrent().then(t => t && t.id, () => null);
  return (await chrome.tabs.query({})).filter(t => t.id !== me && /^https?:/.test(t.url || ''));
}
// put the layer on a tab (its script is added if the tab was open before Kotoba Web loaded)
async function connectTab(id, quiet) {
  tabOff();
  const ask = () => chrome.tabs.sendMessage(id, { type: 'vnl-hello' }).then(r => !!(r && r.ok), () => false);
  if (!(await ask())) {
    try {
      const [{ result: has = [] } = {}] = await chrome.scripting.executeScript({ target: { tabId: id }, func: () => [typeof JA !== 'undefined', typeof KMCard !== 'undefined'] });
      await chrome.scripting.executeScript({ target: { tabId: id }, files: [has[0] ? null : 'lib/japanese.js', has[1] ? null : 'lib/card.js', 'lib/quicktr.js', 'vnlayer.js'].filter(Boolean) });
    } catch {}
    for (let i = 0; i < 10 && !(await ask()); i++) await sleep(100);
  }
  if (!(await ask())) { if (!quiet) status('Kotoba Web can\'t run on that tab. Reload it and try again.', true); renderTabBtn(); return false; }
  OV.tab = id; tabBox(); pushLine(); renderTabBtn();
  return true;
}
// 🔗 Page: shows whether the layer is on the shared tab; click to pick the tab by hand or turn it off
function renderTabBtn() {
  const b = $('#btnTab'); if (!b) return;
  b.hidden = !W.stream;
  b.classList.toggle('on', OV.tab != null);
  b.textContent = OV.tab != null ? '🔗 On page' : '🔗 Page';
  b.title = OV.tab != null ? 'The text layer is on the shared tab: hover the text there. Click to change.' : 'Put the text layer on the tab you share (hover the text there)';
}
async function openTabMenu() {
  const m = $('#tabMenu');
  if (!m.hidden) { m.hidden = true; return; }
  const list = $('#tabList'); list.textContent = '';
  m.style.top = Math.round($('#bar').getBoundingClientRect().bottom + 6) + 'px'; m.hidden = false;
  const tabs = await pageTabs();
  if (!tabs.length) list.appendChild(el('div', 'ct-hint', 'No web page tabs open.'));
  for (const t of tabs) {
    const b = el('button', 'tabItem' + (t.id === OV.tab ? ' on' : ''), t.title || t.url); b.title = t.url;
    b.onclick = async () => { m.hidden = true; if (await connectTab(t.id)) status('Text layer on: ' + (t.title || t.url)); };
    list.appendChild(b);
  }
  if (OV.tab != null) { const off = el('button', 'tabItem', 'Off (only this window)'); off.onclick = () => { m.hidden = true; tabOff(); renderTabBtn(); }; list.appendChild(off); }
}
function tabBox() {
  if (OV.tab == null || !W.box) return;
  const [vw, vh] = srcSize(); if (!vw) return;
  toTab({ type: 'vnl-box', box: [W.box.x / vw, W.box.y / vh, W.box.w / vw, W.box.h / vh] }).then(r => { if (r && r.ok) status(`Watching ${boxKey()} · hover the text on the page too`); });
}
function tabOff() { if (OV.tab != null) toTab({ type: 'vnl-off' }); OV.tab = null; renderTabBtn(); }
// the live line's characters as fractions of the box, with its words + statuses
function pushLine() {
  if (OV.tab == null) return;
  const L = W.cur;
  if (!L || !L.text || !L.chars) { toTab({ type: 'vnl-line', line: null }); return; }
  const words = (L.words || [{ surface: L.text, content: false }]).map(w => ({ surface: w.surface, reading: w.reading, base: w.base, baseReading: w.baseReading, pos: w.pos, content: w.content, furi: w.furi }));
  const chars = []; let p = 0;
  words.forEach((w, wi) => { for (let k = 0; k < w.surface.length; k++, p++) { const ch = L.chars[p]; if (ch) chars.push({ t: w.surface[k], wi, x: ch.x0 / L.w, y: ch.y0 / L.h, w: (ch.x1 - ch.x0) / L.w, h: (ch.y1 - ch.y0) / L.h }); } });
  toTab({ type: 'vnl-line', line: { text: L.text, words, statuses: L.statuses || [], chars } });
}
// the tab moved the box (fullscreen, theater mode, resized window): read the new place
function tabGeom(box) {
  const [vw, vh] = srcSize(); if (!vw || !W.box) return;
  const nb = { x: box[0] * vw, y: box[1] * vh, w: box[2] * vw, h: box[3] * vh };
  if (Math.abs(nb.x - W.box.x) + Math.abs(nb.y - W.box.y) + Math.abs(nb.w - W.box.w) + Math.abs(nb.h - W.box.h) < 2) return;
  W.box = nb; W.seen = []; W.prevThumb = null; W.stable = 0;
  const cv = $('#lensCv'); cv.width = Math.round(nb.w); cv.height = Math.round(nb.h);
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
  if (tickN % 8 === 0 && W.view && W.view === W.cur && Rec.ctx) renderAudioBtn(); // the live line's audio grows
  if (W.paused || tickN % 2) return;
  const t = thumb(); if (!t) return;
  const moved = diff(t, W.prevThumb);
  W.prevThumb = t;
  // still typing out (a new character is ~1% of a text box; a blinking ▼ is less than half that)
  if (moved > 0.005) { if (W.stable >= 2 || W.moveFrame == null) W.moveFrame = Rec.frame(); W.stable = 0; W.changedAt = Date.now(); if (W.cur && !W.seen.some(x => diff(t, x) < 0.003)) $('#hits').classList.add('busy'); return; }
  W.stable++;
  // still for ~0.5 s and unlike every picture that gave the current text (a blinking ▼ has several)
  if (W.stable >= 2 && !W.seen.some(x => diff(t, x) < 0.003)) { W.seen.push(t); if (W.seen.length > 8) W.seen.shift(); readNow(t, W.moveFrame); }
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
// manga-ocr results by a tiny picture of the piece: unchanged pieces aren't read again
const OCRC = new Map();
function ocrCache(fp, text) { OCRC.delete(fp); OCRC.set(fp, text); if (OCRC.size > 400) OCRC.delete(OCRC.keys().next().value); }
function fingerprint(c, x, y, w, h) {
  const fw = 48, fh = 12, f = new OffscreenCanvas(fw, fh), g = f.getContext('2d', { willReadFrequently: true });
  g.drawImage(c, x, y, w, h, 0, 0, fw, fh);
  const d = g.getImageData(0, 0, fw, fh).data; let s = Math.round(w) + 'x' + Math.round(h) + ':';
  for (let i = 0; i < d.length; i += 4) s += String.fromCharCode(48 + ((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) >> 5));
  return s;
}
// ---------------- sentences ----------------
// A box can hold several sentences. Breakdowns and cards work on the sentence you're on (the word you last
// hovered or clicked, else the newest one), with one sentence before and one after as context.
const BDC = new Map(); // sentence text → its breakdown
function bdCache(k, v) { BDC.delete(k); BDC.set(k, v); if (BDC.size > 300) BDC.delete(BDC.keys().next().value); }
const S_END = /[。！？!?…‥]$/, S_CLOSE = /^[」』）)】〉》"”]+$/;
function sentences(L) {
  const ws = L.words || [{ surface: L.text || '' }];
  if (L._sw === ws) return L._s;
  const cut = []; let w0 = 0;
  for (let i = 0; i < ws.length; i++) {
    const t = ws[i].surface, ends = S_END.test(t) || (S_CLOSE.test(t) && i > 0 && S_END.test(ws[i - 1].surface));
    if (ends && !(i + 1 < ws.length && S_CLOSE.test(ws[i + 1].surface))) { cut.push([w0, i + 1]); w0 = i + 1; }
  }
  if (w0 < ws.length) cut.push([w0, ws.length]);
  const out = cut.map(([a, b]) => ({ w0: a, w1: b, text: ws.slice(a, b).map(w => w.surface).join('') }))
    .filter(x => x.text.replace(/[\s。！？!?…‥、」』）)"”]/g, ''));
  L._sw = ws; L._s = out.length ? out : [{ w0: 0, w1: ws.length, text: L.text || '' }];
  return L._s;
}
function sentAt(L, wi) { const ss = sentences(L); const k = ss.findIndex(x => wi >= x.w0 && wi < x.w1); return k >= 0 ? k : ss.length - 1; }
function focusSi(L) { return W.focus && W.focus.L === L && W.focus.wi != null ? sentAt(L, W.focus.wi) : sentences(L).length - 1; }
// sentences around one, across lines (oldest first)
function sentNeighbors(L, si, nb, na) {
  const flat = [];
  for (const X of lines().slice().reverse()) sentences(X).forEach((x, k) => flat.push({ L: X, s: x, k }));
  const at = flat.findIndex(f => f.L === L && f.k === si); if (at < 0) return { before: [], after: [] };
  return { before: nb ? flat.slice(Math.max(0, at - nb), at) : [], after: flat.slice(at + 1, at + 1 + na) };
}
async function fetchBd(L, si) {
  const x = sentences(L)[si]; if (!x) return { error: 'No sentence.' };
  if (BDC.has(x.text)) return BDC.get(x.text);
  const n = sentNeighbors(L, si, 1, 1);
  const r = await send({ type: 'mm-breakdown', sentence: x.text, before: n.before.map(f => f.s.text), after: n.after.map(f => f.s.text) });
  if (!r.error) bdCache(x.text, r);
  return r;
}
const lineReadings = L => sentences(L).flatMap(x => (BDC.get(x.text) || {}).readings || []);
// The AI breakdowns, fetched quietly after a line is read (newest sentences first): the furigana is then corrected
// from their reading checks (R: lines) on this line only, and ↑ / B open at once. The fix bar still offers to save a
// fix for this game or everywhere.
async function backgroundBd(L) {
  if (!L || !L.text || L.bdBusy) return;
  L.bdBusy = true; const text = L.text;
  try {
    const ss = sentences(L);
    for (let k = ss.length - 1, n = 0; k >= 0 && n < 3; k--) {
      if (BDC.has(ss[k].text)) continue;
      n++; await fetchBd(L, k);
      if (L.text !== text) return;
    }
  } finally { L.bdBusy = false; }
  autoFix(L);
  if (L.bdSi == null) { const ss = sentences(L); L.bdSi = ss.length - 1; L.bd = BDC.get(ss[L.bdSi].text) || null; }
  if (W.view === L) { renderHits(); renderPanel(); } else pushLine();
}
function autoFix(L) {
  if (!L.words) return;
  const wrong = mismatches(L); if (!wrong.length) return;
  if (!L.words0) L.words0 = L.words;
  L.words = applyList(L.words0, wrong.map(r => ({ surface: r.surface, reading: r.reading, kind: r.name ? 'name' : 'word', auto: true, was: r.have })));
}
async function readNow(t, f0 = Rec.frame()) {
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
      if (found.ink < 0.004) { if (W.cur) setLine(null, f0); status(`Watching ${boxKey()}`); return; }
      lines.push({ y0: 0, y1: c.height, x0: 0, x1: c.width, segs: [[0, c.width]], whole: true });
    }
    // pieces already read (same pixels as before, e.g. the earlier lines of a page that adds lines) come from
    // the cache; only new pieces go to manga-ocr, line by line, and the layer fills in as each line arrives
    const pieces = [];
    for (const ln of lines) {
      const bh = ln.y1 - ln.y0, py = Math.round(bh * 0.18), pend = Math.round(bh * 0.3), pmid = Math.round(bh * 0.08);
      ln.segs.forEach(([a, b], k) => {
        // little padding where a line was cut into pieces, so a character at the cut isn't read twice
        const y0 = Math.max(0, ln.y0 - py), y1 = Math.min(c.height, ln.y1 + py);
        const x0 = Math.max(0, a - (k === 0 ? pend : pmid)), x1 = Math.min(c.width, b + (k === ln.segs.length - 1 ? pend : pmid));
        const fp = fingerprint(c, x0, y0, x1 - x0, y1 - y0);
        pieces.push({ line: ln, a, b, x0, y0, x1, y1, fp, text: OCRC.has(fp) ? OCRC.get(fp) : null });
      });
    }
    if (pieces.length > 60) pieces.length = 60;
    const build = () => {
      let text = ''; const chars = [];
      for (const p of pieces) {
        const t = (p.text || '').replace(/\s+/g, ''); if (!t) continue;
        const n = t.length, cw = (p.b - p.a) / n; // characters spread evenly over the piece they were read from
        for (let k = 0; k < n; k++) chars.push({ x0: p.a + k * cw, x1: p.a + (k + 1) * cw, y0: p.line.y0, y1: p.line.y1 });
        text += t;
      }
      return { text, chars };
    };
    let line = null;
    const show = async (final) => {
      const { text, chars } = build();
      if (!text) return;
      if (!line) {
        if (W.cur && W.cur.text === text) return; // same text as before (e.g. only the ▼ blinked), or nothing new yet
        line = { text, chars, f0, box, w: c.width, h: c.height, at: Date.now(), crop: await createImageBitmap(c) };
        const wr = await send({ type: 'mm-words', texts: [text] });
        if (!wr.error) line.words = applyFixes(wr.words[0], text);
        setLine(line);
      } else if (text !== line.text) {
        const wr = await send({ type: 'mm-words', texts: [text] });
        Object.assign(line, { text, chars, words: wr.error ? null : applyFixes(wr.words[0], text), statuses: null, bd: null, words0: null });
        if (W.view === line) { renderHits(); renderPanel(); } else pushLine();
        renderHistory();
      }
    };
    const todo = pieces.filter(p => p.text == null);
    if (pieces.length > todo.length) await show(false); // lines read before: on screen at once
    const byLine = [];
    for (const p of todo) { const last = byLine[byLine.length - 1]; if (last && last[0].line === p.line) last.push(p); else byLine.push([p]); }
    for (let i = 0; i < byLine.length; i++) {
      const group = byLine[i];
      status(`Reading line ${i + 1} of ${byLine.length}…`);
      const images = [];
      for (const p of group) images.push(await cropURL(c, p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0, meanLum(img, p.a, p.line.y0, p.b, p.line.y1) < 110));
      const r = await send({ type: 'mm-ocr', images });
      if (r.error) throw new Error(r.error);
      r.results.forEach((o, k) => { group[k].text = o.text || ''; ocrCache(group[k].fp, group[k].text); });
      await show(i === byLine.length - 1);
    }
    if (!todo.length) await show(true);
    const { text } = build();
    if (!text) { setLine(null); status(`Watching ${boxKey()} · no text found in the box`); return; }
    W.seen = t ? [t] : [];
    if (!line) { status(`Watching ${boxKey()}`); return; }
    // then the slower parts: known / new words, the window picture for cards, and the AI breakdown in the background
    line.statuses = line.words ? await statusesFor(line.words) : null;
    if (W.view === line) { renderHits(); renderPanel(); } else pushLine();
    status(`Watching ${boxKey()}`);
    line.win = await jpeg(snap, 0, 0, snap.width, snap.height);
    if (S.vnAutoBd) backgroundBd(line);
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
function setLine(line, f1 = line ? line.f0 : Rec.frame()) {
  const following = live();
  if (W.cur && W.cur.f1 == null && (!line || line.text !== W.cur.text)) { W.cur.f1 = f1; keepAudio(W.cur); } // its audio ends where the next line starts
  if (W.cur && W.cur.text && (!line || line.text !== W.cur.text)) {
    W.history.unshift(W.cur);
    while (W.history.length > Math.max(1, +S.vnHistory || 50)) { const old = W.history.pop(); if (old === W.view) W.view = W.history[W.history.length - 1]; if (old.crop) old.crop.close(); }
  }
  if (line && line.text && (!W.cur || W.cur.text !== line.text)) send({ type: 'mm-track', add: { 'manga.lines': 1 } }); // immersion tracker
  W.cur = line;
  if (following) { W.view = line; pinned = false; renderHits(); renderPanel(); } else pushLine();
  renderHistory(); buttons();
}

// ---------------- the invisible layer over the box ----------------
function renderHits() {
  pushLine();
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
// Setting vnHover: 'hover' = the card opens on hover; 'shift' = only while Shift is held (press Shift over a word,
// or move over words with it held). A click always opens and pins.
let overLast = null;
function wordHover(e, list, statuses, line, click) {
  const t = e.target.closest && e.target.closest('.w'); if (!t) return;
  const wi = +t.dataset.wi; const w = list[wi]; if (!w || !w.content) return;
  clearTimeout(overT);
  if (!click) overLast = { t, list, statuses, line };
  if (pinned && !click) return;
  const go = () => { if (line === W.view) hot(t.closest('#hits, #line') ? wi : null); if (list === line.words) W.focus = { L: line, wi }; Card.show(t, w, (statuses || [])[wi], false, $('#dict')); Card.line = line; };
  const shiftOnly = S && S.vnHover === 'shift';
  if (click) { pinned = true; go(); } else if (shiftOnly) { if (e.shiftKey) go(); } else overT = Card.intent(t, go, 120, e);
}
// Shift pressed while the mouse is on a word: open it
function shiftOpen() {
  const o = overLast; if (!o || !o.t.isConnected || !o.t.matches(':hover')) return;
  wordHover({ target: o.t, shiftKey: true }, o.list, o.statuses, o.line);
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
  line.textContent = ''; $('#bd').textContent = ''; $('#ankiBar').hidden = true;
  renderAudioBtn();
  $('#btnLineCard').hidden = !L || !L.text;
  if (!L) { Card.hide(); $('#dict').textContent = ''; return; }
  if (L.words) line.appendChild(wordsNode(L.words, L.statuses, S.modalFuri || 'on')); else line.textContent = L.text;
  if (L.bd) drawBreakdown(L);
}
function renderHistory() {
  const ol = $('#hist'); ol.textContent = '';
  $('#histBox').hidden = !W.history.length;
  W.history.forEach(h => { const li = el('li', null, h.text); li.onclick = () => showLine(h); ol.appendChild(li); });
}
async function renderBreakdown(L = W.view, si) {
  if (!L || !L.text) return;
  if (W.view !== L) { W.view = L; renderPanel(); }
  if (si == null) si = focusSi(L);
  const x = sentences(L)[si]; if (!x) return;
  L.bdSi = si;
  if (BDC.has(x.text)) { L.bd = BDC.get(x.text); autoFix(L); renderHits(); renderPanel(); return; }
  const box = $('#bd');
  const wait = el('div', 'hint busy', 'Breaking down…');
  box.textContent = ''; box.appendChild(wait);
  // 1.16: the translation from a quick model shows first, the word by word fills in after it
  let got = false; const n = sentNeighbors(L, si, 1, 1);
  send({ type: 'mm-quick', sentence: x.text, before: n.before.map(f => f.s.text), after: n.after.map(f => f.s.text) }).then(q => {
    if (got || W.view !== L || L.bdSi !== si || !q || !q.translation || !wait.isConnected) return;
    const r = el('div', 'row'); r.appendChild(el('span', 'lab', 'T')); r.appendChild(document.createTextNode(q.translation));
    wait.replaceWith(r); r.after(el('div', 'hint busy', 'Adding the word by word…'));
  });
  const r = await fetchBd(L, si); got = true;
  if (W.view !== L || L.bdSi !== si) return;
  if (r.error) { box.textContent = ''; box.appendChild(el('div', 'merr', r.error)); return; }
  L.bd = r; autoFix(L); renderHits(); renderPanel();
}
async function drawBreakdown(L) {
  const box = $('#bd'), d = L.bd; box.textContent = '';
  const row = (lab, val) => { if (!val) return; const r = el('div', 'row'); r.appendChild(el('span', 'lab', lab)); r.appendChild(document.createTextNode(val)); box.appendChild(r); };
  fixBar(L, box);
  const ss = sentences(L);
  if (ss.length > 1 && ss[L.bdSi]) { const r = el('div', 'row sent'); r.lang = 'ja'; r.textContent = ss[L.bdSi].text; r.title = 'The sentence this breakdown is for (hover a word in another sentence, then B)'; box.appendChild(r); }
  row('T', d.translation); row('L', d.literal);
  const cells = [];
  if (d.chunks && d.chunks.length) {
    const t = el('table');
    for (const c of d.chunks) {
      const tr = el('tr'); const cc = el('td', 'c', c.chunk); cells.push([cc, c.chunk]);
      const note = el('td', 'n', c.explanation || '');
      
      const add = el('button', 'mk', '＋'); add.title = 'Card for this chunk (its meaning goes in the brackets)';
      add.onclick = async () => { add.disabled = true; add.textContent = '…'; const r = await addCard({ kind: 'chunk', chunk: c }, L); add.disabled = false; add.textContent = r.error ? '!' : '✓'; add.title = r.error || 'Card added'; };
      const ac = el('td', 'a'); ac.appendChild(add);
      tr.append(cc, el('td', null, c.meaning), note, ac); t.appendChild(tr);
      { const h = typeof Forms !== 'undefined' ? Forms.deep(c, undefined, 'bd-form') : ''; if (h) { const g = el('tr', 'tg'), td = el('td'); td.colSpan = 4; td.innerHTML = h; g.appendChild(td); t.appendChild(g); if (typeof Forms !== 'undefined' && Forms.lazy) Forms.lazy(g, c, async c => { const r = await send({ type: 'mm-deep', chunk: c.chunk, sentence: (sentences(L)[L.bdSi] || {}).text || L.text, name: c.gram }); if (r.error) throw new Error(r.error); return r; }, undefined, 'bd-form'); } } // named forms; 1.17 the AI's Parts + Pattern, full width
    }
    box.appendChild(t);
    const gb = typeof Forms !== 'undefined' && Forms.grammarButton && Forms.grammarButton(t, 'gram-all'); if (gb) box.appendChild(gb);
  }
  row('N', d.nuance);
  if (d.source === 'google') box.appendChild(el('div', 'hint', d.aiError ? 'AI breakdown failed (' + d.aiError + '), so this is word by word from Google.' : 'Word by word from Google (no AI).'));
  if (!cells.length) return;
  const wr = await send({ type: 'mm-words', texts: cells.map(c => c[1]) });
  if (wr.error || W.view !== L) return;
  for (let i = 0; i < cells.length; i++) {
    const words = applyFixes(wr.words[i], L.text), st = await statusesFor(words);
    const n = wordsNode(words, st, S.modalFuri || 'on');
    n.addEventListener('mouseover', e => wordHover(e, words, st, L));
    n.addEventListener('click', e => wordHover(e, words, st, L, true));
    cells[i][0].textContent = ''; cells[i][0].appendChild(n);
  }
}

// ---------------- reading fixes (shared with Kotoba Mine's Fix readings) ----------------
// Kotoba Mine keeps them per line, per show (here: per game) and everywhere; Kotoba Web applies the same ones.
let FIX = { global: {}, show: {}, lines: {} };
const gameKey = () => 'game: ' + boxKey().toLowerCase();
async function loadFixes() { const r = await send({ type: 'mm-km', req: { type: 'km-fixes', show: gameKey() } }); if (!r.error) FIX = r; }
function applyFixes(words, line) {
  if (!words) return words;
  const own = (line && FIX.lines[line]) || {};
  const all = { ...FIX.global, ...FIX.show, ...own };
  return applyList(words, Object.entries(all).map(([surface, f]) => ({ surface, ...f })));
}
function applyList(words, list) {
  list = list.slice().sort((a, b) => b.surface.length - a.surface.length);
  if (!list.length) return words;
  const out = [];
  for (let k = 0; k < words.length; k++) {
    let hit = null, end = k;
    for (const f of list) { let acc = '', m = k; while (m < words.length && acc.length < f.surface.length) acc += words[m++].surface; if (acc === f.surface) { hit = f; end = m - 1; break; } }
    if (!hit) { out.push(words[k]); continue; }
    out.push({ surface: hit.surface, reading: hit.reading, base: hit.base || hit.surface, baseReading: hit.base ? hit.baseReading || '' : hit.reading, pos: hit.pos || '名詞', content: true, furi: [[hit.surface, hit.reading]], fix: hit });
    k = end;
  }
  return out;
}
// The breakdown's R: line says a kanji word is read differently than the tokenizer guessed: offer the fix
function mismatches(L) {
  // against the words as shown: a fix you saved is left alone; one made from the breakdown (auto) is listed
  // again with the reading it had before, so the bar can ask whether to keep it
  const out = [], seen = new Set(), words = L.words || [], text = words.map(w => w.surface).join('');
  for (const r of lineReadings(L)) {
    const hk = JA.kataToHira(r.reading); if (seen.has(r.surface + '=' + hk)) continue;
    const at = text.indexOf(r.surface); if (at < 0) continue;
    let pos = 0, have = '', auto = false;
    for (const w of words) {
      const a = pos, b = pos + w.surface.length; pos = b; if (b <= at || a >= at + r.surface.length) continue;
      if (w.fix && !w.fix.auto) { have = null; break; }
      if (w.fix) { auto = true; have += w.fix.was || ''; } else have += w.reading || '';
    }
    if (have === null) continue;
    if (auto || (!have.startsWith(hk) && have !== hk)) { seen.add(r.surface + '=' + hk); out.push({ ...r, reading: hk, have, auto }); }
  }
  return out;
}
function fixBar(L, box) {
  const wrong = mismatches(L); if (!wrong.length) return;
  const bar = el('div', 'fixbar'); bar.appendChild(el('b', null, wrong.some(r => r.auto) ? 'Furigana fixed here from the breakdown · keep it?' : 'The text reads this differently'));
  wrong.forEach(r => {
    const row = el('div', 'fixrow');
    row.appendChild(el('span', null, `${r.surface} is read ${r.reading}${r.name ? ' (a name)' : ''}, the furigana showed ${r.have || '?'}`));
    for (const [sc, lab] of [['line', 'Fix this line'], ['show', 'This game'], ['global', 'Everywhere']]) {
      const b = el('button', sc === 'line' ? 'main' : '', lab);
      b.onclick = async () => {
        const res = await send({ type: 'mm-km', req: { type: 'km-fix-save', surface: r.surface, scope: sc, show: gameKey(), line: L.text, fix: { reading: r.reading, kind: r.name ? 'name' : 'word', meaning: r.meaning || '' } } });
        if (res.error) { status(res.error, true); return; }
        await loadFixes();
        for (const X of [W.cur, ...W.history]) if (X && X.words) { X.words = applyFixes(X.words0 || X.words, X.text); X.words0 = null; if (X.bd) autoFix(X); }
        L.statuses = await statusesFor(L.words); renderHits(); renderPanel();
        status(`Fixed: ${r.surface} → ${r.reading} (${sc === 'global' ? 'everywhere' : sc === 'line' ? 'this line' : 'this game'})`);
      };
      row.appendChild(b);
    }
    bar.appendChild(row);
  });
  box.appendChild(bar);
}

// ---------------- dictionary card + Anki ----------------
const Card = KMCard.create({
  layer: $('#dict'), send,
  onMarked: async () => { for (const L of [W.cur, W.view]) if (L && L.words) L.statuses = await statusesFor(L.words); renderHits(); renderPanel(); },
  placeSlot: () => {},
  anki: (w, cur) => addToAnki(w, cur),
  breakdown: () => { Card.hide(); if (W.view) renderBreakdown(); },
  breakdownKey: () => KMKeys.short(S && S.keys, 'vnBd'), keys: () => S && S.keys,
  quick: () => quickView(), quickKey: () => KMKeys.short(S && S.keys, 'vnQuick'),
});
// quick translation (Shift+V, 1.27.0): only the English of the sentence you point at, else the last one
const QT = KMQuick.create({ parent: document.body });
async function askQuick(L, si) {
  const x = sentences(L)[si]; if (!x) return { error: 'No sentence.' };
  const had = BDC.get(x.text); if (had && had.translation && had.source !== 'google') return { translation: had.translation };
  const n = sentNeighbors(L, si, 1, 1);
  return send({ type: 'mm-quick', solo: true, sentence: x.text, before: n.before.map(f => f.s.text), after: n.after.map(f => f.s.text) });
}
function quickView() {
  const L = W.view; if (!L || !L.text) return;
  const o = overLast && overLast.line === L && overLast.t.isConnected && overLast.t.matches(':hover') ? overLast.t : null;
  const si = o ? sentAt(L, +o.dataset.wi) : focusSi(L), x = sentences(L)[si]; if (!x) return;
  clearTimeout(overT);
  QT.toggle({
    key: x.text,
    anchor: () => { const r = (o && o.isConnected && o.closest('#hits') ? o : $('#line')).getBoundingClientRect(); return W.view === L ? r : null; },
    ask: async () => { const r = await askQuick(L, si); if (r.error) throw new Error(r.error); return r; },
  });
}
function addToAnki(w, cur) { const L = Card.line || W.view; return addCard({ kind: 'word', w, cur, wi: L && L.words ? L.words.indexOf(w) : -1 }, L); }
// every card carries the sentence's AI breakdown (his rule); without one (AI not connected, error, only Google) ask first
async function cardBd(L, si) {
  const x = sentences(L)[si]; if (!x) return { bd: null };
  const had = BDC.get(x.text);
  if (had && !had.error && had.source !== 'google') return { bd: had };
  if (S && S.bdBy === 'google') return { bd: had || null };
  if (had) BDC.delete(x.text);
  const r = await fetchBd(L, si);
  if (!r.error && r.source !== 'google' && (r.translation || (r.chunks && r.chunks.length))) return { bd: r };
  const why = r.error || r.aiError || 'The AI is not connected (only Google word by word worked).';
  const fallback = !r.error ? r : null;
  const ok = await askUser('Unable to create the AI breakdown', `${why}\n\nThe card would have ${fallback ? "only Google's word-by-word breakdown" : 'no breakdown'}. Kotoba Mine's AI companion tab must be open and connected.`, 'Make the card anyway', 'Cancel');
  return ok ? { bd: fallback } : { cancel: true };
}
// a question in the window (no browser dialog): Enter = yes, Esc = no
let askRes = null;
function askUser(title, detail, yes, no) {
  if (askRes) askRes(false);
  return new Promise(res => {
    let box = document.getElementById('askBox'); if (!box) { box = el('div'); box.id = 'askBox'; document.body.appendChild(box); }
    box.textContent = '';
    const b1 = el('button', 'yes', yes), b2 = el('button', null, no), acts = el('div', 'acts'); acts.append(b2, b1);
    box.append(el('div', 'tt', title), el('div', 'dt', detail), acts);
    askRes = v => { askRes = null; box.hidden = true; res(v); };
    b1.onclick = () => askRes && askRes(true); b2.onclick = () => askRes && askRes(false);
    box.hidden = false; b1.focus();
  });
}
addEventListener('keydown', e => { if (!askRes) return; if (e.key === 'Escape') askRes(false); else if (e.key === 'Enter') askRes(true); else return; e.preventDefault(); e.stopImmediatePropagation(); }, true);
// Kinds: word (from the dictionary card), chunk (breakdown row ＋), line (＋ Line: the whole line clozed)
async function addCard(t, L = W.view) {
  if (!L || !L.text) return { error: 'No line.' };
  const ss = sentences(L);
  const si = t.kind === 'word' && t.wi != null && t.wi >= 0 ? sentAt(L, t.wi) : t.kind === 'chunk' && L.bdSi != null ? L.bdSi : focusSi(L);
  const sen = ss[si] || { w0: 0, w1: (L.words || []).length, text: L.text };
  const words = (L.words || []).slice(sen.w0, sen.w1);
  const B = await cardBd(L, si); if (B.cancel) return { error: 'Cancelled', cancelled: true };
  const bd = B.bd;
  let target = new Set(), card = { kind: t.kind };
  if (t.kind === 'word') {
    target = new Set(words.map((x, i) => x.content && (x.base || x.surface) === (t.w.base || t.w.surface) ? i : -1).filter(i => i >= 0));
    const chunk = bd && (bd.chunks || []).find(c => c.chunk && c.chunk.includes(t.w.surface));
    Object.assign(card, { word: t.cur.word, reading: t.cur.reading, surface: t.w.surface, pos: t.w.pos, meaning: chunk ? chunk.meaning : '' });
  } else if (t.kind === 'chunk') {
    const text = words.map(w => w.surface).join(''), clean = x => x.replace(/[\s、。！？!?,.…「」『』]/g, '');
    let at = text.indexOf(t.chunk.chunk), len = t.chunk.chunk.length;
    if (at < 0) { const c = clean(t.chunk.chunk); at = text.indexOf(c); len = c.length; }
    let p = 0; if (at >= 0) words.forEach((w, k) => { const a = p, b = p + w.surface.length; p = b; if (a < at + len && b > at) target.add(k); });
    // punctuation at the chunk's ends stays outside the cloze
    const PUN = /^[\s、。！？!?,.…「」『』]+$/, ks = [...target].sort((a, b) => a - b);
    while (ks.length > 1 && PUN.test(words[ks[0]].surface)) ks.shift();
    while (ks.length > 1 && PUN.test(words[ks[ks.length - 1]].surface)) ks.pop();
    target = new Set(ks);
    const tw = ks.map(k => words[k]), content = tw.filter(w => w.content);
    const cw = t.chunk.chunk.replace(/^[\s、。！？!?,.…「」『』]+|[\s、。！？!?,.…「」『』]+$/g, '') || t.chunk.chunk;
    Object.assign(card, { word: cw, reading: tw.map(w => w.reading || '').join(''), surface: cw, meaning: t.chunk.meaning || '' });
    if (content.length === 1 && tw.length === 1) Object.assign(card, { base: content[0].base, reading: content[0].baseReading || content[0].reading, pos: content[0].pos }); // one word: pitch + word audio too
  }
  const ws = list => (list || []).map(x => ({ surface: x.surface, reading: x.reading, base: x.base, baseReading: x.baseReading, pos: x.pos, content: x.content, furi: x.furi, fix: !!x.fix }));
  const nb = Math.max(0, +S.vnCtxBefore || 0), na = Math.max(0, +S.vnCtxAfter || 0);
  const near = sentNeighbors(L, si, nb, na), part = f => ws((f.L.words || []).slice(f.s.w0, f.s.w1));
  const before = near.before.map(part).filter(x => x.length), after = near.after.map(part).filter(x => x.length);
  const key = t.kind + '|' + (card.word || '') + '|' + sen.text, force = W.forceAnki.has(key);
  const r = await send({ type: 'mm-anki', card: {
    ...card, words: ws(words), target: [...target], before, after, plain: sen.text,
    translation: (bd && bd.translation) || '', breakdown: bd,
    audio: await audioURL(L), picture: await picture(L), source: W.title ? boxKey() : 'Game', force } });
  if (r.dup) { W.forceAnki.add(key); return { error: `Already in Anki (${r.dup}) · click to add anyway` }; }
  W.forceAnki.delete(key);
  if (r.error) { ankiBar(null, r.error); return r; }
  ankiBar(r, null, card.word || 'whole sentence');
  L.statuses = await statusesFor(L.words); if (L === W.view) renderHits();
  return r;
}
// after a card: what was made, Undo, Open in Anki (like Kotoba Mine's toast)
function ankiBar(r, err, what) {
  const bar = $('#ankiBar'); bar.textContent = ''; bar.hidden = false; bar.className = err ? 'err' : '';
  if (err) { bar.appendChild(el('span', null, 'Card failed: ' + err)); return; }
  bar.appendChild(el('span', null, `✓ ${r.made > 1 ? r.made + ' cards' : 'Card'}: ${what}` + (r.types && r.types.length ? ' · ' + r.types.join(', ') : '') + (r.skipped && r.skipped.length ? ` (skipped ${r.skipped.join(', ')}${r.audio ? '' : ': no voice'})` : '')));
  const undo = el('button', null, 'Undo'); undo.onclick = async () => {
    undo.disabled = true; const u = await send({ type: 'mm-km', req: { type: 'km-undo-card', ids: r.ids, mined: r.mined } });
    bar.textContent = u.error ? 'Undo failed: ' + u.error : `Removed ${r.ids.length} card${r.ids.length > 1 ? 's' : ''} for ${what}.`;
    if (!u.error && W.view && W.view.words) { W.view.statuses = await statusesFor(W.view.words); renderHits(); }
  };
  const open = el('button', null, 'Open in Anki'); open.onclick = () => send({ type: 'mm-km', req: { type: 'km-open-note', id: r.ids[0] } });
  bar.append(undo, open);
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

// ---------------- line audio (shared Chrome tab) ----------------
// The tab's sound is kept in a 90 s ring. A line runs from when the text box started changing for it to
// when it changed for the next line; inside that, loudness in the speech band (300–3400 Hz) above the
// music level just before the line = the voice. Settings: voice only (trimmed) / whole stretch / off.
const Rec = {
  ctx: null, sr: 24000, ring: null, size: 0, end: 0,
  frame() { return this.ctx ? Math.round(this.ctx.currentTime * this.sr) : null; },
  clip(f0, f1) {
    if (!this.ring) return null;
    f0 = Math.max(f0, this.end - this.size + 1, 0); f1 = Math.min(f1, this.end);
    if (f1 - f0 < this.sr * 0.1) return null;
    const out = new Float32Array(f1 - f0);
    for (let i = 0; i < out.length; i++) out[i] = this.ring[(f0 + i) % this.size];
    return out;
  },
};
async function startAudio(stream) {
  stopAudio();
  const tr = stream.getAudioTracks()[0]; if (!tr) return false;
  let ctx; try { ctx = new AudioContext({ sampleRate: 24000 }); } catch { ctx = new AudioContext(); }
  await ctx.audioWorklet.addModule('recorder-worklet.js');
  const src = ctx.createMediaStreamSource(new MediaStream([tr]));
  const node = new AudioWorkletNode(ctx, 'km-rec');
  const mute = ctx.createGain(); mute.gain.value = 0; // keeps the recorder running; the tab still plays on its own
  src.connect(node); node.connect(mute); mute.connect(ctx.destination);
  Object.assign(Rec, { ctx, sr: ctx.sampleRate, size: ctx.sampleRate * 90, end: 0 });
  Rec.ring = new Float32Array(Rec.size);
  node.port.onmessage = e => { const { frame, data } = e.data; for (let i = 0; i < data.length; i++) Rec.ring[(frame + i) % Rec.size] = data[i]; Rec.end = Math.max(Rec.end, frame + data.length); };
  if (ctx.state !== 'running') await ctx.resume().catch(() => {});
  return true;
}
function stopAudio() { if (W.rec) { W.rec = null; clearInterval(recTimer); } if (Rec.ctx) Rec.ctx.close().catch(() => {}); Rec.ctx = null; Rec.ring = null; renderRecBtn(); }
const PRE = 1.0, LEAD = 0.35, PAD = 0.25, MAXLEN = 15, MAXRAW = 20;
// raw sound of a line (with 1 s before it, for the music level), kept as 16-bit so 50 lines stay small
function rawAudio(L) {
  if (L.raw) return L.raw;
  if (L.f0 == null || !Rec.ring) return null;
  const sr = Rec.sr, f1 = Math.min(L.f1 != null ? L.f1 : Rec.frame(), L.f0 + MAXRAW * sr);
  const f = Rec.clip(L.f0 - PRE * sr, f1); if (!f) return null;
  const pre = Math.min(PRE * sr, Math.max(0, f.length - (f1 - L.f0)));
  const i16 = new Int16Array(f.length); for (let i = 0; i < f.length; i++) i16[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
  return { pcm: i16, sr, pre };
}
function keepAudio(L) { const r = rawAudio(L); if (r) L.raw = r; }
function voice(raw) {
  const { pcm, sr, pre } = raw, FR = Math.round(sr * 0.02), n = Math.floor(pcm.length / FR);
  if (n < 5) return null;
  const dt = 1 / sr, hpA = (1 / (2 * Math.PI * 300)) / ((1 / (2 * Math.PI * 300)) + dt), lpB = dt / ((1 / (2 * Math.PI * 3400)) + dt);
  let px = 0, hp = 0, lp = 0; const db = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let e = 0;
    for (let i = k * FR; i < (k + 1) * FR; i++) { const x = pcm[i] / 32768; hp = hpA * (hp + x - px); px = x; lp += lpB * (hp - lp); e += lp * lp; }
    db[k] = 10 * Math.log10(e / FR + 1e-10);
  }
  const preF = Math.floor(pre / FR), from = Math.max(0, preF - Math.round(LEAD / 0.02));
  const base = preF > 3 ? Array.from(db.subarray(0, preF)).sort((a, b) => a - b)[preF >> 1] : -70;
  const thr = Math.max(base + 8, -50);
  let first = -1, last = -1, count = 0;
  for (let k = from; k < n; k++) if (db[k] > thr) { count++; if (first < 0) first = k; last = k; }
  const padF = Math.round(PAD / 0.02);
  // whole stretch: from just before the line to the last sound that isn't near-silence (video paused etc.)
  let end = n - 1; while (end > from && db[end] < -55) end--;
  const whole = [from * FR, Math.min((end + padF + 1) * FR, from * FR + MAXLEN * sr)];
  if (count < 10) return { voiced: false, whole };
  const a = Math.max(0, first - padF) * FR, b = Math.min(n, last + padF + 1) * FR;
  return { voiced: true, cut: [a, Math.min(b, a + MAXLEN * sr)], whole };
}
// what goes on the card, as [Int16Array, sampleRate] or null
// Sound switch in the bar (vnRec): auto = cut every line as above; manual = only what you record with
// ● Rec / ■ Stop (M), kept untrimmed on the line shown when you started; off = no line audio.
const recMode = () => (S && S.vnRec) || 'auto';
function lineSound(L) {
  if (!L) return null;
  if (recMode() === 'off') return null;
  if (recMode() === 'manual') return L.manual ? [L.manual.pcm, L.manual.sr] : null;
  const mode = (S && S.vnAudio) || 'voice'; if (mode === 'off') return null;
  const raw = rawAudio(L); if (!raw) return null;
  const v = voice(raw); if (!v) return null;
  const r = mode === 'all' ? v.whole : v.voiced ? v.cut : null;
  return r && r[1] - r[0] > raw.sr * 0.2 ? [raw.pcm.subarray(r[0], r[1]), raw.sr] : null;
}
function wavBlob([pcm, sr]) {
  const b = new ArrayBuffer(44 + pcm.length * 2), d = new DataView(b);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); d.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE'); str(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); str(36, 'data'); d.setUint32(40, pcm.length * 2, true);
  new Int16Array(b, 44).set(pcm);
  return new Blob([b], { type: 'audio/wav' });
}
async function audioURL(L) {
  const snd = lineSound(L); if (!snd) return '';
  return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(wavBlob(snd)); });
}
let playing = null;
function playLine(L) {
  const snd = lineSound(L); if (!snd || !Rec.ctx) return;
  if (playing) { try { playing.stop(); } catch {} }
  const [pcm, sr] = snd, buf = Rec.ctx.createBuffer(1, pcm.length, sr), ch = buf.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
  const src = Rec.ctx.createBufferSource(); src.buffer = buf; src.connect(Rec.ctx.destination); src.start(); playing = src;
}
function renderAudioBtn() {
  const b = $('#btnAudio'), L = W.view;
  if (!b) return;
  const snd = L && Rec.ctx ? lineSound(L) : null;
  b.hidden = !L || !Rec.ctx || recMode() === 'off' || (recMode() === 'auto' && S && S.vnAudio === 'off');
  b.disabled = !snd;
  b.textContent = snd ? `▶ ${(snd[0].length / snd[1]).toFixed(1)} s` : recMode() === 'manual' ? 'not recorded' : 'no voice';
  b.title = snd ? 'Hear this line (' + KMKeys.short(S && S.keys, 'vnHear') + '). This audio goes on the card.' : recMode() === 'manual' ? 'Press ● Rec (' + KMKeys.short(S && S.keys, 'vnRec') + ') while the line plays, then ■ Stop' : 'No voice found in this line, so its card gets no audio';
}
const REC_MAX = 30; // s
function recToggle() {
  if (!Rec.ctx || recMode() !== 'manual') return;
  if (!W.rec) { W.rec = { f0: Rec.frame(), line: W.view || W.cur }; recTimer = setInterval(() => { renderRecBtn(); if (Rec.frame() - W.rec.f0 > REC_MAX * Rec.sr) recToggle(); }, 200); }
  else {
    const { f0, line } = W.rec; W.rec = null; clearInterval(recTimer);
    const f = Rec.clip(f0, Rec.frame());
    if (f && line) {
      const i16 = new Int16Array(f.length); for (let i = 0; i < f.length; i++) i16[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
      line.manual = { pcm: i16, sr: Rec.sr };
      status(`Recorded ${(f.length / Rec.sr).toFixed(1)} s for this line`);
    }
    renderAudioBtn();
  }
  renderRecBtn();
}
let recTimer = null;
function renderRecBtn() {
  const sel = $('#recMode'), b = $('#btnRec'); if (!sel || !b) return;
  sel.value = recMode(); sel.disabled = !Rec.ctx;
  sel.title = Rec.ctx ? 'Line audio: Auto (cut each line), Manual (● Rec / ■ Stop), Off' : 'No sound shared. Share a Chrome tab with "Also share tab audio" on.';
  b.hidden = recMode() !== 'manual' || !Rec.ctx;
  b.classList.toggle('rec', !!W.rec);
  b.textContent = W.rec ? `■ Stop ${((Rec.frame() - W.rec.f0) / Rec.sr).toFixed(1)} s` : '● Rec';
}
async function setRecMode(v) {
  if (W.rec) recToggle();
  S.vnRec = v; renderRecBtn(); renderAudioBtn();
  const { settings = {} } = await chrome.storage.sync.get('settings');
  await chrome.storage.sync.set({ settings: { ...settings, vnRec: v } });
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

// ---------------- buttons + keys ----------------
$('#btnPick').onclick = pick;
$('#btnBox').onclick = () => drawMode(!$('#btnBox').dataset.on);
$('#btnRead').onclick = () => { W.seen = []; if (W.cur) { W.cur.text = ''; showLine(W.cur); } readNow(); };
$('#btnBd').onclick = () => renderBreakdown();
$('#btnPrev').onclick = () => step(1);
$('#btnAudio').onclick = () => playLine(W.view);
$('#btnPic').onclick = togglePic;
$('#btnTab').onclick = e => { e.stopPropagation(); openTabMenu(); };
$('#btnRec').onclick = recToggle;
$('#recMode').onchange = e => setRecMode(e.target.value);
$('#btnLineCard').onclick = async () => { const b = $('#btnLineCard'); b.disabled = true; await addCard({ kind: 'line' }); b.disabled = false; };
// 🃏 Cards: which card types / decks you get (saved in Kotoba Mine)
$('#btnCards').onclick = e => { e.stopPropagation(); const m = $('#cardsMenu'); m.hidden = !m.hidden; if (!m.hidden) { m.style.top = Math.round($('#bar').getBoundingClientRect().bottom + 6) + 'px'; KMCardTypes.render($('#cardsList'), send); } };
document.addEventListener('mousedown', e => { for (const [m, b] of [[$('#cardsMenu'), $('#btnCards')], [$('#tabMenu'), $('#btnTab')]]) if (!m.hidden && !m.contains(e.target) && e.target !== b) m.hidden = true; });
$('#btnNext').onclick = () => step(-1);
$('#btnPause').onclick = () => { W.paused = !W.paused; status(W.paused ? 'Paused: not reading new text' : `Watching ${boxKey()}`); buttons(); };
$('#btnSet').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?full=1#game') });
function onKey(e) {
  if (e.key === 'Shift') { if (!e.repeat && S && S.vnHover === 'shift') shiftOpen(); return; }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase(), is = id => !!S && KMKeys.match(e, S.keys, id); let fn = null;
  if (is('vnRead') && W.box) fn = () => $('#btnRead').click();
  else if (is('vnQuick') && W.view) fn = quickView;
  else if (is('vnBd') && W.view) fn = () => renderBreakdown();
  else if (is('vnOlder') && W.cur) fn = () => step(1);
  else if (is('vnNewer') && W.cur) fn = () => step(-1);
  else if (is('vnRec') && Rec.ctx) fn = recToggle;
  else if (is('vnPause') && W.box) fn = () => $('#btnPause').click();
  else if (is('vnHear') && W.view) fn = () => playLine(W.view);
  else if (is('vnPic')) fn = togglePic;
  else if (k === 'escape' && $('#btnBox').dataset.on && W.box) fn = () => drawMode(false);
  else if (k === 'escape' && !$('#cardsMenu').hidden) fn = () => { $('#cardsMenu').hidden = true; };
  else if (k === 'escape' && !$('#tabMenu').hidden) fn = () => { $('#tabMenu').hidden = true; };
  else if (k === 'escape' && pinned) fn = unpin;
  if (fn) { e.preventDefault(); fn(); }
}
document.addEventListener('keydown', onKey, true);
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && /^vnl-/.test(msg.type)) {
    if (!sender.tab || sender.tab.id !== OV.tab) return false;
    if (msg.type === 'vnl-geom') tabGeom(msg.box);
    else if (msg.type === 'vnl-anki') { if (!W.cur) { reply({ error: 'No line.' }); return false; } if (msg.wi != null) W.focus = { L: W.cur, wi: msg.wi }; addCard({ kind: 'word', w: msg.w, cur: msg.cur, wi: msg.wi }, W.cur).then(reply); return true; }
    else if (msg.type === 'vnl-quick') {
      const L = W.cur; if (!L || !L.text) { reply({ error: 'No line.' }); return false; }
      askQuick(L, msg.wi != null ? sentAt(L, msg.wi) : sentences(L).length - 1).then(reply); return true;
    }
    else if (msg.type === 'vnl-bd') {
      const L = W.cur; if (!L || !L.text) { reply({ error: 'No line.' }); return false; }
      if (msg.wi != null) W.focus = { L, wi: msg.wi };
      const si = msg.wi != null ? sentAt(L, msg.wi) : sentences(L).length - 1, text = sentences(L)[si].text;
      fetchBd(L, si).then(r => {
        if (!r.error && L.text) { autoFix(L); if (W.view === L) { L.bdSi = si; L.bd = r; renderHits(); renderPanel(); } else pushLine(); }
        reply(r.error ? { error: r.error } : { bd: r, sentence: sentences(L).length > 1 ? text : '' });
      });
      return true;
    }
    else if (msg.type === 'vnl-refresh' && W.cur && W.cur.words) { const L = W.cur; statusesFor(L.words).then(st => { L.statuses = st; renderHits(); if (W.view === L) renderPanel(); }); }
    return false;
  }
  if (msg && msg.type === 'mm-progress') {
    if (msg.stage === 'download') status(`Downloading manga-ocr (once): ${Math.round(msg.got / 1e6)} / ${Math.round((msg.total || 0) / 1e6)} MB`);
    else if (msg.stage === 'init') status('Starting manga-ocr…');
  } else if (msg && msg.type === 'mm-known-changed' && W.view && W.view.words) { const L = W.view; statusesFor(L.words).then(st => { L.statuses = st; renderHits(); renderPanel(); }); }
});
window.addEventListener('resize', () => { if ($('#screenWrap').classList.contains('drawing')) showSel(); });

loadSettings().then(buttons); loadFixes();
