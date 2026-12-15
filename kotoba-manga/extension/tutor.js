// Kotoba Tutor (claude.ai page, repo kotoba-tutor/): hover any word in the tutor's Japanese for the Kotoba Mine
// dictionary card, with ＋ Anki. The tutor lives in a sandboxed frame on claude.ai, so this script runs in every
// frame (manifest: all_frames + match_origin_as_fallback) and does nothing unless the frame is the tutor
// (<meta name="kotoba-tutor">). The page marks its Japanese with [data-kt-ja] and keeps the sentences, English and
// breakdown in <script type="application/json" id="ktData">. The page's own DOM is never changed.
(() => {
  'use strict';
  if (window.__kotobaTutor) return;
  const isTutor = () => !!document.querySelector('meta[name="kotoba-tutor"]');
  if (!isTutor()) return;
  window.__kotobaTutor = true;

  const send = msg => new Promise(res => {
    try { chrome.runtime.sendMessage(msg, r => res(chrome.runtime.lastError ? { error: 'Kotoba Manga was reloaded: reload this page.' } : (r || {}))); }
    catch { res({ error: 'Kotoba Manga was reloaded: reload this page.' }); }
  });
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };

  async function start() {
    // The dictionary card code (lib/japanese.js + lib/card.js) only loads in top frames; bring it into this one.
    if (typeof KMCard === 'undefined' || typeof JA === 'undefined') {
      const r = await send({ type: 'mm-tutor-libs', need: [typeof JA === 'undefined', typeof KMCard === 'undefined'] });
      if (r.error || typeof KMCard === 'undefined') { console.warn('Kotoba Manga (tutor):', r.error || 'card code missing'); return; }
    }
    const host = document.createElement('div');
    host.id = 'kotoba-manga-tutor';
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483646;top:0;left:0;width:0;height:0;';
    const root = host.attachShadow({ mode: 'open' }); // open: tests can look inside (the tutor page itself never does)
    // claude.ai pages have a strict CSP: use constructed style sheets (with <link> as a backup)
    const sheets = [];
    for (const f of ['card.css', 'overlay.css']) {
      try { const sh = new CSSStyleSheet(); sh.replaceSync(await (await fetch(chrome.runtime.getURL(f))).text()); sheets.push(sh); }
      catch { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = chrome.runtime.getURL(f); root.appendChild(l); }
    }
    root.adoptedStyleSheets = sheets;
    const extra = new CSSStyleSheet();
    extra.replaceSync('.hl{position:fixed;pointer-events:none;border-radius:4px;background:rgba(30,136,255,.22);box-shadow:0 0 0 1px rgba(30,136,255,.35)} .hl[hidden]{display:none}');
    root.adoptedStyleSheets = [...sheets, extra];
    const layer = el('div', 'layer'); layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;';
    root.appendChild(layer);
    let hl = el('div', 'hl'); hl.style.opacity = '0'; layer.appendChild(hl);
    document.documentElement.appendChild(host);

    // ---------- the tutor's sentences ----------
    const data = () => { try { return JSON.parse(document.getElementById('ktData')?.textContent || 'null'); } catch { return null; } };
    const sentenceOf = s => { const d = data(); if (!d) return null; if (s === 'best') return { ...d.best, scene: d.scene }; const m = /^alt(\d+)$/.exec(s || ''); const a = m && d.alts && d.alts[+m[1]]; return a ? { ...a, breakdown: null, scene: d.scene } : null; };

    // tokenized text, cached (Kotoba Manga's kuromoji)
    const words = new Map();
    function wordsFor(text) {
      if (!words.has(text)) words.set(text, send({ type: 'mm-words', texts: [text] }).then(r => {
        const ws = (r.words && r.words[0]) || null; if (!ws) { words.delete(text); return null; }
        let at = 0; for (const w of ws) { const k = text.indexOf(w.surface, at); w.a = k < 0 ? at : k; w.b = w.a + w.surface.length; at = w.b; }
        return ws;
      }));
      return words.get(text);
    }
    const statuses = new Map();
    async function statusOf(w) {
      const key = w.base || w.surface;
      if (!statuses.has(key)) statuses.set(key, send({ type: 'mm-status', words: [[w.base || w.surface, w.baseReading || '']] }).then(r => (r.statuses && r.statuses[0]) || 'NEW'));
      return statuses.get(key);
    }

    // text nodes of an element in reading order, without furigana (<rt>)
    function textNodes(root) {
      const out = []; const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement && n.parentElement.closest('rt') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      for (let n; (n = tw.nextNode());) out.push(n);
      return out;
    }
    const plainOf = root => textNodes(root).map(n => n.data).join('');
    function offsetAt(root, x, y) {
      let node, off;
      if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); if (p) { node = p.offsetNode; off = p.offset; } }
      else if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); if (r) { node = r.startContainer; off = r.startOffset; } }
      if (!node || node.nodeType !== 3 || !root.contains(node)) return -1;
      let at = 0; for (const n of textNodes(root)) { if (n === node) return at + off; at += n.data.length; }
      return -1;
    }
    function rangeFor(root, a, b) {
      const r = document.createRange(); let at = 0, set = false;
      for (const n of textNodes(root)) {
        const end = at + n.data.length;
        if (!set && a < end) { r.setStart(n, a - at); set = true; }
        if (set && b <= end) { r.setEnd(n, b - at); return r; }
        at = end;
      }
      return set ? r : null;
    }
    // the character under the mouse must really be under it (caret APIs snap to the nearest one)
    function charRect(root, i) { const r = rangeFor(root, i, i + 1); return r && r.getBoundingClientRect(); }

    let hover = null, overT = null, moveT = null;
    // a new highlight element per word: the card treats a different element as a different word
    function showHl(rect) { const n = el('div', 'hl'); hl.replaceWith(n); hl = n; Object.assign(hl.style, { left: rect.left - 1 + 'px', top: rect.top - 1 + 'px', width: rect.width + 2 + 'px', height: rect.height + 2 + 'px' }); }
    async function onMove(e) {
      const root = e.target && e.target.closest && e.target.closest('[data-kt-ja]');
      if (!root) { if (hover) { hover = null; hl.style.opacity = '0'; clearTimeout(overT); if (!Card.sticky) Card.hideLater(); } return; }
      // the caret APIs give the gap nearest the mouse: on a character's right half that is AFTER it, so check both sides
      const at = offsetAt(root, e.clientX, e.clientY);
      const under = k => { const cr = k >= 0 && charRect(root, k); return cr && e.clientX >= cr.left - 1 && e.clientX <= cr.right + 1 && e.clientY >= cr.top - 4 && e.clientY <= cr.bottom + 4; };
      const i = under(at) ? at : under(at - 1) ? at - 1 : -1;
      const inside = i >= 0;
      const text = plainOf(root);
      const ws = inside ? await wordsFor(text) : null;
      const w = ws && ws.find(x => i >= x.a && i < x.b);
      if (!w || !w.content) { if (hover) { hover = null; hl.style.opacity = '0'; clearTimeout(overT); if (!Card.sticky) Card.hideLater(); } return; }
      if (hover && hover.root === root && hover.w === w) return;
      const range = rangeFor(root, w.a, w.b); if (!range) return;
      hover = { root, w, s: root.dataset.ktS || 'best', text };
      showHl(range.getBoundingClientRect());
      Card.cancelHide(); clearTimeout(overT);
      const h = hover;
      overT = Card.intent(null, async () => { if (hover !== h) return; Card.show(hl, w, await statusOf(w), false, null); }, 140, e);
    }
    document.addEventListener('mousemove', e => { clearTimeout(moveT); moveT = setTimeout(() => onMove(e), 30); }, { passive: true });
    const hideAll = () => { hover = null; hl.style.opacity = '0'; Card.hide(); };
    window.addEventListener('scroll', hideAll, { passive: true, capture: true });
    window.addEventListener('resize', hideAll, { passive: true });
    document.addEventListener('mousedown', e => { if (e.composedPath().includes(host)) return; if (Card.open) hideAll(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && Card.open) hideAll(); }, true);
    // read new answers ahead of time, so the first hover doesn't wait for the tokenizer
    let preT = null;
    const prefetch = () => { clearTimeout(preT); preT = setTimeout(() => document.querySelectorAll('[data-kt-ja]').forEach(r => { const t = plainOf(r); if (t) wordsFor(t); }), 200); };
    new MutationObserver(() => { if (hover && !hover.root.isConnected) hideAll(); prefetch(); }).observe(document.body, { childList: true, subtree: true });
    prefetch();

    // ---------- ＋ Anki: a Kotoba Mine word card from the tutor's sentence and breakdown ----------
    const forced = new Set();
    const plainWords = ws => ws.map(x => ({ surface: x.surface, reading: x.reading, base: x.base, baseReading: x.baseReading, pos: x.pos, content: x.content, furi: x.furi, fix: false }));
    async function addCard(w, cur) {
      const h = hover && hover.w === w ? hover : null;
      const sent = sentenceOf(h ? h.s : 'best'); if (!sent || !sent.text) return { error: 'No sentence.' };
      const ws = await wordsFor(sent.text); if (!ws) return { error: 'Could not read the sentence.' };
      cur = cur || { word: w.base || w.surface, reading: w.baseReading || '' };
      const base = w.base || w.surface;
      const target = ws.map((x, k) => x.content && (x.base || x.surface) === base ? k : -1).filter(k => k >= 0);
      const key = cur.word + '|' + sent.text, force = forced.has(key);
      const r = await send({ type: 'mm-anki', card: {
        kind: 'word', word: cur.word, reading: cur.reading, surface: w.surface, pos: w.pos, meaning: '',
        words: plainWords(ws), target, before: [], after: [], plain: sent.text, translation: sent.en || '', breakdown: sent.breakdown || null,
        audio: '', picture: '', source: 'Kotoba Tutor' + (sent.scene ? ' · ' + sent.scene : ''), force } });
      if (r.dup) { forced.add(key); return { error: `Already in Anki (${r.dup}) · click to add anyway` }; }
      forced.delete(key);
      if (!r.error) statuses.delete(base);
      return r;
    }

    const Card = KMCard.create({ layer, send, anki: addCard, onMarked: () => statuses.clear() });
    window.__kotobaTutorReady = true;
    document.documentElement.dataset.kotobaManga = 'tutor'; // lets the page (and tests) see the extension is on
  }
  start();
})();
