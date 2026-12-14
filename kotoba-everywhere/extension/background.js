// Kotoba Everywhere background:
//  - finds Kotoba Mine and reads your known words from it
//  - builds the English → Japanese index for those words (bundled JMdict slice)
//  - answers the pages: which English words to swap, katakana for the rest
//  - fetches dictionary entries, pitch and audio from Kotoba Mine for the hover card
'use strict';
importScripts('lib/english.js', 'lib/japanese.js');

const DEFAULTS = {
  enabled: true, disabledSites: [], types: { n: true, v: true, a: true, d: true },
  statuses: { KNOWN: true, LEARNING: false, COMMON: false }, commonTop: 2000, furigana: 'on', pitchColors: false,
  katakana: false, wideSpaces: false, guessAmbiguous: false, excludedEn: [], excludedJa: [], kmId: '',
};
const getSettings = async () => { const s = await chrome.storage.sync.get(DEFAULTS); s.types = { ...DEFAULTS.types, ...s.types }; s.statuses = { ...DEFAULTS.statuses, ...s.statuses }; return s; };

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
  ]).catch(e => { throw new Error(/Receiving end|Could not establish/.test(e.message) ? 'Kotoba Mine is installed but too old: update it to 0.18 or newer.' : e.message); });
  if (!res) throw new Error('Kotoba Mine is installed but too old: update it to 0.18 or newer.');
  if (res.error) throw new Error(res.error);
  return res;
}

// ---------------- JMdict slice ----------------
let jmP = null;
function loadJM() {
  if (!jmP) jmP = (async () => {
    const r = await fetch(chrome.runtime.getURL('data/jmdict.json.gz'));
    const txt = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text();
    const entries = JSON.parse(txt);
    const byKanji = new Map(), byKana = new Map();
    entries.forEach((e, i) => {
      for (const k of e[0]) { if (!byKanji.has(k)) byKanji.set(k, []); byKanji.get(k).push(i); }
      for (const k of e[1]) { const h = JA.kataToHira(k); if (!byKana.has(h)) byKana.set(h, []); byKana.get(h).push(i); }
    });
    // English words that are the FIRST meaning of some common Japanese word, per class
    // ("cry" → 泣く). A known word whose 2nd/3rd meaning is "cry" (叫ぶ) is only used when
    // no common word has "cry" as its main meaning.
    const primary = new Map(); // key → { cls: best JPDB rank among words whose main meaning is key }
    for (const [, , rank, senses, jr] of entries) {
      if (rank >= 99 || !senses.length) continue;
      const [posStr, , glosses] = senses[0];
      for (const [cls, pos] of senseClasses(posStr)) {
        const key = cleanGloss(glosses[0], cls, pos);
        if (!key) continue;
        const m = primary.get(key) || primary.set(key, {}).get(key);
        const r = jr || 60000;
        if (!m[cls] || r < m[cls]) m[cls] = r;
      }
    }
    return { entries, byKanji, byKana, primary };
  })();
  return jmP;
}

// Which dictionary entry is this known word? Returns entry index or -1.
function entryFor(jm, form, reading) {
  const r = JA.kataToHira(reading || '');
  let ids = JA.hasKanji(form) ? jm.byKanji.get(form) : jm.byKana.get(JA.kataToHira(form));
  if (!ids || !ids.length) { ids = jm.byKanji.get(form) || []; }
  if (!ids.length) return -1;
  if (r) {
    const m = ids.filter(i => jm.entries[i][1].some(k => JA.kataToHira(k) === r));
    // 歳 read さい isn't 歳 read とし ("age; years"): a different word, so don't guess its meaning
    if (!m.length && JA.hasKanji(form)) return -1;
    if (m.length) ids = m;
  }
  if (!JA.hasKanji(form)) { // a kana word: prefer entries really written in kana
    const kanaish = ids.filter(i => !jm.entries[i][0].length || jm.entries[i][3][0][1]);
    if (kanaish.length) ids = kanaish;
  }
  // the spelling is the entry's main one (本 → ほん "book", not 元/本 もと), then most common
  const key = i => (JA.hasKanji(form) ? jm.entries[i][0].indexOf(form) : Math.max(0, jm.entries[i][1].indexOf(form))) * 100 + jm.entries[i][2];
  return ids.reduce((a, b) => (key(b) < key(a) ? b : a));
}

