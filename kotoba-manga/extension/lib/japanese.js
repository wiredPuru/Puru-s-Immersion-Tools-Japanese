// Japanese side: conjugate a dictionary-form word to match the English form, and split
// furigana so it sits only over the kanji (食[た]べた, not the whole word).
'use strict';

const JA = (() => {
  const kataToHira = s => (s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const hasKanji = s => /[一-鿿㐀-䶿々〆ヶ]/.test(s || '');
  const SMALL = new Set('ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ'.split(''));
  function morae(kana) {
    const out = [];
    for (const ch of kataToHira(kana)) { if (SMALL.has(ch) && out.length) out[out.length - 1] += ch; else out.push(ch); }
    return out;
  }

  // Godan: [a-stem, te, ta]
  const GODAN = { u: ['わ', 'って', 'った'], k: ['か', 'いて', 'いた'], g: ['が', 'いで', 'いだ'], s: ['さ', 'して', 'した'], t: ['た', 'って', 'った'],
    n: ['な', 'んで', 'んだ'], b: ['ば', 'んで', 'んだ'], m: ['ま', 'んで', 'んだ'], r: ['ら', 'って', 'った'] };
  const ENDING = { u: 'う', k: 'く', g: 'ぐ', s: 'す', t: 'つ', n: 'ぬ', b: 'ぶ', m: 'む', r: 'る' };

  // Endings to put on the verb's stem for each form we use.
  function endings(pos) {
    if (pos === 'v1') return { cut: 1, dict: 'る', past: 'た', prog: 'ている', progPast: 'ていた', neg: 'ない', negPast: 'なかった', pass: 'られる', passPast: 'られた' };
    if (pos === 'vs-i' || pos === 'vs' || pos === 'vs-s') return { cut: 2, dict: 'する', past: 'した', prog: 'している', progPast: 'していた', neg: 'しない', negPast: 'しなかった', pass: 'される', passPast: 'された' };
    if (pos === 'vk') return { cut: 2, kuru: true };
    let k = pos.replace(/^v5/, '');
    if (k === 'aru') k = 'r';
    const ik = k === 'ik'; if (ik) k = 'k';
    const g = GODAN[k];
    if (!g) return null;
    const te = ik ? 'って' : g[1], ta = ik ? 'った' : g[2];
    return { cut: 1, dict: ENDING[k], past: ta, prog: te + 'いる', progPast: te + 'いた', neg: g[0] + 'ない', negPast: g[0] + 'なかった', pass: g[0] + 'れる', passPast: g[0] + 'れた' };
  }
  const KURU = { dict: ['る', 'くる'], past: ['た', 'きた'], prog: ['ている', 'きている'], progPast: ['ていた', 'きていた'], neg: ['ない', 'こない'], negPast: ['なかった', 'こなかった'], pass: ['られる', 'こられる'], passPast: ['られた', 'こられた'] };

  // form/reading: dictionary form. pos: JMdict code. want: dict | past | prog | progPast | neg | negPast | pass | passPast | na
  function conjugate(form, reading, pos, want) {
    if (!want || want === 'dict') return pos === 'vs' ? { form: form + 'する', reading: reading + 'する' } : { form, reading };
    if (want === 'na') return { form: form + 'な', reading: reading + 'な' };
    if (pos === 'vs') { form += 'する'; reading += 'する'; }
    const e = endings(pos);
    if (!e) return null;
    if (e.kuru) {
      const k = KURU[want]; if (!k) return null;
      // 来る: the kanji stays, its reading changes (き / こ)
      if (form.endsWith('来る')) return { form: form.slice(0, -1) + k[0], reading: reading.slice(0, -2) + k[1] };
      return { form: form.slice(0, -2) + k[1], reading: reading.slice(0, -2) + k[1] };
    }
    const suf = e[want];
    if (!suf) return null;
    return { form: form.slice(0, -e.cut) + suf, reading: reading.slice(0, -e.cut) + suf };
  }

  function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  // [[text, furigana|null], ...] — furigana only over the kanji parts
  function rubyParts(surface, reading) {
    reading = kataToHira(reading || '');
    if (!hasKanji(surface) || !reading) return [[surface, null]];
    const parts = surface.match(/[一-鿿㐀-䶿々〆ヶ]+|[^一-鿿㐀-䶿々〆ヶ]+/g);
    const re = new RegExp('^' + parts.map(p => hasKanji(p) ? '(.+?)' : '(' + kataToHira(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')').join('') + '$');
    const m = reading.match(re);
    if (!m) return [[surface, reading]];
    return parts.map((p, i) => hasKanji(p) ? [p, m[i + 1]] : [p, null]);
  }

  // Pitch: Migaku colour names
  function patternName(accent, moraCount, isVerbOrAdj) {
    if (accent == null || isNaN(accent)) return null;
    if (accent === 0) return 'heiban';
    if (isVerbOrAdj) return 'kifuku';
    if (accent === 1) return 'atamadaka';
    if (accent >= moraCount) return 'odaka';
    return 'nakadaka';
  }

  return { conjugate, rubyParts, morae, patternName, kataToHira, hasKanji, esc };
})();
if (typeof module !== 'undefined') module.exports = JA;
