// Kotoba Web background (was Kotoba Manga):
//  - takes the screenshot the shapes are cut from (works on any image, canvas or site)
//  - runs the offscreen page (manga-ocr + kuromoji + audio)
//  - translates (built-in Chrome translation runs in the page; DeepL, Google and Kotoba Mine AI here)
//  - talks to Kotoba Mine for the dictionary, pitch, audio, known words and breakdowns
'use strict';
importScripts('lib/curedolly.js', 'lib/breakdown.js', 'lib/hotkeys.js', 'lib/noise.js');

const DEFAULTS = {
  translator: 'auto', deeplKey: '', quality: 'fast', modalFuri: 'on',
  bdBy: 'kmai', bdFallback: 'google', bdAnthropicKey: '', bdAnthropicModel: 'claude-haiku-5-5',
  bdOpenaiKey: '', bdOpenaiBase: 'https://api.openai.com/v1', bdOpenaiModel: '', hub: 'https://huggingface.co', underline: true, kmId: '',
  vnSeg: 10, vnHistory: 50, vnLines: 'auto', vnAudio: 'voice', vnCtxBefore: 1, vnCtxAfter: 0, vnMarkNew: false, vnShowPic: true, vnHover: 'hover', vnRec: 'auto', vnOverlay: true, vnStrip: 'off', vnOutline: 'on', vnPic: 'window', vnAutoBd: true,
  ytOn: true, ytNoNames: true, ytX: 50, ytAuto: true, ytJimakuAuto: true, ytTranslate: false, ytFuri: 'new', ytUnderline: true, ytPitch: 'all', ytTranscript: false, ytStats: true, ytNoiseSkip: true, ytNoiseAI: false, ytMatchKM: true, ytBottom: 7, ytShadow: 4, ytBox: 0,
  ytJa: 'show', ytEn: 'show', ytEnPos: 'below', ytEnSize: 70, ytListen: 'normal', ytPrimeSec: 1, ytAutoPause: false, ytSkip: false, ytSkipSec: 3, ytTxClick: 'once', ytLineFilter: 'all', ytTxTab: 'transcript', ytMineF: null, ytMineView: 'words', ytGramF: null, ytStartPad: 0, ytStopPad: 0, offSites: [], siteOff: [], popDelay: 0, popDelayTx: 0.6, ytLineTest: false, ytRunGap: 1, ytRunRepeat: 1, ytRunLoop: false, ytPause: true, ytSize: 100, ytAudio: 'line', ytPic: 'frame',
  // Kotoba Web pages (1.20.0): Translate the page / Read the page
  webShow: 'en', webHover: 'hover', webFuri: 'new', webPitch: 'all', webUnderline: true, webAutoSites: [],
  keys: KMKeys.defaults(),
};
async function getSettings() {
  const { settings = {} } = await chrome.storage.sync.get('settings');
  return { ...DEFAULTS, ...settings, keys: KMKeys.merge(settings.keys) };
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
  let r;
  // a page made a moment ago may not be listening yet: try again for a little while
  for (let i = 0; ; i++) {
    try { r = await chrome.runtime.sendMessage({ ...msg, target: 'offscreen' }); break; }
    catch (e) { if (i >= 20 || !/Receiving end does not exist/.test(e.message)) throw e; await new Promise(res => setTimeout(res, 150)); }
  }
  if (r && r.error) throw new Error(r.error);
  return r;
}

