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

  // Kotoba Manga's game-window reader: make Kotoba Mine cards for a word in a line read from the screen.
  // msg: { word, reading, surface, pos, words (the line, tokenized by Kotoba Manga) + target (indices to cloze),
  //        text (fallback: line with {{c1::…}}, furigana as <ruby>), plain,
  //        hint, meaning, translation, breakdown {literal, chunks, nuance}, picture (data:image/jpeg), source, force }
  // No sentence audio (the game's sound isn't captured), so only card types that work without it are made.
  async function addCard(msg) {
    const s = { ankiUrl: 'http://127.0.0.1:8765', deck: 'Kotoba Mine', tags: 'kotoba-mine', clozeHint: 'english', wordAudio: true, dupCheck: true,
      ct_cloze: true, ct_listenCloze: true, wordFrontSentence: 'blur', ...((await chrome.storage.local.get('settings')).settings || {}) };
    Anki.setUrl(s.ankiUrl);
    if (Anki.setWordFront) Anki.setWordFront(s.wordFrontSentence);
    const word = String(msg.word || '').trim();
    if (!word) return { error: 'No word.' };
    if (!msg.force && s.dupCheck !== false) {
      const r = await Anki.findWord(word).catch(() => null);
      if (r && r.mine) return { dup: r.mine };
    }
    await pitch(); await Migaku.load();
    const rows = await DictDB.lookup([word, msg.reading].filter(Boolean)).catch(() => []);
    const ja = rows.filter(r => r.kind === 'ja').slice(0, 2), en = rows.filter(r => r.kind !== 'ja').slice(0, 2);
    const esc = JP.esc;
    // Furigana like Kotoba Mine's own cards. This service worker has no tokenizer, so Kotoba Manga
    // (which has kuromoji) splits the Japanese parts for us; without it the text stays plain.
    const furiOn = s.furiganaCards !== false;
    const jpRuns = new Set();
    const RUN = /([\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf々〆ヶー]+)/;
    const collect = str => String(str || '').split(RUN).forEach((part, k) => { if (k % 2 && JP.hasKanji(part)) jpRuns.add(part); });
    const ruby = w => (w.furi && w.furi.length ? w.furi : [[w.surface, w.reading]]).map(([t, r]) => JP.rubyFor(t, r)).join('');
    let runHTML = new Map();
    const furiText = str => String(str || '').split(RUN).map((part, k) => k % 2 && runHTML.has(part) ? runHTML.get(part) : esc(part)).join('');
    const glossHTML = r => esc(DictDB.toText(r.g)).replace(/\n/g, '<br>');
    const firstEn = () => {
      if (!en.length) return '';
      const txt = DictDB.toText(en[0].g).split('\n').map(x => x.trim()).filter(Boolean);
      let f = txt.find(x => /[a-z]/i.test(x) && !/^[\[(（]/.test(x)) || txt[0] || '';
      f = f.replace(/^\d+[.)]\s*/, '').split(/[;；]/)[0].replace(/\(.*?\)/g, '').trim();
      return f.split(/\s+/).slice(0, 4).join(' ');
    };
    const meaning = String(msg.meaning || firstEn() || '').split(/\s+/).slice(0, 6).join(' ');
    const hint = s.clozeHint === 'english' ? meaning : s.clozeHint === 'reading' ? (msg.reading || '') : '';
    let text = String(msg.text || '');
    if (!/\{\{c1::/.test(text)) text = `{{c1::${text || esc(word)}}}`;
    if (hint) text = text.replace(/\{\{c1::([\s\S]*?)\}\}/g, (_, t) => `{{c1::${t}::${hint.replace(/[:{}]/g, '')}}}`);
    const unCloze = front => text.replace(/\{\{c1::([\s\S]*?)(?:::([^}]*))?\}\}/g, (_, t) => `<span class="km-target">${front ? t.replace(/<rt>[\s\S]*?<\/rt>/g, '') : t}</span>`);
    const p = JP.pitchFor(word, msg.reading, msg.pos);
    const reading = (p && p.reading) || msg.reading || '';
    const base = `kotobamine_${Date.now()}`;
    let picture = '';
    if (msg.picture && /^data:image\//.test(msg.picture)) {
      const ext = /^data:image\/png/.test(msg.picture) ? 'png' : 'jpg';
      await Anki.storeMedia(`${base}.${ext}`, msg.picture.split(',')[1]);
      picture = `<img src="${base}.${ext}">`;
    }
    let wordSound = '', wordAudioHTML = '';
    if (s.wordAudio) {
      const vv = (s.pitchAudio || 'voicevox') === 'voicevox' ? (s.voicevoxUrl || 'http://127.0.0.1:50021') : null;
      const r = await WordAudio.get(word, reading, p ? p.accent : null, { voicevoxUrl: vv, speaker: +(s.voicevoxSpeaker || 2) }).catch(() => null);
      if (r && r.blob) {
        const b = new Uint8Array(await r.blob.arrayBuffer()); let bin = '';
        for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        await Anki.storeMedia(`${base}_word.mp3`, btoa(bin));
        wordSound = `[sound:${base}_word.mp3]`;
        wordAudioHTML = `<span class="km-pa"><audio src="${base}_word.mp3" preload="none"></audio><button class="km-btn" onclick="var a=this.previousElementSibling;a.currentTime=0;a.play();return false;">▶ ${esc(word)}（${esc(reading)}）</button></span>`;
      }
    }
    const bd = msg.breakdown;
    const jaText = r => DictDB.toText(r.g);
    if (furiOn) {
      [msg.meaning, bd && bd.nuance, ...ja.map(jaText)].forEach(collect);
      if (bd) (bd.chunks || []).forEach(c => { collect(c.chunk); collect(c.meaning); collect(c.explanation); });
      if (jpRuns.size) {
        const list = [...jpRuns];
        const r = await chrome.runtime.sendMessage(KMG_ID, { type: 'mm-furi', texts: list }).catch(() => null);
        if (r && r.words) list.forEach((t, i) => { if (r.words[i]) runHTML.set(t, r.words[i].map(ruby).join('')); });
      }
    }
    // the line: furigana + pitch colours on content words, like cardLineHTML in the player
    if (Array.isArray(msg.words) && msg.words.length) {
      const tset = new Set(msg.target || []);
      let html = '';
      msg.words.forEach((w, k) => {
        const p = w.content ? JP.pitchFor(w.base || w.surface, w.baseReading || w.reading, w.pos) : null;
        const txt = furiOn ? ruby(w) : esc(w.surface);
        const span = s.colorCards !== false && p && p.pattern ? `<span class="pa-${p.pattern}">${txt}</span>` : txt;
        const inT = tset.has(k), open = inT && !tset.has(k - 1), close = inT && !tset.has(k + 1);
        html += (open ? '{{c1::' : '') + span + (close ? '}}' : '');
      });
      text = html.includes('{{c1::') ? html : `${html} ({{c1::${esc(word)}}})`;
      if (hint) text = text.replace(/\{\{c1::([\s\S]*?)\}\}/g, (_, t) => `{{c1::${t}::${hint.replace(/[:{}]/g, '')}}}`);
    }
    let bdHTML = '';
    if (bd) {
      if (bd.literal) bdHTML += `<div class="km-bd-lit">${esc(bd.literal)}</div>`;
      if (bd.chunks && bd.chunks.length) bdHTML += '<ol class="km-bd">' + bd.chunks.map(c => `<li${c.chunk && c.chunk.includes(msg.surface || word) ? ' class="km-bd-target"' : ''}><b>${furiText(c.chunk)}</b> <span class="km-bd-m">${furiText(c.meaning)}</span>${c.explanation ? `<div class="km-bd-x">${furiText(c.explanation)}</div>` : ''}</li>`).join('') + '</ol>';
      if (bd.nuance) bdHTML += `<div class="km-bd-nu">${furiText(bd.nuance)}</div>`;
    }
    const freq = await DictDB.freqOf(word, reading).catch(() => []);
    const fields = {
      Text: text, Sentence: unCloze(false), SentenceFront: unCloze(true), Hint: esc(hint), WordMeaning: esc(meaning), WordSound: wordSound,
      Frequency: freq.filter(f => f.rank != null).map(f => `${String(f.dict).replace(/[_\s]?v?\d.*$/i, '')} ${f.mode === 'occurrence-based' ? '' : '#'}${Math.round(f.rank).toLocaleString()}`).join(' · '),
      Word: esc(word), Reading: esc(reading),
      PitchPattern: p ? `${JP.PATTERN_LABEL[p.pattern]} [${p.accent}]` : '',
      PitchGraph: p ? `<span class="pa-${p.pattern}">${JP.pitchGraphHTML(p.reading, p.accent)}</span>` : esc(word),
      MeaningJA: ja.map(r => furiText(jaText(r)).replace(/\n/g, '<br>')).join('<hr>'), MeaningEN: en.map(glossHTML).join('<hr>'),
      SentenceEN: esc(msg.translation || (bd && bd.translation) || ''), AIExplanation: furiText(msg.meaning || ''),
      WordAudio: wordAudioHTML, PitchAudio: '', Breakdown: bdHTML, Picture: picture, Audio: '',
      Source: esc(msg.source || 'Game'), Timestamp: esc(new Date().toLocaleString()),
    };
    const can = { cloze: () => true, word: () => true, production: () => !!fields.SentenceEN, pitch: () => !!fields.PitchPattern && !!wordSound, wordListen: () => !!wordSound };
    let types = Object.keys(Anki.TYPES).filter(t => !Anki.TYPES[t].hidden && s['ct_' + t] && can[t] && can[t]());
    if (!types.length) types = ['cloze'];
    const tags = [...String(s.tags || '').split(/\s+/).filter(Boolean), 'km-game'];
    const made = [], failed = [];
    for (const t of types) {
      const T = Anki.TYPES[t];
      const deck = (s['ctDeck_' + t] || '').trim() || (T.deck ? `${s.deck}::${T.deck}` : s.deck);
      try {
        await Anki.ensureModel(t); await Anki.ensureDeck(deck);
        made.push(await Anki.addNote(deck, Anki.fieldsFor(t, fields), [...tags, 'km-' + t], t));
      } catch (e) { failed.push(T.label.split(' (')[0] + ': ' + Anki.explainError(e.message)); }
    }
    if (!made.length) return { error: failed.join(' · ') || 'No card made.' };
    await Migaku.markMined(word).catch(() => {});
    return { ok: true, made: made.length, ids: made, failed };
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
      case 'km-add-card': { if (!msg.fromManga) return { error: 'not allowed' }; return addCard(msg); }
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
