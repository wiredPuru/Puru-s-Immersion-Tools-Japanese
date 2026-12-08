// Kotoba Manga background:
//  - takes the screenshot the shapes are cut from (works on any image, canvas or site)
//  - runs the offscreen page (manga-ocr + kuromoji + audio)
//  - translates (built-in Chrome translation runs in the page; DeepL, Google and Kotoba Mine AI here)
//  - talks to Kotoba Mine for the dictionary, pitch, audio, known words and breakdowns
'use strict';

const DEFAULTS = {
  translator: 'auto', deeplKey: '', quality: 'fast', mode: 'plain', show: 'en', modal: 'both', modalFuri: 'on', theme: 'light',
  order: 'rtl', maxPages: 50, hub: 'https://huggingface.co', fontMax: 26, furigana: 'new', underline: true, kmId: '',
  keys: {
    draw: { key: 's' }, run: { key: 's', shift: true }, rect: { key: 'r' }, circle: { key: 'c' }, free: { key: 'f' },
    undo: { key: 'z' }, view: { key: 'j' }, hide: { key: 'h' },
  },
};
async function getSettings() {
  const { settings = {} } = await chrome.storage.sync.get('settings');
  return { ...DEFAULTS, ...settings, keys: { ...DEFAULTS.keys, ...(settings.keys || {}) } };
}

// ---------------- offscreen ----------------
let offP = null;
async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  if (!offP) offP = chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['WORKERS', 'AUDIO_PLAYBACK'], justification: 'Run manga-ocr on this computer and play word audio' }).finally(() => { offP = null; });
  await offP;
}
async function off(msg) {
  await ensureOffscreen();
  const r = await chrome.runtime.sendMessage({ ...msg, target: 'offscreen' });
  if (r && r.error) throw new Error(r.error);
  return r;
}

// ---------------- Kotoba Mine link ----------------
let kmIdCache = null;
async function findKM() {
  const s = await getSettings();
  if (s.kmId) return s.kmId;
  if (kmIdCache) return kmIdCache;
  try {
    const all = await chrome.management.getAll();
    const km = all.find(e => e.enabled && e.type === 'extension' && /^Kotoba Mine$/i.test(e.name));
    kmIdCache = km ? km.id : null;
  } catch { kmIdCache = null; }
  return kmIdCache;
}
async function km(msg, timeout = 20000) {
  const id = await findKM();
  if (!id) throw new Error('Kotoba Mine is not installed (or is turned off) in this browser.');
  const res = await Promise.race([
    chrome.runtime.sendMessage(id, msg),
    new Promise((_, rej) => setTimeout(() => rej(new Error('Kotoba Mine did not answer.')), timeout)),
  ]).catch(e => { throw new Error(/Receiving end|Could not establish/.test(e.message) ? 'Kotoba Mine is installed but too old: update it to 0.19 or newer.' : e.message); });
  if (!res) throw new Error('Kotoba Mine is installed but too old: update it to 0.19 or newer.');
  if (res.error) throw new Error(res.error);
  return res;
}
let knownP = null, knownAt = 0;
async function knownMap() {
  if (knownP && Date.now() - knownAt < 5 * 60e3) return knownP;
  knownAt = Date.now();
  knownP = km({ type: 'km-known' }, 30000).then(r => {
    const m = new Map();
    for (const [form, status, reading] of r.words || []) { m.set(form, status); if (reading && !m.has(reading)) m.set('r:' + reading, status); }
    return m;
  }).catch(e => { knownP = null; throw e; });
  return knownP;
}
chrome.runtime.onMessageExternal.addListener((msg, sender) => {
  if (msg && msg.type === 'km-changed' && sender.id === kmIdCache) { knownP = null; broadcast({ type: 'mm-known-changed' }); }
});
async function broadcast(msg) {
  for (const t of await chrome.tabs.query({})) chrome.tabs.sendMessage(t.id, msg).catch(() => {});
}

// ---------------- screenshot ----------------
let lastCap = 0;
async function capture(windowId) {
  const wait = 600 - (Date.now() - lastCap); // Chrome allows ~2 captures a second
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastCap = Date.now();
  return chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
}