// ---------------- reading fixes (1.20.6, his ask) ----------------
// When the AI breakdown reads a word differently from the parser (names, 一昨日 おととい…), the fix is saved per line
// (storage.local readFix {line text: {surface: {reading, baseReading}}}) and every later mm-words answer for that
// line carries it: subtitles, transcript and cards all show the breakdown's reading.
let readFixC = null;
async function readFixAll() { return readFixC || (readFixC = (await chrome.storage.local.get('readFix')).readFix || {}); }
function patchWords(ws, fx) {
  if (!ws || !fx) return ws;
  return ws.map(w => {
    const f = fx[w.surface]; if (!f) return w;
    return { ...w, reading: f.reading, baseReading: f.baseReading || w.baseReading, furi: [[w.surface, f.reading]], fix: true };
  });
}
// 1.22.0: a line whose breakdown fixed the PARSING (readFix[text].__parse = { cuts, names }) is split the AI's way
async function wordsFixed(texts) {
  const all = await readFixAll(), items = texts.map(t => { const p = all[t] && all[t].__parse; return p ? { text: t, cuts: p.cuts, names: p.names } : { text: t }; });
  const r = items.some(x => x.cuts) ? await off({ type: 'mo-words-cut', items }) : await off({ type: 'mo-words', texts });
  return { words: r.words.map((ws, i) => patchWords(ws, all[texts[i]])) };
}
async function learnReadings(text, bd) {
  if (!text || !bd || bd.source === 'google' || !((bd.readings && bd.readings.length) || (bd.chunks && bd.chunks.length))) return {};
  const r = await off({ type: 'mo-readfix', text, bd }).catch(() => null);
  const fixes = { ...((r && r.fixes) || {}) };
  if (r && r.parse) fixes.__parse = r.parse;
  if (Object.keys(fixes).length) {
    const all = await readFixAll(), own = all[text] = { ...(all[text] || {}) };
    for (const [k, f] of Object.entries(fixes)) if (k === '__parse') own.__parse = f; else if (!own[k]) own[k] = { reading: f.reading, baseReading: f.baseReading, name: f.name };
    const ks = Object.keys(all); for (let i = 0; i < ks.length - 3000; i++) delete all[ks[i]];
    await chrome.storage.local.set({ readFix: all });
  }
  return fixes;
}
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.readFix) readFixC = null; });
// a card: fix the line's readings from its breakdown BEFORE it goes to Anki
async function cardFixed(card) {
  if (card && card.breakdown && card.plain && Array.isArray(card.words)) {
    await learnReadings(card.plain, card.breakdown);
    const fx = (await readFixAll())[card.plain];
    if (fx) card = { ...card, words: patchWords(card.words, fx) }; // (the split itself: yt.js fixReadings ran before the card, its words are split already)
    curCardFix = fx || null; // Kotoba Mine asks mm-furi for the breakdown's text while it builds this card: same readings there
  }
  return card;
}
let curCardFix = null;
// 1.25.2: Kotoba Mine read the card's line from the AI's kana (km-add-card answers kana {surface: {reading, baseReading}}):
// keep those readings for the line, so the subtitles and transcript show what the card shows
async function keepCardKana(card, res) {
  const fx = res && res.kana;
  if (card && card.plain && fx && Object.keys(fx).length) {
    const all = await readFixAll(), own = all[card.plain] = { ...(all[card.plain] || {}) };
    for (const [k, f] of Object.entries(fx)) {
      if (!f || !f.reading) continue;
      own[k] = { reading: f.reading, baseReading: f.baseReading || '' };
      // 1.25.3: a verb the parser had cut in two (生 + ん) is one word on the card: split the line there too
      if (f.base && f.at >= 0 && card.plain.substr(f.at, k.length) === k) {
        const p = own.__parse || { cuts: [], names: [] };
        own.__parse = { cuts: [...new Set([...(p.cuts || []), f.at, f.at + k.length])].filter(n => n > 0 && n < card.plain.length).sort((a, b) => a - b), names: p.names || [] };
      }
    }
    await chrome.storage.local.set({ readFix: all });
  }
  return res;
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
    for (const f of r.anki || []) m.set('a:' + f, true); // words with an Anki card (Kotoba Mine 0.40.2+)
    return m;
  }).catch(e => { knownP = null; throw e; });
  return knownP;
}
chrome.runtime.onMessageExternal.addListener((msg, sender) => {
  if (msg && msg.type === 'km-changed' && sender.id === kmIdCache) { knownP = null; broadcast({ type: 'mm-known-changed' }); }
});
// Kotoba Mine asks us to split Japanese for card furigana (its service worker has no tokenizer)
chrome.runtime.onMessageExternal.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== 'mm-furi') return false;
  findKM().then(id => {
    if (sender.id !== id) return reply({ error: 'not allowed' });
    const fx = curCardFix;
    return off({ type: 'mo-words', texts: (msg.texts || []).slice(0, 200).map(t => String(t).slice(0, 2000)) }).then(r => reply(fx && r && r.words ? { ...r, words: r.words.map(ws => patchWords(ws, fx)) } : r));
  }).catch(e => reply({ error: e.message }));
  return true;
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
async function google1(q) {
  const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=ja&tl=en&dt=t&q=' + encodeURIComponent(q);
  const res = await fetch(u);
  if (!res.ok) throw new Error('Google Translate: ' + res.status);
  const j = await res.json();
  return (j[0] || []).map(x => x[0]).join('');
}
// many short pieces (a whole web page): one POST per ~1500 characters, pieces joined by new lines
async function googleMany(lines) {
  const res = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=ja&tl=en&dt=t', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' }, body: 'q=' + encodeURIComponent(lines.join('\n')) });
  if (!res.ok) throw new Error('Google Translate: ' + res.status);
  const j = await res.json();
  const out = (j[0] || []).map(x => x[0] || '').join('').split('\n').map(x => x.trim());
  if (out.length !== lines.length) { const one = []; for (const q of lines) one.push(await google1(q)); return one; } // pieces didn't line up: one by one
  return out;
}
async function google(lines, many) {
  if (!many) { const out = []; for (const q of lines) out.push(await google1(q)); return out; }
  const out = [], groups = []; let g = [], n = 0;
  for (const q of lines) { const t = String(q).replace(/\n/g, ' '); if (g.length && n + t.length > 1500) { groups.push(g); g = []; n = 0; } g.push(t); n += t.length + 1; }
  if (g.length) groups.push(g);
  for (const gr of groups) out.push(...await googleMany(gr));
  return out;
}
function aiPrompt(lines) {
  return `These are pieces of Japanese text from one page, game or scene, in order. Translate each into natural English that fits its tone. Use the other pieces as context. Keep names as they are. Reply with exactly one line per piece, formatted "N: English", and nothing else.\n\n${lines.map((l, i) => `${i + 1}: ${l}`).join('\n')}`;
}
async function kmAi(lines) {
  const r = await km({ type: 'km-ai', prompt: aiPrompt(lines), step: 'translate' }, 200000); // Kotoba Mine 0.42: its Speed setting's quick model
  const out = lines.map(() => '');
  for (const ln of String(r.text || '').split(/\n/)) { const m = ln.match(/^\s*(\d+)\s*[:.)：]\s*(.*)$/); if (m && +m[1] >= 1 && +m[1] <= lines.length) out[+m[1] - 1] = m[2].trim(); }
  return out;
}
// answers kept while the browser runs (a page you translate twice, or the same menu text on every page)
const trCache = new Map();
async function translate(lines, provider, s, many) {
  if (many && provider !== 'kmai') {
    const key = q => provider + '|' + q, todo = [...new Set(lines.filter(q => !trCache.has(key(q))))];
    if (todo.length) {
      let got = [];
      if (provider === 'google') got = await google(todo, true);
      else if (provider === 'deepl') { if (!s.deeplKey) throw new Error('Add your DeepL key in Kotoba Web settings.'); for (let i = 0; i < todo.length; i += 50) got.push(...await deepl(todo.slice(i, i + 50), s.deeplKey, '')); }
      else got = await translate(todo, provider, s, false); todo.forEach((q, i) => { trCache.set(key(q), got[i] || ''); });
    }
    if (trCache.size > 20000) for (const k of [...trCache.keys()].slice(0, 5000)) trCache.delete(k);
    return lines.map(q => trCache.get(key(q)) || '');
  }
  if (provider === 'deepl') { if (!s.deeplKey) throw new Error('Add your DeepL key in Kotoba Web settings.'); return deepl(lines, s.deeplKey, lines.join('\n')); }
  if (provider === 'google') return google(lines, lines.length > 3);
  if (provider === 'kmai') return kmAi(lines);
  throw new Error('Unknown translator ' + provider);
}

