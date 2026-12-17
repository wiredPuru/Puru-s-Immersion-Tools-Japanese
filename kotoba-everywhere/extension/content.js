// Kotoba Everywhere: swaps English words on the page for Japanese words you know (from
// Kotoba Mine), conjugated to match, with furigana. Optional katakana for everything else.
// Hover a word for the Kotoba Mine dictionary card.
(() => {
  if (window.__kotobaEverywhere) return;
  window.__kotobaEverywhere = true;

  const HOST = location.hostname;
  const WORD_RE = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'CODE', 'PRE', 'KBD', 'SAMP', 'VAR', 'SVG', 'MATH', 'CANVAS', 'IFRAME', 'TEMPLATE', 'RUBY', 'RT']);
  const DEFAULTS = { enabled: true, disabledSites: [], types: { n: true, v: true, a: true, d: true }, statuses: { KNOWN: true, LEARNING: false, COMMON: false }, commonTop: 2000,
    furigana: 'on', pitchColors: false, katakana: false, wideSpaces: false, guessAmbiguous: false, excludedEn: [], excludedJa: [], keys: {} };
  let S = DEFAULTS;
  const cache = new Map(); // lowercase word -> { known: [...analyses] | null, kata: string | null }
  const info = new WeakMap(); // span -> word info
  let active = false, observer = null, pending = new Set(), timer = null, originalTitle = null, titleSet = null;

  // ---------- immersion tracker (1.3.0): words shown / hovered go to Kotoba Mine's tracker in batches ----------
  const tracked = { shown: 0, hovered: 0 }; let trackT = null;
  function track(k, n) { tracked[k] += n; if (!trackT) trackT = setTimeout(trackFlush, 10000); }
  function trackFlush() {
    clearTimeout(trackT); trackT = null;
    if (!tracked.shown && !tracked.hovered) return;
    const add = { 'ke.shown': tracked.shown, 'ke.hovered': tracked.hovered }; tracked.shown = tracked.hovered = 0;
    try { chrome.runtime.sendMessage({ type: 'ke-track', add }, () => void chrome.runtime.lastError); } catch {}
  }
  addEventListener('pagehide', trackFlush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) trackFlush(); });

  // ---------- settings ----------
  const isOn = s => s.enabled && !(s.disabledSites || []).includes(HOST);
  function applySettings(s) {
    const was = JSON.stringify([S.types, S.statuses, S.commonTop, S.katakana, S.guessAmbiguous, S.excludedEn, S.excludedJa]);
    S = { ...DEFAULTS, ...s, types: { ...DEFAULTS.types, ...s.types }, statuses: { ...DEFAULTS.statuses, ...s.statuses } };
    const root = document.documentElement;
    root.classList.toggle('ke-spaced', !!S.wideSpaces);
    root.classList.toggle('ke-furi-hover', S.furigana === 'hover');
    root.classList.toggle('ke-furi-off', S.furigana === 'off');
    root.classList.toggle('ke-pitch', !!S.pitchColors);
    const changed = was !== JSON.stringify([S.types, S.statuses, S.commonTop, S.katakana, S.guessAmbiguous, S.excludedEn, S.excludedJa]);
    if (changed) cache.clear();
    if (!isOn(S)) stop();
    else if (active && changed) refresh();
    else start();
  }
  chrome.storage.sync.get(DEFAULTS, applySettings);
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync') chrome.storage.sync.get(DEFAULTS, applySettings); });
  chrome.runtime.onMessage.addListener(msg => { if (msg && msg.type === 'ke-refresh' && active) refresh(); });

  // ---------- looking words up ----------
  function lookupWords(words) {
    const missing = words.filter(w => !cache.has(w));
    if (!missing.length) return Promise.resolve();
    return new Promise(resolve => {
      const done = res => {
        for (const w of missing) cache.set(w, { known: (res && res.known && res.known[w]) || null, kata: (res && res.kata && res.kata[w]) || null });
        resolve();
      };
      try {
        chrome.runtime.sendMessage({ type: 'ke-lookup', words: missing }, res => { if (chrome.runtime.lastError) return resolve(); done(res); });
      } catch { resolve(); }
    });
  }
  const keyFor = w => (w.length > 1 && w === w.toUpperCase() ? null : w.toLowerCase().replace(/’/g, "'"));

  // ---------- deciding what to show ----------
  const lc = w => w.toLowerCase().replace(/’/g, "'");
  const SENT_END = /[.!?:;"“”()\[\]|•·–—\n]\s*$/;

  // tokens: [{w, k, index, end}], i: which one. Returns a replacement or null.
  function decide(tokens, i, text, titleCase) {
    const t = tokens[i];
    const entry = cache.get(t.k);
    if (!entry || !entry.known) return null;
    // proper nouns: "Apple", "Will" in the middle of a normal sentence
    if (/^[A-Z]/.test(t.w) && !titleCase && !entry.known.some(a => a.c.some(c => c[10]))) {
      const before = text.slice(0, t.index);
      if (before.trim() && !SENT_END.test(before)) return null;
    }
    // words just before this one, nearest first, stopping at punctuation
    const prev = [];
    for (let j = i - 1, end = t.index; j >= 0 && prev.length < 2; j--) {
      const gap = text.slice(tokens[j].end, end);
      if (!/^[\s]*$/.test(gap)) break;
      prev.push(lc(tokens[j].w)); end = tokens[j].index;
    }
    const nextTok = tokens[i + 1] && /^[ \t]+$/.test(text.slice(t.end, tokens[i + 1].index)) ? lc(tokens[i + 1].w) : null;
    const slot = EN.slot(prev);
    // "watch shows": right after a verb, a word ending in -s is a plural noun, not "he shows"
    const prevE = i > 0 && prev.length ? cache.get(prev[0]) : null;
    const prevIsVerb = !!(prevE && prevE.known && prevE.known.some(x => (x.infl === 'base' || x.infl === 'past') && x.c.some(c => c[2] === 'v')));
    let opts = [];
    for (const a of entry.known) {
      if (a.amb && !S.guessAmbiguous) continue;
      for (const c of a.c) {
        const cls = c[2];
        if (slot === 'N' && !(cls === 'n' || cls === 'a')) continue;
        if (slot === 'V' && !(cls === 'v' || cls === 'd')) continue;
        if (slot === 'A' && cls === 'v' && !['ing', 'pp', 'past'].includes(a.infl)) continue;
        if (slot === 'A' && cls === 'n') continue;
        if (a.infl === 's3' && slot !== 'V' && (prevIsVerb || slot === 'N')) continue;
        // "my family lives in", "she works at": an -s word followed by in/at/the… is a verb, not a plural (命)
        if (a.infl === 'pl' && slot !== 'N' && prev[0] && !prevIsVerb && nextTok && (EN.PREP.has(nextTok) || EN.DET.has(nextTok) || nextTok === 'to' || nextTok === 'here' || nextTok === 'there')) continue;
        opts.push({ a, c });
      }
    }
    if (!opts.length) return null;
    const content = nextTok && !EN.STOP.has(nextTok);
    const classes = new Set(opts.map(o => o.c[2]));
    if (classes.size > 1 && new Set(opts.map(o => o.c[6])).size === 1) {
      // one Japanese word, several uses (有名 adj/noun, 勉強 noun/する verb): pick the use by context
      const order = slot === 'V' ? ['v', 'd', 'a', 'n'] : slot === 'N' ? (content ? ['a', 'n'] : ['n', 'a']) : slot === 'A' ? ['a', 'v', 'd'] : content ? ['a', 'd', 'n', 'v'] : ['d', 'n', 'a', 'v'];
      const pickCls = order.find(c => classes.has(c));
      if (pickCls) opts = opts.filter(o => o.c[2] === pickCls);
    } else if (classes.size > 1) {
      // different words for noun and verb (時計 / 見る): guess only when one is clearly better
      opts.sort((x, y) => x.c[4] - y.c[4]);
      const best = opts[0], other = opts.find(o => o.c[2] !== best.c[2]);
      if (!S.guessAmbiguous && other && other.c[4] - best.c[4] < 3) return null;
      opts = opts.filter(o => o.c[2] === best.c[2]);
    }
    opts.sort((x, y) => x.c[4] - y.c[4] || (x.a.infl === 'base' ? -1 : 1));
    const { a, c } = opts[0];
    // "it takes time", "it took a while" mean "needs", not 取る
    if (a.lemma === 'take' && (prev[0] === 'it' || prev[0] === 'that' || prev[0] === 'this')) return null;
    const cls = c[2];
    if (!S.types[cls]) return null;
    // how to conjugate, and which helper words ("was", "didn't") it swallows
    let want = 'dict', eat = 0;
    if (cls === 'v') {
      const p = prev[0], p2 = prev[1];
      if (a.infl === 'ing') {
        if (EN.BE_PRES.has(p)) { want = 'prog'; eat = 1; }
        else if (EN.BE_PAST.has(p)) { want = 'progPast'; eat = 1; }
        else return null; // "swimming is fun": skip rather than guess
      } else if (a.infl === 'past' || a.infl === 'pp') {
        if (EN.HAVE.has(p)) { want = 'past'; eat = 1; }
        else if (EN.BE_PRES.has(p) && a.infl === 'pp') { want = 'pass'; eat = 1; }
        else if (EN.BE_PAST.has(p) && a.infl === 'pp') { want = 'passPast'; eat = 1; }
        else if (a.infl === 'past') want = 'past';
        else want = 'past';
      } else {
        if (p === "don't" || p === "doesn't" || p === "dont") { want = 'neg'; eat = 1; }
        else if (p === "didn't" || p === 'didnt') { want = 'negPast'; eat = 1; }
        else if (p === 'not' && (p2 === 'do' || p2 === 'does')) { want = 'neg'; eat = 2; }
        else if (p === 'not' && p2 === 'did') { want = 'negPast'; eat = 2; }
      }
    } else if (cls === 'a' && c[3] === 'adj-na' && content && slot !== 'A') {
      want = 'na'; // "a quiet room" → 静かな room
    }
    const conj = JA.conjugate(c[0], c[1] || c[0], c[3], want);
    if (!conj) return null;
    const start = eat ? tokens[i - eat].index : t.index;
    return { start, end: t.end, form: conj.form, reading: c[1] ? conj.reading : '', c, a, want };
  }

  // ---------- page walking ----------
  function acceptable(node) {
    const p = node.parentElement;
    if (!p) return false;
    if (p.closest('.ke-w, .ke-k, .ke-sp, #ke-host')) return false;
    for (let el = p; el; el = el.parentElement) if (SKIP_TAGS.has(el.tagName)) return false;
    if (p.isContentEditable) return false;
    return /[A-Za-z]/.test(node.nodeValue);
  }
  function collectTextNodes(root, into) {
    if (root.nodeType === Node.TEXT_NODE) { if (acceptable(root)) into.push(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    if (root.nodeType === Node.ELEMENT_NODE && SKIP_TAGS.has(root.tagName)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (acceptable(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    let n; while ((n = walker.nextNode())) into.push(n);
  }
  async function convertRoots(roots) {
    const nodes = [];
    for (const r of roots) if (r.isConnected) collectTextNodes(r, nodes);
    if (!nodes.length) return;
    const words = new Set();
    for (const n of nodes) for (const m of n.nodeValue.matchAll(WORD_RE)) { const k = keyFor(m[0]); if (k) words.add(k); }
    await lookupWords([...words]);
    if (!active) return;
    pause();
    for (const n of nodes) if (n.isConnected) replaceNode(n);
    resume();
  }
  function isTitleCase(tokens) {
    const ws = tokens.slice(1).filter(t => t.w.length > 2 && !EN.STOP.has(lc(t.w)) || /^[A-Z]/.test(t.w));
    return ws.length >= 2 && ws.filter(t => /^[A-Z]/.test(t.w)).length / ws.length > 0.6;
  }
  function tokensOf(text) {
    return [...text.matchAll(WORD_RE)].map(m => ({ w: m[0], k: keyFor(m[0]), index: m.index, end: m.index + m[0].length }));
  }
  // Boxes that clip text (YouTube titles: 2 lines, then cut) can't grow taller for ruby.
  // There the furigana floats above the word instead, so the lines keep their height.
  const tightCache = new WeakMap();
  function isTight(el) {
    if (!el) return false;
    if (tightCache.has(el)) return tightCache.get(el);
    let tight = false;
    for (let e = el, d = 0; e && e !== document.body && d < 6 && !tight; e = e.parentElement, d++) {
      const cs = getComputedStyle(e);
      if (cs.webkitLineClamp && cs.webkitLineClamp !== 'none') tight = e;
      else if (/hidden|clip/.test(cs.overflowY) && (cs.maxHeight !== 'none' || /nowrap/.test(cs.whiteSpace) || e.style.height || (cs.display !== 'inline' && e.scrollHeight > e.clientHeight + 1))) tight = e;
      else if (/hidden|clip/.test(cs.overflowY) && cs.textOverflow === 'ellipsis') tight = e;
    }
    // room above the first line so its furigana isn't cut off at the top
    // Only on a plain text box: never on a box holding a picture (YouTube thumbnails keep their shape with
    // padding-top: 56.25%, so overriding the padding squashed them to a sliver) or one with its own padding.
    if (tight && !tight.querySelector('img, video, picture, canvas, svg, yt-image, yt-thumbnail-view-model')
      && parseFloat(getComputedStyle(tight).paddingTop) === 0 && !/%/.test(tight.style.paddingTop)) tight.classList.add('ke-tightbox');
    tightCache.set(el, tight);
    return tight;
  }
  // The Japanese goes in a closed shadow root: page parsers (Migaku, Yomitan, translators)
  // walk the page's text and would add their own furigana and underlines on top of ours,
  // split 見|せる, and pad the words with extra space. They can't see inside it.
  // The host keeps data-en (English) and data-ja (Japanese) for restoring and tests.
  let sheet = null;
  function shadowSheet() {
    if (sheet) return sheet;
    sheet = new CSSStyleSheet();
    sheet.replaceSync(`
      .w { white-space: nowrap; }
      .u { text-decoration: underline dotted rgba(188, 0, 45, 0.45); text-underline-offset: 3px; }
      ruby { ruby-position: over; ruby-align: center; }
      rt { font-size: 0.55em; line-height: 1; opacity: 0.85; user-select: none; text-decoration: none; }
      .rb { position: relative; display: inline; }
      .rt { position: absolute; left: 50%; bottom: calc(100% - 0.3em); transform: translateX(-50%); font-size: 0.5em; line-height: 1;
        white-space: nowrap; opacity: 0.85; pointer-events: none; user-select: none; font-weight: normal; text-decoration: none; }
      :host-context(.ke-furi-off) rt, :host-context(.ke-furi-off) .rt { display: none; }
      :host-context(.ke-furi-hover) rt, :host-context(.ke-furi-hover) .rt { visibility: hidden; }
      :host(:hover) rt, :host(:hover) .rt { visibility: visible !important; }
    `);
    return sheet;
  }
  const shadows = new WeakMap(); // host -> closed shadow root
  // parts: [[text, furigana|null]]; tight: furigana floats above instead of ruby (boxes that clip)
  function renderJa(host, parts, tight) {
    let root = shadows.get(host);
    if (!root) { root = host.attachShadow({ mode: 'closed' }); root.adoptedStyleSheets = [shadowSheet()]; shadows.set(host, root); }
    root.replaceChildren();
    const w = document.createElement('span'); w.className = 'w';
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    for (const [txt, furi] of parts) {
      if (!furi) { w.appendChild(mk('span', host.classList.contains('ke-w') ? 'u' : null, txt)); continue; }
      if (tight) { const rb = mk('span', 'rb u'); rb.append(txt, mk('span', 'rt', furi)); w.appendChild(rb); }
      else { const r = mk('ruby'); r.append(mk('span', 'u', txt), mk('rt', null, furi)); w.appendChild(r); }
    }
    root.appendChild(w);
    host.dataset.ja = parts.map(p => p[0]).join('');
  }
  const partsOf = new WeakMap();
  function makeTight(span) {
    if (span.classList.contains('ke-tight')) return;
    span.classList.add('ke-tight');
    renderJa(span, partsOf.get(span), true);
  }
  function replaceNode(node) {
    const parent = node.parentElement;
    const text = node.nodeValue;
    const tokens = tokensOf(text);
    const title = isTitleCase(tokens);
    let last = 0, frag = null;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (!t.k) continue;
      const r = decide(tokens, i, text, title);
      let el = null, start = t.index;
      if (r && r.start >= last) {
        el = knownSpan(text.slice(r.start, r.end), r);
        start = r.start;
      } else {
        const kana = S.katakana && cache.get(t.k) && cache.get(t.k).kata;
        if (kana) { el = document.createElement('span'); el.className = 'ke-k'; el.dataset.en = t.w; renderJa(el, [[kana, null]], false); }
      }
      if (!el) continue;
      frag = frag || document.createDocumentFragment();
      if (start > last) appendGap(frag, text.slice(last, start));
      frag.appendChild(el);
      last = r && el.classList.contains('ke-w') ? r.end : t.end;
    }
    if (!frag) return;
    if (last < text.length) appendGap(frag, text.slice(last));
    const made = [...frag.querySelectorAll('.ke-w')];
    node.replaceWith(frag);
    if (made.length) track('shown', made.length);
    if (made.length && S.furigana !== 'off' && isTight(parent)) made.forEach(makeTight);
  }
  function knownSpan(original, r) {
    const span = document.createElement('span');
    span.className = 'ke-w';
    if (r.c[8]) span.classList.add('ke-pa-' + r.c[8]);
    span.dataset.en = original;
    const parts = JA.rubyParts(r.form, r.reading);
    partsOf.set(span, parts);
    renderJa(span, parts, false);
    info.set(span, { en: original, lemma: r.a.lemma, infl: r.a.infl, want: r.want, form: r.form, reading: r.reading,
      dict: r.c[0], dictReading: r.c[1], cls: r.c[2], pos: r.c[3], status: r.c[5], kmForm: r.c[6], entry: r.c[7], pattern: r.c[8], accent: r.c[9] });
    return span;
  }
  // spaces between words get their own span so "wide spaces" can widen them
  function appendGap(frag, s) {
    for (const part of s.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { const sp = document.createElement('span'); sp.className = 'ke-sp'; sp.textContent = part; frag.appendChild(sp); }
      else frag.appendChild(document.createTextNode(part));
    }
  }

  async function convertTitle() {
    const t = originalTitle && document.title === titleSet ? originalTitle : document.title;
    if (!t || !/[A-Za-z]/.test(t)) return;
    const tokens = tokensOf(t);
    await lookupWords(tokens.map(x => x.k).filter(Boolean));
    if (!active) return;
    const title = isTitleCase(tokens);
    let out = '', last = 0;
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i]; if (!tk.k) continue;
      const r = decide(tokens, i, t, title);
      if (r && r.start >= last) { out += t.slice(last, r.start) + r.form; last = r.end; continue; }
      const kana = S.katakana && cache.get(tk.k) && cache.get(tk.k).kata;
      if (kana) { out += t.slice(last, tk.index) + kana; last = tk.end; }
    }
    out += t.slice(last);
    if (out !== t) { originalTitle = t; titleSet = out; pause(); document.title = out; resume(); }
  }

  // ---------- watching for new content ----------
  function onMutations(muts) {
    for (const m of muts) {
      if (m.type === 'characterData') pending.add(m.target);
      else for (const n of m.addedNodes) pending.add(n);
      if (m.target && (m.target.nodeName === 'TITLE' || (m.target.parentNode && m.target.parentNode.nodeName === 'TITLE'))) setTimeout(convertTitle, 0);
    }
    if (!timer) timer = setTimeout(() => { timer = null; const roots = [...pending]; pending = new Set(); convertRoots(roots); }, 150);
  }
  function pause() { if (observer) observer.disconnect(); }
  function resume() { if (observer && active) observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true }); }

  // ---------- on / off ----------
  function start() {
    if (active) return;
    active = true;
    observer = observer || new MutationObserver(onMutations);
    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('mouseout', onOut, true);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    convertRoots([document.body]);
    convertTitle();
    resume();
  }
  function restore() {
    const parents = new Set();
    for (const span of document.querySelectorAll('span.ke-w, span.ke-k, span.ke-sp')) {
      parents.add(span.parentNode);
      span.replaceWith(document.createTextNode(span.dataset.en || span.textContent));
    }
    for (const p of parents) p && p.normalize();
    if (originalTitle && document.title === titleSet) document.title = originalTitle;
    originalTitle = null;
  }
  function stop() {
    if (!active) return;
    active = false;
    pause();
    document.removeEventListener('mouseover', onOver, true);
    document.removeEventListener('mouseout', onOut, true);
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('mousedown', onDown, true);
    document.removeEventListener('keydown', onKey, true);
    Card.hide(true);
    restore();
  }
  function refresh() { cache.clear(); pause(); restore(); convertRoots([document.body]).then(convertTitle); resume(); }

  // ---------- hover card ----------
  let overTimer = null, outTimer = null;
  // keyMode: the card was opened with the next / previous keys. Hover changes nothing until the mouse really
  // moves (scrolling to the word makes the browser send hover events for whatever ends up under the pointer).
  let keyMode = false, mx = -1, my = -1;
  // a click anywhere but the card closes it
  function onDown(e) { if (Card.open && !Card.contains(e.target)) Card.hide(true); }
  function onMove(e) {
    if (keyMode && (Math.abs(e.clientX - mx) > 3 || Math.abs(e.clientY - my) > 3)) keyMode = false;
    if (!keyMode) { mx = e.clientX; my = e.clientY; }
  }
  function onOver(e) {
    if (keyMode && Card.open) return;
    const w = e.target.closest && e.target.closest('.ke-w, .ke-k');
    if (Card.contains(e.target)) { clearTimeout(outTimer); return; }
    if (!w) return;
    clearTimeout(outTimer); clearTimeout(overTimer);
    if (Card.isFor(w)) return;
    overTimer = setTimeout(() => Card.show(w, info.get(w)), Card.open ? 80 : 220);
  }
  function onOut(e) {
    if (keyMode && Card.open) return;
    const w = e.target.closest && (e.target.closest('.ke-w, .ke-k') || Card.contains(e.target));
    if (!w) return;
    clearTimeout(overTimer);
    clearTimeout(outTimer);
    outTimer = setTimeout(() => Card.hide(), 350);
  }
  // keys (lib/hotkeys.js, edited in the popup): next / previous word, hear, mark known. Esc closes the card.
  function onKey(e) { 
    const t = e.composedPath ? e.composedPath()[0] : e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const K = S.keys, eat = () => { e.preventDefault(); e.stopPropagation(); };
    if (Card.open && e.key === 'Escape' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { Card.hide(true); return; }
    for (const dir of ['next', 'prev']) if (KEKeys.match(e, K, dir)) {
      // Shift+← / → still extend a text selection you're making when no card is open
      const sel = getSelection();
      if (!Card.open && sel && !sel.isCollapsed && /^Arrow/.test(e.key)) return;
      if (step(dir === 'next' ? 1 : -1)) eat();
      return;
    }
    if (!Card.open) return;
    if (KEKeys.match(e, K, 'say')) { eat(); Card.say(); }
    else if (KEKeys.match(e, K, 'known')) { eat(); Card.markKnown(); }
  }
  // next / previous swapped word in reading order (top to bottom, left to right, as the page is written).
  // From the word whose card is open; with no card, from the first / last word on screen.
  function shown(w) {
    const r = w.getClientRects()[0];
    return !!r && r.width > 0 && r.height > 0 && getComputedStyle(w).visibility !== 'hidden';
  }
  function step(d) {
    const all = [...document.querySelectorAll('span.ke-w')].filter(shown);
    if (!all.length) return false;
    const at = Card.el ? all.indexOf(Card.el) : -1;
    let i;
    if (at >= 0) i = at + d;
    else if (d > 0) { i = all.findIndex(w => w.getBoundingClientRect().bottom > 0); if (i < 0) i = all.length - 1; }
    else { i = -1; for (let n = all.length - 1; n >= 0; n--) if (all[n].getBoundingClientRect().top < innerHeight) { i = n; break; } if (i < 0) i = 0; }
    if (i < 0 || i >= all.length) return true; // first / last word: stay on it
    const w = all[i], r = w.getBoundingClientRect(); 
    if (r.top < 40 || r.bottom > innerHeight - 40) w.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    clearTimeout(overTimer); clearTimeout(outTimer);
    keyMode = true;
    Card.show(w, info.get(w));
    return true;
  }
  window.addEventListener('scroll', () => Card.open && Card.place(), true);

  const Card = (() => {
    let host = null, root = null, box = null, cur = null, curEl = null, seq = 0, knownBtn = null;
    const PAT = { heiban: '平板 heiban', atamadaka: '頭高 atamadaka', nakadaka: '中高 nakadaka', odaka: '尾高 odaka', kifuku: '起伏 kifuku' };
    const WANT = { past: 'past', prog: '〜ている (is …ing)', progPast: '〜ていた (was …ing)', neg: 'negative', negPast: 'past negative', pass: 'passive', passPast: 'past passive', na: '+な (before a noun)' };
    const CLS = { n: 'noun', v: 'verb', a: 'adjective', d: 'adverb' };
    function ensure() {
      if (host) { if (!host.isConnected) document.documentElement.appendChild(host); return; }
      host = document.createElement('div');
      host.id = 'ke-host';
      host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;left:0;width:0;height:0;';
      root = host.attachShadow({ mode: 'closed' });
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = chrome.runtime.getURL('card.css');
      root.appendChild(css);
      box = document.createElement('div'); box.className = 'card'; box.hidden = true;
      root.appendChild(box);
      box.addEventListener('mouseenter', () => clearTimeout(outTimer));
      box.addEventListener('mouseleave', () => { if (keyMode) return; clearTimeout(outTimer); outTimer = setTimeout(() => hide(), 350); });
      document.documentElement.appendChild(host);
    }
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    function rubyEl(form, reading) {
      const s = el('span', 'hw');
      for (const [txt, furi] of JA.rubyParts(form, reading)) {
        if (furi) { const r = el('ruby'); r.appendChild(document.createTextNode(txt)); r.appendChild(el('rt', null, furi)); s.appendChild(r); }
        else s.appendChild(document.createTextNode(txt));
      }
      return s;
    }
    function pitchGraph(reading, accent) {
      const ms = JA.morae(reading);
      const g = el('span', 'pg');
      ms.forEach((mo, i) => {
        const n = i + 1;
        let high = accent === 0 ? n !== 1 : accent === 1 ? n === 1 : n !== 1 && n <= accent;
        if (ms.length === 1 && accent === 0) high = false;
        g.appendChild(el('span', 'pg-m ' + (high ? 'pg-h' : 'pg-l') + (accent > 0 && n === accent ? ' pg-d' : ''), mo));
      });
      if (accent > 0 && accent >= ms.length) g.appendChild(el('span', 'pg-m pg-l pg-tail', '​'));
      return g;
    }
    // Yomitan structured content → safe DOM (same rules as Kotoba Mine's popup)
    const ALLOWED = new Set(['span', 'div', 'ol', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'ruby', 'rt', 'rp', 'br', 'details', 'summary', 'b', 'i', 'sup', 'sub']);
    function sc(node) {
      if (node == null) return document.createTextNode('');
      if (typeof node === 'string') return document.createTextNode(node);
      if (Array.isArray(node)) { const f = document.createDocumentFragment(); node.forEach(n => f.appendChild(sc(n))); return f; }
      if (typeof node !== 'object') return document.createTextNode(String(node));
      if (node.type === 'structured-content') return sc(node.content);
      if (node.type === 'text') return document.createTextNode(node.text || '');
      if (node.type === 'image' || node.tag === 'img') return document.createTextNode('');
      const e = document.createElement(ALLOWED.has(node.tag) ? node.tag : 'span');
      if (node.data && typeof node.data === 'object') {
        const cls = Object.values(node.data).filter(v => typeof v === 'string').map(v => 'sc-' + v.replace(/[^\w-]/g, '')).join(' ');
        if (cls) e.className = cls;
      }
      if (node.style && typeof node.style === 'object') {
        if (node.style.fontWeight === 'bold') e.style.fontWeight = 'bold';
        if (node.style.fontStyle === 'italic') e.style.fontStyle = 'italic';
      }
      if (node.content != null) e.appendChild(sc(node.content));
      return e;
    }
    function gloss(g) {
      const wrap = el('div', 'gloss');
      const list = Array.isArray(g) ? g : [g];
      if (list.every(x => typeof x === 'string')) { const ul = el('ul'); list.forEach(x => ul.appendChild(el('li', null, x))); wrap.appendChild(ul); }
      else list.forEach(x => { const d = el('div'); d.appendChild(sc(x)); wrap.appendChild(d); });
      return wrap;
    }
    function section(title, rows) {
      const sec = el('div', 'sec');
      sec.appendChild(el('h4', null, title));
      for (const r of rows) {
        const d = el('div', 'entry');
        const h = el('div', 'ehead');
        h.appendChild(el('span', 'ehw', r.e));
        if (r.r && r.r !== r.e) h.appendChild(document.createTextNode('【' + r.r + '】'));
        h.appendChild(el('span', 'src', r.d));
        d.appendChild(h); d.appendChild(gloss(r.g)); sec.appendChild(d);
      }
      return sec;
    }
    function statusText(st) { return st === 'KNOWN' ? 'Known' : st === 'LEARNING' ? 'Learning' : st === 'IGNORED' ? 'Ignored' : st === 'COMMON' ? 'New · common noun' : 'New'; }

    async function show(w, data) { 
      ensure();
      if (curEl && curEl !== w) curEl.classList.remove('ke-cur');
      curEl = w; cur = data || null; knownBtn = null;
      w.classList.add('ke-cur');
      const my = ++seq;
      box.textContent = '';
      box.className = 'card';
      if (!data) { // katakana word: just the English
        box.classList.add('mini');
        box.appendChild(el('div', 'mini-en', w.dataset.en));
        box.hidden = false; place(); return;
      }
      const head = el('div', 'head');
      const word = rubyEl(data.dict, data.dictReading);
      if (data.pattern) word.classList.add('pa-' + data.pattern);
      head.appendChild(word);
      const pgWrap = el('span', 'read'); head.appendChild(pgWrap);
      const pat = el('span', 'pat'); head.appendChild(pat);
      const say = el('button', 'say', '🔊'); say.title = 'Hear the word (' + KEKeys.label(S.keys, 'say') + ')'; say.onclick = () => sayWord();
      head.appendChild(say);
      box.appendChild(head);
      const sub = el('div', 'sub');
      sub.appendChild(el('span', 'en', '“' + data.en + '”'));
      sub.appendChild(document.createTextNode(' → ' + CLS[data.cls] + (WANT[data.want] ? ' · ' + WANT[data.want] : '')));
      if (data.form !== data.dict) sub.appendChild(document.createTextNode(' · ' + data.form));
      box.appendChild(sub);
      const meta = el('div', 'meta'); box.appendChild(meta);
      const stat = el('span', 'badge st-' + (data.status || 'NEW').toLowerCase(), statusText(data.status)); meta.appendChild(stat);
      const freq = el('span', 'freq'); meta.appendChild(freq);
      const body = el('div', 'body', 'Loading from Kotoba Mine…'); box.appendChild(body);
      const acts = el('div', 'acts');
      const bKnown = el('button', 'btn', data.status === 'KNOWN' ? '✓ Known' : 'Mark known');
      bKnown.title = KEKeys.label(S.keys, 'known');
      bKnown.onclick = async () => { bKnown.disabled = true; const r = await send({ type: 'ke-mark', form: data.kmForm, status: 'KNOWN' }); bKnown.disabled = false; if (r && !r.error) { bKnown.textContent = r.on ? '✓ Marked known' : 'Mark known'; } else bKnown.textContent = (r && r.error) || 'Failed'; };
      const bEn = el('button', 'btn ghost', `Don't swap “${data.lemma}”`);
      bEn.title = 'Never replace this English word';
      bEn.onclick = () => exclude('excludedEn', data.lemma);
      const bJa = el('button', 'btn ghost', `Hide ${data.dict}`);
      bJa.title = 'Never show this Japanese word on pages';
      bJa.onclick = () => exclude('excludedJa', data.kmForm);
      acts.append(bKnown, bEn, bJa);
      knownBtn = bKnown;
      box.appendChild(acts);
      box.hidden = false; place();

      track('hovered', 1);
      const res = await send({ type: 'ke-card', form: data.kmForm, reading: data.dictReading || data.dict, pos: data.pos, entry: data.entry });
      if (my !== seq) return;
      body.textContent = '';
      const k = res && res.km;
      const p = k && k.pitch;
      if (p) {
        pgWrap.appendChild(pitchGraph(p.reading, p.accent));
        const isVA = data.cls === 'v' || data.pos === 'adj-i';
        const name = JA.patternName(p.accent, JA.morae(p.reading).length, isVA) || p.pattern;
        pgWrap.className = 'read pa-' + name; pat.className = 'pat pa-' + name; pat.textContent = (PAT[name] || name) + ' [' + p.accent + ']';
        word.className = 'hw pa-' + name;
        cur.accent = p.accent;
      } else if (data.dictReading) pgWrap.textContent = data.dictReading;
      if (k) {
        stat.textContent = statusText(k.status || data.status) + (k.anki ? ` · Anki ${k.anki.ivl}d` : '') + (k.mark ? ' · marked' : '');
        stat.className = 'badge st-' + String(k.status || 'new').toLowerCase();
        if (k.freq && k.freq.length) freq.textContent = k.freq.slice(0, 2).map(f => `${f.dict.replace(/\s*\(.*\)/, '')} #${f.rank}`).join(' · ');
        if (k.en.length) body.appendChild(section('ENGLISH', k.en));
        if (k.ja.length) { const s = section('国語辞典', k.ja); s.classList.add('ja'); body.appendChild(s); }
        if (!k.en.length && !k.ja.length) body.appendChild(el('div', 'hint', k.dictCount ? 'Not in your Kotoba Mine dictionaries.' : 'No dictionaries in Kotoba Mine yet (open Kotoba Mine → Dictionaries).'));
      } else {
        body.appendChild(el('div', 'hint', (res && res.kmError) || 'Kotoba Mine is not reachable.'));
      }
      if ((!k || !k.en.length) && res && res.gloss) {
        const sec = el('div', 'sec'); sec.appendChild(el('h4', null, 'JMDICT'));
        const ol = el('ol'); res.gloss.forEach(g => ol.appendChild(el('li', null, g))); sec.appendChild(ol); body.appendChild(sec);
      }
      place();
    }
    async function sayWord() {
      if (!cur) return;
      const b = root.querySelector('.say'); if (b) b.classList.add('busy');
      const r = await send({ type: 'ke-audio', form: cur.kmForm, reading: cur.dictReading || cur.dict, accent: cur.accent });
      if (b) { b.classList.remove('busy'); if (r && (r.none || r.error)) { b.textContent = '🔇'; b.title = r.error || 'No recording for this word'; } }
    }
    async function exclude(key, val) {
      const st = await chrome.storage.sync.get({ [key]: [] });
      const list = new Set(st[key]); list.add(val);
      await chrome.storage.sync.set({ [key]: [...list] });
      hide(true);
    }
    function place() {
      if (!box || box.hidden || !curEl) return;
      if (!curEl.isConnected) { hide(true); return; }
      const r = curEl.getBoundingClientRect();
      const bw = box.offsetWidth, bh = box.offsetHeight;
      const left = Math.min(Math.max(6, r.left + r.width / 2 - bw / 2), window.innerWidth - bw - 6);
      let top = r.bottom + 8;
      if (top + bh > window.innerHeight - 6 && r.top - bh - 8 > 6) top = r.top - bh - 8;
      box.style.left = left + 'px'; box.style.top = Math.max(6, top) + 'px';
    }
    function hide() {  if (box) box.hidden = true; if (curEl) curEl.classList.remove('ke-cur'); cur = null; curEl = null; knownBtn = null; seq++; }
    const send = msg => new Promise(res => { try { chrome.runtime.sendMessage(msg, r => res(chrome.runtime.lastError ? { error: 'Extension was reloaded: refresh the page.' } : r)); } catch { res({ error: 'Extension was reloaded: refresh the page.' }); } });
    return {
      show, hide, place, say: sayWord,
      markKnown: () => { if (knownBtn && !knownBtn.disabled) knownBtn.click(); },
      get open() { return !!(box && !box.hidden); },
      get el() { return box && !box.hidden ? curEl : null; },
      isFor: w => !!(box && !box.hidden && curEl === w),
      contains: t => !!host && (t === host || host.contains(t)),
    };
  })();
})();
