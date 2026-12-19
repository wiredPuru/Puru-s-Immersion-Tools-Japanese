// Word audio for cards:
//  - a native recording of the word from JapanesePod101's public audio archive
//  - the word spoken in every pitch pattern, by VOICEVOX (free app, if running)
//    or, without it, a short synthesized melody that traces each pattern.
'use strict';

const WordAudio = (() => {
  const JPOD_MISSING_SIZE = 52288; // JapanesePod101 serves this "not available" clip when it has no recording

  async function jpod(word, reading) {
    const kana = JP.kataToHira(reading || '');
    const u = `https://assets.languagepod101.com/dictionary/japanese/audiomp3.php?kanji=${encodeURIComponent(word)}&kana=${encodeURIComponent(kana)}`;
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) return null;
      const b = await r.blob();
      if (b.size === JPOD_MISSING_SIZE || b.size < 400) return null; // 0.50.0: a real short word (向く) can be under 2 KB; only an empty answer is that small
      return new Blob([b], { type: 'audio/mpeg' });
    } catch { return null; }
  }

  // All accent positions for a reading of m morae: 0 (heiban), 1..m.
  function patterns(reading, isVerbOrAdj) {
    const m = JP.morae(reading).length;
    const list = [];
    for (let a = 0; a <= m; a++) {
      let name = JP.patternName(a, m, false);
      list.push({ accent: a, pattern: name, verbPattern: isVerbOrAdj && a > 0 ? 'kifuku' : name });
    }
    return list;
  }

  // ---------- VOICEVOX ----------
  async function voicevoxAvailable(url) {
    try {
      const r = await fetch(url.replace(/\/$/, '') + '/version', { signal: AbortSignal.timeout(1500) });
      return r.ok;
    } catch { return false; }
  }
  // AquesTalk-style kana: katakana with ' after the accented mora. The word is
  // followed by ガ so heiban and odaka sound different.
  function aquesKana(reading, accent) {
    const ms = JP.morae(reading).map(JP.hiraToKata).concat(['ガ']);
    const pos = accent === 0 ? ms.length : accent; // heiban: "accent" on the last mora = no fall inside the phrase
    return ms.map((x, i) => x + (i + 1 === pos ? "'" : '')).join('');
  }
  async function voicevoxSynth(url, speaker, reading, accent) {
    const base = url.replace(/\/$/, '');
    const kana = JP.hiraToKata(JP.kataToHira(reading));
    const q = await (await fetch(`${base}/audio_query?speaker=${speaker}&text=${encodeURIComponent(kana + 'が')}`, { method: 'POST', signal: AbortSignal.timeout(15000) })).json();
    const ap = await fetch(`${base}/accent_phrases?speaker=${speaker}&is_kana=true&text=${encodeURIComponent(aquesKana(reading, accent))}`, { method: 'POST', signal: AbortSignal.timeout(15000) });
    if (!ap.ok) throw new Error('VOICEVOX could not read ' + reading);
    q.accent_phrases = await ap.json();
    q.speedScale = 0.95;
    const wav = await fetch(`${base}/synthesis?speaker=${speaker}`, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json' }, body: JSON.stringify(q) });
    if (!wav.ok) throw new Error('VOICEVOX synthesis failed');
    return wavToMp3(await wav.arrayBuffer());
  }
  function wavToMp3(buf) {
    const dv = new DataView(buf);
    let p = 12, rate = 24000, ch = 1, bits = 16, dataOff = 44, dataLen = buf.byteLength - 44;
    while (p + 8 <= buf.byteLength) {
      const id = String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3));
      const len = dv.getUint32(p + 4, true);
      if (id === 'fmt ') { ch = dv.getUint16(p + 10, true); rate = dv.getUint32(p + 12, true); bits = dv.getUint16(p + 22, true); }
      if (id === 'data') { dataOff = p + 8; dataLen = Math.min(len, buf.byteLength - dataOff); break; }
      p += 8 + len + (len & 1);
    }
    if (bits !== 16) return new Blob([buf], { type: 'audio/wav' });
    const n = Math.floor(dataLen / 2 / ch);
    const f = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) s += dv.getInt16(dataOff + (i * ch + c) * 2, true); f[i] = s / ch / 32768; }
    return Clipper.encodeMp3(f, rate);
  }

  // ---------- melody fallback ----------
  // A voice-like hum, one syllable per mora (plus the particle), high or low.
  function melody(reading, accent) {
    const rate = 24000, moraDur = 0.2;
    const ms = JP.morae(reading).length + 1;
    const highs = [];
    for (let n = 1; n <= ms; n++) {
      let h;
      if (accent === 0) h = n !== 1;
      else if (accent === 1) h = n === 1;
      else h = n !== 1 && n <= accent;
      highs.push(h);
    }
    const total = Math.ceil((ms * moraDur + 0.15) * rate);
    const out = new Float32Array(total);
    const lo = 170, hi = 235;
    let phase = 0, f = highs[0] ? hi : lo;
    for (let i = 0; i < total; i++) {
      const t = i / rate;
      const k = Math.min(ms - 1, Math.floor(t / moraDur));
      const target = highs[k] ? hi : lo;
      f += (target - f) * 0.0025; // glide
      phase += 2 * Math.PI * f / rate;
      const within = (t % moraDur) / moraDur;
      const env = t > ms * moraDur ? Math.max(0, 1 - (t - ms * moraDur) / 0.15) : (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, within * 1.15)));
      // a few harmonics shaped like an "a" vowel
      const s = Math.sin(phase) * 0.5 + Math.sin(2 * phase) * 0.35 + Math.sin(3 * phase) * 0.22 + Math.sin(4 * phase) * 0.12 + Math.sin(5 * phase) * 0.06;
      out[i] = s * env * 0.35 * Math.min(1, t / 0.02);
    }
    return Clipper.encodeMp3(out, rate);
  }

  // Returns [{accent, label, blob, isCorrect}]
  async function pitchSet({ reading, correct, isVerbOrAdj, mode, voicevoxUrl, speaker }) {
    if (!reading || mode === 'off') return [];
    const list = patterns(reading, isVerbOrAdj);
    let useVV = mode === 'voicevox' && await voicevoxAvailable(voicevoxUrl);
    const out = [];
    for (const p of list) {
      let blob = null;
      if (useVV) { try { blob = await voicevoxSynth(voicevoxUrl, speaker, reading, p.accent); } catch { useVV = false; } }
      if (!blob) blob = melody(reading, p.accent);
      out.push({ accent: p.accent, pattern: p.verbPattern, label: p.pattern, blob, isCorrect: (correct || []).includes(p.accent), voice: useVV });
    }
    return out;
  }

  // The word on its own, said by a voice (not the show's actors):
  //  1. a native speaker recording from JapanesePod101 when it has one,
  //  2. otherwise VOICEVOX (if running) saying it with the dictionary's pitch accent.
  // Cached for the session so hovering again is instant.
  const cache = new Map();
  async function voicevoxWord(url, speaker, reading, accent) {
    const base = url.replace(/\/$/, '');
    const kana = JP.hiraToKata(JP.kataToHira(reading));
    const q = await (await fetch(`${base}/audio_query?speaker=${speaker}&text=${encodeURIComponent(kana)}`, { method: 'POST', signal: AbortSignal.timeout(15000) })).json();
    if (accent != null) {
      const ms = JP.morae(reading).map(JP.hiraToKata);
      const pos = accent === 0 ? ms.length : accent;
      const ap = await fetch(`${base}/accent_phrases?speaker=${speaker}&is_kana=true&text=${encodeURIComponent(ms.map((x, i) => x + (i + 1 === pos ? "'" : '')).join(''))}`, { method: 'POST', signal: AbortSignal.timeout(15000) });
      if (ap.ok) q.accent_phrases = await ap.json();
    }
    q.speedScale = 0.9; q.prePhonemeLength = 0.05; q.postPhonemeLength = 0.1;
    const wav = await fetch(`${base}/synthesis?speaker=${speaker}`, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json' }, body: JSON.stringify(q) });
    if (!wav.ok) throw new Error('VOICEVOX synthesis failed');
    return wavToMp3(await wav.arrayBuffer());
  }
  async function get(word, reading, accent, opt = {}) {
    if (!word) return null;
    const key = word + '|' + (reading || '');
    if (cache.has(key)) return cache.get(key);
    const p = (async () => {
      const j = await jpod(word, reading || word);
      if (j) return { blob: j, source: 'JapanesePod101 (native speaker)' };
      if (opt.voicevoxUrl && reading && await voicevoxAvailable(opt.voicevoxUrl)) {
        try { return { blob: await voicevoxWord(opt.voicevoxUrl, opt.speaker || 2, reading, accent), source: 'VOICEVOX (synthetic voice)' }; } catch {}
      }
      return null;
    })();
    cache.set(key, p);
    const r = await p; if (!r) cache.delete(key);
    return r;
  }

  // the word with が after it, said by VOICEVOX with this accent (null if VOICEVOX isn't running)
  async function withGa(reading, accent, opt = {}) {
    if (!opt.voicevoxUrl || !reading || !await voicevoxAvailable(opt.voicevoxUrl)) return null;
    try { return await voicevoxSynth(opt.voicevoxUrl, opt.speaker || 2, reading, accent); } catch { return null; }
  }
  return { jpod, get, pitchSet, patterns, aquesKana, melody, withGa };
})();