// ---------------- YouTube: which unknown words are names / sound effects / fillers (not vocabulary) ----------------
// same question Kotoba Mine asks for episodes (player.js noiseAuto); words [[word, a line it's in]]
async function noiseAI(msg) {
  const list = (msg.words || []).slice(0, 400);
  if (!list.length) return { skip: {} };
  const prompt = `Words from the Japanese subtitles of one YouTube video ("${String(msg.title || '').slice(0, 120)}"${msg.channel ? ', channel ' + String(msg.channel).slice(0, 60) : ''}), each with a line it appears in:\n` +
    list.map(([w, l]) => `${w} ← ${String(l).replace(/\n/g, ' ').slice(0, 120)}`).join('\n') +
    `\n\nWhich of these are NOT vocabulary a learner needs to count as unknown words? Pick only:\n- name: a person, character, pet, place, school, shop, channel or group name (also a nickname or a name split oddly by the parser)\n- sound: a sound effect or onomatopoeia used as a noise (ドン, ガタッ, ピンポーン), not mimetic words used as normal adverbs or verbs (ゆっくり, ドキドキする stay)\n- cry: an interjection, scream, laugh, filler or stretched cry (ええっ, うわあ, ふふ, あー, えーと, まあ used as a filler)\nReply one per line as: word | name|sound|cry. Copy the word exactly. Reply NONE if there are none.`;
  const r = await km({ type: 'km-ai', prompt }, 200000);
  if (r.error) throw new Error(r.error);
  const want = new Set(list.map(x => x[0])), skip = {};
  for (const line of String(r.text || '').split('\n')) {
    const m = line.replace(/^[\s\-*•\d.)]+/, '').split('|').map(x => x.trim());
    if (m.length >= 2 && want.has(m[0]) && /^(name|sound|cry)$/i.test(m[1])) skip[m[0]] = m[1].toLowerCase();
  }
  return { skip };
}