const VERB = /^(v1|v5\w+|vk|vz|vs-i|vs-s)$/;
function senseClasses(posStr) {
  const codes = posStr.split(' ');
  const out = [];
  const v = codes.find(c => VERB.test(c));
  if (v) out.push(['v', v]);
  if (codes.includes('vs')) out.push(['v', 'vs']);
  const a = codes.find(c => /^adj-/.test(c));
  if (a) out.push(['a', a]);
  if (codes.includes('adv')) out.push(['d', 'adv']);
  if (codes.includes('n') || (codes.includes('vs') && !v)) out.push(['n', 'n']);
  return out;
}
// "to eat (something)" → "eat"; only single English words are used
function cleanGloss(g, cls, pos) {
  let s = g;
  for (let i = 0; i < 3; i++) s = s.replace(/\([^()]*\)/g, ' ');
  s = s.replace(/\s+/g, ' ').trim().toLowerCase();
  if (cls === 'v') {
    if (s.startsWith('to ')) s = s.slice(3);
    else if (pos !== 'vs') return null; // する nouns: "study" → 勉強する
    if (/^be\b/.test(s)) return null;
  }
  else if (s.startsWith('to ')) return null;
  if (cls === 'n') s = s.replace(/^the /, '');
  return /^[a-z][a-z'-]*[a-z]$/.test(s) ? s : null;
}

// ---------------- index ----------------
let index = null;          // { en: {word: [cand...]}, stamp, built, count, mapped }
let building = null;
async function loadIndex() {
  if (index) return index;
  const st = await chrome.storage.local.get('index');
  index = st.index || null;
  return index;
}
// cand: [display, reading, cls, pos, score, status, form, entry, pattern, accent, capitalized gloss (Japanese, Monday), meaning place (0 = main)]
async function build(force) {
  if (building) return building;
  building = (async () => {
    const res = await km({ type: 'km-known' });
    const cur = await loadIndex();
    if (!force && cur && cur.stamp === res.stamp && cur.v === 8) return cur;
    const jm = await loadJM();
    const en = {};
    let mapped = 0;
    const pitchAsk = [], pitchFor = [];
    for (const [form, status, reading] of res.words) {
      if (status === 'IGNORED') continue;
      const ei = entryFor(jm, form, reading);
      if (ei < 0) continue;
      const [kanji, kana, rank, senses, jpdbRank] = jm.entries[ei];
      let rd = JA.kataToHira(reading || '');
      if (!rd) {
        const k = kana.find(x => x) || '';
        rd = JA.kataToHira(k);
      }
      let any = false;
      // how common the word is: Kotoba Mine's frequency list (JPDB etc.) if you have one, else JMdict's rough bands
      const fr = (res.freq && res.freq[form]) || jpdbRank;
      const freqPen = fr ? Math.max(0, Math.min(6, Math.log2(fr / 500))) : rank < 49 ? rank / 8 : rank === 49 ? 1.5 : 5;
      senses.forEach(([posStr, uk, glosses], si) => {
        if (si > 1) return;
        // the spelling you'd usually see: kana if the dictionary says so, else kanji
        let disp = JA.hasKanji(form) ? form : (kanji.length && !uk ? kanji[0] : form);
        if (uk && JA.hasKanji(disp)) disp = /[ァ-ヶ]/.test(kana[0] || '') ? kana[0] : rd;
        for (const [cls, pos] of senseClasses(posStr)) {
          glosses.forEach((g, gi) => {
            const place = si * 4 + gi * 2;
            if (place > 4) return; // only the main meanings: 1st sense (first 3 glosses) or the 2nd sense's first
            const key = cleanGloss(g, cls, pos);
            if (!key || EN.STOP.has(key)) return;
            if (place > 0 && EN.MAIN_ONLY.has(key)) return; // side meaning of a word that usually means something else
            // a more common word has this as its MAIN meaning (泣く for "cry"): don't use 叫ぶ's 2nd meaning
            if (place > 0) { const pm = jm.primary.get(key); if (pm && pm[cls] && pm[cls] < (jpdbRank || 60000)) return; }
            const qualified = /\(/.test(g) ? 2 : 0; // "home (of something)", "(one's parents') home"
            const score = place + qualified + freqPen + (pos === 'vs' ? 1 : 0) + (status === 'LEARNING' ? 0.5 : 0);
            const c = [disp, JA.hasKanji(disp) ? rd : '', cls, pos, score, status, form, ei, null, null, /^[A-Z]/.test(g) ? 1 : 0, place];
            const list = en[key] || (en[key] = []);
            const same = list.find(x => x[6] === form && x[2] === cls);
            if (same) { if (same[4] > score) list[list.indexOf(same)] = c; }
            else list.push(c);
            any = true;
          });
        }
      });
      if (any) { mapped++; pitchAsk.push([form, rd, /^v|adj-i/.test(senses[0][0])]); pitchFor.push(form); }
    }
    // pitch accent colours from Kotoba Mine's pitch data
    let pats = null;
    try { pats = (await km({ type: 'km-pitch', words: pitchAsk }, 60000)).patterns; } catch {}
    if (pats) {
      const pm = new Map(pitchFor.map((f, i) => [f, pats[i]]));
      for (const list of Object.values(en)) for (const c of list) { const p = pm.get(c[6]); if (p) { c[8] = p[0]; c[9] = p[1]; } }
    }
    for (const k of Object.keys(en)) en[k].sort((a, b) => a[4] - b[4]).splice(6);
    index = { v: 8, en, stamp: res.stamp, built: Date.now(), count: res.words.filter(w => w[1] !== 'IGNORED').length, mapped, keys: Object.keys(en).length, synced: res.synced };
    await chrome.storage.local.set({ index, lastError: null });
    broadcast({ type: 'ke-refresh' });
    return index;
  })().catch(async e => { await chrome.storage.local.set({ lastError: e.message }); throw e; }).finally(() => { building = null; });
  return building;
}
async function broadcast(msg) {
  for (const t of await chrome.tabs.query({})) chrome.tabs.sendMessage(t.id, msg).catch(() => {});
}

// ---------------- katakana (Katakana Everything) ----------------
let kataP = null;
function loadKata() {
  if (!kataP) kataP = fetch(chrome.runtime.getURL('data/katakana.tsv')).then(r => r.text()).then(text => {
    const map = new Map();
    for (const line of text.split('\n')) { const tab = line.indexOf('\t'); if (tab > 0) map.set(line.slice(0, tab), line.slice(tab + 1)); }
    return map;
  });
  return kataP;
}
function kataLookup(dict, w) {
  const hit = dict.get(w);
  if (hit) return hit;
  const tryStem = (stem, kana) => { const k = stem.length > 1 && dict.get(stem); return k ? k + kana : null; };
  if (w.endsWith("'s")) return tryStem(w.slice(0, -2), 'ズ');
  if (w.endsWith('ies')) return tryStem(w.slice(0, -3) + 'y', 'ズ');
  if (/(s|x|z|ch|sh)es$/.test(w)) return tryStem(w.slice(0, -2), 'ズ');
  if (w.endsWith('s') && !w.endsWith('ss')) return tryStem(w.slice(0, -1), /[pktf]s$/.test(w) ? 'ス' : 'ズ');
  if (w.endsWith('ed')) return tryStem(w.slice(0, -2), 'ド') || tryStem(w.slice(0, -1), 'ド');
  if (w.endsWith('ly')) return tryStem(w.slice(0, -2), 'リー');
  if (w.endsWith('er')) return tryStem(w.slice(0, -2), 'アー') || tryStem(w.slice(0, -1), 'アー');
  if (w.endsWith('est')) return tryStem(w.slice(0, -3), 'エスト');
  if (w.endsWith('ness')) return tryStem(w.slice(0, -4), 'ネス');
  return null;
}

// ---------------- common nouns (exposure) ----------------
// "Common nouns" in the popup: the most common Japanese nouns, known or not, for constant exposure.
// Only plain one-meaning ones: the English word is the noun's FIRST meaning, and no more common word
// has that as its main meaning (so "house" → 家, never 宅). Same skip lists as your own words.
// one-kanji words with many uses (者 "person", 方 "direction", 彼 "boyfriend", 中 "medium") read wrong in English text
const COMMON_SKIP = new Set('一 君 中 者 方 用 別 元 彼 彼女 点 眼 外 時 自ら 気 後ろ 部分 女 男 人 力 所 物 事 上 下 前 後 内 間 様 先 分 子 他 的 化 性 際 側 大体 男子 新 系 型 例 万 全て 総て'.split(' '));
const commonCache = new Map(); // top → { en: {word: [cand]} }
async function commonIndex(top) {
  if (commonCache.has(top)) return commonCache.get(top);
  const jm = await loadJM();
  const en = {};
  jm.entries.forEach(([kanji, kana, rank, senses, jr], ei) => {
    if (!jr || jr > top || !senses.length) return;
    const [posStr, uk, glosses] = senses[0];
    const codes = posStr.split(' ');
    if (!codes.includes('n') || codes.some(c => /^(v|adj|adv|pn|prt|conj|int|exp|suf|pref|ctr|num)/.test(c) && c !== 'vs')) return;
    if (/\(/.test(glosses[0])) return; // "home (of something)": not plain
    const key = cleanGloss(glosses[0], 'n', 'n');
    if (!key || key.length < 3 || EN.STOP.has(key) || EN.AMBIGUOUS.has(key) || EN.MAIN_ONLY.has(key) || /^[A-Z]/.test(glosses[0])) return;
    const pm = jm.primary.get(key);
    if (!pm || pm.n !== jr) return; // a more common word owns this meaning
    // also a common verb or adjective in English ("work", "use", "answer", "best"): the page often means that
    if ((pm.v && pm.v < top * 3) || (pm.a && pm.a < top * 3) || (pm.d && pm.d < top * 3)) return;
    if (kanji.some(k => COMMON_SKIP.has(k))) return;
    // "left" (leave), "biggest" (big): the English word is mostly a form of another word
    if (EN.analyze(key).some(a => a.lemma !== key && ['past', 'pp', 'est', 'er', 'ing'].includes(a.infl) && a.lemma.length > 2 && (jm.primary.get(a.lemma) || {}).v | (jm.primary.get(a.lemma) || {}).a)) return;
    const rd = JA.kataToHira(kana[0] || '');
    const disp = kanji.length && !uk ? kanji[0] : (kana[0] || kanji[0]);
    if (!disp || (en[key] && en[key].length)) return;
    const score = 1 + Math.max(0, Math.min(6, Math.log2(jr / 500))); // just behind your own words
    en[key] = [[disp, JA.hasKanji(disp) ? rd : '', 'n', 'n', score, 'COMMON', disp, ei, null, null, 0, 0]];
  });
  const out = { en, count: Object.keys(en).length };
  commonCache.set(top, out);
  return out;
}

// ---------------- answering pages ----------------
async function lookupWords(words, s) {
  const out = { known: {}, kata: {} };
  const idx0 = await loadIndex();
  const common = s.statuses.COMMON && s.types.n ? await commonIndex(s.commonTop || 2000) : null;
  const idx = idx0 || (common ? { en: {} } : null);
  if (idx) {
    const exEn = new Set(s.excludedEn), exJa = new Set(s.excludedJa);
    for (const w of words) {
      if (EN.STOP.has(w) || exEn.has(w)) continue;
      const an = [];
      for (const a of EN.analyze(w)) {
        if (exEn.has(a.lemma)) continue;
        let list = (idx.en[a.lemma] || []).filter(c => s.statuses[c[5]] && !exJa.has(c[6]) && EN.INFL_CLASS[a.infl].includes(c[2]));
        // a common noun you haven't marked (a word you know or are learning shows as itself)
        if (common && common.en[a.lemma] && EN.INFL_CLASS[a.infl].includes('n')) {
          const mine = new Set((idx.en[a.lemma] || []).map(c => c[6]));
          for (const c of common.en[a.lemma]) if (!mine.has(c[6]) && !exJa.has(c[6])) list.push(c);
        }
        // "trying" as an adjective (切ない) only when that's the word's main meaning
        if (a.infl === 'base' && /(ing|ed)$/.test(w)) list = list.filter(c => c[11] === 0);
        // an inflected reading ("people" → person) ranks a bit below a direct one
        if (a.infl !== 'base') list = list.map(c => { const d = c.slice(); d[4] += 1; return d; });
        if (list.length) an.push({ lemma: a.lemma, infl: a.infl, amb: EN.AMBIGUOUS.has(a.lemma), c: list });
      }
      if (an.length) out.known[w] = an;
    }
  }
  if (s.katakana) {
    const dict = await loadKata();
    for (const w of words) { const k = kataLookup(dict, w); if (k) out.kata[w] = k; }
  }
  return out;
}

async function cardInfo(msg) {
  const out = { km: null, kmError: null, gloss: null };
  try { out.km = await km({ type: 'km-lookup', word: msg.form, reading: msg.reading, verbOrAdj: /^v|adj-i/.test(msg.pos || '') }); }
  catch (e) { out.kmError = e.message; }
  if (msg.entry != null && msg.entry >= 0) {
    try { const jm = await loadJM(); const e = jm.entries[msg.entry]; out.gloss = e && e[3].map(s => s[2].join('; ')); } catch {}
  }
  return out;
}

// audio plays in an offscreen page so page security rules can't block it
async function playAudio(url) {
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Play word audio from Kotoba Mine' });
  }
  return chrome.runtime.sendMessage({ type: 'ke-play', url });
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const go = p => { p.then(reply, e => reply({ error: e.message })); return true; };
  switch (msg && msg.type) {
    case 'ke-lookup': return go(getSettings().then(s => lookupWords(msg.words, s)));
    case 'ke-card': return go(cardInfo(msg));
    case 'ke-audio': return go(km({ type: 'km-audio', word: msg.form, reading: msg.reading, accent: msg.accent }).then(async r => { if (r.url) await playAudio(r.url); return r.url ? { ok: true, source: r.source } : { none: true }; }));
    case 'ke-mark': return go(km({ type: 'km-mark', word: msg.form, status: msg.status }).then(async r => { build(true).catch(() => {}); return r; }));
    case 'ke-common': return go(commonIndex(msg.top || 2000).then(c => ({ count: c.count })));
    case 'ke-build': return go(build(!!msg.force).then(i => ({ ok: true, count: i.count, mapped: i.mapped, keys: i.keys })));
    case 'ke-status': return go((async () => {
      const id = await findKM(); let hello = null, err = null;
      if (id) { try { hello = await km({ type: 'km-hello' }, 4000); } catch (e) { err = e.message; } } else err = 'Kotoba Mine is not installed (or is turned off) in this browser.';
      const idx = await loadIndex(); const st = await chrome.storage.local.get('lastError');
      return { kmId: id, kmVersion: hello && hello.version, error: err || st.lastError || null, index: idx && { count: idx.count, mapped: idx.mapped, keys: idx.keys, built: idx.built, synced: idx.synced } };
    })());
    case 'ke-open-km': return go(km({ type: 'km-open' }));
    case 'ke-track': return go(km({ type: 'km-track', add: msg.add }, 5000).catch(() => ({ ok: false }))); // Kotoba Mine 0.38+ immersion tracker
  }
  return false;
});
// Kotoba Mine says your words changed
chrome.runtime.onMessageExternal.addListener((msg, sender) => {
  if (msg && msg.type === 'km-changed' && sender.id === kmIdCache) build(false).catch(() => {});
});
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === 'sync' && ('statuses' in ch || 'commonTop' in ch || 'excludedEn' in ch || 'excludedJa' in ch)) broadcast({ type: 'ke-refresh' });
  if (area === 'sync' && 'kmId' in ch) { kmIdCache = null; build(true).catch(() => {}); }
});
chrome.runtime.onInstalled.addListener(() => { chrome.alarms.create('ke-sync', { periodInMinutes: 30 }); build(false).catch(() => {}); });
chrome.runtime.onStartup.addListener(() => build(false).catch(() => {}));
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'ke-sync') build(false).catch(() => {}); });
chrome.management.onEnabled && chrome.management.onEnabled.addListener(e => { if (/^Kotoba Mine$/i.test(e.name)) { kmIdCache = null; build(false).catch(() => {}); } });
chrome.management.onInstalled && chrome.management.onInstalled.addListener(e => { if (/^Kotoba Mine$/i.test(e.name)) { kmIdCache = null; setTimeout(() => build(true).catch(() => {}), 1500); } });