// ---------------- translation ----------------
async function deepl(lines, key, context) {
  const host = /:fx$/.test(key.trim()) ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
  const res = await fetch(host + '/v2/translate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'DeepL-Auth-Key ' + key.trim() },
    body: JSON.stringify({ text: lines, source_lang: 'JA', target_lang: 'EN-US', context: context || undefined, preserve_formatting: true }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('DeepL: ' + (j.message || res.status));
  return j.translations.map(t => t.text);
}
async function google(lines) {
  const out = [];
  for (const q of lines) {
    const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=ja&tl=en&dt=t&q=' + encodeURIComponent(q);
    const res = await fetch(u);
    if (!res.ok) throw new Error('Google Translate: ' + res.status);
    const j = await res.json();
    out.push((j[0] || []).map(x => x[0]).join(''));
  }
  return out;
}
function aiPrompt(lines) {
  return `These are speech bubbles and captions from one manga page, in reading order. Translate each into natural, casual English that fits manga dialogue. Use the other bubbles as context. Keep names as they are. Reply with exactly one line per bubble, formatted "N: English", and nothing else.\n\n${lines.map((l, i) => `${i + 1}: ${l}`).join('\n')}`;
}
async function kmAi(lines) {
  const r = await km({ type: 'km-ai', prompt: aiPrompt(lines) }, 200000);
  const out = lines.map(() => '');
  for (const ln of String(r.text || '').split(/\n/)) { const m = ln.match(/^\s*(\d+)\s*[:.)：]\s*(.*)$/); if (m && +m[1] >= 1 && +m[1] <= lines.length) out[+m[1] - 1] = m[2].trim(); }
  return out;
}
async function translate(lines, provider, s) {
  if (provider === 'deepl') { if (!s.deeplKey) throw new Error('Add your DeepL key in Kotoba Manga settings.'); return deepl(lines, s.deeplKey, lines.join('\n')); }
  if (provider === 'google') return google(lines);
  if (provider === 'kmai') return kmAi(lines);
  throw new Error('Unknown translator ' + provider);
}

// ---------------- messages ----------------
let ocrTab = null;
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.target === 'offscreen') return false;
  if (msg.type === 'mo-progress') { if (ocrTab != null) chrome.tabs.sendMessage(ocrTab, { type: 'mm-progress', ...msg }).catch(() => {}); return false; }
  const go = p => { p.then(reply, e => reply({ error: String(e && e.message || e) })); return true; };
  const tab = sender.tab;
  switch (msg.type) {
    case 'mm-settings': return go(getSettings());
    case 'mm-capture': return go(capture(tab.windowId).then(url => ({ url })));
    case 'mm-ocr': ocrTab = tab ? tab.id : null; return go(getSettings().then(s => off({ type: 'mo-ocr', images: msg.images, quality: msg.quality || s.quality, hub: s.hub })));
    case 'mm-preload': return go(getSettings().then(s => off({ type: 'mo-preload', quality: msg.quality || s.quality, hub: s.hub })));
    case 'mm-model-state': return go(getSettings().then(s => off({ type: 'mo-model-state', hub: s.hub })));
    case 'mm-clear-models': return go(off({ type: 'mo-clear-models' }));
    case 'mm-words': return go(off({ type: 'mo-words', texts: msg.texts }));
    case 'mm-translate': return go(getSettings().then(s => translate(msg.lines, msg.provider, s)).then(lines => ({ lines })));
    case 'mm-breakdown': return go(km({ type: 'km-breakdown', sentence: msg.sentence, before: msg.before || [], after: msg.after || [] }, 200000));
    case 'mm-status': return go(knownMap().then(m => ({ statuses: msg.words.map(([b, r]) => m.get(b) || (r && m.get('r:' + r)) || null) })).catch(e => ({ statuses: null, error: e.message })));
    case 'mm-lookup': return go(km({ type: 'km-lookup', word: msg.word, reading: msg.reading, verbOrAdj: msg.verbOrAdj }));
    case 'mm-audio': return go(km({ type: 'km-audio', word: msg.word, reading: msg.reading, accent: msg.accent }).then(async r => { if (r.url) await off({ type: 'mo-play', url: r.url }); return r.url ? { ok: true, source: r.source } : { none: true }; }));
    case 'mm-mark': return go(km({ type: 'km-mark', word: msg.word, status: msg.status }).then(r => { knownP = null; return r; }));
    case 'mm-km-status': return go((async () => {
      const id = await findKM(); let hello = null, err = null;
      if (id) { try { hello = await km({ type: 'km-hello' }, 4000); } catch (e) { err = e.message; } } else err = 'Kotoba Mine is not installed (or is turned off) in this browser.';
      return { id, version: hello && hello.version, error: err };
    })());
    case 'mm-open-km': return go(km({ type: 'km-open' }));
    case 'mm-popup-cmd': return go(chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => t && chrome.tabs.sendMessage(t.id, { type: 'mm-cmd', cmd: msg.cmd })));
    default: return false;
  }
});