// ---------------- breakdown: Kotoba Mine AI, your own API key, or Google word by word ----------------
async function bdAnthropic(prompt, s, model) {
  if (!s.bdAnthropicKey) throw new Error('No Anthropic API key in Kotoba Web settings.');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': s.bdAnthropicKey.trim(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: model || s.bdAnthropicModel || 'claude-haiku-5-5', max_tokens: 4000, messages: [{ role: 'user', content: prompt }] }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Anthropic: ' + ((j.error && j.error.message) || res.status));
  return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
}
async function bdOpenai(prompt, s) {
  if (!s.bdOpenaiModel) throw new Error('Set the model name for your OpenAI-compatible API in Kotoba Web settings.');
  const base = (s.bdOpenaiBase || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const headers = { 'content-type': 'application/json' };
  if (s.bdOpenaiKey) headers.authorization = 'Bearer ' + s.bdOpenaiKey.trim();
  const res = await fetch(base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify({ model: s.bdOpenaiModel, messages: [{ role: 'user', content: prompt }] }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('API: ' + ((j.error && (j.error.message || j.error)) || res.status));
  return ((j.choices || [])[0] || {}).message?.content || '';
}
// No AI: split into words (content word + its particles), Google-translate the sentence and each chunk.
async function bdGoogle(sentence) {
  const { words: [ws] } = await off({ type: 'mo-words', texts: [sentence] });
  const chunks = [];
  for (const w of ws) {
    const last = chunks[chunks.length - 1];
    if (!last || (w.content && last.hasContent)) chunks.push({ text: w.surface, base: w.content ? w.base : '', surf: w.content ? w.surface : '', hasContent: w.content });
    else { last.text += w.surface; if (w.content && !last.hasContent) { last.hasContent = true; last.base = w.base; last.surf = w.surface; } }
  }
  const [t, ...mean] = await google([sentence, ...chunks.map(c => c.text)]);
  return {
    translation: t, literal: '', nuance: '', readings: [], source: 'google',
    chunks: chunks.map((c, i) => ({ chunk: c.text, meaning: mean[i] || '', explanation: c.base && c.base !== c.surf ? 'from ' + c.base : '' })),
  };
}
async function breakdown(msg) {
  const s = await getSettings();
  const order = [s.bdBy, s.bdFallback].filter((x, i, a) => x && x !== 'none' && a.indexOf(x) === i);
  const errors = [];
  for (const by of order) {
    try {
      if (by === 'kmai') return await km({ type: 'km-breakdown', sentence: msg.sentence, before: msg.before || [], after: msg.after || [] }, 200000);
      if (by === 'google') { const g = await bdGoogle(msg.sentence); return errors.length ? { ...g, aiError: errors.join(' · ') } : g; } // (aiError: why the AI breakdown failed)
      const prompt = Breakdown.breakdownPrompt(msg.sentence, (msg.before || []).slice(-3), (msg.after || []).slice(0, 3));
      const text = by === 'anthropic' ? await bdAnthropic(prompt, s) : await bdOpenai(prompt, s);
      const r = Breakdown.parseBreakdown(text);
      if (!r.translation && !r.chunks.length) throw new Error('The answer had no breakdown in it.');
      return { ...r, source: by };
    } catch (e) { errors.push(e.message); }
  }
  throw new Error(errors.join(' · ') || 'Breakdown is turned off.');
}

// 1.16 (his ask: breakdowns felt slow): the translation alone from a quick model, asked at the same time as the
// breakdown, so it shows in a second or two. Only for the AI routes (Google word by word is already quick and has it).
// Kotoba Mine's Settings › AI › Speed picks the models (shared with this popup through km-ai-speed).
async function quickTr(msg) {
  const s = await getSettings();
  const sentence = String(msg.sentence || ''), before = (msg.before || []).slice(-3), after = (msg.after || []).slice(0, 3);
  if (msg.solo) return soloTr(s, sentence, before, after);
  if (s.bdBy === 'kmai') { const r = await km({ type: 'km-quick', sentence, before, after }, 60000); if (r.error || !r.translation) throw new Error(r.error || 'No translation.'); return { translation: r.translation }; }
  if (s.bdBy === 'anthropic') { const t = Breakdown.parseQuick(await bdAnthropic(Breakdown.quickPrompt(sentence, before, after), s, 'claude-haiku-5-5')); if (!t) throw new Error('No translation.'); return { translation: t }; }
  return { none: true };
}

// 1.27.0 (his ask): the quick translation on its own (Shift+V), by whoever makes your breakdowns, then its fallback
async function soloTr(s, sentence, before, after) {
  const errors = [], prompt = () => Breakdown.quickPrompt(sentence, before, after);
  for (const by of [s.bdBy, s.bdFallback].filter((x, i, a) => x && x !== 'none' && a.indexOf(x) === i)) {
    try {
      if (by === 'google') return { translation: (await google([sentence]))[0], note: errors.length ? 'Google (AI failed: ' + errors.join(' · ') + ')' : '' };
      const t = by === 'kmai' ? (await km({ type: 'km-quick', sentence, before, after, solo: true }, 120000)).translation
        : Breakdown.parseQuick(by === 'anthropic' ? await bdAnthropic(prompt(), s, 'claude-haiku-5-5') : await bdOpenai(prompt(), s));
      if (t) return { translation: t };
      throw new Error('No translation.');
    } catch (e) { errors.push(e.message); }
  }
  throw new Error(errors.join(' · ') || 'Breakdown is turned off in Kotoba Web settings, so there is nothing to translate with.');
}

// 1.18 (his ask): Parts + Pattern of one grammar chunk, asked only when you open "Parts & pattern"
async function deepBd(msg) {
  const s = await getSettings();
  const chunk = String(msg.chunk || '').slice(0, 200), sentence = String(msg.sentence || '').slice(0, 500), name = String(msg.name || '').slice(0, 60);
  if (s.bdBy === 'kmai') return km({ type: 'km-deep', chunk, sentence, name }, 120000).catch(e => { throw new Error(/unknown request/.test(e.message) ? 'Update Kotoba Mine to 0.44 or newer.' : e.message); });
  if (s.bdBy === 'anthropic') { const d = Breakdown.parseDeep(chunk, await bdAnthropic(Breakdown.deepPrompt(chunk, sentence, name), s)); if (!d.parts.length && !d.pattern) throw new Error('No details in the answer.'); return d; }
  if (s.bdBy === 'openai') { const d = Breakdown.parseDeep(chunk, await bdOpenai(Breakdown.deepPrompt(chunk, sentence, name), s)); if (!d.parts.length && !d.pattern) throw new Error('No details in the answer.'); return d; }
  throw new Error('Parts & pattern need an AI breakdown (Kotoba Web settings).');
}

// ---------------- messages ----------------
let ocrTab = null;
// Toolbar buttons → the page. Tabs opened before the extension was installed or reloaded have no
// working page script (hotkeys may still seem to work in the old copy), so inject one and retry.
async function popupCmd(cmd, tab) {
  const [t] = tab ? [tab] : await chrome.tabs.query({ active: true, currentWindow: true });
  if (!t) throw new Error('No tab.');
  const msg = { type: 'mm-cmd', cmd };
  const ping = () => chrome.tabs.sendMessage(t.id, { type: 'mm-ping' }).then(r => !!(r && r.ok), () => false);
  if (!(await ping())) {
    try {
      const [{ result: has = [] } = {}] = await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => [typeof JA !== 'undefined', typeof KMCard !== 'undefined', typeof KMKeys !== 'undefined', typeof KMSiteKeys !== 'undefined'] });
      await chrome.scripting.executeScript({ target: { tabId: t.id }, files: [has[3] ? null : 'lib/sitekeys.js', has[2] ? null : 'lib/hotkeys.js', has[0] ? null : 'lib/japanese.js', has[1] ? null : 'lib/card.js', 'lib/quicktr.js', 'web.js'].filter(Boolean) });
    } catch (e) {
      throw new Error("Kotoba Web can't run on this page (browser pages, the extension store and some PDF viewers are off limits).");
    }
    let ok = false;
    for (let i = 0; i < 20 && !(ok = await ping()); i++) await new Promise(r => setTimeout(r, 100));
    if (!ok) throw new Error('The page did not answer. Refresh it and try again.');
  }
  await chrome.tabs.sendMessage(t.id, msg).catch(() => {});
  return { ok: true };
}

// Right-click menu (his ask: "like Google's right-click Translate"): the same two page commands as the popup and hotkeys
function menus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'kw-translate', title: 'Translate this page (Kotoba Web)', contexts: ['page', 'selection', 'link', 'image'] });
    chrome.contextMenus.create({ id: 'kw-parse', title: 'Read this page with Kotoba Web (parse words)', contexts: ['page', 'selection', 'link', 'image'] });
  });
}
chrome.runtime.onInstalled.addListener(() => {
  menus();
  // 1.20.0: the drawn shapes are gone (Kotoba Manga → Kotoba Web); drop their saved pages
  chrome.storage.local.get(null).then(all => { const old = Object.keys(all).filter(k => k.startsWith('p:')).concat('pageIndex'); if (old.length) chrome.storage.local.remove(old); }).catch(() => {});
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  const cmd = { 'kw-translate': 'translate', 'kw-parse': 'parse' }[info.menuItemId];
  if (cmd && tab) popupCmd(cmd, tab).catch(() => {});
});

