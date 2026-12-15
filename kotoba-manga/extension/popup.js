'use strict';
const $ = id => document.getElementById(id);
const send = msg => new Promise(res => chrome.runtime.sendMessage(msg, r => res(chrome.runtime.lastError ? { error: chrome.runtime.lastError.message } : (r || {}))));
if (new URLSearchParams(location.search).get('full')) document.body.classList.add('full');
$('ver').textContent = 'v' + chrome.runtime.getManifest().version;

const KEY_NAMES = { draw: 'Start / stop drawing', run: 'Read & translate all', rect: 'Rectangle', circle: 'Circle', free: 'Freehand', undo: 'Undo last shape', view: 'Japanese ↔ English', hide: 'Hide / show overlays', jpOnly: 'Japanese only (for Migaku etc.)' };
const label = k => !k ? '' : (k.ctrl ? 'Ctrl+' : '') + (k.alt ? 'Alt+' : '') + (k.meta ? '⌘' : '') + (k.shift ? 'Shift+' : '') + (k.key.length === 1 ? k.key.toUpperCase() : k.key);
let S = null;

async function save(patch) {
  const { settings = {} } = await chrome.storage.sync.get('settings');
  await chrome.storage.sync.set({ settings: { ...settings, ...patch } });
  S = await send({ type: 'mm-settings' });
}

