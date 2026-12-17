// Kotoba Web offscreen page: runs manga-ocr (ONNX, on this computer), splits Japanese into
// words with kuromoji, and plays word audio. Nothing here leaves the browser except the one-time
// model download from Hugging Face.
import * as ort from './lib/ort.wasm.min.mjs';

ort.env.wasm.wasmPaths = chrome.runtime.getURL('lib/');
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;

const MODELS = {
  fast: { repo: 'onnx-community/manga-ocr-base-ONNX', enc: 'onnx/encoder_model_quantized.onnx', dec: 'onnx/decoder_model_quantized.onnx', vocab: 'kha-white/manga-ocr-base/resolve/main/vocab.txt', mb: 117 },
  best: { repo: 'onnx-community/manga-ocr-base-ONNX', enc: 'onnx/encoder_model.onnx', dec: 'onnx/decoder_model.onnx', vocab: 'kha-white/manga-ocr-base/resolve/main/vocab.txt', mb: 460 },
};
const CACHE = 'kotoba-manga-models-v1';
let loaded = null; // { key, enc, dec, vocab, bos, eos, special }
let loading = null;

function progress(p) { chrome.runtime.sendMessage({ type: 'mo-progress', ...p }).catch(() => {}); }

async function fetchCached(url, label, onBytes) {
  const cache = await caches.open(CACHE);
  let res = await cache.match(url);
  if (res) return new Uint8Array(await res.arrayBuffer());
  res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}) for ${label}`);
  const total = +res.headers.get('content-length') || 0;
  const reader = res.body.getReader();
  const parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; onBytes(got, total);
  }
  const buf = new Uint8Array(got); let o = 0;
  for (const p of parts) { buf.set(p, o); o += p.length; }
  await cache.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } }));
  return buf;
}

async function loadModel(key, hub) {
  hub = (hub || 'https://huggingface.co').replace(/\/+$/, '');
  if (loaded && loaded.key === key) return loaded;
  if (loading && loading.key === key) return loading.p;
  const m = MODELS[key] || MODELS.fast;
  const base = `${hub}/${m.repo}/resolve/main/`;
  const p = (async () => {
    const done = {}; const tot = {};
    const onB = name => (g, t) => {
      done[name] = g; tot[name] = t || tot[name] || 0;
      const G = Object.values(done).reduce((a, b) => a + b, 0), T = Object.values(tot).reduce((a, b) => a + b, 0);
      progress({ stage: 'download', got: G, total: T || m.mb * 1e6 });
    };
    const [vocabBuf, encBuf, decBuf] = await Promise.all([
      fetchCached(`${hub}/${m.vocab}`, 'vocab', () => {}),
      fetchCached(base + m.enc, 'encoder', onB('enc')),
      fetchCached(base + m.dec, 'decoder', onB('dec')),
    ]);
    progress({ stage: 'init' });
    const vocab = new TextDecoder().decode(vocabBuf).split(/\r?\n/);
    if (vocab[vocab.length - 1] === '') vocab.pop();
    const opts = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    const enc = await ort.InferenceSession.create(encBuf, opts);
    const dec = await ort.InferenceSession.create(decBuf, opts);
    const idx = t => vocab.indexOf(t);
    const bos = idx('[CLS]') >= 0 ? idx('[CLS]') : 2, eos = idx('[SEP]') >= 0 ? idx('[SEP]') : 3;
    const special = new Set(['[CLS]', '[SEP]', '[PAD]', '[UNK]', '[MASK]']);
    loaded = { key, enc, dec, vocab, bos, eos, special };
    progress({ stage: 'ready' });
    return loaded;
  })();
  loading = { key, p };
  try { return await p; } finally { loading = null; }
}

// manga-ocr preprocessing: grayscale -> RGB, 224x224 bilinear, (x/255 - 0.5) / 0.5
async function pixels(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  const bmp = await createImageBitmap(blob);
  const c = new OffscreenCanvas(224, 224);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, 224, 224);
  const d = g.getImageData(0, 0, 224, 224).data;
  const N = 224 * 224, out = new Float32Array(3 * N);
  for (let i = 0; i < N; i++) {
    const y = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255; // PIL "L"
    const v = (y - 0.5) / 0.5;
    out[i] = v; out[N + i] = v; out[2 * N + i] = v;
  }
  return new ort.Tensor('float32', out, [1, 3, 224, 224]);
}

const H2Z = s => s.replace(/[!-~]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
function postprocess(text) {
  text = text.split(/\s+/).join('');
  text = text.replace(/…/g, '...');
  text = text.replace(/[・.]{2,}/g, m => '.'.repeat(m.length));
  return H2Z(text);
}

async function ocrOne(M, dataUrl, maxLen = 300) {
  const pv = await pixels(dataUrl);
  const encOut = await M.enc.run({ [M.enc.inputNames[0]]: pv });
  const hidden = encOut[M.enc.outputNames[0]];
  const ids = [M.bos];
  const names = M.dec.inputNames;
  for (let step = 0; step < maxLen; step++) {
    const feeds = {};
    const idT = new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);
    for (const n of names) {
      if (n === 'input_ids') feeds[n] = idT;
      else if (n === 'encoder_hidden_states') feeds[n] = hidden;
      else if (n === 'attention_mask' || n === 'decoder_attention_mask') feeds[n] = new ort.Tensor('int64', new BigInt64Array(ids.length).fill(1n), [1, ids.length]);
      else if (n === 'encoder_attention_mask') feeds[n] = new ort.Tensor('int64', new BigInt64Array(hidden.dims[1]).fill(1n), [1, hidden.dims[1]]);
      else if (n === 'use_cache_branch') feeds[n] = new ort.Tensor('bool', [false], [1]);
      else if (n.startsWith('past_key_values')) feeds[n] = new ort.Tensor('float32', new Float32Array(0), [1, 12, 0, 64]);
    }
    const out = await M.dec.run(feeds);
    const logits = out.logits || out[M.dec.outputNames[0]];
    const [, T, V] = logits.dims;
    const off = (T - 1) * V; const L = logits.data;
    let best = 0, bv = -Infinity;
    for (let v = 0; v < V; v++) { const x = L[off + v]; if (x > bv) { bv = x; best = v; } }
    ids.push(best);
    if (best === M.eos) break;
  }
  const text = ids.map(i => M.vocab[i] || '').filter(t => !M.special.has(t)).map(t => t.replace(/^##/, '')).join('');
  return postprocess(text);
}

// ---------- kuromoji words ----------
let tkP = null;
function tokenizer() {
  return tkP || (tkP = new Promise((res, rej) => kuromoji.builder({ dicPath: 'dict/' }).build((e, t) => e ? rej(e) : res(t))));
}
async function words(texts) {
  const tk = await tokenizer();
  return texts.map(t => toWords(tk, t));
}
function toWords(tk, t) {
  return JP.groupTokens(tk.tokenize(t)).map(w => ({
    surface: w.surface, reading: JP.kataToHira(w.reading), base: w.base,
    baseReading: w.baseReading ? JP.kataToHira(w.baseReading) : '', pos: w.pos, pd: (w.tokens[0] && w.tokens[0].pos_detail_1) || '', pn: (w.tokens[0] && [w.tokens[0].pos_detail_2, w.tokens[0].pos_detail_3].filter(x => x && x !== '*').join('/')) || '', content: w.isContent,
    furi: w.tokens.map(x => [x.surface_form, x.reading && x.reading !== '*' ? JP.kataToHira(x.reading) : '']),
  }));
}

// ---------- the breakdown fixes the PARSING too (1.22.0, his ask: しずかちゃん came out as しず|かちゃ|ん, かちゃ underlined) ----------
// The AI's chunks and names say where words start and end. cuts = character positions in the line; a name = one word
// (固有名詞/人名, so the free name scan ignores it). Each piece between cuts is parsed on its own.
function wordsCut(tk, text, cuts, names) {
  const at = [...new Set([0, ...(cuts || []).filter(n => n > 0 && n < text.length), text.length])].sort((a, b) => a - b), out = [];
  const nm = new Map((names || []).map(n => [n.surface, n]));
  for (let k = 0; k + 1 < at.length; k++) {
    const piece = text.slice(at[k], at[k + 1]), n = nm.get(piece);
    if (n) { const r = hira(n.reading) || hira(piece); out.push({ surface: piece, reading: r, base: piece, baseReading: r, pos: '名詞', pd: '固有名詞', pn: '人名', content: true, name: true, furi: [[piece, JP.hasKanji(piece) ? r : '']] }); continue; }
    out.push(...toWords(tk, piece));
  }
  return out;
}
// where the parser's words cross the AI's chunk / name edges → the cuts and names to re-parse with (null = parser was right)
async function parseFix(text, bd) {
  const tk = await tokenizer(), ws = toWords(tk, text), edges = new Set(), names = [];
  let from = 0;
  for (const c of (bd && bd.chunks) || []) {
    const ch = String(c.chunk || '').trim(); if (!ch) continue;
    const a = text.indexOf(ch, from); if (a < 0) continue;
    edges.add(a); edges.add(a + ch.length); from = a + ch.length;
  }
  for (const r of (bd && bd.readings) || []) {
    if (!r.name || !r.surface) continue;
    let a = text.indexOf(r.surface);
    while (a >= 0) { edges.add(a); edges.add(a + r.surface.length); if (!names.some(n => n.surface === r.surface)) names.push({ surface: r.surface, reading: hira(r.reading) }); a = text.indexOf(r.surface, a + r.surface.length); }
  }
  // a parser word that crosses an edge, or a name the parser doesn't have as one word, needs the fix
  let pos = 0, bad = false; const starts = new Set([0]);
  for (const w of ws) { const a = pos, b = pos + w.surface.length; pos = b; starts.add(b); for (const e of edges) if (e > a && e < b) bad = true; }
  for (const n of names) { const w = ws.find(x => x.surface === n.surface); if (!w || w.pd !== '固有名詞') bad = true; }
  if (!bad) return null;
  // keep the parser's own word edges inside chunks; only add the AI's edges
  const cuts = [...edges].filter(e => e > 0 && e < text.length).sort((a, b) => a - b);
  return { cuts, names };
}

// ---------- reading fixes from the AI breakdown (1.20.6, his ask: like Kotoba Mine's cardReadingFixes) ----------
// What the breakdown reads differently from the parser: the R: line (names, unusual readings) and each chunk read on
// its own. Only fixes that cover exactly one word of the line, so word positions never shift.
const hira = x => JP.kataToHira(x || '');
function shiftReading(from, to, reading) {
  let p = 0; while (p < from.length && p < to.length && from[p] === to[p]) p++;
  const a = hira(from.slice(p)), b = hira(to.slice(p));
  if (JP.hasKanji(a) || JP.hasKanji(b) || !reading.endsWith(a)) return null;
  return reading.slice(0, reading.length - a.length) + b;
}
async function readFixes(text, bd, ws0) {
  const tk = await tokenizer(), out = {};
  const words = ws0 || (await words1(text)), line = words.map(w => w.surface).join('');
  const add = (surface, reading, extra) => {
    const x = words.find(w => w.surface === surface);
    if (!x || out[surface] || !/^[ぁ-ゟー]+$/.test(reading || '') || hira(x.reading) === reading) return;
    let baseReading = extra && extra.baseReading ? hira(extra.baseReading) : '';
    if (!baseReading && x.content) baseReading = x.surface === x.base ? reading : (shiftReading(x.surface, x.base, reading) || '');
    out[surface] = { reading, baseReading, have: hira(x.reading), name: !!(extra && extra.name) };
  };
  for (const r of (bd && bd.readings) || []) {
    const at = line.indexOf(r.surface); if (at < 0) continue;
    let pos = 0, have = '';
    for (const w of words) { const a = pos, b = pos + w.surface.length; pos = b; if (b > at && a < at + r.surface.length) have += hira(w.reading); }
    const want = hira(r.reading);
    if (want && !have.startsWith(want) && have !== want) add(r.surface, want, { name: r.name });
  }
  for (const c of (bd && bd.chunks) || []) {
    const at = line.indexOf(c.chunk); if (!c.chunk || at < 0) continue;
    let off = 0;
    for (const x of JP.groupTokens(tk.tokenize(c.chunk))) {
      const a = at + off, len = x.surface.length; off += len;
      if (!x.isContent || !JP.hasKanji(x.surface) || out[x.surface]) continue;
      let pos = 0; const cover = [];
      for (const w of words) { const s0 = pos, e0 = pos + w.surface.length; pos = e0; if (e0 > a && s0 < a + len) cover.push([s0, e0, w]); }
      if (cover.length !== 1 || cover[0][0] !== a || cover[0][1] !== a + len) continue;
      const want = hira(x.reading);
      if (want && hira(cover[0][2].reading) !== want) add(x.surface, want, { baseReading: x.baseReading });
    }
  }
  return out;
}
async function words1(text) { return (await words([text]))[0]; }

// ---------- audio ----------
let audio = null;

chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  if (!msg || msg.target !== 'offscreen') return false;
  (async () => {
    switch (msg.type) {
      case 'mo-ocr': {
        const M = await loadModel(msg.quality || 'fast', msg.hub);
        const out = [];
        for (let i = 0; i < msg.images.length; i++) {
          progress({ stage: 'ocr', i, n: msg.images.length, tabId: msg.tabId });
          try { out.push({ text: await ocrOne(M, msg.images[i]) }); } catch (e) { out.push({ error: String(e && e.message || e) }); }
        }
        return { results: out };
      }
      case 'mo-preload': { await loadModel(msg.quality || 'fast', msg.hub); return { ok: true }; }
      case 'mo-model-state': {
        const cache = await caches.open(CACHE); const keys = await cache.keys();
        const st = {};
        const hub = (msg.hub || 'https://huggingface.co').replace(/\/+$/, '');
        for (const [k, m] of Object.entries(MODELS)) {
          const base = `${hub}/${m.repo}/resolve/main/`;
          st[k] = keys.some(r => r.url === base + m.enc) && keys.some(r => r.url === base + m.dec);
        }
        return { cached: st, loaded: loaded && loaded.key, threads: ort.env.wasm.numThreads };
      }
      case 'mo-clear-models': { await caches.delete(CACHE); loaded = null; return { ok: true }; }
      case 'mo-words': return { words: await words(msg.texts) };
      case 'mo-readfix': { const parse = await parseFix(msg.text, msg.bd), ws = parse ? wordsCut(await tokenizer(), msg.text, parse.cuts, parse.names) : null; return { fixes: await readFixes(msg.text, msg.bd, ws), parse }; }
      case 'mo-words-cut': { const tk = await tokenizer(); return { words: (msg.items || []).map(x => (x.cuts ? wordsCut(tk, x.text, x.cuts, x.names) : toWords(tk, x.text))) }; }
      case 'mo-play': {
        if (audio) audio.pause();
        audio = new Audio(msg.url);
        await audio.play();
        return { ok: true };
      }
      default: return { error: 'unknown' };
    }
  })().then(reply, e => reply({ error: String(e && e.message || e) }));
  return true;
});