// Game window page (visual novels): one tab, reused
async function openWatch() {
  const url = chrome.runtime.getURL('watch.html');
  const [t] = await chrome.tabs.query({ url });
  if (t) { await chrome.tabs.update(t.id, { active: true }); await chrome.windows.update(t.windowId, { focused: true }).catch(() => {}); }
  else await chrome.tabs.create({ url });
  return { ok: true };
}

// ---------- immersion tracker (1.10.0): lines read + words looked up go to Kotoba Mine 0.38+ in batches ----------
const tracked = {}, lookedUp = new Set(); let trackT = null, lookDay = '';
function track(k, n, word) {
  if (!['manga.lines', 'manga.lookups', 'yt.activeSec', 'yt.passiveSec', 'yt.words', 'yt.lookups'].includes(k) || !(+n > 0)) return;
  if (word) { const d = new Date(Date.now() - 4 * 3600e3).toDateString(); if (d !== lookDay) { lookDay = d; lookedUp.clear(); } if (lookedUp.has(word)) return; lookedUp.add(word); } // each word once a day
  tracked[k] = (tracked[k] || 0) + +n;
  if (!trackT) trackT = setTimeout(() => { trackT = null; const add = { ...tracked }; for (const x in tracked) delete tracked[x]; km({ type: 'km-track', add }, 5000).catch(() => {}); }, 10000);
}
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
    case 'mm-words': return go(wordsFixed(msg.texts));
    case 'mm-readfix': return go(learnReadings(msg.text, msg.bd).then(async fixes => ({ fixes, words: (await wordsFixed([msg.text])).words[0] })));
    case 'mm-translate': return go(getSettings().then(s => translate(msg.lines, msg.provider, s, !!msg.page)).then(lines => ({ lines })));
    case 'mm-breakdown': return go(breakdown(msg));
    case 'mm-quick': return go(quickTr(msg));
    case 'mm-deep': return go(deepBd(msg));
    case 'mm-ai-speed': return go(km({ type: 'km-ai-speed', set: msg.set }, 5000).then(r => { if (r.error) throw new Error(/unknown request/.test(r.error) ? 'Update Kotoba Mine to 0.42 or newer.' : r.error); return r; }));
    case 'mm-status': return go(knownMap().then(m => ({ statuses: msg.words.map(([b, r]) => m.get(b) || (r && m.get('r:' + r)) || null), anki: msg.words.map(([b]) => !!m.get('a:' + b)) })).catch(e => ({ statuses: null, error: e.message })));
    // 1.24: grammar points of a video's lines for the Mine tab (Kotoba Mine 0.48+): patterns, "Check with AI" (saved per video), I know this
    case 'mm-grammar': return go(km({ type: 'km-grammar', lines: (msg.lines || []).slice(0, 3000), key: msg.key || '' }, 30000).catch(e => ({ error: /too old|unknown request/.test(e.message) ? 'Update Kotoba Mine to 0.48 or newer for grammar.' : e.message })));
    case 'mm-grammar-ai': return go(km({ type: 'km-grammar-ai', lines: (msg.lines || []).slice(0, 3000), key: msg.key || '' }, 600000).catch(e => ({ error: e.message })));
    case 'mm-grammar-known': return go(km({ type: 'km-grammar-known', id: msg.id, known: !!msg.known }).catch(e => ({ error: e.message })));
    case 'mm-freq': return go(km({ type: 'km-freq', words: (msg.words || []).slice(0, 5000) }, 30000).catch(e => ({ error: e.message }))); // Mine tab: frequency ranks (Kotoba Mine 0.41+)
    case 'mm-noise': return go(noiseAI(msg));
    case 'mm-jimaku': return go(km({ type: 'km-jimaku-subs', anilist: msg.anilist, titles: msg.titles, ep: msg.ep, file: msg.file }, 90000).catch(e => ({ error: /unknown request/.test(e.message) ? 'Update Kotoba Mine to 0.46 or newer for Jimaku subtitles.' : e.message }))); // bettermelon: Japanese subtitles from Jimaku (your key in Kotoba Mine)
    case 'mm-sub-style': return go(km({ type: 'km-sub-style' }, 4000).catch(e => ({ error: e.message })));
    case 'mm-pitch': return go(km({ type: 'km-pitch', words: msg.words }).catch(e => ({ patterns: null, error: e.message })));
    case 'mm-track': { for (const [k, n] of Object.entries(msg.add || {})) track(k, n); reply({ ok: true }); return false; }
    case 'mm-lookup': if (!msg.quiet) track(tab && /^https:\/\/(www\.|m\.)?youtube\.com\//.test(tab.url || '') ? 'yt.lookups' : 'manga.lookups', 1, msg.word); return go(km({ type: 'km-lookup', word: msg.word, reading: msg.reading, verbOrAdj: msg.verbOrAdj }));
    case 'mm-audio': return go(km({ type: 'km-audio', word: msg.word, reading: msg.reading, accent: msg.accent }).then(async r => { if (r.url) await off({ type: 'mo-play', url: r.url }); return r.url ? { ok: true, source: r.source } : { none: true }; }));
    case 'mm-mark': return go(km({ type: 'km-mark', word: msg.word, status: msg.status }).then(r => { knownP = null; return r; }));
    case 'mm-km-status': return go((async () => {
      const id = await findKM(); let hello = null, err = null;
      if (id) { try { hello = await km({ type: 'km-hello' }, 4000); } catch (e) { err = e.message; } } else err = 'Kotoba Mine is not installed (or is turned off) in this browser.';
      return { id, version: hello && hello.version, error: err };
    })());
    case 'mm-open-km': return go(km({ type: 'km-open' }));
    case 'mm-anki-find': return go(km({ type: 'km-anki-find', word: msg.word }, 15000).catch(e => ({ error: e.message })));
    case 'mm-anki-open': return go(km({ type: 'km-anki-open', word: msg.word }, 15000).catch(e => { throw new Error(/unknown request/.test(e.message) ? 'Update Kotoba Mine to 0.40.1 or newer.' : e.message); }));
    case 'mm-anki': return go(cardFixed(msg.card).then(card => km({ type: 'km-add-card', ...card }, 180000).then(res => keepCardKana(card, res))).finally(() => { curCardFix = null; }).catch(e => { throw new Error(/unknown request/.test(e.message) ? 'Update Kotoba Mine to 0.36 or newer for Add to Anki.' : e.message); }));
    case 'mm-tutor-libs': { // Kotoba Tutor frame (tutor.js): the dictionary card code, into that frame only
      const files = [msg.need && msg.need[0] ? 'lib/japanese.js' : null, msg.need && msg.need[1] ? 'lib/card.js' : null].filter(Boolean);
      if (!tab || !files.length) { reply({ ok: true }); return false; }
      return go(chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [sender.frameId || 0] }, files }).then(() => ({ ok: true })));
    }
    case 'mm-open-watch': return go(openWatch());
    case 'mm-km': { // Game window ↔ Kotoba Mine: card types, undo, open in Anki, reading fixes
      const ok = ['km-card-types', 'km-card-types-set', 'km-undo-card', 'km-open-note', 'km-fixes', 'km-fix-save', 'km-anki-notes', 'km-anki-delete'];
      if (!msg.req || !ok.includes(msg.req.type)) return go(Promise.reject(new Error('not allowed')));
      return go(km(msg.req, 60000).catch(e => { throw new Error(/unknown request/.test(e.message) ? 'Update Kotoba Mine to 0.37 or newer.' : e.message); }));
    }
    case 'mm-popup-cmd': return go(popupCmd(msg.cmd));
    default: return false;
  }
});
