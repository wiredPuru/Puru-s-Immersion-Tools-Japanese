// Kotoba Web page script (1.20.0, replaces Kotoba Manga's drawn shapes). Two things on any web page:
//  - Translate the page (Shift+T, popup, right-click): Japanese text → English in place, like Chrome's
//    "Translate this page". Hover a translated part for the original Japanese, with the Kotoba Mine dictionary.
//    Setting webShow 'both' keeps the Japanese and adds the English under it instead.
//  - Read the page (Shift+R, popup, right-click, or automatically on chosen sites): the Japanese stays and is
//    split into words like Migaku does: new / learning underline, furigana, pitch colours, hover a word for
//    the Kotoba Mine card (＋ Anki, Known, Learning), Shift+Q card, Shift+K / L / U / I marks.
// Only the part of the page near the screen is done; more as you scroll and as the page adds text.
(() => {
  'use strict';
  // a tab opened before the extension was reloaded keeps the old copy; the popup injects a new one, which retires it
  const prev = window.__kotobaWeb;
  if (prev && typeof prev.alive === 'function' && prev.alive()) return;
  document.dispatchEvent(new CustomEvent('kotoba-web-replaced'));
  let dead = false;
  const alive = () => !dead && !!(globalThis.chrome && chrome.runtime && chrome.runtime.id);
  window.__kotobaWeb = { alive };
  const RELOADED = 'Kotoba Web was reloaded: refresh this page.';
  const send = msg => new Promise(res => {
    try { chrome.runtime.sendMessage(msg, r => res(chrome.runtime.lastError ? { error: RELOADED } : (r || {}))); }
    catch { res({ error: RELOADED }); }
  });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const JP = /[぀-ヿ㐀-䶿一-鿿豈-﫿ｦ-ﾟ々〆]/;
  const KANJI = /[㐀-䶿一-鿿豈-﫿々〆]/;
  let S = null;
  let mode = 'off'; // 'off' | 'translate' | 'parse'

  // ---------- words: the same look as the YouTube subtitles (classes prefixed, they live in the page) ----------
  const WORD_CSS = `
    .kmgw-w.kmgw-c { cursor: pointer; border-radius: 2px; }
    .kmgw-w.kmgw-c:hover, .kmgw-w.kmgw-hot { background: rgba(127,127,127,.2); }
    .kmgw-w.kmgw-new { text-decoration: underline 2px #f2a93b; text-underline-offset: .2em; text-decoration-skip-ink: none; }
    .kmgw-w.kmgw-learning { text-decoration: underline 2px #4c9dff; text-underline-offset: .2em; text-decoration-skip-ink: none; }
    .kmgw-w.kmgw-pa-heiban { color: #3d8ff5; } .kmgw-w.kmgw-pa-atamadaka { color: #f04848; } .kmgw-w.kmgw-pa-nakadaka { color: #f28c1f; }
    .kmgw-w.kmgw-pa-odaka { color: #26b56a; } .kmgw-w.kmgw-pa-kifuku { color: #a66af2; }
    .kmgw-w rt { font-size: .5em; font-weight: normal; opacity: .9; text-decoration: none; }
    .kmgw-en { display: block; font-size: .88em; opacity: .72; margin: .15em 0 .35em; }`;
  const pageStyle = document.createElement('style'); pageStyle.id = 'kotoba-web-style'; pageStyle.textContent = WORD_CSS;

  // our own floating things (card, original-text pop-up, toasts) in a closed shadow root
  const host = document.createElement('div');
  host.id = 'kotoba-web-host';
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483646;top:0;left:0;width:0;height:0;';
  const root = host.attachShadow({ mode: 'closed' });
  { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = chrome.runtime.getURL('card.css'); root.appendChild(l); }
  const st = document.createElement('style');
  st.textContent = WORD_CSS + `
    .layer { position: fixed; inset: 0; pointer-events: none; font: 14px/1.5 system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; }
    .tip { position: fixed; pointer-events: auto; box-sizing: border-box; max-width: min(560px, calc(100vw - 16px)); max-height: 45vh; overflow: auto;
      background: rgba(23,24,28,.97); color: #e9e9ee; border: 1px solid #3a3b44; border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.45); padding: 8px 12px; }
    .tip[hidden] { display: none; }
    .tip .ja { font-size: 17px; line-height: 1.9; font-family: "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", sans-serif; }
    .tip .en { color: #a9abb6; font-size: 12px; margin-top: 4px; }
    .toast { position: fixed; right: 16px; bottom: 16px; pointer-events: auto; background: rgba(23,24,28,.95); color: #e9e9ee; border: 1px solid #3a3b44;
      border-radius: 8px; padding: 7px 12px; font-size: 13px; box-shadow: 0 6px 20px rgba(0,0,0,.35); max-width: 360px; }
    .toast[hidden] { display: none; }
    .bdp { position: fixed; pointer-events: auto; box-sizing: border-box; width: min(540px, calc(100vw - 16px)); max-height: 60vh; overflow: auto;
      background: rgba(23,24,28,.97); color: #e9e9ee; border: 1px solid #3a3b44; border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.45); padding: 0 12px 8px; }
    .bdp[hidden] { display: none; }
    .bdp .bdtop { display: flex; align-items: flex-start; gap: 8px; margin: 0 -12px; padding: 8px 12px 6px; border-radius: 10px 10px 0 0; cursor: grab; position: sticky; top: 0; background: rgba(23,24,28,.97); }
    .bdp.drag, .bdp.drag * { cursor: grabbing; }
    .bdp .sent { flex: 1; font-size: 16px; font-family: "Hiragino Sans", "Noto Sans JP", sans-serif; }
    .bdp .x { background: none; border: 0; color: #a9abb6; font-size: 15px; cursor: pointer; padding: 0 4px; }
    .bdp .row { margin: 2px 0; } .bdp .lab { display: inline-block; min-width: 16px; color: #8b8d99; font-weight: 700; margin-right: 6px; }
    .bdp table { border-collapse: collapse; width: 100%; margin: 4px 0; } .bdp td { padding: 3px 6px; border-top: 1px solid #2c2d35; vertical-align: top; }
    .bdp td.c { font-size: 17px; white-space: nowrap; font-weight: 600; } .bdp td.n { color: #a9abb6; font-size: 12.5px; } .bdp tr.hit td { background: rgba(106,168,255,.13); }
    .bdp .hint { color: #8b8d99; } .bdp .err { color: #ff8a8a; }
    .bdp tr.tg td { border-top: 0; padding: 0 6px 6px; } .bd-form { margin: 3px 0 0; font-size: 12px; color: #c9cad3; } .bd-form summary { cursor: pointer; color: #7cc4ff; } .bd-form div { margin: 2px 0 0 12px; } .bd-form-ex { font-style: italic; opacity: .85; } .bd-form-cd, .cd-link { font-size: 12px; opacity: .8; margin: 4px 0 2px; } .bd-form-cd a, .cd-link a { color: inherit; text-decoration: underline; }
    .gram-all { margin: 4px 0 6px; padding: 3px 10px; border-radius: 6px; border: 1px solid #3a3c48; background: #23242c; color: #7cc4ff; font: 600 12px system-ui, sans-serif; cursor: pointer; } .gram-all:hover { background: #2c2e38; }
    .hint.busy::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 7px; border-radius: 50%; border: 2px solid #6aa8ff; border-right-color: transparent; vertical-align: -1px; animation: kwspin .8s linear infinite; }
    @keyframes kwspin { to { transform: rotate(360deg); } }`;
  root.appendChild(st);
  const layer = el('div', 'layer'); root.appendChild(layer);
  const tip = el('div', 'tip'); tip.hidden = true; layer.appendChild(tip);
  const toastEl = el('div', 'toast'); toastEl.hidden = true; layer.appendChild(toastEl);
  function mount() {
    if (dead) return;
    if (!host.isConnected) document.documentElement.appendChild(host);
    if (!pageStyle.isConnected) (document.head || document.documentElement).appendChild(pageStyle);
  }
  let toastT = 0;
  function toast(text, ms = 2200) { mount(); toastEl.textContent = text; toastEl.hidden = false; clearTimeout(toastT); if (ms) toastT = setTimeout(() => { toastEl.hidden = true; }, ms); }

  // ---------- which text to touch ----------
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'CODE', 'KBD', 'SAMP', 'RT', 'RP', 'SVG', 'MATH', 'TEMPLATE', 'IFRAME', 'CANVAS', 'VIDEO', 'AUDIO', 'OBJECT', 'TITLE', 'HEAD']);
  let skipMemo = new WeakMap();
  function skipEl(e) {
    if (!e) return true;
    if (skipMemo.has(e)) return skipMemo.get(e);
    let r = false;
    if (SKIP.has(e.tagName) || SKIP.has(String(e.tagName).toUpperCase())) r = true;
    else if (e.isContentEditable && e.getAttribute('contenteditable') != null) r = true;
    else if (e.id && /^kotoba-/.test(e.id)) r = true; // our own (YouTube line, game layer, tutor…)
    else if (e.hasAttribute('data-kmg-hid') || e.hasAttribute('data-kt-ja')) r = true; // hidden captions; Kotoba Tutor has its own dictionary
    else if (e.classList && (e.classList.contains('kmgw') || e.classList.contains('kmgw-en'))) r = true; // already done
    else if (mode === 'translate' && (e.getAttribute('translate') === 'no' || (e.classList && e.classList.contains('notranslate')))) r = true;
    else r = e.parentElement ? skipEl(e.parentElement) : false;
    skipMemo.set(e, r);
    return r;
  }
  const INLINE = /^(inline|contents|ruby|ruby-base|ruby-text)$/;
  const disp = new WeakMap();
  function blockOf(e) {
    while (e && e !== document.body && e !== document.documentElement) {
      let d = disp.get(e); if (d == null) { d = getComputedStyle(e).display; disp.set(e, d); }
      if (!INLINE.test(d)) return e;
      e = e.parentElement;
    }
    return e || document.body;
  }
  const INTERACTIVE = /^(A|BUTTON|LABEL|SUMMARY)$/;
  function interactiveIn(n, block) { for (let e = n.parentElement; e && e !== block; e = e.parentElement) if (INTERACTIVE.test(e.tagName)) return e; return null; }

  // blocks with Japanese, done when they come near the screen
  let blocks = new Map(); // block element → { done }
  const io = new IntersectionObserver(ents => { for (const en of ents) if (en.isIntersecting) { io.unobserve(en.target); want(en.target); } }, { rootMargin: '150% 0px 150% 0px' });
  function findIn(rootNode) {
    if (!rootNode || mode === 'off') return;
    if (rootNode.nodeType === 3) { if (JP.test(rootNode.data) && !skipEl(rootNode.parentElement)) addBlock(blockOf(rootNode.parentElement)); return; }
    if (rootNode.nodeType !== 1 || skipEl(rootNode)) return;
    const tw = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, { acceptNode: n => (JP.test(n.data) && !skipEl(n.parentElement) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    for (let n; (n = tw.nextNode());) addBlock(blockOf(n.parentElement));
  }
  function addBlock(b) {
    if (!b) return;
    const i = blocks.get(b);
    if (i) { if (i.done) { i.done = false; io.observe(b); } return; } // the page added text to a block we already did
    blocks.set(b, { done: false }); io.observe(b);
  }
  // the text nodes that belong to this block (not to a block inside it)
  function textsOf(b) {
    const out = [];
    const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.data.trim() && !skipEl(n.parentElement) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    for (let n; (n = tw.nextNode());) if (blockOf(n.parentElement) === b && !inUnit.has(n)) out.push(n);
    return out;
  }

  // ---------- Translate the page ----------
  let units = [], unitOf = new WeakMap(); // block → [unit]; unit = { nodes, orig, ja, en, set }
  let ours = new WeakMap(), inUnit = new WeakSet(); // text node → the text we put there (so our own changes aren't "new text")
  const trQueue = []; let trT = 0, trBusy = false, trDone = 0, trErr = '';
  function want(b) {
    const info = blocks.get(b); if (!info || info.done || mode === 'off' || !b.isConnected) return;
    info.done = true;
    if (mode === 'translate') unitsFor(b).forEach(u => trQueue.push(u)), flushSoon();
    else parseBlock(b);
  }
  function unitsFor(b) {
    const nodes = textsOf(b); if (!nodes.some(n => JP.test(n.data))) return [];
    // one sentence per block when its pieces are just formatting (<b>, <span>); links and buttons stay their own piece
    const groups = []; let g = null;
    for (const n of nodes) {
      const ia = interactiveIn(n, b);
      if (ia) { groups.push({ nodes: [n], ia }); g = null; continue; }
      if (!g) { g = { nodes: [] }; groups.push(g); }
      g.nodes.push(n);
    }
    const out = [];
    for (const gr of groups) {
      const ja = gr.nodes.map(n => n.data).join('').replace(/\s+/g, ' ').trim();
      if (!JP.test(ja)) continue;
      if (ja.length > 1800) { for (const n of gr.nodes) if (JP.test(n.data)) out.push(mkUnit(b, [n])); continue; }
      out.push(mkUnit(b, gr.nodes));
    }
    return out;
  }
  function mkUnit(b, nodes) {
    const u = { b, nodes, orig: nodes.map(n => n.data), ja: nodes.map(n => n.data).join('').replace(/\s+/g, ' ').trim(), en: null, extra: null };
    nodes.forEach(n => inUnit.add(n));
    units.push(u); const l = unitOf.get(b) || []; l.push(u); unitOf.set(b, l);
    return u;
  }
  function flushSoon() { clearTimeout(trT); trT = setTimeout(flush, 120); }
  async function flush() {
    if (trBusy || mode !== 'translate') return;
    const batch = []; let n = 0;
    while (trQueue.length && batch.length < 60 && n < 4000) { const u = trQueue.shift(); if (!u.b.isConnected || u.en != null) continue; batch.push(u); n += u.ja.length; }
    if (!batch.length) { if (trDone) toast(trErr ? 'Translation: ' + trErr : 'Translated', 1500); trDone = 0; return; }
    trBusy = true;
    try {
      const en = await translateAll(batch.map(u => u.ja));
      if (mode === 'translate') batch.forEach((u, i) => applyTr(u, en[i] || ''));
      trDone += batch.length; trErr = '';
    } catch (e) { trErr = e.message; batch.forEach(u => { u.en = ''; }); }
    trBusy = false;
    if (trQueue.length) flushSoon(); else flush();
  }
  function applyTr(u, en) {
    u.en = en; if (!en) return;
    if (S.webShow === 'both') {
      const last = u.nodes[u.nodes.length - 1]; if (!last.isConnected) return;
      const x = el('span', 'kmgw-en', en); x.lang = 'en'; u.extra = x;
      last.parentNode.insertBefore(x, last.nextSibling);
      return;
    }
    // the page's own furigana over Japanese that is now English: hidden until the Japanese comes back
    for (const n of u.nodes) { const rb = n.parentElement && n.parentElement.closest('ruby'); if (rb) for (const rt of rb.querySelectorAll('rt, rp')) if (rt.style.display !== 'none') { rt.style.display = 'none'; (u.rts = u.rts || []).push(rt); } }
    u.nodes.forEach((n, i) => {
      const lead = /^\s/.test(u.orig[i]) ? ' ' : '', trail = /\s$/.test(u.orig[i]) ? ' ' : '';
      const v = i === 0 ? lead + en + trail : (lead || trail ? ' ' : '');
      n.data = v; ours.set(n, v);
    });
  }
  function undoTr() {
    for (const u of units) {
      if (u.extra) u.extra.remove();
      else if (u.en) u.nodes.forEach((n, i) => { if (ours.get(n) === n.data) n.data = u.orig[i]; });
      if (u.rts) for (const rt of u.rts) { rt.style.display = ''; if (rt.getAttribute('style') === '') rt.removeAttribute('style'); }
    }
    units = []; unitOf = new WeakMap(); ours = new WeakMap(); inUnit = new WeakSet(); trQueue.length = 0; hideTip();
  }
  let builtin = null;
  async function builtinTranslator() {
    if (builtin) return builtin;
    if (!('Translator' in self)) return null;
    const opts = { sourceLanguage: 'ja', targetLanguage: 'en' };
    const av = await Translator.availability(opts).catch(() => 'unavailable');
    if (av !== 'available' && !(av !== 'unavailable' && navigator.userActivation && navigator.userActivation.isActive)) return null;
    builtin = await Translator.create(opts);
    return builtin;
  }
  async function translateAll(lines) {
    let p = S.translator;
    if (p === 'auto' || p === 'builtin') {
      try { const t = await builtinTranslator(); if (t) { const out = []; for (const l of lines) out.push(await t.translate(l)); return out; } }
      catch (e) { if (p === 'builtin') throw new Error('Built-in translation failed: ' + e.message); }
      if (p === 'builtin') throw new Error('This browser has no built-in Japanese→English translation. Pick another translator in Kotoba Web settings.');
      p = S.deeplKey ? 'deepl' : 'google';
    }
    const r = await send({ type: 'mm-translate', lines, provider: p, page: true });
    if (r.error) throw new Error(r.error);
    return r.lines;
  }

  // hover a translated part → the original Japanese (split into words, hover them for the dictionary)
  let tipFor = null, tipT = 0, tipOver = false;
  function unitAt(t) {
    for (let e = t && t.nodeType === 1 ? t : t && t.parentElement; e && e !== document.body; e = e.parentElement) {
      const l = unitOf.get(e); if (!l) continue;
      const done = l.filter(u => u.en && !u.extra); if (!done.length) return null;
      return done.find(u => u.nodes.some(n => t.contains(n) || n.parentElement === t)) || done[0];
    }
    return null;
  }
  async function showTip(u) {
    mount(); tipFor = u; tip.textContent = '';
    const ja = el('div', 'ja'); ja.lang = 'ja'; ja.textContent = u.ja; tip.appendChild(ja);
    tip.appendChild(el('div', 'en', u.en));
    tip.hidden = false; placeTip(u);
    const r = await send({ type: 'mm-words', texts: [u.ja] });
    if (tipFor !== u || !r.words || !r.words[0]) return;
    const ws = r.words[0], [sts, pas] = await Promise.all([statuses(ws), pitches(ws)]);
    if (tipFor !== u) return;
    ja.textContent = ''; ja.appendChild(wordsNode(ws, sts, pas, false)); recOf.set(ja, { words: ws, sts, pas }); placeTip(u);
  }
  function placeTip(u) {
    const r = u.b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.min(Math.max(8, r.left), innerWidth - w - 8);
    let top = r.top - h - 6; if (top < 8) top = Math.min(r.bottom + 6, innerHeight - h - 8);
    tip.style.left = left + 'px'; tip.style.top = Math.max(8, top) + 'px';
  }
  function hideTip() { tip.hidden = true; tipFor = null; }
  tip.addEventListener('mouseenter', () => { tipOver = true; clearTimeout(tipT); });
  tip.addEventListener('mouseleave', () => { tipOver = false; tipT = setTimeout(() => { if (!Card.hovered && !Card.sticky) { hideTip(); Card.hide(); } }, 350); });

  // ---------- Read the page (parse words) ----------
  const parsed = new Map(); // wrapper span → { orig, words, sts, pas, b }
  const pQueue = []; let pT = 0, pBusy = false, pCount = 0;
  function parseBlock(b) { for (const n of textsOf(b)) if (JP.test(n.data)) pQueue.push({ n, b }); clearTimeout(pT); pT = setTimeout(parseFlush, 80); }
  async function parseFlush() {
    if (pBusy || mode !== 'parse') return;
    const batch = []; let len = 0;
    while (pQueue.length && batch.length < 80 && len < 6000) { const x = pQueue.shift(); if (!x.n.isConnected || !x.n.parentNode) continue; batch.push(x); len += x.n.data.length; }
    if (!batch.length) { if (pCount) toast('Read', 1200); pCount = 0; return; }
    pBusy = true;
    const r = await send({ type: 'mm-words', texts: batch.map(x => x.n.data) });
    if (r.error) { pBusy = false; toast('Read the page: ' + r.error, 4000); pQueue.length = 0; return; }
    const all = r.words || [];
    const flat = all.flat();
    const [sts, pas] = await Promise.all([statuses(flat), pitches(flat)]);
    let k = 0;
    batch.forEach((x, i) => {
      const ws = all[i] || [], s1 = sts.slice(k, k + ws.length), p1 = pas.slice(k, k + ws.length); k += ws.length;
      if (mode !== 'parse' || !x.n.isConnected || !ws.length) return;
      if (ws.map(w => w.surface).join('') !== x.n.data) return; // the tokenizer changed the text: leave it alone
      const inRuby = !!(x.n.parentElement && x.n.parentElement.closest('ruby'));
      const wrap = el('span', 'kmgw'); wrap.lang = 'ja';
      const rec = { orig: x.n.data, words: ws, sts: s1, pas: p1, b: x.b, noFuri: inRuby };
      wrap.appendChild(wordsNode(ws, s1, p1, inRuby));
      parsed.set(wrap, rec); recOf.set(wrap, rec);
      x.n.parentNode.replaceChild(wrap, x.n);
    });
    pCount += batch.length; pBusy = false;
    parseFlush();
  }
  function redrawParsed() { for (const [wrap, rec] of parsed) { if (!wrap.isConnected) { parsed.delete(wrap); continue; } wrap.textContent = ''; wrap.appendChild(wordsNode(rec.words, rec.sts, rec.pas, rec.noFuri)); } }
  function undoParse() {
    for (const [wrap, rec] of parsed) if (wrap.isConnected) wrap.replaceWith(document.createTextNode(rec.orig));
    parsed.clear(); pQueue.length = 0;
  }
  const recOf = new WeakMap(); // wrapper (or the pop-up's unit) → its words
  const pitchOn = s => S.webPitch === 'all' || (S.webPitch === 'new' && s && s !== 'KNOWN' && s !== 'IGNORED');
  const furiOn = (w, s) => S.webFuri === 'on' || (S.webFuri !== 'off' && w.content && s !== 'KNOWN' && s !== 'IGNORED');
  function wordsNode(ws, sts, pas, noFuri) {
    const f = document.createDocumentFragment();
    ws.forEach((w, k) => {
      const s = sts[k];
      const span = el('span', 'kmgw-w' + (w.content ? ' kmgw-c' : '') + (w.content && s && s !== 'KNOWN' && s !== 'IGNORED' && S.webUnderline !== false ? ' kmgw-' + (s === 'LEARNING' ? 'learning' : 'new') : '') + (pas[k] && pitchOn(s) ? ' kmgw-pa-' + pas[k] : ''));
      span.dataset.k = k;
      if (!noFuri && furiOn(w, s) && KANJI.test(w.surface)) {
        for (const [txt, rd] of (w.furi || [[w.surface, w.reading]])) {
          if (rd && KANJI.test(txt)) for (const [a, b] of JA.rubyParts(txt, rd)) { if (b) { const r = el('ruby'); r.append(a, el('rt', null, b)); span.appendChild(r); } else span.append(a); }
          else span.append(txt);
        }
      } else span.textContent = w.surface;
      f.appendChild(span);
    });
    return f;
  }
  // a word span → { rec, k }
  function wordAt(t) {
    const span = t && t.closest ? t.closest('.kmgw-w') : null; if (!span) return null;
    const wrap = span.parentElement; const rec = wrap && recOf.get(wrap);
    if (!rec) return null;
    const k = +span.dataset.k; if (!rec.words[k] || !rec.words[k].content) return null;
    return { span, rec, k, w: rec.words[k] };
  }
  async function statuses(ws) {
    const ask = [], at = [], out = ws.map(() => null);
    ws.forEach((w, k) => { if (w.content) { ask.push([w.base, w.baseReading || '']); at.push(k); } });
    if (!ask.length) return out;
    const r = await send({ type: 'mm-status', words: ask });
    if (r.statuses) r.statuses.forEach((s, n) => { out[at[n]] = s || 'NEW'; });
    return out;
  }
  async function pitches(ws) {
    const out = ws.map(() => null); if (S.webPitch === 'off') return out;
    const ask = [], at = [];
    ws.forEach((w, k) => { if (w.content) { ask.push([w.base || w.surface, w.baseReading || w.reading || '', /動詞|形容詞/.test(w.pos || '')]); at.push(k); } });
    if (!ask.length) return out;
    const r = await send({ type: 'mm-pitch', words: ask });
    if (r.patterns) r.patterns.forEach((p, n) => { out[at[n]] = p ? p[0] : null; });
    return out;
  }
  async function refreshStatuses() {
    const list = [...parsed.values()]; if (!list.length) return;
    const flat = list.flatMap(r => r.words), sts = await statuses(flat); let k = 0;
    for (const r of list) { r.sts = sts.slice(k, k + r.words.length); k += r.words.length; }
    redrawParsed();
  }

  // ---------- the dictionary card ----------
  const forced = new Set();
  const Card = KMCard.create({
    layer, send,
    onEnter: () => { clearTimeout(tipT); },
    onLeave: () => { if (!tipOver && !tip.hidden) tipT = setTimeout(() => { if (!tipOver && !Card.hovered) hideTip(); }, 350); },
    onMarked: () => refreshStatuses(),
    anki: (w, cur) => addCard(hover, cur),
    breakdown: () => webBd(hover),
    quick: () => webQuick(hover), quickKey: () => KMKeys.short(S.keys, 'quickTr'), onShow: () => QT.close('popup'),
    breakdownKey: () => KMKeys.short(S.keys, 'ytBd'), keys: () => S && S.keys,
    avoid: () => (bdp.hidden ? null : bdp.getBoundingClientRect()), // never over the open breakdown
  });

  // ---------- breakdown of the sentence (card button, or Shift+B on a word) ----------
  const bdp = el('div', 'bdp'); bdp.hidden = true; layer.appendChild(bdp);
  let bdSeq = 0, bdPos = null, bdAt = null;
  function closeBd() { bdp.hidden = true; bdp.textContent = ''; bdSeq++; bdPos = null; bdAt = null; }
  function placeBd() {
    if (bdp.hidden) return;
    const w = bdp.offsetWidth, h = bdp.offsetHeight;
    let x, y;
    if (bdPos) { x = bdPos.x; y = bdPos.y; }
    else {
      const r = bdAt && bdAt.isConnected ? bdAt.getBoundingClientRect() : { left: innerWidth / 2 - w / 2, top: innerHeight / 3, bottom: innerHeight / 3, width: 0 };
      x = r.left + r.width / 2 - w / 2; y = r.bottom + 10;
      if (y + h > innerHeight - 8 && r.top - h - 10 > 8) y = r.top - h - 10;
    }
    bdp.style.left = Math.min(Math.max(8, x), Math.max(8, innerWidth - w - 8)) + 'px';
    bdp.style.top = Math.min(Math.max(8, y), Math.max(8, innerHeight - h - 8)) + 'px';
  }
  async function webBd(h) {
    if (!h || !S) return;
    QT.close('breakdown'); Card.hide(); mount();
    const sen = sentenceOf(h.rec, h.k), text = sen.words.map(x => x.surface).join('').trim();
    const my = ++bdSeq; bdPos = null; bdAt = h.span;
    bdp.textContent = ''; bdp.hidden = false;
    const top = el('div', 'bdtop'), x = el('button', 'x', '✕'); x.title = 'Close (Esc)'; x.onclick = e => { e.stopPropagation(); closeBd(); };
    const se = el('span', 'sent', text); se.lang = 'ja'; top.append(se, x); bdp.appendChild(top);
    const row = (lab, val) => { const e = el('div', 'row'); e.appendChild(el('span', 'lab', lab)); e.appendChild(document.createTextNode(val)); return e; };
    const wait = el('div', 'hint busy', 'Breaking down…'); bdp.appendChild(wait); placeBd();
    let got = false;
    send({ type: 'mm-quick', sentence: text, before: [], after: [] }).then(q => { // the translation from a quick model first
      if (got || my !== bdSeq || !q || !q.translation || !wait.isConnected) return;
      const r = row('T', q.translation); wait.replaceWith(r); r.after(el('div', 'hint busy', 'Adding the word by word…')); placeBd();
    });
    const r = await send({ type: 'mm-breakdown', sentence: text, before: [], after: [] }); got = true;
    if (my !== bdSeq) return;
    while (bdp.lastChild !== top) bdp.lastChild.remove();
    if (r.error || !(r.translation || (r.chunks && r.chunks.length))) { bdp.appendChild(el('div', 'err', r.error || 'No breakdown.')); placeBd(); return; }
    if (r.translation) bdp.appendChild(row('T', r.translation));
    if (r.literal) bdp.appendChild(row('L', r.literal));
    if (r.chunks && r.chunks.length) {
      const t = el('table'), want = [h.w.surface, h.w.base].filter(Boolean); let hit = false;
      for (const c of r.chunks) {
        const tr = el('tr'), cc = el('td', 'c', c.chunk || ''); cc.lang = 'ja';
        if (!hit && want.some(w => c.chunk && c.chunk.includes(w))) { tr.classList.add('hit'); hit = true; }
        tr.append(cc, el('td', null, c.meaning || ''), el('td', 'n', c.explanation || '')); t.appendChild(tr);
        const fh = typeof Forms !== 'undefined' ? Forms.deep(c, undefined, 'bd-form') : ''; // the grammar point's Parts + Pattern (loads when opened)
        if (fh) { const g = el('tr', 'tg'), td = el('td'); td.colSpan = 3; td.innerHTML = fh; g.appendChild(td); t.appendChild(g); if (Forms.lazy) Forms.lazy(g, c, async c => { const q = await send({ type: 'mm-deep', chunk: c.chunk, sentence: text, name: c.gram }); if (q.error) throw new Error(q.error); return q; }, undefined, 'bd-form'); }
      }
      bdp.appendChild(t);
      const gb = typeof Forms !== 'undefined' && Forms.grammarButton && Forms.grammarButton(t, 'gram-all'); if (gb) bdp.appendChild(gb);
    }
    if (r.nuance) bdp.appendChild(row('N', r.nuance));
    if (r.source === 'google') bdp.appendChild(el('div', 'hint', r.aiError ? 'AI breakdown failed (' + r.aiError + '), so this is word by word from Google.' : 'Word by word from Google (no AI).'));
    placeBd();
  }
  // drag it by its top row; it stays there until it closes
  { let d = null;
    bdp.addEventListener('pointerdown', e => {
      const t = e.composedPath()[0];
      if (e.button !== 0 || !(t.closest && t.closest('.bdtop')) || t.closest('button')) return;
      e.preventDefault(); const r = bdp.getBoundingClientRect(); d = { x: e.clientX, y: e.clientY, l: r.left, t: r.top };
      try { bdp.setPointerCapture(e.pointerId); } catch {}
    });
    bdp.addEventListener('pointermove', e => { if (!d) return; bdp.classList.add('drag'); bdPos = { x: d.l + e.clientX - d.x, y: d.t + e.clientY - d.y }; placeBd(); });
    bdp.addEventListener('pointerup', e => { if (!d) return; d = null; bdp.classList.remove('drag'); try { bdp.releasePointerCapture(e.pointerId); } catch {} });
  }
  // ---------- quick translation (Shift+V, 1.27.0, his ask) ----------
  // Only the English of the sentence under the mouse: on any Japanese text of any page, also when Read page is off.
  const QT = KMQuick.create({ parent: layer });
  let qWord = null;
  const noQuick = e => !!e.closest('script, style, noscript, textarea, input, select, rt, rp, [data-kmg-hid], [id^="kotoba-"]');
  // the sentence at (x, y): { text, before, after, range }; e = the element there
  function sentenceAt(e, x, y) {
    if (!e || !e.closest || noQuick(e) && !e.closest('rt')) return null;
    const b = blockOf(e), chars = []; let text = ''; // chars[i] = [text node, offset] of text[i]
    const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n; (n = tw.nextNode()) && text.length < 20000;) {
      if (n.nodeType === 1) { if (n.tagName === 'BR' && text) { text += '\n'; chars.push(null); } continue; }
      if (!n.data.trim() || noQuick(n.parentElement) || blockOf(n.parentElement) !== b) continue;
      const pre = /^(pre|break-spaces)/.test(getComputedStyle(n.parentElement).whiteSpace);
      for (let i = 0; i < n.data.length; i++) { text += n.data[i] === '\n' && !pre ? ' ' : n.data[i]; chars.push([n, i]); }
    }
    if (!JP.test(text)) return null;
    // ends at 。！？ (with closing quotes, unless 「…。」と goes on) or a line break
    const list = [...text.matchAll(/(?:[。！？!?]+[」』）)”]+(?=と|って)|[^。！？!?\n])*(?:[。！？!?]+[」』）)”]*|\n|$)/g)].filter(m => m[0].trim());
    const pick = list.findIndex(m => { const r = rangeOf(m); return r && [...r.getClientRects()].some(q => x >= q.left - 2 && x <= q.right + 2 && y >= q.top - 2 && y <= q.bottom + 2); });
    if (pick < 0 || !JP.test(list[pick][0])) return null;
    const say = k => (list[k] ? [list[k][0].replace(/\s+/g, ' ').trim()] : []);
    return { text: say(pick)[0].slice(0, 600), before: say(pick - 1), after: say(pick + 1), range: rangeOf(list[pick]) };
    function rangeOf(m) {
      let a = m.index, z = m.index + m[0].length - 1;
      while (a <= z && (!chars[a] || !text[a].trim())) a++;
      while (z > a && (!chars[z] || !text[z].trim())) z--;
      if (a > z) return null;
      const r = document.createRange(); r.setStart(chars[a][0], chars[a][1]); r.setEnd(chars[z][0], chars[z][1] + 1); return r;
    }
  }
  // h = a word of ours (Read page, the original-text pop-up, the card open on it); without one, the page text under the mouse
  function quickAt(h) {
    if (h) {
      const r = (h.span.getClientRects()[0] || h.span.getBoundingClientRect()), s = root.contains(h.span) ? null : sentenceAt(h.span, r.left + r.width / 2, r.top + r.height / 2);
      if (s) return s;
      const sen = sentenceOf(h.rec, h.k); return { text: sen.words.map(w => w.surface).join('').trim(), before: [], after: [], span: h.span };
    }
    const m = KMQuick.mouse(); return sentenceAt(document.elementFromPoint(m.x, m.y), m.x, m.y);
  }
  function webQuick(h, s = quickAt(h)) {
    if (!s) return;
    mount(); clearTimeout(overT); Card.hide(); if (!bdp.hidden) closeBd();
    QT.toggle({
      key: s.text,
      anchor: () => (s.span ? (s.span.isConnected ? s.span.getBoundingClientRect() : null) : s.range.getBoundingClientRect()),
      ask: async () => { const r = await send({ type: 'mm-quick', solo: true, sentence: s.text, before: s.before, after: s.after }); if (r.error) throw new Error(r.error); return r; },
    });
    qWord = h ? h.span : null;
  }
  let hover = null, overT = 0;
  // the sentence around word k (split at 。！？)
  function sentenceOf(rec, k) {
    const end = w => /[。！？!?]$/.test(w.surface);
    let a = k, b = k;
    while (a > 0 && !end(rec.words[a - 1])) a--;
    while (b < rec.words.length - 1 && !end(rec.words[b])) b++;
    return { from: a, words: rec.words.slice(a, b + 1) };
  }
  async function addCard(h, cur) {
    if (!h) return { error: 'Point at a word first.' };
    const w = h.w; cur = cur || { word: w.base || w.surface, reading: w.baseReading || '' };
    const sen = sentenceOf(h.rec, h.k), plain = sen.words.map(x => x.surface).join('').trim();
    const key = cur.word + '|' + plain, force = forced.has(key);
    // every card carries the AI breakdown (his rule): no AI breakdown → say so, a second click makes it anyway
    let bd = null;
    if (S.bdBy !== 'google') {
      const r = await send({ type: 'mm-breakdown', sentence: plain, before: [], after: [] });
      if (!r.error && r.source !== 'google') bd = r;
      else if (!forced.has('bd|' + key)) { forced.add('bd|' + key); return { error: 'No AI breakdown (' + (r.error || r.aiError || 'AI not connected') + ') · click to add anyway' }; }
      else if (!r.error) bd = r;
    }
    const plainWords = sen.words.map(x => ({ surface: x.surface, reading: x.reading, base: x.base, baseReading: x.baseReading, pos: x.pos, content: x.content, furi: x.furi, fix: !!x.fix }));
    const target = plainWords.map((x, n) => (x.content && (x.base || x.surface) === (w.base || w.surface) ? n : -1)).filter(n => n >= 0);
    const r = await send({ type: 'mm-anki', card: {
      kind: 'word', word: cur.word, reading: cur.reading, surface: w.surface, pos: w.pos, meaning: '',
      words: plainWords, target, before: [], after: [], plain, translation: (bd && bd.translation) || '', breakdown: bd,
      audio: '', picture: '', source: 'Kotoba Web · ' + (document.title || location.hostname).slice(0, 80), force } });
    if (r.dup) { forced.add(key); return { error: `Already in Anki (${r.dup}) · click to add anyway` }; }
    forced.delete(key); forced.delete('bd|' + key);
    if (!r.error) refreshStatuses();
    return r;
  }
  function openCard(h, sticky) { if (!sticky && QT.open && qWord === h.span) return; hover = h; Card.cancelHide(); Card.show(h.span, h.w, h.rec.sts[h.k], sticky); } // (a hide planned when the mouse left the last word must not close this one)
  let shiftHeld = false;
  document.addEventListener('mouseover', e => {
    if (dead || mode === 'off' || !S) return;
    const t = e.composedPath()[0] || e.target;
    if (t === host || (t && t.getRootNode && t.getRootNode() === root)) {
      // inside the pop-up with the original Japanese
      const h = wordAt(t); if (!h) return;
      clearTimeout(overT); overT = Card.intent(h.span, () => openCard(h, false), Math.max(140, Math.round(1000 * (+S.popDelay || 0))), e); return;
    }
    if (mode === 'parse') {
      const h = wordAt(t);
      if (!h) return;
      if (S.webHover === 'shift' && !e.shiftKey && !shiftHeld) { hover = h; return; }
      clearTimeout(overT); overT = Card.intent(h.span, () => openCard(h, false), Math.max(140, Math.round(1000 * (+S.popDelay || 0))), e);
    } else if (mode === 'translate' && S.webShow !== 'both' && S.webHover !== 'off') {
      const u = unitAt(t);
      if (!u) { if (!tip.hidden && !tipOver) { clearTimeout(tipT); tipT = setTimeout(() => { if (!tipOver && !Card.hovered && !Card.sticky) { hideTip(); Card.hide(); } }, 350); } return; }
      if (u === tipFor) { clearTimeout(tipT); return; }
      if (S.webHover === 'shift' && !e.shiftKey && !shiftHeld) return;
      clearTimeout(tipT); tipT = setTimeout(() => { if (mode === 'translate') showTip(u); }, 300);
    }
  }, true);
  document.addEventListener('mouseout', e => {
    if (mode !== 'parse') return;
    const t = e.composedPath()[0] || e.target;
    const span = t && t.closest && t.closest('.kmgw-w');
    if (!span || (e.relatedTarget && span.contains(e.relatedTarget))) return; // moving inside the word (its furigana)
    clearTimeout(overT); if (!Card.sticky) Card.hideLater();
  }, true);
  document.addEventListener('click', e => {
    if (mode !== 'parse') return;
    const h = wordAt(e.composedPath()[0] || e.target); if (!h) return;
    if (h.span.closest('a, button')) return; // a link stays a link
    e.preventDefault(); openCard(h, true);
  }, true);
  document.addEventListener('mousedown', e => {
    if (e.composedPath().includes(host)) return;
    if (!bdp.hidden) closeBd(); // a click outside closes the breakdown
    const h = wordAt(e.composedPath()[0] || e.target); if (h) return;
    if (Card.open) Card.hide();
    if (!tip.hidden) hideTip();
  }, true);
  addEventListener('scroll', () => { if (tipFor && !tip.hidden) placeTip(tipFor); if (Card.open) Card.place(); if (!bdp.hidden && !bdPos) placeBd(); }, { passive: true, capture: true });

  // ---------- modes ----------
  let mo = null;
  function start(m) {
    if (!S) return;
    if (mode !== 'off') stop(true);
    mode = m; mount(); skipMemo = new WeakMap(); blocks = new Map();
    findIn(document.body);
    if (!blocks.size) toast('No Japanese text on this page.', 2000);
    else toast(m === 'translate' ? 'Translating…' : 'Reading the page…', 0);
    if (!mo) mo = new MutationObserver(muts => {
      if (mode === 'off') return;
      for (const mu of muts) {
        if (mu.type === 'characterData') { const n = mu.target; if (ours.has(n) && ours.get(n) === n.data) continue; if (JP.test(n.data) && !skipEl(n.parentElement)) { inUnit.delete(n); addBlock(blockOf(n.parentElement)); } continue; }
        for (const n of mu.addedNodes) { if (n.nodeType === 1 && (n.classList.contains('kmgw') || n.classList.contains('kmgw-en') || n === host || n === pageStyle)) continue; findIn(n); }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function stop(quiet) {
    const was = mode;
    if (mo) mo.disconnect(); mo = null;
    io.disconnect(); blocks = new Map();
    if (was === 'translate') undoTr(); else if (was === 'parse') undoParse();
    mode = 'off'; Card.hide(); hideTip(); closeBd(); QT.close();
    if (!quiet && was !== 'off') toast(was === 'translate' ? 'Japanese again' : 'Words off', 1200);
  }
  function command(cmd) {
    if (!S) return;
    if ((S.siteOff || []).includes(location.hostname) && cmd !== 'stop') { KMSiteKeys.tip('Kotoba Web is off for ' + location.hostname + ' (' + KMKeys.short(S.keys, 'siteToggle') + ' or the popup turns it on)'); return; }
    if (cmd === 'translate') mode === 'translate' ? stop() : start('translate');
    else if (cmd === 'parse') mode === 'parse' ? stop() : start('parse');
  }

  // ---------- keys ----------
  function editable(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  const MARKS = { known: 'KNOWN', learning: 'LEARNING', unknown: 'UNKNOWN', ignore: 'IGNORED' };
  window.addEventListener('keydown', e => {
    if (e.key === 'Shift') shiftHeld = true;
    if (!S || dead || editable(e.composedPath()[0] || e.target)) return;
    if (e.key === 'Shift' && !e.repeat && mode === 'parse' && S.webHover === 'shift' && hover && hover.span.matches(':hover')) { openCard(hover, false); return; }
    if (e.key === 'Escape' && (Card.open || !tip.hidden || !bdp.hidden)) { Card.hide(); hideTip(); closeBd(); return; }
    if (KMSiteKeys.off() || KMSiteKeys.siteOff()) return; // hotkeys off on this site, or Kotoba Web off here (popup / Shift+H)
    const K = S.keys; let fn = null;
    if (KMKeys.match(e, K, 'translate')) fn = () => command('translate');
    else if (KMKeys.match(e, K, 'parse')) fn = () => command('parse');
    else if (KMKeys.match(e, K, 'quickTr')) {
      const h = mode !== 'off' && hover && hover.span.isConnected && (hover.span.matches(':hover') || Card.hovered) ? hover : null, s = quickAt(h);
      if (s) fn = () => webQuick(h, s); // nothing Japanese under the mouse: the video's line (yt.js) or the site gets the key
    } else if (mode !== 'off') {
      const h = hover && hover.span.isConnected && (hover.span.matches(':hover') || Card.hovered) ? hover : null;
      if (h && KMKeys.match(e, K, 'ytBd')) fn = () => (!bdp.hidden && bdAt === h.span ? closeBd() : webBd(h));
      else if (h && KMKeys.match(e, K, 'card')) fn = async () => { toast('Making a card for ' + (h.w.base || h.w.surface) + '…', 0); const r = await addCard(h); toast(r.error ? 'Card: ' + r.error : '✓ Card added' + (r.made > 1 ? ` (${r.made})` : ''), 3000); if (!r.error) Card.ankiCheck(); };
      else if (h) for (const id in MARKS) if (KMKeys.match(e, K, id)) { fn = async () => { const word = h.w.base || h.w.surface, r = await send({ type: 'mm-mark', word, status: MARKS[id] }); toast(r.error ? 'Mark: ' + r.error : r.on ? word + ': ' + id : word + ': mark removed', 1600); refreshStatuses(); }; break; }
    }
    if (fn) { e.preventDefault(); e.stopImmediatePropagation(); fn(); }
  }, true);
  window.addEventListener('keyup', e => { if (e.key === 'Shift') shiftHeld = false; }, true);

  // ---------- settings / messages ----------
  async function loadSettings() { const r = await send({ type: 'mm-settings' }); if (!r.error) S = r; }
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'sync' || !ch.settings || !alive()) return;
    const was = S;
    loadSettings().then(() => {
      if (!was || !S) return;
      // Kotoba Web turned off / on for this site (popup, 字 menu, Shift+H)
      const offNow = (S.siteOff || []).includes(location.hostname), offWas = (was.siteOff || []).includes(location.hostname);
      if (offNow && !offWas) { Card.hide(); hideTip(); closeBd(); if (mode !== 'off') stop(true); return; }
      if (!offNow && offWas && mode === 'off' && (S.webAutoSites || []).includes(location.hostname)) { start('parse'); return; }
      if (mode === 'parse' && ['webFuri', 'webPitch', 'webUnderline'].some(k => was[k] !== S[k])) { if (was.webPitch !== S.webPitch) start('parse'); else redrawParsed(); }
      if (mode === 'translate' && was.webShow !== S.webShow) start('translate');
    });
  });
  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (dead) return;
    if (msg.type === 'mm-ping') { reply({ ok: !!S, mode }); return; }
    if (msg.type === 'mm-cmd') command(msg.cmd);
    else if (msg.type === 'mm-known-changed') refreshStatuses();
  });
  document.addEventListener('kotoba-web-replaced', () => { dead = true; stop(true); host.remove(); pageStyle.remove(); });

  loadSettings().then(() => {
    // "Read pages on this site automatically" (popup)
    if (S && (S.webAutoSites || []).includes(location.hostname) && !(S.siteOff || []).includes(location.hostname)) { if (document.body) start('parse'); else addEventListener('DOMContentLoaded', () => start('parse')); }
  });
})();
