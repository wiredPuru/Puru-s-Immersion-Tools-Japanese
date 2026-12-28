// Romaji to hiragana while you type. What it can't read stays as typed.
'use strict';
const Romaji = (() => {
  const T = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', '-': 'ー', ',': '、', '.': '。', '?': '？', '!': '！',
    shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ', ji: 'じ', sha: 'しゃ', shu: 'しゅ', sho: 'しょ', she: 'しぇ', cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', che: 'ちぇ',
    ja: 'じゃ', ju: 'じゅ', jo: 'じょ', je: 'じぇ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ', va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ',
    thi: 'てぃ', dhi: 'でぃ', wi: 'うぃ', we: 'うぇ', dzu: 'づ' };
  const rows = { k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの', h: 'はひふへほ', m: 'まみむめも', r: 'らりるれろ', g: 'がぎぐげご', z: 'ざじずぜぞ', d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ' };
  for (const [c, kana] of Object.entries(rows)) {
    [...'aiueo'].forEach((v, i) => { T[c + v] = T[c + v] || kana[i]; });
    [['a', 'ゃ'], ['u', 'ゅ'], ['o', 'ょ']].forEach(([v, small]) => { T[c + 'y' + v] = kana[1] + small; });
  }
  Object.assign(T, { ya: 'や', yu: 'ゆ', yo: 'よ', wa: 'わ', wo: 'を', jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ' });
  const PARTICLES = { wa: 'は', o: 'を', e: 'へ' };

  function word(s, end) {
    let out = '';
    for (let i = 0; i < s.length;) {
      const c = s[i], next = s[i + 1] || '';
      if (c === 'n' && !/[aiueoy]/.test(next)) {
        if (!next && !end) { out += 'n'; i++; continue; } // still typing: な or ん?
        out += 'ん';
        i += next === "'" || (next === 'n' && !/[aiueoy]/.test(s[i + 2] || '')) ? 2 : 1;
        continue;
      }
      if (/[bcdfghjkmpqrstvwyz]/.test(c) && (next === c || (c === 't' && next === 'c'))) { out += 'っ'; i++; continue; }
      const k = [3, 2, 1].find(n => T[s.substr(i, n)]);
      out += k ? T[s.substr(i, k)] : c;
      i += k || 1;
    }
    return out;
  }
  // done = the answer is finished, so a last n is ん. A lone wa / o / e between spaces is the particle.
  function toKana(text, done = false) {
    const t = String(text || '').toLowerCase().replace(/[āâ]/g, 'aa').replace(/[īî]/g, 'ii').replace(/[ūû]/g, 'uu').replace(/[ēê]/g, 'ei').replace(/[ōô]/g, 'ou').replace(/’/g, "'");
    const ws = t.split(/[\s\u3000]+/);
    return ws.map((w, i) => (ws.length > 1 && PARTICLES[w]) || word(w, done || i < ws.length - 1)).join('');
  }
  // Same sound = same string: は/わ, を/お, へ/え, づ/ず, ぢ/じ, katakana and ー, so only real spelling differences remain
  function sound(kana) {
    const VOWEL = ['あかさたなはまやらわがざだばぱゃぁ', 'いきしちにひみりぎじぢびぴぃ', 'うくすつぬふむゆるぐずづぶぷゅぅゔ', 'えけせてねへめれげぜでべぺぇ', 'おこそとのほもよろをごぞどぼぽょぉ'];
    const h = String(kana || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[^ぁ-ゖー]/g, '');
    let out = '';
    for (const c of h) { const v = c === 'ー' ? VOWEL.findIndex(r => r.includes(out.slice(-1))) : -1; out += v >= 0 && out ? 'あいうえお'[v] : c; }
    return out.replace(/は/g, 'わ').replace(/を/g, 'お').replace(/へ/g, 'え').replace(/づ/g, 'ず').replace(/ぢ/g, 'じ');
  }
  return { toKana, sound };
})();