async function init() {
  S = await send({ type: 'mm-settings' });
  for (const id of ['mode', 'translator', 'modal', 'modalFuri', 'bdBy', 'bdFallback', 'show', 'theme', 'furigana', 'order', 'quality', 'vnLines', 'vnPic', 'vnAudio', 'vnHover', 'vnStrip', 'vnRec', 'vnOutline', 'ytFuri', 'ytPitch', 'ytAudio', 'ytPic', 'ytJa', 'ytEn', 'ytEnPos', 'ytListen', 'ytTxClick']) { $(id).value = S[id]; $(id).onchange = () => save({ [id]: $(id).value }).then(status); }
  for (const id of ['deeplKey', 'kmId', 'bdAnthropicKey', 'bdAnthropicModel', 'bdOpenaiBase', 'bdOpenaiKey', 'bdOpenaiModel']) { $(id).value = S[id] || ''; $(id).onchange = () => save({ [id]: $(id).value.trim() }).then(status); }
  for (const id of ['vnCtxBefore', 'vnCtxAfter']) { $(id).value = S[id]; $(id).onchange = () => save({ [id]: Math.max(0, Math.min(3, +$(id).value || 0)) }); }
  // a look number here = your own look (like changing it in the 字 menu on the video)
  for (const [id, lo, hi, def] of [['ytSize', 50, 250, 100], ['ytBottom', 0, 85, 7], ['ytShadow', 0, 10, 4], ['ytBox', 0, 90, 0], ['ytEnSize', 40, 150, 70]]) { $(id).value = S[id] != null ? S[id] : def; $(id).onchange = () => { const v = Math.max(lo, Math.min(hi, +$(id).value || 0)); $('ytMatchKM').checked = false; save({ [id]: v, ytMatchKM: false }); }; }
  // playback numbers (not part of the look)
  for (const [id, lo, hi, def] of [['ytPrimeSec', 0, 5, 1], ['ytRunGap', 0, 10, 1], ['ytRunRepeat', 1, 5, 1], ['ytStartPad', -1, 2, 0], ['ytStopPad', -1, 2, 0]]) { $(id).value = S[id] != null ? S[id] : def; $(id).onchange = () => { const v = Math.max(lo, Math.min(hi, +$(id).value || 0)); $(id).value = v; save({ [id]: v }); }; }
  for (const id of ['fontMax', 'maxPages', 'vnSeg', 'vnHistory']) { $(id).value = S[id]; $(id).onchange = () => save({ [id]: Math.max(1, +$(id).value || 1) }); }
  $('jpOnly').checked = !!S.jpOnly; $('jpOnly').onchange = () => save({ jpOnly: $('jpOnly').checked });
  for (const id of ['underline', 'vnMarkNew', 'vnAutoBd', 'vnShowPic', 'vnOverlay', 'ytOn', 'ytAuto', 'ytTranslate', 'ytUnderline', 'ytPause', 'ytMatchKM', 'ytTranscript', 'ytStats', 'ytNoiseAI', 'ytAutoPause', 'ytRunLoop']) { $(id).checked = !!S[id]; $(id).onchange = () => save({ [id]: $(id).checked }); }
  $('openWatch').onclick = async () => { const r = await send({ type: 'mm-open-watch' }); if (r.error) { $('cmdErr').textContent = r.error; $('cmdErr').hidden = false; } else if (!document.body.classList.contains('full')) window.close(); };
  if (location.hash) { const t = document.querySelector(location.hash); if (t) t.scrollIntoView(); }
  drawKeys();
  // hotkeys off on a site (they can clash with the site's own keys); the list below lets you turn them back on
  const setOff = async (host, on) => { const l = (S.offSites || []).filter(x => x !== host); if (!on) l.push(host); S.offSites = l; await save({ offSites: l }); offList(); if (host === $('siteHost').textContent) $('siteKeys').checked = on; };
  const offList = () => { const box = $('offList'); box.textContent = ''; const l = S.offSites || [];
    if (l.length) { const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'Hotkeys off on:'; box.appendChild(h); }
    for (const host of l) { const r = document.createElement('div'); r.className = 'offsite'; const s = document.createElement('span'); s.textContent = host; const b = document.createElement('button'); b.textContent = 'Turn on'; b.onclick = () => setOff(host, true); r.append(s, b); box.appendChild(r); } };
  offList();
  chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => {
    let host = ''; try { const u = new URL(t && t.url || ''); if (/^https?:$/.test(u.protocol)) host = u.hostname; } catch {}
    if (!host || document.body.classList.contains('full')) return;
    $('siteHost').textContent = host; $('siteKeys').checked = !(S.offSites || []).includes(host); $('siteRow').hidden = false;
    $('siteKeys').onchange = () => setOff(host, $('siteKeys').checked);
  }).catch(() => {});
  const bdShow = () => document.querySelectorAll('[data-bd]').forEach(d => { d.hidden = ![$('bdBy').value, $('bdFallback').value].includes(d.dataset.bd); });
  $('bdBy').addEventListener('change', bdShow); $('bdFallback').addEventListener('change', bdShow); bdShow();
  // AI speed = Kotoba Mine's Settings › AI › Speed (one setting for both): read it, change it there
  const spShow = ok => { $('aiSpeedRow').hidden = !ok || ![$('bdBy').value, $('bdFallback').value, $('translator').value].includes('kmai'); };
  let spOk = false; spShow(false);
  send({ type: 'mm-ai-speed' }).then(r => { if (r && r.speed) { $('aiSpeed').value = r.speed; spOk = true; } spShow(spOk); }).catch(() => {});
  for (const id of ['bdBy', 'bdFallback', 'translator']) $(id).addEventListener('change', () => spShow(spOk));
  $('aiSpeed').onchange = () => send({ type: 'mm-ai-speed', set: $('aiSpeed').value }).then(r => { if (r && r.error) { $('cmdErr').textContent = r.error; $('cmdErr').hidden = false; } });
  document.querySelectorAll('[data-cmd]').forEach(b => b.onclick = async () => {
    const r = await send({ type: 'mm-popup-cmd', cmd: b.dataset.cmd });
    if (r.error) { $('cmdErr').textContent = r.error; $('cmdErr').hidden = false; return; }
    if (!document.body.classList.contains('full')) window.close();
  });
  $('preload').onclick = async () => { $('preload').textContent = 'Downloading…'; $('preload').disabled = true; const r = await send({ type: 'mm-preload' }); $('preload').disabled = false; $('preload').textContent = r.error ? 'Failed: ' + r.error : 'Model ready ✓'; status(); };
  $('forgetPages').onclick = async () => {
    const all = await chrome.storage.local.get(null);
    await chrome.storage.local.remove(Object.keys(all).filter(k => k.startsWith('p:')).concat('pageIndex'));
    $('forgetPages').textContent = 'Forgotten ✓';
  };
  status();
  KMCardTypes.render($('cardTypes'), send);
}

