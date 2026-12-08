// Lets the companion extension "Kotoba Everywhere" read your known words, look words up in your
// dictionaries, get pitch accent and word audio, and mark words, all from Kotoba Mine's own data.
// Kotoba Manga (also fixed ID) gets the same, plus AI translation and the sentence breakdown.
// Only those two extensions are answered; any other extension or web page is ignored.
'use strict';

const KE_ID = 'fkmgenhfagaepfodeafnomflnelmamjk';
const KMG_ID = 'eihbpodnkeancllbedoncgcjlmdckkop';
const KM_FRIENDS = new Set([KE_ID, KMG_ID]);

const KMExt = (() => {
  const KNOWN_KEYS = ['migakuWords', 'migakuMeta', 'ankiWords', 'ankiMeta', 'minedWords', 'wordMarks'];
  let pitchReady = null;
  const pitch = () => pitchReady || (pitchReady = JP.loadPitch());
  const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

  async function known() {
    await Migaku.load();
    const st = await chrome.storage.local.get(KNOWN_KEYS);
    const out = new Map(); // form -> [form, status, reading]
    const RANK = { KNOWN: 3, IGNORED: 3, LEARNING: 2, UNKNOWN: 1 };
    const put = (form, status, reading) => {
      if (!form || !status) return;
      const prev = out.get(form);
      if (!prev || (RANK[status] || 0) > (RANK[prev[1]] || 0)) out.set(form, [form, status, reading || (prev && prev[2]) || '']);
      else if (reading && !prev[2]) prev[2] = reading;
    };
    for (const [form, , reading] of Migaku.entries()) put(form, Migaku.exact(form), reading);
    for (const [w] of st.ankiWords || []) put(w, Migaku.exact(w), '');
    for (const w of st.minedWords || []) put(w, Migaku.exact(w), '');
    for (const w of Object.keys(st.wordMarks || {})) put(w, Migaku.exact(w), '');
    const words = [...out.values()].filter(x => x[1] === 'KNOWN' || x[1] === 'LEARNING' || x[1] === 'IGNORED');
    const stamp = hash(JSON.stringify([st.migakuMeta && st.migakuMeta.at, st.ankiMeta && st.ankiMeta.at, (st.minedWords || []).length, st.wordMarks || {}, words.length]));
    // how common each word is (first frequency list in Kotoba Mine, e.g. JPDB), to pick the usual word
    let freq = null;
    try {
      const fd = (await DictDB.freqDicts())[0];
      if (fd && fd.mode !== 'occurrence-based') { const m = await DictDB.freqRanks(fd.title, words.map(w => w[0])); freq = Object.fromEntries(m); }
    } catch {}
    return { words, freq, stamp, synced: { migaku: st.migakuMeta ? st.migakuMeta.at : null, anki: st.ankiMeta ? st.ankiMeta.at : null } };
  }

  async function lookup({ word, reading, verbOrAdj }) {
    await pitch();
    await Migaku.load();
    const rows = await DictDB.lookup([word, reading].filter(Boolean)).catch(() => []);
    const pick = r => ({ e: r.e, r: r.r, d: r.d, g: r.g });
    const ja = rows.filter(r => r.kind === 'ja').slice(0, 3).map(pick);
    const en = rows.filter(r => r.kind !== 'ja').slice(0, 3).map(pick);
    const p = JP.pitchFor(word, reading, verbOrAdj ? '動詞' : '名詞');
    const freq = await DictDB.freqOf(word, reading).catch(() => []);
    const dicts = await DictDB.listDicts().catch(() => []);
    return { ja, en, pitch: p && { reading: p.reading, accent: p.accent, accents: p.accents, pattern: p.pattern, morae: p.morae },
      freq, status: Migaku.status(word), mark: Migaku.mark(word), anki: Migaku.ankiInfo(word), dictCount: dicts.filter(d => d.kind !== 'freq').length };
  }

  async function audio({ word, reading, accent }) {
    const s = (await chrome.storage.local.get('settings')).settings || {};
    const vv = (s.pitchAudio || 'voicevox') === 'voicevox' ? (s.voicevoxUrl || 'http://127.0.0.1:50021') : null;
    const r = await WordAudio.get(word, reading, accent, { voicevoxUrl: vv, speaker: +(s.voicevoxSpeaker || 2) });
    if (!r) return { none: true };
    const b = new Uint8Array(await r.blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return { url: 'data:' + (r.blob.type || 'audio/mpeg') + ';base64,' + btoa(bin), source: r.source };
  }

  async function handle(msg) {
    switch (msg && msg.type) {
      case 'km-hello': return { ok: true, version: chrome.runtime.getManifest().version };
      case 'km-known': return known();
      case 'km-lookup': return lookup(msg);
      case 'km-audio': return audio(msg);
      case 'km-pitch': { // [[word, reading, verbOrAdj]] -> [pattern|null]
        await pitch();
        return { patterns: (msg.words || []).map(([w, r, va]) => { const p = JP.pitchFor(w, r, va ? '動詞' : '名詞'); return p ? [p.pattern, p.accent] : null; }) };
      }
      case 'km-mark': { const on = await Migaku.setMark(msg.word, msg.status); return { ok: true, on, status: Migaku.exact(msg.word) }; }
      case 'km-ai': { // Kotoba Manga only: plain prompt through your Kotoba Mine AI route
        if (!msg.fromManga) return { error: 'not allowed' };
        AI.configure(await aiSettings());
        return { text: await AI.ask(String(msg.prompt || '').slice(0, 20000)) };
      }
      case 'km-breakdown': {
        if (!msg.fromManga) return { error: 'not allowed' };
        AI.configure(await aiSettings());
        const text = await AI.ask(AI.breakdownPrompt(String(msg.sentence || ''), (msg.before || []).slice(-3), (msg.after || []).slice(0, 3)));
        return AI.parseBreakdown(text);
      }
      case 'km-open': { const url = chrome.runtime.getURL('player.html'); const [t] = await chrome.tabs.query({ url }); if (t) await chrome.tabs.update(t.id, { active: true }); else await chrome.tabs.create({ url }); return { ok: true }; }
      default: return { error: 'unknown request' };
    }
  }

  async function aiSettings() {
    const s = { aiMode: 'companion', ...((await chrome.storage.local.get('settings')).settings || {}) };
    if (!s.companionUrl) { try { s.companionUrl = (await (await fetch(chrome.runtime.getURL('data/config.json'))).json()).defaultCompanion || ''; } catch {} }
    return s;
  }

  chrome.runtime.onMessageExternal.addListener((msg, sender, reply) => {
    if (!KM_FRIENDS.has(sender.id)) return false;
    handle({ ...msg, fromManga: sender.id === KMG_ID }).then(reply, e => reply({ error: String(e && e.message || e) }));
    return true;
  });
  // Tell Kotoba Everywhere when your known words change, so it rebuilds right away.
  let t = null;
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local' || !KNOWN_KEYS.some(k => k in ch)) return;
    clearTimeout(t);
    t = setTimeout(() => { for (const id of KM_FRIENDS) chrome.runtime.sendMessage(id, { type: 'km-changed' }).catch(() => {}); }, 1500);
  });
  return { handle };
})();
