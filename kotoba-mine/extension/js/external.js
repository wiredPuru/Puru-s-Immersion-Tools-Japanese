// Lets the companion extension "Kotoba Everywhere" read your known words, look words up in your
// dictionaries, get pitch accent and word audio, and mark words, all from Kotoba Mine's own data.
// Kotoba Manga (also fixed ID) gets the same, plus AI translation and the sentence breakdown.
// Kotoba Builder (sentence trainer, 0.64.0) gets your mature words, Claude, furigana and Anki cards.
// Only those extensions are answered; any other extension or web page is ignored.
'use strict';

const KE_ID = 'fkmgenhfagaepfodeafnomflnelmamjk';
const KMG_ID = 'eihbpodnkeancllbedoncgcjlmdckkop';
const KB_ID = 'hfnkbphiapflbllchiiajgaplnajldif';
const KM_FRIENDS = new Set([KE_ID, KMG_ID, KB_ID]);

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
    const anki = (st.ankiWords || []).map(x => x[0]).filter(Boolean); // 0.40.2: words with an Anki card (Kotoba Manga's "Words in Anki" filter)
    return { words, freq, stamp, anki, synced: { migaku: st.migakuMeta ? st.migakuMeta.at : null, anki: st.ankiMeta ? st.ankiMeta.at : null } };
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

  // 0.49.7: 生 (kanji only) read う, followed by ん: a verb the parser cut in two → 生む / 生ぶ / 生ぬ whose reading starts with う
  async function verbFromSplit(surface, reading, next) {
    const ENDS = { ん: 'むぶぬ', っ: 'うつる', い: 'くぐ', し: 'す' }, ends = ENDS[(next || '').charAt(0)];
    if (!ends || !/^[\u4e00-\u9fff\u3400-\u4dbf々]+$/.test(surface)) return null;
    const cands = [...ends].map(e => surface + e), rows = await DictDB.lookup(cands).catch(() => []);
    for (const c of cands) {
      const r = rows.find(r => r.e === c && r.r && JP.kataToHira(r.r).startsWith(reading) && JP.kataToHira(r.r).length === reading.length + 1);
      if (r) return { word: c, reading: JP.kataToHira(r.r) };
    }
    return null;
  }

  // Kotoba Manga's Game window: make Kotoba Mine cards for a line read from the screen.
  // msg: { kind: 'word' | 'chunk' | 'line', word, reading, surface, pos (single word), words (the line, tokenized by
  //        Kotoba Manga) + target (indices to cloze), before / after (context lines as word lists), hint, meaning,
  //        translation, breakdown {literal, chunks, nuance}, picture (data:image/jpeg), audio (data:audio/wav, the line's
  //        voice from a shared tab), source, force }
  // Kotoba Web has the tokenizer. Without it: kanji runs and single kana, so Claude's kana still gives each run its reading.
  async function splitLines(texts) {
    const r = await chrome.runtime.sendMessage(KMG_ID, { type: 'mm-furi', texts }).catch(() => null);
    const split = !!(r && Array.isArray(r.words));
    return { split, lines: texts.map((t, i) => (split && Array.isArray(r.words[i]) && r.words[i].length ? r.words[i] : (t.match(/[\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]+|[^\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]/g) || []).map(x => ({ surface: x, reading: '' })))) };
  }
  const wordRuby = w => (w.furi && w.furi.length ? w.furi : [[w.surface, w.reading]]).map(([t, r]) => JP.rubyFor(t, r)).join('');
  const wordBase = w => (w.base && w.base !== '*' ? w.base : w.surface);
  function isUnknown(w) {
    if (!w.content || w.name || /^(固有名詞|数|代名詞|非自立|接尾)$/.test(w.pd || '') || !JP.hasJapanese(w.surface)) return false;
    const st = Migaku.status(wordBase(w), w.surface);
    return st !== 'KNOWN' && st !== 'IGNORED';
  }

  // ---------- Kotoba Builder (0.64.0) ----------
  // mature = Anki cards with an interval of 21+ days; known = those plus Migaku's known words and your own marks
  async function builderWords() {
    await Migaku.load();
    const st = await chrome.storage.local.get(['ankiWords', 'ankiMeta', 'migakuMeta', 'wordMarks']);
    const usable = w => /^[\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf々〆ヶー]{1,12}$/.test(w) && Migaku.exact(w) === 'KNOWN';
    const mature = [...new Set((st.ankiWords || []).filter(x => x[1] === 'KNOWN').map(x => x[0]))].filter(usable);
    const known = [...new Set([...mature, ...Migaku.entries().map(x => x[0]), ...Object.keys(st.wordMarks || {})])].filter(usable);
    return { mature, known, synced: !!(st.ankiMeta || st.migakuMeta) };
  }
  // items: [{ja, kana}] → furigana (kana decides the readings), the words, and the ones you don't know yet.
  // like: {ja, kana} = the sentence the items are pieces of, so a word reads the same in both
  async function builderLines({ items, like }) {
    await Migaku.load();
    const list = (items || []).slice(0, 80).map(x => ({ ja: String(x.ja || '').slice(0, 500), kana: String(x.kana || '') }));
    const src = like ? [{ ja: String(like.ja || ''), kana: String(like.kana || '') }] : [];
    const { split, lines } = await splitLines([...list, ...src].map(x => x.ja));
    const keys = [];
    if (like) {
      const ws = lines[list.length];
      for (const f of JP.kanaFix(ws, like.kana) || []) keys.push(...JP.rubyKeys(ws[f.k].surface, f.reading, (ws[f.k + 1] || {}).surface));
    }
    return { split, lines: list.map((x, i) => ({
      html: JP.patchRuby(JP.exampleHTML(lines[i], x.kana, '', wordRuby).html, keys), words: lines[i],
      unknown: split ? [...new Set(lines[i].filter(isUnknown).map(wordBase))] : [],
    })) };
  }

  // 0.56.0 (his ask): 1–2 simple sentences at the bottom of the card that use the word in other situations, made of
  // words he knows (like the player's cardExamples). No tokenizer here: Kotoba Web splits the sentences (mm-furi).
  async function examplesFor(word, reading, meaning, sentence, furiOn, n) {
    const a = await AI.ask(AI.examplesPrompt(word, reading, meaning, sentence, Migaku.knownSample(300), 4), { json: true, tier: AI.tiers()[1] }).catch(() => null);
    const list = AI.parseExamples(a);
    if (!list.length) return '';
    const { split, lines: parsed } = await splitLines(list.map(x => x.ja));
    const unknown = parsed.map((ws, i) => {
      const x = list[i], text = ws.map(w => w.surface).join(''), pa = text.indexOf(x.part), pb = pa + x.part.length;
      let p = 0, u = 0;
      for (const w of ws) {
        const e = p + w.surface.length, inPart = pa >= 0 && e > pa && p < pb; p = e;
        if (!inPart && isUnknown(w)) u++;
      }
      return split ? u : 0;
    });
    const esc = JP.esc, ruby = wordRuby;
    return AI.pickExamples(list, unknown, n).map(x => {
      const ws = parsed[list.findIndex(y => y.ja === x.ja)];
      const { html } = JP.exampleHTML(ws, furiOn ? x.kana : null, x.part, w => furiOn ? ruby(w) : esc(w.surface));
      return `<div class="km-ex km-gex km-aex"><div>${html}</div><div class="km-gex-en">${esc(x.en)}</div>${x.use ? `<div class="km-aex-use">${esc(x.use)}</div>` : ''}</div>`;
    }).join('');
  }
  async function addCard(msg) {
    const s = { ankiUrl: 'http://127.0.0.1:8765', deck: 'Kotoba Mine', tags: 'kotoba-mine', clozeHint: 'english', wordAudio: true, dupCheck: true,
      ct_cloze: true, ct_listenCloze: true, wordFrontSentence: 'blur', ...((await chrome.storage.local.get('settings')).settings || {}) };
    Anki.setUrl(s.ankiUrl);
    if (Anki.setWordFront) Anki.setWordFront(s.wordFrontSentence);
    const kind = msg.kind || 'word', isLine = kind === 'line', isGram = kind === 'grammar', isOwn = !!msg.own; // 0.48 grammar: sentence cloze over the grammar part, no audio cards
    let word = isLine ? '' : String(msg.word || '').trim();
    if (!word && !isLine) return { error: 'No word.' };
    if (!isLine && !isGram && !msg.force && s.dupCheck !== false) {
      const r = await Anki.findWord(word).catch(() => null);
      if (r && r.mine) return { dup: r.mine };
    }
    await pitch(); await Migaku.load();
    const single = kind === 'word' || (kind === 'chunk' && msg.pos); // a chunk that is one word gets pitch too
    let lookFor = kind === 'chunk' && msg.base ? msg.base : word;
    let rows = isLine || isGram ? [] : await DictDB.lookup([lookFor, msg.reading].filter(Boolean)).catch(() => []);
    let ja = rows.filter(r => r.kind === 'ja').slice(0, 2), en = rows.filter(r => r.kind !== 'ja').slice(0, 2);
    // 0.45.5 (his ask: Kotoba Web cards up to the player's): the AI card note (meaning here, how it's used, English of the
    // Japanese definition) like the player's makeCard, and every grammar chunk explained (Parts + Pattern), at the same time
    const bd0 = msg.breakdown ? JSON.parse(JSON.stringify(msg.breakdown)) : null;
    let ai = null, gai = null; // gai: 1.24.1 the AI's check of a grammar card (right point? which part? examples)
    // 0.49.6 (his ask: nothing on a card may read differently from its explanation): every line on the card in kana
    const kanaLines = [...(msg.before || []).map((ws, k) => ({ ws, at: 'before', k })), { ws: msg.words, at: 'main' }, ...(msg.after || []).map((ws, k) => ({ ws, at: 'after', k }))]
      .filter(x => Array.isArray(x.ws) && x.ws.length);
    // what the blank covers, with its endings (並べたくて): the hint is written for that (0.59.0)
    const hiddenText = () => (Array.isArray(msg.words) ? (msg.target || []).map(k => (msg.words[k] || {}).surface || '').join('') : '') || msg.surface || word;
    let kana = null;
    const fromJa = () => (s.meaningSource === 'ja' || s.meaningSource === 'cards') && ja.length > 0; // 0.61.0: meanings from the Japanese dictionary
    const jaDefOf = () => ja.slice(0, fromJa() ? 2 : 1).map(r => DictDB.toDef(r.g)).join('\n\n');
    if ((s.aiMode || 'companion') !== 'off') {
      AI.configure(await aiSettings());
      const tmo = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]);
      const sentence = String(msg.plain || '');
      const jaDef = jaDefOf();
      [ai] = await Promise.all([
        s.aiOnCards !== false && !isLine && !isGram && word && sentence ? tmo(AI.ask(AI.cardPrompt(kind === 'chunk' ? word : lookFor, sentence, jaDef, hiddenText(), fromJa()), { json: true }), 60000) : null,
        bd0 && sentence ? tmo(AI.fillGrammar(bd0, sentence), 60000) : null,
        isGram && sentence ? tmo(AI.ask(gramCardPrompt(msg, sentence), { json: true, tier: AI.tiers()[1] }), 60000) : null,
        s.autoFixReadings !== false && kanaLines.length ? tmo(AI.kana(kanaLines.map(x => x.ws.map(w => w.surface).join(''))), 60000) : null,
      ]).then(r => { gai = r[2] && typeof r[2] === 'object' ? r[2] : null; kana = Array.isArray(r[3]) ? r[3] : null; return r; });
      if (ai && typeof ai !== 'object') ai = null;
    }
    // 0.50.0 (his ask: 放っておけ made a 放つ card, そこに立て a 立てる card): Claude says which word it really is; a different
    // one replaces the splitter's pick (meaning, reading, pitch, audio) and the blank covers all of it (放っておけ)
    const wcx = kind === 'word' && !isLine && !isGram ? AI.wordCheck(ai, lookFor) : null;
    if (wcx) {
      rows = (await DictDB.lookup([wcx.word, wcx.reading].filter(Boolean)).catch(() => [])).filter(r => r.e === wcx.word);
      ja = rows.filter(r => r.kind === 'ja').slice(0, 2); en = rows.filter(r => r.kind !== 'ja').slice(0, 2);
      const reading = wcx.reading || (rows[0] && rows[0].r ? JP.kataToHira(rows[0].r) : '');
      const verb = /[うくすつぬむるぐぶ]$/.test(wcx.word) && /動詞/.test(msg.pos || '');
      msg = { ...msg, word: wcx.word, reading, pos: verb ? '動詞' : (/^[\u3040-\u309f]+$/.test(wcx.word) && !verb ? '' : msg.pos), wasWord: lookFor };
      word = lookFor = wcx.word;
      if (ai) delete ai.definition_en; // it translated the wrong word's dictionary entry
      if (ai && fromJa()) {
        const d = await Promise.race([AI.translateDef(wcx.word, jaDefOf()).catch(() => null), new Promise(r => setTimeout(() => r(null), 20000))]);
        if (d) { ai.definition_en = d.text; if (d.core) ai.meaning_core = d.core; }
      }
      const ws = Array.isArray(msg.words) ? msg.words : [], k0 = (msg.target || [])[0];
      if (wcx.surface && ws.length && k0 >= 0) {
        const text = ws.map(w => w.surface).join(''), hs = ws.slice(0, k0).map(w => w.surface).join('').length, he = hs + ws[k0].surface.length;
        for (let a = text.indexOf(wcx.surface); a >= 0; a = text.indexOf(wcx.surface, a + 1)) {
          if (a >= he || a + wcx.surface.length <= hs) continue;
          const b = a + wcx.surface.length, t = []; let p = 0;
          ws.forEach((w, k) => { const e = p + w.surface.length; if (e > a && p < b) t.push(k); p = e; });
          msg.target = t; break;
        }
      }
    }
    // the kana fixes the words the parser read wrong (生 せい → う), and the card word's reading with it (なる → うむ);
    // rubyKeys give the same furigana to those words in the breakdown and notes; the main line's fixes go back to
    // Kotoba Web (kana in the answer) so its subtitles show them too
    const rubyKeys = [], kanaFixes = {};
    if (kana) {
      msg = { ...msg, before: (msg.before || []).slice(), after: (msg.after || []).slice() };
      for (let j = 0; j < kanaLines.length; j++) {
        const x = kanaLines[j], fx = kana[j] ? JP.kanaFix(x.ws, kana[j]) : null;
        if (!fx || !fx.length) continue;
        const main = x.at === 'main', at = new Map(fx.map(f => [f.k, f.reading])), ws = [], map = [];
        let target = main ? new Set(msg.target || []) : null;
        for (let k = 0; k < x.ws.length; k++) {
          const w = x.ws[k];
          map[k] = ws.length;
          if (!at.has(k)) { ws.push(w); continue; }
          let reading = at.get(k), surface = w.surface, end = k, br = null, vb = null;
          // the parser cut a verb in two (生 + ん + で + ない): the verb whose reading the kana starts with (生む うむ), one word again
          if (w.content) vb = await verbFromSplit(w.surface, reading, (x.ws[k + 1] || {}).surface);
          if (vb) {
            end = JP.splitVerbEnd(x.ws, k);
            surface = x.ws.slice(k, end + 1).map(y => y.surface).join('');
            reading += x.ws.slice(k + 1, end + 1).map(y => JP.kataToHira(y.reading || y.surface)).join('');
            br = vb.reading;
          }
          const head = main && !isLine && !isGram && target.has(k) && !!w.content;
          if (!br && w.content) br = JP.shiftReading(w.surface, head && kind === 'word' ? lookFor : (w.base || w.surface), reading);
          rubyKeys.push(...JP.rubyKeys(surface, reading, (x.ws[end + 1] || {}).surface));
          ws.push({ ...w, surface, reading, furi: [[surface, reading]], fix: true, ...(vb ? { base: vb.word, pos: '動詞', pd: '自立' } : {}), ...(br ? { baseReading: br } : {}) });
          if (head && kind === 'word' && br) msg.reading = br;
          if (main) kanaFixes[surface] = { reading, baseReading: br || '', ...(vb ? { base: vb.word, at: x.ws.slice(0, k).map(y => y.surface).join('').length } : {}) };
          for (let m = k + 1; m <= end; m++) map[m] = ws.length - 1;
          k = end;
        }
        if (main) { msg.words = ws; msg.target = [...new Set([...target].map(k => map[k]))]; } else msg[x.at][x.k] = ws;
      }
    }
    // the Reading must be a reading of the Word: if the dictionary knows the word only with another one, use that
    if (single && msg.reading && lookFor) {
      const known = [...new Set(rows.filter(r => r.e === lookFor && r.r).map(r => JP.kataToHira(r.r)))];
      if (known.length === 1 && known[0] !== JP.kataToHira(msg.reading)) msg = { ...msg, reading: known[0] };
    }
    // 0.56.0: example sentences, written while the card's audio and furigana are made
    const exN = Math.min(2, Math.max(0, +(s.cardExamples == null ? 2 : s.cardExamples) || 0));
    const exP = exN && !isLine && !isGram && word && (s.aiMode || 'companion') !== 'off' && String(msg.plain || '')
      ? Promise.race([examplesFor(word, kind === 'chunk' ? '' : (msg.reading || ''), String((kind === 'word' && AI.meanings(ai).core) || msg.meaning || (ai && ai.meaning_here) || ''), String(msg.plain), s.furiganaCards !== false, exN).catch(() => ''), new Promise(r => setTimeout(() => r(''), 60000))])
      : null;
    const gram = isGram ? gramFix(msg, gai) : null; // {name, level, meaning, target, here, note, examples, fixed}
    if (gram) { msg = { ...msg, word: gram.name, meaning: gram.meaning, target: gram.target }; word = gram.name; }
    const esc = JP.esc;
    const furiOn = s.furiganaCards !== false;
    // Furigana like Kotoba Mine's own cards. This service worker has no tokenizer, so Kotoba Manga
    // (which has kuromoji) splits the Japanese parts for us; without it the text stays plain.
    const jpRuns = new Set();
    const RUN = /([\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf々〆ヶー]+)/;
    const collect = str => String(str || '').split(RUN).forEach((part, k) => { if (k % 2 && JP.hasKanji(part)) jpRuns.add(part); });
    const ruby = w => (w.furi && w.furi.length && !w.fix ? w.furi : [[w.surface, w.reading]]).map(([t, r]) => JP.rubyFor(t, r)).join('');
    const runHTML = new Map();
    const furiText = str => String(str || '').split(RUN).map((part, k) => k % 2 && runHTML.has(part) ? runHTML.get(part) : esc(part)).join('');
    const firstEn = () => {
      if (!en.length) return '';
      const txt = DictDB.toText(en[0].g).split('\n').map(x => x.trim()).filter(Boolean);
      let f = txt.find(x => /[a-z]/i.test(x) && !/^[\[(（]/.test(x)) || txt[0] || '';
      f = f.replace(/^\d+[.)]\s*/, '').split(/[;；]/)[0].replace(/\(.*?\)/g, '').trim();
      return f;
    };
    const meaning = isLine ? '' : String(msg.meaning || (ai && ai.meaning_here) || firstEn() || '').trim();
    const hint = isLine ? '' : s.clozeHint === 'english' ? AI.formHint(ai && ai.hint) || AI.shortHint(isGram ? '' : AI.chunkHint(bd0, hiddenText()), meaning) : s.clozeHint === 'reading' ? (msg.reading || '') : '';
    const bd = bd0;
    const jaText = r => DictDB.toText(r.g);
    if (furiOn) {
      if (gram) [gram.here, gram.note, ...gram.examples.flatMap(x => x.bits)].forEach(collect);
      [msg.meaning, bd && bd.nuance, ...ja.map(jaText), ai && ai.meaning_here, ai && ai.note, ai && ai.definition_en, ai && ai.set_phrase, ai && ai.set_phrase_meaning].forEach(collect);
      if (bd) (bd.chunks || []).forEach(c => { collect(c.chunk); collect(c.meaning); collect(c.explanation); (c.parts || []).forEach(collect); collect(c.lit); collect(c.gram); if (c.pattern) [c.pattern.name, c.pattern.use, ...(c.pattern.variants || []), c.pattern.example].forEach(collect); });
      if (jpRuns.size) {
        const list = [...jpRuns];
        const r = await chrome.runtime.sendMessage(KMG_ID, { type: 'mm-furi', texts: list }).catch(() => null);
        if (r && r.words) list.forEach((t, i) => { if (r.words[i]) runHTML.set(t, JP.patchRuby(r.words[i].map(ruby).join(''), rubyKeys)); });
      }
    }
    // a line: furigana + pitch colours on content words, like cardLineHTML in the player
    const lineHTML = (words, tset) => {
      let html = '';
      words.forEach((w, k) => {
        const p = w.content ? JP.pitchFor(w.base || w.surface, w.baseReading || w.reading, w.pos) : null;
        const txt = furiOn ? ruby(w) : esc(w.surface);
        const span = s.colorCards !== false && p && p.pattern ? `<span class="pa-${p.pattern}">${txt}</span>` : txt;
        const inT = tset && tset.has(k), open = inT && !tset.has(k - 1), close = inT && !tset.has(k + 1);
        html += (open ? '{{c1::' : '') + span + (close ? (hint ? '::' + hint.replace(/[:{}]/g, '') : '') + '}}' : '');
      });
      return html;
    };
    let text;
    if (Array.isArray(msg.words) && msg.words.length) {
      text = lineHTML(msg.words, isLine ? null : new Set(msg.target || []));
      if (isLine) text = `{{c1::${text}}}`;
      else if (!text.includes('{{c1::')) text += ` ({{c1::${esc(word)}${hint ? '::' + hint.replace(/[:{}]/g, '') : ''}}})`;
    } else {
      text = String(msg.text || '');
      if (!/\{\{c1::/.test(text)) text = `{{c1::${text || esc(word)}}}`;
      if (hint) text = text.replace(/\{\{c1::([\s\S]*?)\}\}/g, (_, t) => `{{c1::${t}::${hint.replace(/[:{}]/g, '')}}}`);
    }
    if (gram) text = text.replace(/\{\{c1::([\s\S]*?)(::[^}]*)?\}\}/, (_, t, h) => `{{c1::<span class="km-gram">${t}</span>${h || ''}}}`); // the grammar part stands out on the back
    // context lines around it (Kotoba Manga sends the ones you asked for in its settings)
    const ctx = list => (Array.isArray(list) ? list : []).filter(ws => Array.isArray(ws) && ws.length).map(ws => `<span class="km-ctx">${lineHTML(ws, null)}</span>`);
    const sentence = [...ctx(msg.before), text, ...ctx(msg.after)].join('<br>');
    const unCloze = front => sentence.replace(/\{\{c1::([\s\S]*?)(?:::([^}]*))?\}\}/g, (_, t) => `<span class="km-target">${front ? t.replace(/<rt>[\s\S]*?<\/rt>/g, '') : t}</span>`);
    const p = single && word ? JP.pitchFor(lookFor, msg.reading, msg.pos) : null;
    const reading = (p && p.reading) || msg.reading || '';
    const base = `kotobamine_${Date.now()}`;
    const b64 = async blob => { const b = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(bin); };
    let picture = '';
    if (msg.picture && /^data:image\//.test(msg.picture)) {
      const ext = /^data:image\/png/.test(msg.picture) ? 'png' : 'jpg';
      await Anki.storeMedia(`${base}.${ext}`, msg.picture.split(',')[1]);
      picture = `<img src="${base}.${ext}">`;
    }
    // the line's voice (16-bit WAV from Kotoba Manga) → MP3, like the player's sentence audio
    let audio = '';
    if (msg.audio && /^data:audio\/wav/.test(msg.audio)) {
      const bin = Uint8Array.from(atob(msg.audio.split(',')[1]), c => c.charCodeAt(0)), d = new DataView(bin.buffer);
      const sr = d.getUint32(24, true), n = (bin.length - 44) >> 1, f32 = new Float32Array(n);
      for (let i = 0; i < n; i++) f32[i] = d.getInt16(44 + i * 2, true) / 32768;
      let blob; try { blob = Clipper.encodeMp3(f32, sr); } catch { blob = null; }
      if (blob) { await Anki.storeMedia(`${base}.mp3`, await b64(blob)); audio = `[sound:${base}.mp3]`; }
      else { await Anki.storeMedia(`${base}.wav`, msg.audio.split(',')[1]); audio = `[sound:${base}.wav]`; }
    }
    let wordSound = '', wordAudioHTML = '';
    if (s.wordAudio && single && word && !isGram) {
      const vv = (s.pitchAudio || 'voicevox') === 'voicevox' ? (s.voicevoxUrl || 'http://127.0.0.1:50021') : null;
      const r = await WordAudio.get(lookFor, reading, p ? p.accent : null, { voicevoxUrl: vv, speaker: +(s.voicevoxSpeaker || 2) }).catch(() => null);
      if (r && r.blob) {
        await Anki.storeMedia(`${base}_word.mp3`, await b64(r.blob));
        wordSound = `[sound:${base}_word.mp3]`;
        wordAudioHTML = `<span class="km-pa"><audio src="${base}_word.mp3" preload="none"></audio><button class="km-btn" onclick="var a=this.previousElementSibling;a.currentTime=0;a.play();return false;">▶ ${esc(lookFor)}（${esc(reading)}）</button></span>`;
      }
    }
    let bdHTML = '';
    if (bd) {
      const forms = c => typeof Forms !== 'undefined' ? Forms.deep(c, furiText, 'km-form', true) : ''; // named forms + the AI's Parts / Pattern (0.43)
      const hi = c => kind === 'chunk' ? c.chunk === word : c.chunk && c.chunk.includes(msg.surface || word || '\u0000');
      if (bd.literal) bdHTML += `<div class="km-bd-lit">${esc(bd.literal)}</div>`;
      if (bd.chunks && bd.chunks.length) bdHTML += '<ol class="km-bd">' + bd.chunks.map(c => `<li${hi(c) ? ' class="km-bd-target"' : ''}><b>${furiText(c.chunk)}</b> <span class="km-bd-m">${furiText(c.meaning)}</span>${c.explanation ? `<div class="km-bd-x">${furiText(c.explanation)}</div>` : ''}${forms(c)}</li>`).join('') + '</ol>';
      if (bd.nuance) bdHTML += `<div class="km-bd-nu">${furiText(bd.nuance)}</div>`;
    }
    const freq = word ? await DictDB.freqOf(lookFor, reading).catch(() => []) : [];
    // 0.56.0: the word in general on top, then HERE: (the set phrase that makes this meaning, 机を並べる)
    const mn = AI.meanings(ai), coreTxt = mn.core || firstEn();
    const hereHTML = isLine || isGram || kind !== 'word' ? '' : mn.phrase ? `<span class="km-here-ph">${furiText(mn.phrase)}</span> <span class="km-here-k">set phrase</span>= ${furiText(mn.phraseMeaning)}`
      : (msg.meaning || mn.here) && String(msg.meaning || mn.here).toLowerCase() !== String(coreTxt).toLowerCase() ? furiText(msg.meaning || mn.here) : '';
    const fields = {
      Text: [...ctx(msg.before), text, ...ctx(msg.after)].join('<br>'), Sentence: unCloze(false), SentenceFront: unCloze(true), Hint: esc(hint), WordMeaning: esc(isLine ? '' : (kind === 'word' && (mn.core || firstEn())) || meaning), MeaningHere: hereHTML, WordSound: wordSound,
      Frequency: freq.filter(f => f.rank != null).map(f => `${String(f.dict).replace(/[_\s]?v?\d.*$/i, '')} ${f.mode === 'occurrence-based' ? '' : '#'}${Math.round(f.rank).toLocaleString()}`).join(' · '),
      Word: esc(word), Reading: esc(reading),
      PitchPattern: p ? `${JP.PATTERN_LABEL[p.pattern]} [${p.accent}]` : '',
      PitchGraph: p ? `<span class="pa-${p.pattern}">${JP.pitchGraphHTML(p.reading, p.accent)}</span>` : esc(word),
      MeaningJA: ja.map(r => furiText(jaText(r)).replace(/\n/g, '<br>')).join('<hr>'), MeaningEN: (ai && ai.definition_en ? `<div>${furiText(String(ai.definition_en)).replace(/\n/g, '<br>')}</div>` + (en.length && !fromJa() ? '<hr>' : '') : '') + (fromJa() && ai && ai.definition_en ? [] : en).map(r => esc(DictDB.toText(r.g)).replace(/\n/g, '<br>')).join('<hr>'),
      SentenceEN: esc(msg.translation || (bd && bd.translation) || ''), AIExplanation: furiText(msg.meaning || (ai ? [ai.meaning_here, ai.note].filter(Boolean).join(' — ') : (() => { const c = bd && !isLine ? (bd.chunks || []).find(c => c.chunk && c.chunk.includes(msg.surface || word)) : null; return c ? c.meaning + (c.explanation ? ' — ' + c.explanation : '') : ''; })())),
      WordAudio: wordAudioHTML, PitchAudio: '', Breakdown: bdHTML, Picture: picture, Audio: audio,
      Source: esc(msg.source || 'Game'), Timestamp: esc(new Date().toLocaleString()),
    };
    if (exP) fields.Examples = (await exP) || '';
    if (gram) Object.assign(fields, { // the grammar point on the back: its name and level, what it does here, 1–2 simple examples
      PitchGraph: `<span class="km-gram-name">${esc(gram.name)}</span>`, Reading: '', PitchPattern: esc(gram.level ? gram.level + ' grammar' : 'Grammar'),
      AIExplanation: `<div class="km-gram-pt"><b>${esc(gram.name)}</b>${gram.meaning ? ' — ' + esc(gram.meaning) : ''}</div>` +
        (gram.here ? `<div>${furiText(gram.here)}</div>` : '') + (gram.note ? `<div class="km-bd-x">${furiText(gram.note)}</div>` : '') +
        (typeof CureDolly !== 'undefined' ? CureDolly.linkHTML(gram.name, 'km-cd', 2) : ''), // 📺 the Cure Dolly lesson(s) for it
      Examples: gram.examples.map(x => `<div class="km-ex km-gex"><div>${x.bits.map((b, k) => k === 1 ? `<span class="km-gram">${furiText(b)}</span>` : furiText(b)).join('')}</div><div class="km-gex-en">${esc(x.en)}</div></div>`).join(''),
    });
    // every card type you turned on, if this card has what it needs (no voice → no listening cards)
    const can = { cloze: () => true, listenCloze: () => !!audio, listen: () => !!audio, word: () => !isLine && !!word, production: () => !!fields.SentenceEN,
      pitch: () => !!fields.PitchPattern && !!wordSound, wordListen: () => !isLine && !!wordSound };
    const on = Object.keys(Anki.TYPES).filter(t => !Anki.TYPES[t].hidden && s['ct_' + t]);
    // own = a sentence you made in Kotoba Builder: the part you filled in is the blank; no word cards, you know the words
    let types = isGram ? ['cloze'] : isOwn ? ['cloze', ...on.filter(t => t === 'production' && can[t]())] : on.filter(t => can[t] && can[t]());
    const skipped = isGram || isOwn ? [] : on.filter(t => !types.includes(t)).map(t => Anki.TYPES[t].label.split(' (')[0]);
    if (!types.length) types = ['cloze'];
    const tags = [...String(s.tags || '').split(/\s+/).filter(Boolean), isOwn ? 'km-own' : 'km-game'];
    const made = [], failed = [], names = [];
    for (const t of types) {
      const T = Anki.TYPES[t];
      const deck = isGram ? ((s.ctDeck_grammar || '').trim() || `${s.deck}::Grammar`) : isOwn ? `${s.deck}::My Sentences` : (s['ctDeck_' + t] || '').trim() || (T.deck ? `${s.deck}::${T.deck}` : s.deck);
      try {
        await Anki.ensureModel(t); await Anki.ensureDeck(deck);
        made.push(await Anki.addNote(deck, Anki.fieldsFor(t, fields), [...tags, 'km-' + t, ...(isGram ? ['km-grammar'] : [])], t)); names.push(T.label.split(' (')[0]);
      } catch (e) { failed.push(T.label.split(' (')[0] + ': ' + Anki.explainError(e.message)); }
    }
    if (!made.length) return { error: failed.join(' · ') || 'No card made.' };
    if (word && kind !== 'chunk' && !isGram) await Migaku.markMined(lookFor).catch(() => {});
    return { ok: true, made: made.length, ids: made, types: names, skipped, failed, audio: !!audio, mined: kind !== 'chunk' && !isGram ? lookFor : '', kana: kanaFixes,
      ...(gram ? { grammar: { name: gram.name, fixed: gram.fixed, examples: gram.examples.length, checked: !!gai } } : {}) };
  }

  // ---------- 0.48: grammar points in a video's lines, for Kotoba Web's Mine tab ----------
  // Patterns (js/grammar.js) give an instant list; "Check with AI" asks Claude once per video which points
  // each line really uses and saves it (storage.local grammarAI[key]). Hits are [line, start, end] in the line's text.
  const gPoint = g => ({ id: g.id, level: g.level, name: g.name, meaning: g.meaning, order: g.order });
  function gSpan(text, re) { // the pattern's match in the line, offsets in the original text (patterns run without spaces)
    const map = []; let t = '';
    for (let i = 0; i < text.length; i++) if (!/\s/.test(text[i])) { map.push(i); t += text[i]; }
    const m = new RegExp(re.source, re.flags.replace('g', '')).exec(t); if (!m) return null;
    const a = m.index, b = m.index + Math.max(1, m[0].length);
    return [map[a] ?? 0, (map[b - 1] ?? text.length - 1) + 1];
  }
  async function grammarFor(msg) {
    const lines = (msg.lines || []).map(String).slice(0, 3000), key = String(msg.key || '');
    const st = await chrome.storage.local.get(['grammarKnown', 'grammarAI']);
    const saved = key && (st.grammarAI || {})[key];
    const byId = new Map(Grammar.list.map(g => [g.id, g])), out = new Map();
    const add = (g, i, s, e) => { let p = out.get(g.id); if (!p) out.set(g.id, p = { ...gPoint(g), hits: [] }); if (!p.hits.some(h => h[0] === i)) p.hits.push([i, s, e]); };
    if (saved && saved.n === lines.length) {
      for (const [id, i, s, e] of saved.hits) { const g = byId.get(id); if (g && lines[i] != null) add(g, i, s, e); }
    } else {
      lines.forEach((text, i) => { for (const g of Grammar.list) { const sp = g.re.test(text.replace(/\s/g, '')) && gSpan(text, g.re); if (sp) add(g, i, sp[0], sp[1]); } });
    }
    return { points: [...out.values()].sort((a, b) => a.order - b.order), known: st.grammarKnown || [], ai: !!(saved && saved.n === lines.length), at: saved ? saved.at : 0 };
  }
  function grammarPrompt(lines, from) {
    const names = Grammar.LEVELS.map(lv => lv + ': ' + Grammar.list.filter(g => g.level === lv).map(g => g.name).join(' | ')).join('\n');
    return `You mark JLPT grammar points in Japanese subtitle lines.

Grammar points (use these names exactly, level first):
${names}

Lines:
${lines.map((t, k) => (from + k) + '\t' + t).join('\n')}

For every line, list each grammar point from the list that the line really uses (not just the same letters, e.g. も inside a word is not the particle). Skip a point if you are unsure. "text" is the shortest exact piece of the line that shows it.
Answer with JSON only: {"hits":[{"line":12,"point":"N4: てしまう","text":"ちゃった"}]}`;
  }
  async function grammarAI(msg) {
    const lines = (msg.lines || []).map(String).slice(0, 3000), key = String(msg.key || '');
    if (!lines.length || !key) return { error: 'No lines.' };
    AI.configure(await aiSettings());
    const byName = new Map(Grammar.list.map(g => [g.level + ': ' + g.name, g])), hits = [], seen = new Set();
    const SIZE = 40, parts = [];
    for (let i = 0; i < lines.length; i += SIZE) parts.push(i);
    let failed = 0, err = '';
    for (let n = 0; n < parts.length; n += 3) await Promise.all(parts.slice(n, n + 3).map(async from => {
      const chunk = lines.slice(from, from + SIZE);
      let r = null; try { r = await AI.ask(grammarPrompt(chunk, from), { json: true, tier: AI.tiers()[1] }); } catch (e) { err = e.message; }
      if (!r || !Array.isArray(r.hits)) { failed++; return; }
      for (const h of r.hits) {
        const i = +h.line, g = byName.get(String(h.point || '').trim()); if (!g || !(i >= from && i < from + chunk.length)) continue;
        const text = lines[i], piece = String(h.text || ''), at = piece ? text.indexOf(piece) : -1;
        const sp = at >= 0 ? [at, at + piece.length] : gSpan(text, g.re) || [0, 0];
        const k = g.id + '|' + i; if (seen.has(k)) continue; seen.add(k); hits.push([g.id, i, sp[0], sp[1]]);
      }
    }));
    if (failed === parts.length) return { error: err || 'The AI did not answer.' };
    const all = (await chrome.storage.local.get('grammarAI')).grammarAI || {};
    delete all[key]; all[key] = { n: lines.length, at: Date.now(), hits, partial: failed > 0 };
    const ks = Object.keys(all); while (ks.length > 60) delete all[ks.shift()];
    await chrome.storage.local.set({ grammarAI: all });
    return { ...(await grammarFor(msg)), partial: failed > 0 };
  }
  async function grammarKnow(msg) {
    const set = new Set((await chrome.storage.local.get('grammarKnown')).grammarKnown || []);
    if (msg.known) set.add(String(msg.id)); else set.delete(String(msg.id));
    await chrome.storage.local.set({ grammarKnown: [...set] });
    return { ok: true, known: [...set] };
  }

  // 1.24.1 (his ask): before a grammar card goes to Anki the AI checks it: does the line really use this point (else which
  // one), the exact piece that shows it (that's what gets hidden + highlighted), what it does here, and 1–2 simple examples.
  function gramCardPrompt(msg, sentence) {
    const names = Grammar.LEVELS.map(lv => lv + ': ' + Grammar.list.filter(g => g.level === lv).map(g => g.name).join(' | ')).join('\n');
    const guess = Array.isArray(msg.words) ? (msg.target || []).map(k => (msg.words[k] || {}).surface || '').join('') : '';
    return `A learner is making a flashcard for a Japanese grammar point found in this subtitle line.

Line: ${sentence}
Grammar point: ${msg.level ? msg.level + ': ' : ''}${msg.word}${msg.meaning ? ' (' + msg.meaning + ')' : ''}
Part we think shows it: ${guess || '(unknown)'}

Grammar point names (level first):
${names}

Check it and fix any mistake:
- "uses": does the line really use this point? If not, "point" = the name from the list that the hidden part really shows (exactly as written above), else "".
- "part": the shortest exact piece of the line (copy it letter for letter) that shows the grammar, without the word it attaches to when possible.
- "here": what it does in this line, one short English sentence.
- "note": how it's built here (e.g. 食べ + てしまう → 食べちゃった, casual), short; "" if obvious.
- "examples": 1 or 2 NEW very simple everyday sentences (N5 words, under 15 characters each) that use this point, with "part" = the exact piece showing it and "en" = a simple English translation.
Answer with JSON only: {"uses":true,"point":"","part":"…","here":"…","note":"…","examples":[{"ja":"…","part":"…","en":"…"}]}${typeof CureDolly !== 'undefined' ? '\n\nHow "here" and "note" explain it:\n' + CureDolly.STYLE : ''}`;
  }
  function gramFix(msg, a) {
    const byName = new Map(Grammar.list.map(g => [g.level + ': ' + g.name, g]));
    let name = String(msg.word || ''), level = String(msg.level || ''), meaning = String(msg.meaning || ''), target = msg.target || [], fixed = [];
    if (!level) { const g = Grammar.list.find(g => g.name === name); if (g) level = g.level; }
    if (a && a.uses === false && byName.has(String(a.point || '').trim())) {
      const g = byName.get(String(a.point).trim());
      if (g.name !== name) { name = g.name; level = g.level; meaning = g.meaning; fixed.push('point'); }
    }
    const ws = Array.isArray(msg.words) ? msg.words : [], part = a ? String(a.part || '').trim() : '';
    if (part && ws.length) { // map the AI's piece onto the line's words
      const starts = []; let all = '';
      ws.forEach(w => { starts.push(all.length); all += w.surface || ''; });
      const at = all.indexOf(part);
      if (at >= 0) {
        const t = ws.map((w, k) => starts[k] < at + part.length && starts[k] + (w.surface || '').length > at ? k : -1).filter(k => k >= 0);
        if (t.length && t.join() !== target.join()) { target = t; fixed.push('part'); }
      }
    }
    const examples = (a && Array.isArray(a.examples) ? a.examples : []).slice(0, 2).map(x => {
      const ja = String((x && x.ja) || '').trim(), p = String((x && x.part) || '').trim(), en = String((x && x.en) || '').trim();
      const i = p ? ja.indexOf(p) : -1;
      return ja ? { ja, en, bits: i >= 0 ? [ja.slice(0, i), p, ja.slice(i + p.length)] : [ja] } : null;
    }).filter(Boolean);
    return { name, level, meaning, target, here: a ? String(a.here || '') : '', note: a ? String(a.note || '') : '', examples, fixed };
  }

  // The card types / decks every mine uses (Settings › Cards in the player), for Kotoba Manga's Cards menu.
  async function cardTypes() {
    const s = { deck: 'Kotoba Mine', ct_cloze: true, ct_listenCloze: true, ...((await chrome.storage.local.get('settings')).settings || {}) };
    Anki.setUrl(s.ankiUrl || 'http://127.0.0.1:8765');
    const decks = await Anki.invoke('deckNames').catch(() => null);
    return { deck: s.deck, decks, types: Object.keys(Anki.TYPES).filter(t => !Anki.TYPES[t].hidden).map(t => ({ id: t, label: Anki.TYPES[t].label, on: !!s['ct_' + t],
      deck: (s['ctDeck_' + t] || '').trim(), defaultDeck: Anki.TYPES[t].deck ? `${s.deck}::${Anki.TYPES[t].deck}` : s.deck, needsAudio: t === 'listen' || t === 'listenCloze' })) };
  }
  // settings / wordFixes are read, changed and written back: one change at a time so quick clicks don't undo each other
  let saveQ = Promise.resolve();
  const oneAtATime = fn => (saveQ = saveQ.then(fn, fn));
  function setCardTypes(patch) {
    const ok = Object.keys(patch || {}).filter(k => /^ct(Deck)?_[a-zA-Z]+$/.test(k));
    if (!ok.length) return { ok: true };
    return oneAtATime(async () => {
      const s = (await chrome.storage.local.get('settings')).settings || {};
      for (const k of ok) s[k] = /^ctDeck_/.test(k) ? String(patch[k] || '').slice(0, 200) : !!patch[k];
      await chrome.storage.local.set({ settings: s });
      return { ok: true };
    });
  }
  // Reading fixes (Fix readings in the player): everywhere, per show (here: per game), per line
  async function fixes(show) {
    const F = (await chrome.storage.local.get('wordFixes')).wordFixes || {};
    return { global: F.global || {}, show: (F.shows || {})[show] || {}, lines: F.lines || {} };
  }
  function saveFix(msg) { return oneAtATime(() => saveFix1(msg)); }
  async function saveFix1({ surface, fix, scope, show, line }) {
    if (!surface || !fix || !fix.reading) return { error: 'Nothing to fix.' };
    const F = (await chrome.storage.local.get('wordFixes')).wordFixes || { global: {}, shows: {} };
    F.global = F.global || {}; F.shows = F.shows || {}; F.lines = F.lines || {};
    const clean = { reading: String(fix.reading), kind: fix.kind === 'name' ? 'name' : 'word', meaning: String(fix.meaning || '') };
    if (fix.base) Object.assign(clean, { base: fix.base, baseReading: fix.baseReading || '', pos: fix.pos || '' });
    if (scope === 'global') F.global[surface] = clean;
    else if (scope === 'line' && line) (F.lines[line] = F.lines[line] || {})[surface] = clean;
    else (F.shows[show || 'game'] = F.shows[show || 'game'] || {})[surface] = clean;
    await chrome.storage.local.set({ wordFixes: F });
    return { ok: true };
  }

  // Kotoba Manga (bettermelon, 0.46): Japanese subtitles for one episode from Jimaku with your Jimaku key.
  // The show is found by its AniList number (bettermelon's address has it), else by its title. Answers the
  // best file's text and the episode's other files (pick one with msg.file). Show + file lists kept a day.
  async function jimakuSubs(msg) {
    const key = (await chrome.storage.local.get('jimakuKey')).jimakuKey;
    if (!key) return { error: 'Add your Jimaku API key in Kotoba Mine first (Find subtitles online → Jimaku API key).', noKey: true };
    const ep = +msg.ep || null, anilist = +msg.anilist || null, titles = (msg.titles || []).map(String).filter(t => t.length > 1).slice(0, 4);
    const memo = (await chrome.storage.local.get('jimakuEp')).jimakuEp || {}, mk = (anilist || titles[0] || '') + ':' + ep;
    let hit = memo[mk] && Date.now() - memo[mk].at < 864e5 ? memo[mk] : null;
    if (!hit) {
      let entry = null;
      const cat = await SubSearch.catalog(key);
      if (anilist && cat.full) entry = cat.list.find(e => e.anilist === anilist) || null;
      for (const t of titles) {
        if (entry) break;
        const r = await SubSearch.findShows(t, key).catch(() => null), list = (r && r.list) || [];
        entry = (anilist && list.find(e => e.anilist === anilist)) || list.find(e => [e.title, e.romaji, e.ja].some(x => String(x).toLowerCase() === t.toLowerCase())) || (anilist ? null : list[0]) || null;
      }
      if (!entry) return { error: 'Jimaku has no subtitles for this show.', none: true };
      let files = await SubSearch.jimakuFiles(entry.id, ep, key).catch(() => []);
      if (!files.length && ep) files = (await SubSearch.jimakuFiles(entry.id, null, key)).filter(f => /\.zip$/i.test(f.name)); // only season packs
      files = files.filter(f => /\.(srt|ass|ssa|vtt|zip)$/i.test(f.name));
      hit = { at: Date.now(), entry: { id: entry.id, title: entry.title }, files: files.map(f => ({ name: f.name, url: f.url })) };
      for (const k of Object.keys(memo)) if (Date.now() - memo[k].at > 864e5) delete memo[k];
      memo[mk] = hit; await chrome.storage.local.set({ jimakuEp: memo });
    }
    if (!hit.files.length) return { error: `Jimaku has ${hit.entry.title} but no file for episode ${ep}.`, none: true, entry: hit.entry };
    // single files for this episode; a season pack is opened and its file for this episode taken
    const score = n => (/\.srt$/i.test(n) ? 3 : /\.ass$/i.test(n) ? 2 : 1) - (/\b(cc|sdh)\b|\[cc\]/i.test(n) ? 0.5 : 0);
    let opts = hit.files.filter(f => !/\.zip$/i.test(f.name)), packFiles = null;
    if (!opts.length) {
      packFiles = [];
      for (const z of hit.files.slice(0, 2)) { try { packFiles.push(...await SubSearch.fetchFiles(z.url, z.name)); } catch {} }
      packFiles = packFiles.filter(f => !ep || Folders.parseEp(f.name).ep === ep);
      opts = packFiles.map(f => ({ name: f.name }));
    }
    if (!opts.length) return { error: `Jimaku has ${hit.entry.title} but no file for episode ${ep}.`, none: true, entry: hit.entry };
    const sorted = opts.slice().sort((a, b) => score(b.name) - score(a.name)), pick = sorted.find(f => f.name === msg.file) || sorted[0];
    const file = packFiles ? packFiles.find(f => f.name === pick.name) : (await SubSearch.fetchFiles(pick.url, pick.name))[0];
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (/\uFFFD/.test(text.slice(0, 4000))) try { text = new TextDecoder('shift_jis').decode(buf); } catch {}
    return { ok: true, entry: hit.entry, name: pick.name, files: sorted.map(f => f.name), text };
  }

  async function handle(msg) {
    switch (msg && msg.type) {
      case 'km-hello': return { ok: true, version: chrome.runtime.getManifest().version };
      case 'km-known': return known();
      case 'km-freq': { // 0.41: frequency ranks of words (first rank-based frequency list) for Kotoba Manga's YouTube Mine tab levels
        const fd = (await DictDB.freqDicts().catch(() => [])).find(d => d.mode !== 'occurrence-based');
        if (!fd) return { ranks: null, dict: '' };
        const words = (msg.words || []).map(String).slice(0, 5000), m = await DictDB.freqRanks(fd.title, words).catch(() => new Map());
        return { ranks: words.map(w => m.get(w) ?? null), dict: fd.title };
      }
      case 'km-grammar': return grammarFor(msg);
      case 'km-grammar-ai': return msg.fromManga ? grammarAI(msg) : { error: 'not allowed' };
      case 'km-grammar-known': return msg.fromManga ? grammarKnow(msg) : { error: 'not allowed' };
      case 'km-jimaku-subs': return msg.fromManga ? jimakuSubs(msg) : { error: 'not allowed' };
      case 'km-sub-style': { // Kotoba Manga's YouTube subtitles look like the player's: size, height, shadow, dark box
        const s = (await chrome.storage.local.get('settings')).settings || {};
        return { subSize: +s.subSize || 34, subEnSize: +s.subEnSize || 24, subBottom: s.subBottom != null ? +s.subBottom : 7, subShadow: s.subShadow != null ? +s.subShadow : 4, subBox: +s.subBox || 0 };
      }
      case 'km-lookup': return lookup(msg);
      case 'km-audio': return audio(msg);
      case 'km-pitch': { // [[word, reading, verbOrAdj]] -> [pattern|null]
        await pitch();
        return { patterns: (msg.words || []).map(([w, r, va]) => { const p = JP.pitchFor(w, r, va ? '動詞' : '名詞'); return p ? [p.pattern, p.accent] : null; }) };
      }
      case 'km-mark': { const on = await Migaku.setMark(msg.word, msg.status); return { ok: true, on, status: Migaku.exact(msg.word) }; }
      case 'km-builder-words': return msg.fromBuilder ? builderWords() : { error: 'not allowed' };
      case 'km-builder-lines': return msg.fromBuilder ? builderLines(msg) : { error: 'not allowed' };
      case 'km-lesson': return { lessons: CureDolly.find(msg.name).slice(0, 1).map(l => ({ label: CureDolly.label(l), url: l.url })) };
      case 'km-ai': { // Kotoba Web and Kotoba Builder: plain prompt through your Kotoba Mine AI route; grammar = it explains grammar, so Cure Dolly's way
        if (!msg.fromManga && !msg.fromBuilder) return { error: 'not allowed' };
        AI.configure(await aiSettings());
        return { text: await AI.ask(String(msg.prompt || '').slice(0, 20000) + (msg.grammar ? '\n\n' + CureDolly.STYLE : ''), { tier: msg.step === 'translate' ? AI.tiers()[0] : ['quick', 'default', 'complex'].includes(msg.tier) ? msg.tier : 'default' }) };
      }
      case 'km-breakdown': {
        if (!msg.fromManga && !msg.fromBuilder) return { error: 'not allowed' };
        AI.configure(await aiSettings());
        const text = await AI.ask(AI.breakdownPrompt(String(msg.sentence || ''), (msg.before || []).slice(-3), (msg.after || []).slice(0, 3)), { tier: AI.tiers()[1] });
        return AI.parseBreakdown(text);
      }
      case 'km-quick': { // 0.42: just the translation, from a quick model, while the breakdown is still coming
        if (!msg.fromManga) return { error: 'not allowed' };
        AI.configure(await aiSettings());
        return AI.quick(String(msg.sentence || ''), (msg.before || []).slice(-3), (msg.after || []).slice(0, 3), undefined, !!msg.solo);
      }
      case 'km-deep': { // 0.44: Parts + Pattern of one grammar chunk, when it's opened
        if (!msg.fromManga) return { error: 'not allowed' };
        AI.configure(await aiSettings());
        return AI.deep(String(msg.chunk || '').slice(0, 200), String(msg.sentence || '').slice(0, 500), String(msg.name || '').slice(0, 60));
      }
      case 'km-ai-speed': { // 0.42: Settings › AI › Speed, also changed from Kotoba Manga's popup (one setting for both)
        if (!msg.fromManga) return { error: 'not allowed' };
        if (['fastest', 'balanced', 'best'].includes(msg.set)) await oneAtATime(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; s.aiSpeed = msg.set; await chrome.storage.local.set({ settings: s }); });
        const s = await aiSettings();
        return { speed: ['fastest', 'balanced', 'best'].includes(s.aiSpeed) ? s.aiSpeed : 'balanced', mode: s.aiMode };
      }
      case 'km-add-card': { if (msg.fromBuilder) return addCard({ ...msg, own: true }); if (!msg.fromManga) return { error: 'not allowed' }; const r = await addCard({ ...msg, own: false }); if (r && r.ok && typeof Tracker !== 'undefined') Tracker.add(/^YouTube/.test(msg.source || '') ? 'yt.cards' : 'manga.cards', 1); return r; }
      case 'km-track': { // immersion tracker counts from Kotoba Everywhere / Kotoba Manga
        if (typeof Tracker === 'undefined') return { ok: false };
        for (const [k, n] of Object.entries(msg.add || {})) if (Tracker.EXTERNAL.has(k) && Number.isFinite(+n) && +n > 0 && +n < 100000) Tracker.add(k, +n);
        return { ok: true };
      }
      case 'km-card-types': return msg.fromManga ? cardTypes() : { error: 'not allowed' };
      case 'km-card-types-set': return msg.fromManga ? setCardTypes(msg.patch) : { error: 'not allowed' };
      case 'km-undo-card': { // delete the notes the last game card made, and forget the word as mined
        if (!msg.fromManga && !msg.fromBuilder) return { error: 'not allowed' };
        Anki.setUrl(((await chrome.storage.local.get('settings')).settings || {}).ankiUrl || 'http://127.0.0.1:8765');
        await Anki.deleteNotes(msg.ids);
        if (msg.mined) await Migaku.unmarkMined(msg.mined).catch(() => {});
        return { ok: true };
      }
      case 'km-anki-find': case 'km-anki-open': { // 0.40.1: does Anki have notes for this word (Kotoba Mine's or any)? open them in Anki's browser
        const s = (await chrome.storage.local.get('settings')).settings || {};
        if (s.ankiCheck === false) return { off: true };
        Anki.setUrl(s.ankiUrl || 'http://127.0.0.1:8765');
        const r = await Anki.findWord(String(msg.word || '').slice(0, 60));
        const query = r.mine && r.other ? `(${r.mineQuery}) OR ${r.anyQuery}` : r.mine ? r.mineQuery : r.anyQuery;
        if (msg.type === 'km-anki-open') { if (!r.mine && !r.other) return { error: 'No card for this word in Anki' }; await Anki.guiBrowse(query); return { ok: true }; }
        return { mine: r.mine, other: r.other };
      }
      // 0.45.1 (Kotoba Web's dictionary card "Remove from Anki"): Kotoba Mine's own notes for a word, with their decks; delete the ones you pick
      case 'km-anki-notes': case 'km-anki-delete': {
        if (!msg.fromManga) return { error: 'not allowed' };
        const s = (await chrome.storage.local.get('settings')).settings || {};
        Anki.setUrl(s.ankiUrl || 'http://127.0.0.1:8765');
        const word = String(msg.word || '').slice(0, 60); if (!word) return { error: 'No word.' };
        if (msg.type === 'km-anki-delete') { // only Kotoba Mine's notes for this word can be deleted from here
          const r = await Anki.deleteWordNotes(word, msg.ids);
          if (r.deleted && !r.left) await Migaku.unmarkMined(word).catch(() => {}); // no card left: not mined any more
          return { ok: true, ...r };
        }
        const r = await Anki.wordNotes(word);
        return { notes: r.notes, other: r.other };
      }
      case 'km-open-note': {
        if (!msg.fromManga && !msg.fromBuilder) return { error: 'not allowed' };
        Anki.setUrl(((await chrome.storage.local.get('settings')).settings || {}).ankiUrl || 'http://127.0.0.1:8765');
        await Anki.guiBrowseNote(msg.id); return { ok: true };
      }
      case 'km-fixes': return msg.fromManga ? fixes(msg.show) : { error: 'not allowed' };
      case 'km-fix-save': return msg.fromManga ? saveFix(msg) : { error: 'not allowed' };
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
    handle({ ...msg, fromManga: sender.id === KMG_ID, fromBuilder: sender.id === KB_ID }).then(reply, e => reply({ error: String(e && e.message || e) }));
    return true;
  });
  // Tell Kotoba Everywhere when your known words change, so it rebuilds right away.
  let t = null;
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local' || !KNOWN_KEYS.some(k => k in ch)) return;
    clearTimeout(t);
    t = setTimeout(() => { for (const id of KM_FRIENDS) chrome.runtime.sendMessage(id, { type: 'km-changed' }).catch(() => {}); }, 1500);
  });
  return { handle, builderWords }; // builderWords: also for the Verb form drill page (background.js, 0.65.0)
})();
