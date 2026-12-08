// Rewrites English words on the page into katakana, and shows the original on hover.
(() => {
  if (window.__katakanaEverything) return;
  window.__katakanaEverything = true;

  const HOST = location.hostname;
  const WORD_RE = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;
  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION",
    "CODE", "PRE", "KBD", "SAMP", "VAR", "SVG", "MATH", "CANVAS", "IFRAME", "TEMPLATE",
  ]);
  const cache = new Map(); // lowercase word -> katakana or "" (no match)
  let active = false;
  let observer = null;
  let pending = new Set();
  let timer = null;
  let originalTitle = null;

  // ---------- settings ----------
  const defaults = { enabled: true, disabledSites: [], wideSpaces: true };
  function isOn(s) {
    return s.enabled && !(s.disabledSites || []).includes(HOST);
  }
  function apply(s) {
    // Wide spaces are pure CSS, so they switch on and off instantly.
    document.documentElement.classList.toggle("kk-spaced", !!s.wideSpaces);
    isOn(s) ? start() : stop();
  }
  chrome.storage.sync.get(defaults, apply);
  chrome.storage.onChanged.addListener(() => chrome.storage.sync.get(defaults, apply));

  // ---------- dictionary ----------
  function lookupWords(words) {
    const missing = words.filter((w) => !cache.has(w));
    if (!missing.length) return Promise.resolve();
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "lookup", words: missing }, (res) => {
        if (chrome.runtime.lastError) return resolve();
        for (const w of missing) cache.set(w, (res && res[w]) || "");
        resolve();
      });
    });
  }

  function keyFor(word) {
    // Leave acronyms like "USA" or "HTML" alone.
    if (word.length > 1 && word === word.toUpperCase()) return null;
    return word.toLowerCase().replace(/’/g, "'");
  }

  // ---------- page walking ----------
  function acceptable(node) {
    const p = node.parentElement;
    if (!p) return false;
    if (p.closest(".kk-w, .kk-sp, #kk-tip")) return false;
    for (let el = p; el; el = el.parentElement) {
      if (SKIP_TAGS.has(el.tagName)) return false;
    }
    if (p.isContentEditable) return false;
    return /[A-Za-z]/.test(node.nodeValue);
  }

  function collectTextNodes(root, into) {
    if (root.nodeType === Node.TEXT_NODE) {
      if (acceptable(root)) into.push(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    if (root.nodeType === Node.ELEMENT_NODE && SKIP_TAGS.has(root.tagName)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (acceptable(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    let n;
    while ((n = walker.nextNode())) into.push(n);
  }

  async function convertRoots(roots) {
    const nodes = [];
    for (const r of roots) if (r.isConnected) collectTextNodes(r, nodes);
    if (!nodes.length) return;
    const words = new Set();
    for (const n of nodes) {
      for (const m of n.nodeValue.matchAll(WORD_RE)) {
        const k = keyFor(m[0]);
        if (k) words.add(k);
      }
    }
    await lookupWords([...words]);
    if (!active) return;
    pause();
    for (const n of nodes) if (n.isConnected) replaceNode(n);
    resume();
  }

  function replaceNode(node) {
    const text = node.nodeValue;
    let last = 0;
    let frag = null;
    for (const m of text.matchAll(WORD_RE)) {
      const k = keyFor(m[0]);
      const kana = k && cache.get(k);
      if (!kana) continue;
      frag = frag || document.createDocumentFragment();
      if (m.index > last) appendGap(frag, text.slice(last, m.index));
      const span = document.createElement("span");
      span.className = "kk-w";
      span.dataset.en = m[0];
      span.textContent = kana;
      frag.appendChild(span);
      last = m.index + m[0].length;
    }
    if (!frag) return;
    if (last < text.length) appendGap(frag, text.slice(last));
    node.replaceWith(frag);
  }

  // Text between words. Plain spaces get their own span so the "wide spaces"
  // switch can widen them with CSS (punctuation stays snug against the word).
  function appendGap(frag, s) {
    const parts = s.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        const sp = document.createElement("span");
        sp.className = "kk-sp";
        sp.textContent = part;
        frag.appendChild(sp);
      } else {
        frag.appendChild(document.createTextNode(part));
      }
    }
  }

  async function convertTitle() {
    const t = document.title;
    if (!t || !/[A-Za-z]/.test(t)) return;
    const words = [...t.matchAll(WORD_RE)].map((m) => keyFor(m[0])).filter(Boolean);
    await lookupWords(words);
    if (!active) return;
    const converted = t.replace(WORD_RE, (w) => {
      const k = keyFor(w);
      return (k && cache.get(k)) || w;
    });
    if (converted !== t) {
      originalTitle = t;
      pause();
      document.title = converted;
      resume();
    }
  }

  // ---------- watching for new content ----------
  function onMutations(muts) {
    for (const m of muts) {
      if (m.type === "characterData") {
        pending.add(m.target);
      } else {
        for (const n of m.addedNodes) pending.add(n);
      }
      if (m.target && m.target.nodeName === "TITLE") {
        setTimeout(convertTitle, 0);
      }
    }
    if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        const roots = [...pending];
        pending = new Set();
        convertRoots(roots);
      }, 150);
    }
  }
  function pause() {
    if (observer) observer.disconnect();
  }
  function resume() {
    if (observer && active) {
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    }
  }

  // ---------- hover tooltip ----------
  let tip = null;
  function showTip(e) {
    const w = e.target.closest && e.target.closest(".kk-w");
    if (!w) return;
    if (!tip) {
      tip = document.createElement("div");
      tip.id = "kk-tip";
      document.documentElement.appendChild(tip);
    }
    tip.textContent = w.dataset.en;
    const r = w.getBoundingClientRect();
    tip.style.display = "block";
    const tw = tip.offsetWidth;
    const left = Math.min(Math.max(4, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 4);
    const top = r.top - tip.offsetHeight - 6 < 0 ? r.bottom + 6 : r.top - tip.offsetHeight - 6;
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }
  function hideTip(e) {
    if (tip && e.target.closest && e.target.closest(".kk-w")) tip.style.display = "none";
  }

  // ---------- on / off ----------
  function start() {
    if (active) return;
    active = true;
    observer = observer || new MutationObserver(onMutations);
    document.addEventListener("mouseover", showTip, true);
    document.addEventListener("mouseout", hideTip, true);
    document.addEventListener("scroll", () => tip && (tip.style.display = "none"), true);
    convertRoots([document.body]);
    convertTitle();
    resume();
  }

  function stop() {
    if (!active) return;
    active = false;
    pause();
    document.removeEventListener("mouseover", showTip, true);
    document.removeEventListener("mouseout", hideTip, true);
    if (tip) tip.style.display = "none";
    const parents = new Set();
    for (const span of document.querySelectorAll("span.kk-w, span.kk-sp")) {
      parents.add(span.parentNode);
      span.replaceWith(document.createTextNode(span.dataset.en || span.textContent));
    }
    for (const p of parents) p && p.normalize();
    if (originalTitle) document.title = originalTitle;
    originalTitle = null;
  }
})();
