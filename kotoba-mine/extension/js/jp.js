// Japanese helpers: kana conversion, mora counting, pitch accent lookup and
// rendering, and grouping kuromoji tokens into learner-friendly "words".
'use strict';

const JP = (() => {
  const SMALL = new Set('ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ'.split(''));

  function kataToHira(s) {
    return (s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  }
  function hiraToKata(s) {
    return (s || '').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  }
  function hasKanji(s) { return /[一-鿿㐀-䶿々〆ヶ]/.test(s || ''); }
  function isKana(s) { return /^[぀-ヿー]+$/.test(s || ''); }
  function hasJapanese(s) { return /[぀-ヿ一-鿿々]/.test(s || ''); }

  function morae(kana) {
    const out = [];
    for (const ch of kataToHira(kana)) {
      if (SMALL.has(ch) && out.length) out[out.length - 1] += ch;
      else out.push(ch);
    }
    return out;
  }

  // ---------- pitch accent ----------
  let pitchMap = null;
  async function loadPitch() {
    if (pitchMap) return pitchMap;
    const txt = await (await fetch(chrome.runtime.getURL('data/pitch.tsv'))).text();
    pitchMap = new Map();
    for (const line of txt.split('\n')) {
      const tab = line.indexOf('\t');
      if (tab < 0) continue;
      pitchMap.set(line.slice(0, tab), line.slice(tab + 1));
    }
    return pitchMap;
  }

  // Returns [{reading, accents:[n...]}] for a word, optionally filtered by reading.
  function pitchEntries(word, reading) {
    if (!pitchMap || !word) return [];
    const raw = pitchMap.get(word) || (reading ? pitchMap.get(kataToHira(reading)) : null);
    if (!raw) return [];
    let list = raw.split('|').map(x => {
      const [r, a] = x.split(':');
      return { reading: r, accents: a.split(',').map(Number) };
    });
    if (reading) {
      const h = kataToHira(reading);
      const m = list.filter(e => e.reading === h);
      if (m.length) list = m;
    }
    return list;
  }

  // Migaku colour scheme names.
  function patternName(accent, moraCount, isVerbOrAdj) {
    if (accent == null || isNaN(accent)) return null;
    if (accent === 0) return 'heiban';
    if (isVerbOrAdj) return 'kifuku';
    if (accent === 1) return 'atamadaka';
    if (accent >= moraCount) return 'odaka';
    return 'nakadaka';
  }
  const PATTERN_LABEL = {
    heiban: '平板 heiban', atamadaka: '頭高 atamadaka', nakadaka: '中高 nakadaka',
    odaka: '尾高 odaka', kifuku: '起伏 kifuku'
  };

  // Pitch info for a dictionary form + reading.
  function pitchFor(base, reading, pos) {
    const entries = pitchEntries(base, reading);
    if (!entries.length) return null;
    const e = entries[0];
    const acc = e.accents[0];
    const m = morae(e.reading).length;
    const isVA = pos === '動詞' || pos === '形容詞';
    return { reading: e.reading, accent: acc, accents: e.accents, morae: m,
      pattern: patternName(acc, m, isVA), all: entries };
  }

  // Build a pitch graph as DOM: morae with high/low lines and a drop marker.
  function pitchGraphHTML(reading, accent) {
    const ms = morae(reading);
    let html = '<span class="pg">';
    ms.forEach((mo, i) => {
      const n = i + 1;
      let high;
      if (accent === 0) high = n !== 1;
      else if (accent === 1) high = n === 1;
      else high = n !== 1 && n <= accent;
      if (ms.length === 1 && accent === 0) high = false;
      const drop = accent > 0 && n === accent;
      html += `<span class="pg-m ${high ? 'pg-h' : 'pg-l'}${drop ? ' pg-d' : ''}">${esc(mo)}</span>`;
    });
    if (accent > 0 && accent >= ms.length) html += '<span class="pg-m pg-l pg-tail">&#8203;</span>';
    return html + '</span>';
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- tokens -> words ----------
  const POS_EN = {
    '名詞': 'noun', '動詞': 'verb', '形容詞': 'i-adjective', '副詞': 'adverb', '助詞': 'particle',
    '助動詞': 'auxiliary', '連体詞': 'pre-noun adjectival', '接続詞': 'conjunction', '感動詞': 'interjection',
    '接頭詞': 'prefix', '記号': 'symbol', 'フィラー': 'filler', 'その他': 'other'
  };
  const SUB_EN = {
    '形容動詞語幹': 'na-adjective', 'サ変接続': 'suru-noun', '固有名詞': 'proper noun', '代名詞': 'pronoun',
    '数': 'number', '非自立': 'dependent', '接尾': 'suffix', '副詞可能': 'adverbial noun',
    '格助詞': 'case marker', '係助詞': 'binding particle', '副助詞': 'adverbial particle',
    '終助詞': 'sentence-ending particle', '接続助詞': 'conjunctive particle', '連体化': 'の (attributive)',
    '並立助詞': 'parallel particle', '副助詞／並立助詞／終助詞': 'adverbial/sentence-ending particle'
  };
  const FORM_EN = {
    '基本形': 'dictionary form', '連用形': 'continuative (masu-stem)', '連用タ接続': 'stem before た/て',
    '未然形': 'irrealis (nai-stem)', '仮定形': 'conditional (ba) stem', '命令ｒｏ': 'imperative', '命令ｅ': 'imperative',
    '命令ｉ': 'imperative', '連体形': 'attributive', '未然ウ接続': 'volitional stem', '体言接続': 'before noun',
    '音便基本形': 'euphonic dictionary form', 'ガル接続': 'before がる', '連用テ接続': 'stem before て',
    '連用ゴザイ接続': 'before ございます', '未然レル接続': 'before れる', '仮定縮約１': 'contracted conditional',
    '文語基本形': 'classical form'
  };
  function posLabel(t) {
    let s = POS_EN[t.pos] || t.pos;
    const sub = SUB_EN[t.pos_detail_1];
    if (sub) s = t.pos === '名詞' && (sub === 'na-adjective' || sub === 'suru-noun' || sub === 'proper noun' || sub === 'pronoun' || sub === 'number' || sub === 'adverbial noun') ? sub : `${s} (${sub})`;
    return s;
  }
  function formLabel(t) {
    if (!t.conjugated_form || t.conjugated_form === '*') return '';
    return FORM_EN[t.conjugated_form] || t.conjugated_form;
  }

  // Merge verb/adjective + auxiliaries/て/non-independent verbs into one unit.
  function groupTokens(tokens) {
    const words = [];
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      const w = { tokens: [t], head: t };
      const isPred = t.pos === '動詞' || t.pos === '形容詞' ||
        (t.pos === '名詞' && t.pos_detail_1 === 'サ変接続' && tokens[i + 1] && tokens[i + 1].basic_form === 'する');
      if (isPred) {
        while (i + 1 < tokens.length) {
          const n = tokens[i + 1];
          const glue = n.pos === '助動詞' ||
            (n.pos === '助詞' && n.pos_detail_1 === '接続助詞' && /^(て|で|ちゃ|じゃ)$/.test(n.surface_form)) ||
            (n.pos === '動詞' && (n.pos_detail_1 === '非自立' || n.pos_detail_1 === '接尾')) ||
            (n.pos === '動詞' && n.basic_form === 'する' && w.tokens.length === 1 && t.pos === '名詞') ||
            (n.pos === '形容詞' && n.pos_detail_1 === '非自立');
          if (!glue) break;
          // stop before sentence-final だ/です after a plain noun-ish predicate
          w.tokens.push(n); i++;
        }
      }
      w.surface = w.tokens.map(x => x.surface_form).join('');
      w.reading = w.tokens.map(x => x.reading && x.reading !== '*' ? x.reading : x.surface_form).join('');
      w.base = t.basic_form && t.basic_form !== '*' ? t.basic_form : t.surface_form;
      if (t.pos === '名詞' && t.pos_detail_1 === 'サ変接続' && w.tokens.length > 1) w.base = t.surface_form;
      w.baseReading = t.reading && t.reading !== '*' ? (t.basic_form === t.surface_form ? t.reading : null) : null;
      w.pos = t.pos;
      w.isContent = hasJapanese(w.surface) && !['助詞', '助動詞', '記号'].includes(t.pos);
      w.isJapanese = hasJapanese(w.surface);
      words.push(w);
    }
    return words;
  }

  // ---------- furigana ----------
  // Ruby markup for one surface/reading pair, keeping okurigana outside the ruby.
  function rubyFor(surface, reading) {
    if (!hasKanji(surface) || !reading || reading === '*') return esc(surface);
    const r = kataToHira(reading);
    const parts = surface.match(/[\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]+|[^\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]+/g) || [surface];
    const reSrc = parts.map(pt => hasKanji(pt) ? '(.+?)' : '(' + kataToHira(pt).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')').join('');
    const m = r.match(new RegExp('^' + reSrc + '$'));
    if (!m) return `<ruby>${esc(surface)}<rt>${esc(r)}</rt></ruby>`;
    return parts.map((pt, i) => hasKanji(pt) ? `<ruby>${esc(pt)}<rt>${esc(m[i + 1])}</rt></ruby>` : esc(pt)).join('');
  }
  function furiganaHTML(word) {
    if (word.fix) return rubyFor(word.surface, word.reading); // your own reading fix (names etc.)
    return word.tokens.map(t => rubyFor(t.surface_form, t.reading)).join('');
  }

  // ---------- the AI's kana for a whole line (0.49.6, his ask: no card may show a reading that differs from its explanation) ----------
  // The tokenizer sometimes reads a word wrong (誤解生んでない → 生 せい + ん). The AI writes the whole line in kana
  // (it knows the context); kanaFix lines that up with the words and returns the ones whose reading must change.
  // words: [{surface, reading}] in order (reading in kana); kana: the line as read.
  // Returns [{k, reading (hiragana)}] (empty = all right), or null when the kana doesn't fit the line's own kana.
  const NEEDS = /[\u4e00-\u9fff\u3400-\u4dbf々〆ヶ0-9０-９]/;
  const kanaOnly = s => kataToHira(String(s || '')).replace(/[^ぁ-ゖー]/g, '');
  const lineOnly = s => kataToHira(String(s || '')).replace(/[^ぁ-ゖー\u4e00-\u9fff\u3400-\u4dbf々〆ヶ0-9０-９]/g, '');
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function kanaFix(words, kana) {
    const K = kanaOnly(kana);
    if (!K || !Array.isArray(words) || !words.length) return null;
    const pats = words.map(w => {
      const s = lineOnly(w.surface);
      if (!NEEDS.test(s)) return { lit: s };
      const gen = new RegExp('^' + (s.match(/[\u4e00-\u9fff\u3400-\u4dbf々〆ヶ0-9０-９]+|[^\u4e00-\u9fff\u3400-\u4dbf々〆ヶ0-9０-９]+/g) || [])
        .map(p => NEEDS.test(p) ? '[ぁ-ゖー]+' : reEsc(p)).join('') + '$');
      return { cur: kanaOnly(w.reading), gen };
    });
    const m = pats.length, n = K.length, BIG = 1e9;
    // cost[i][p]: fewest words to re-read so that words i.. read exactly K[p..] (BIG = can't)
    const cost = Array.from({ length: m + 1 }, () => new Float64Array(n + 1).fill(BIG)); cost[m][n] = 0;
    const fits = (P, p, e) => P.gen.test(K.slice(p, e));
    for (let i = m - 1; i >= 0; i--) {
      const P = pats[i], nx = cost[i + 1];
      for (let p = 0; p <= n; p++) {
        if (P.lit != null) { if (K.startsWith(P.lit, p)) cost[i][p] = nx[p + P.lit.length]; continue; }
        let best = P.cur && K.startsWith(P.cur, p) ? nx[p + P.cur.length] : BIG;
        for (let e = p + 1; e <= n && best > 1; e++) if (nx[e] + 1 < best && fits(P, p, e)) best = nx[e] + 1;
        cost[i][p] = best;
      }
    }
    if (cost[0][0] >= BIG) return null;
    // walk the cheapest way: the tokenizer's reading wherever it fits, else the shortest reading that still works
    const out = []; let p = 0;
    for (let i = 0; i < m; i++) {
      const P = pats[i], c = cost[i][p], nx = cost[i + 1];
      if (P.lit != null) { p += P.lit.length; continue; }
      if (P.cur && K.startsWith(P.cur, p) && nx[p + P.cur.length] === c) { p += P.cur.length; continue; }
      let e = p + 1; while (e <= n && !(nx[e] + 1 === c && fits(P, p, e))) e++;
      if (e > n) return null;
      out.push({ k: i, reading: K.slice(p, e) }); p = e;
    }
    return out;
  }
  // Each kanji run of a word with its reading, and the character after it (生んで, うんで → [['生', 'ん', 'う']];
  // after = the line's next character, for a run that ends the word): patchRuby uses them to give the same furigana
  // to the same word anywhere else on the card.
  function rubyKeys(surface, reading, after = '') {
    const html = rubyFor(surface, reading), out = [];
    const re = /<ruby>([^<]+)<rt>([^<]*)<\/rt><\/ruby>/g, strip = h => h.replace(/<rt>[^<]*<\/rt>/g, '').replace(/<[^>]+>/g, '');
    const text = strip(html) + (after || '').charAt(0); let m;
    while ((m = re.exec(html))) out.push([m[1], text.charAt(strip(html.slice(0, m.index)).length + m[1].length), m[2]]);
    return out;
  }
  function patchRuby(html, keys) {
    if (!html || !keys || !keys.length) return html;
    return String(html).replace(/<ruby>([^<]+)<rt>([^<]*)<\/rt><\/ruby>(?=((?:<[^>]+>)*)([^<]?))/g, (all, base, rt, _t, next) => {
      const k = keys.find(([b, nx]) => b === base && nx === (next || ''));
      return k && k[2] !== rt ? `<ruby>${base}<rt>${k[2]}</rt></ruby>` : all;
    });
  }
  // Move a reading from one form of a word to another, keeping the kanji's part (生んで うんで → 生む うむ)
  function shiftReading(from, to, reading) {
    let p = 0; while (p < from.length && p < to.length && from[p] === to[p]) p++;
    const a = kataToHira(from.slice(p)), b = kataToHira(to.slice(p));
    reading = kataToHira(reading || '');
    if (hasKanji(a) || hasKanji(b) || !reading.endsWith(a)) return null;
    return reading.slice(0, reading.length - a.length) + b || null;
  }

  // a verb the parser cut in two (生 + ん + で + ない): the index of its last piece (ん/っ/い/し, then helpers like で, ない, た)
  function splitVerbEnd(words, k) {
    const nx = words[k + 1]; if (!nx || !/^[んっいし]/.test(nx.surface) || !isKana(nx.surface)) return k;
    let e = k + 1;
    while (e + 1 < words.length) {
      const w = words[e + 1], pd = w.pd || (w.head && w.head.pos_detail_1) || '';
      if (isKana(w.surface) && (w.pos === '助動詞' || (w.pos === '助詞' && pd === '接続助詞' && /^(て|で)$/.test(w.surface)))) e++; else break;
    }
    return e;
  }

  // 0.56.0: one example sentence for the bottom of a card: words [{surface, reading}] (rubyOf(w) = its furigana HTML),
  // Claude's kana of the whole sentence fixes the readings the tokenizer got wrong, and the words that make up
  // `part` (the card's word) are highlighted. Returns {html, fixed: [k]}
  function exampleHTML(words, kana, part, rubyOf) {
    const fx = kana ? kanaFix(words, kana) : null, at = new Map((fx || []).map(f => [f.k, f.reading]));
    const text = words.map(w => w.surface).join(''), a = part ? text.indexOf(part) : -1, b = a + (part || '').length;
    let html = '', p = 0, inT = false;
    words.forEach((w, k) => {
      const e = p + w.surface.length, t = a >= 0 && e > a && p < b; p = e;
      if (t && !inT) html += '<span class="km-target">'; if (!t && inT) html += '</span>'; inT = t;
      html += at.has(k) ? rubyFor(w.surface, at.get(k)) : rubyOf(w);
    });
    if (inT) html += '</span>';
    return { html, fixed: [...at.keys()] };
  }

  return { exampleHTML, rubyFor, furiganaHTML, kataToHira, hiraToKata, hasKanji, isKana, hasJapanese, morae, loadPitch, pitchEntries,
    pitchFor, patternName, PATTERN_LABEL, pitchGraphHTML, esc, groupTokens, posLabel, formLabel, kanaFix, rubyKeys, patchRuby, shiftReading, splitVerbEnd };
})();