function drawKeys() {
  const box = $('keys'); box.textContent = '';
  $('kDraw').textContent = label(S.keys.draw); $('kRun').textContent = label(S.keys.run); $('kHide').textContent = label(S.keys.hide); $('kRect').textContent = label(S.keys.rect); $('kCircle').textContent = label(S.keys.circle); $('kFree').textContent = label(S.keys.free);
  for (const [k, name] of Object.entries(KEY_NAMES)) {
    const l = document.createElement('span'); l.textContent = name;
    const b = document.createElement('button'); b.textContent = label(S.keys[k]);
    b.onclick = () => {
      b.classList.add('rec'); b.textContent = 'press a key…';
      const on = async e => {
        e.preventDefault(); e.stopPropagation();
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
        window.removeEventListener('keydown', on, true);
        if (e.key === 'Escape') { drawKeys(); return; }
        const key = { key: e.key.length === 1 ? e.key.toLowerCase() : e.key };
        if (e.shiftKey) key.shift = true; if (e.altKey) key.alt = true; if (e.ctrlKey) key.ctrl = true; if (e.metaKey) key.meta = true;
        await save({ keys: { ...S.keys, [k]: key } }); drawKeys();
      };
      window.addEventListener('keydown', on, true);
    };
    box.append(l, b);
  }
}

async function status() {
  const box = $('status'); box.textContent = '';
  const line = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; box.appendChild(d); };
  const [km, model] = await Promise.all([send({ type: 'mm-km-status' }), send({ type: 'mm-model-state' })]);
  if (model.error) line('bad', 'OCR: ' + model.error);
  else line(model.cached && model.cached[S.quality] ? 'ok' : 'warn', model.cached && model.cached[S.quality] ? 'manga-ocr: downloaded, runs on this computer' : 'manga-ocr: downloads once on first use (' + (S.quality === 'best' ? '460' : '117') + ' MB)');
  if (km.version) line('ok', 'Kotoba Mine ' + km.version + ': dictionary, audio, known words' + (S.mode === 'breakdown' ? ', breakdown' : ''));
  else line('bad', 'Kotoba Mine: ' + (km.error || 'not found') + ' (hover dictionary and breakdown need it)');
  let t = S.translator;
  if (t === 'auto' || t === 'builtin') {
    let av = 'unavailable';
    try { if ('Translator' in self) av = await Translator.availability({ sourceLanguage: 'ja', targetLanguage: 'en' }); } catch {}
    if (av === 'available') line('ok', 'Translation: browser built-in (on-device)');
    else if (av === 'downloadable' || av === 'downloading') line('warn', 'Translation: browser built-in, downloads its model on your first run');
    else if (t === 'auto' && S.deeplKey) line('ok', 'Translation: DeepL (this browser has no built-in translation)');
    else if (t === 'auto') line('ok', 'Translation: Google Translate (no built-in translation here; sends the text to Google)');
    else line('bad', 'Translation: this browser has no built-in Japanese→English. Pick another translator.');
  } else if (t === 'deepl') line(S.deeplKey ? 'ok' : 'bad', S.deeplKey ? 'Translation: DeepL' : 'Translation: DeepL needs your key');
  else if (t === 'google') line('ok', 'Translation: Google Translate (sends the text to Google)');
  else if (t === 'kmai') line(km.version ? 'ok' : 'bad', 'Translation: Kotoba Mine AI');
}
init();
