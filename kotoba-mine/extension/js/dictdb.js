// Dictionary store: imports Yomitan-format dictionary zips into IndexedDB and
// looks words up. Each dictionary is tagged "ja" (monolingual) or "en".
'use strict';

const DictDB = (() => {
  const DB_NAME = 'kotoba-mine';
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 2);
      r.onupgradeneeded = e => {
        const db = r.result;
        if (e.oldVersion < 1) {
          db.createObjectStore('dicts', { keyPath: 'title' });
          const t = db.createObjectStore('terms', { autoIncrement: true });
          t.createIndex('expression', 'e');
          t.createIndex('reading', 'r');
          t.createIndex('dict', 'd');
        }
        if (e.oldVersion < 2) {
          // frequency lists: d dict, e term, r reading, v rank/value, k = kana-spelling rank (JPDB ㋕)
          const f = db.createObjectStore('freq', { autoIncrement: true });
          f.createIndex('e', 'e');
          f.createIndex('d', 'd');
          f.createIndex('dv', ['d', 'v']);
        }
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const txDone = tx => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });

  async function listDicts() {
    const db = await open();
    return reqP(db.transaction('dicts').objectStore('dicts').getAll());
  }
  async function setDict(meta) {
    const db = await open();
    const tx = db.transaction('dicts', 'readwrite');
    tx.objectStore('dicts').put(meta);
    await txDone(tx);
  }

  async function deleteDict(title, onProgress) {
    const db = await open();
    let tx = db.transaction('dicts', 'readwrite');
    tx.objectStore('dicts').delete(title);
    await txDone(tx);
    // delete entries in chunks
    for (const [store, index] of [['terms', 'dict'], ['freq', 'd']]) for (;;) {
      tx = db.transaction(store, 'readwrite');
      const idx = tx.objectStore(store).index(index);
      const keys = await reqP(idx.getAllKeys(IDBKeyRange.only(title), 20000));
      if (!keys.length) { await txDone(tx); break; }
      const st = tx.objectStore(store);
      for (const k of keys) st.delete(k);
      await txDone(tx);
      onProgress && onProgress(`Removing… ${keys.length}`);
    }
  }

  // Guess whether a dictionary's definitions are Japanese (monolingual).
  function guessKind(index, sampleDefs) {
    const lang = (index.targetLanguage || '').toLowerCase();
    if (lang === 'ja') return 'ja';
    if (lang === 'en') return 'en';
    const s = sampleDefs.join(' ');
    const jp = (s.match(/[぀-ヿ一-鿿]/g) || []).length;
    const lat = (s.match(/[a-zA-Z]/g) || []).length;
    return jp > lat ? 'ja' : 'en';
  }

  async function importZip(blob, onProgress, forceKind) {
    const zip = await JSZip.loadAsync(blob);
    const indexFile = zip.file('index.json');
    if (!indexFile) throw new Error('Not a Yomitan dictionary (no index.json).');
    const index = JSON.parse(await indexFile.async('string'));
    const title = index.title || 'Untitled';
    const byNum = (a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/));
    const banks = Object.keys(zip.files).filter(n => /^term_bank_\d+\.json$/.test(n)).sort(byNum);
    const metaBanks = Object.keys(zip.files).filter(n => /^term_meta_bank_\d+\.json$/.test(n)).sort(byNum);
    if (!banks.length && metaBanks.length) return importFreq(zip, index, title, metaBanks, onProgress);
    if (!banks.length) throw new Error('This dictionary has no word entries (term_bank files).');
    const existing = (await listDicts()).find(d => d.title === title);
    if (existing) await deleteDict(title, onProgress);
    const db = await open();
    let count = 0, sample = [];
    for (let bi = 0; bi < banks.length; bi++) {
      const rows = JSON.parse(await zip.file(banks[bi]).async('string'));
      const tx = db.transaction('terms', 'readwrite');
      const st = tx.objectStore('terms');
      for (const row of rows) {
        const [e, r, defTags, rules, score, glossary, seq, termTags] = row;
        if (sample.length < 40) sample.push(toText(glossary).slice(0, 200));
        st.add({ d: title, e, r: r || e, t: defTags || '', ru: rules || '', s: score || 0, g: glossary, q: seq || 0, tt: termTags || '' });
        count++;
      }
      await txDone(tx);
      onProgress && onProgress(`Importing ${title}: ${count.toLocaleString()} entries (${bi + 1}/${banks.length})`);
    }
    const all = await listDicts();
    const meta = { title, revision: index.revision || '', count, kind: forceKind || guessKind(index, sample),
      enabled: true, priority: all.length, attribution: index.attribution || index.author || '', url: index.url || '' };
    await setDict(meta);
    return meta;
  }

  // ---------- frequency lists ----------
  // Yomitan freq values come as a number, {value, displayValue}, or
  // {reading, frequency: number | {value, displayValue}}.
  function parseFreq(x) {
    let reading = '', f = x;
    if (x && typeof x === 'object' && 'frequency' in x) { reading = x.reading || ''; f = x.frequency; }
    let v = f, disp = '';
    if (f && typeof f === 'object') { v = f.value; disp = f.displayValue || ''; }
    if (typeof v === 'string') v = parseFloat(v);
    if (typeof v !== 'number' || !isFinite(v)) return null;
    return { reading, v, kana: /㋕/.test(disp) };
  }
  async function importFreq(zip, index, title, metaBanks, onProgress) {
    const existing = (await listDicts()).find(d => d.title === title);
    if (existing) await deleteDict(title, onProgress);
    const db = await open();
    let count = 0;
    for (let bi = 0; bi < metaBanks.length; bi++) {
      const rows = JSON.parse(await zip.file(metaBanks[bi]).async('string'));
      for (let i = 0; i < rows.length; i += 20000) {
        const tx = db.transaction('freq', 'readwrite');
        const st = tx.objectStore('freq');
        for (const [e, mode, data] of rows.slice(i, i + 20000)) {
          if (mode !== 'freq') continue;
          const p = parseFreq(data); if (!p) continue;
          st.add({ d: title, e, r: p.reading || e, v: p.v, k: p.kana ? 1 : 0 });
          count++;
        }
        await txDone(tx);
        onProgress && onProgress(`Importing ${title}: ${count.toLocaleString()} words`);
      }
    }
    if (!count) throw new Error('No frequency entries found in this dictionary.');
    const all = await listDicts();
    const meta = { title, revision: index.revision || '', count, kind: 'freq', mode: index.frequencyMode || 'rank-based',
      enabled: true, priority: all.length, attribution: index.attribution || index.author || '', url: index.url || '' };
    await setDict(meta);
    return meta;
  }
  async function freqDicts() {
    return (await listDicts()).filter(d => d.kind === 'freq' && d.enabled).sort((a, b) => a.priority - b.priority);
  }
  // Ranks for a word across enabled frequency lists: [{dict, rank, kanaRank}]
  async function freqOf(expr, reading) {
    const dicts = await freqDicts();
    if (!dicts.length) return [];
    const db = await open();
    const rows = await reqP(db.transaction('freq').objectStore('freq').index('e').getAll(IDBKeyRange.only(expr), 50));
    const out = [];
    for (const d of dicts) {
      let mine = rows.filter(r => r.d === d.title);
      if (reading) { const m = mine.filter(r => r.r === reading); if (m.length) mine = m; }
      if (!mine.length) continue;
      const best = (arr) => arr.length ? arr.reduce((a, b) => (d.mode === 'occurrence-based' ? b.v > a.v : b.v < a.v) ? b : a).v : null;
      const main = best(mine.filter(r => !r.k)), kana = best(mine.filter(r => r.k));
      out.push({ dict: d.title, mode: d.mode, rank: main ?? kana, kanaRank: main != null ? kana : null });
    }
    return out;
  }
  // The first `limit` words of a rank-based list, most common first. ㋕ rows (rank of
  // the kana spelling of a kanji word) are skipped, except for words only written in kana.
  async function freqTop(title, limit) {
    const db = await open();
    const st = db.transaction('freq').objectStore('freq').index('dv');
    const out = [], seen = new Set();
    return new Promise((res, rej) => {
      const cur = st.openCursor(IDBKeyRange.bound([title, -Infinity], [title, Infinity]));
      cur.onerror = () => rej(cur.error);
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c || out.length >= limit) return res(out);
        const r = c.value;
        if ((!r.k || /^[\u3040-\u30ffー]+$/.test(r.e)) && !seen.has(r.e)) { seen.add(r.e); out.push({ e: r.e, r: r.r, v: r.v }); }
        c.continue();
      };
    });
  }

  // Best rank of each term in one list (whole list, not just the top)
  async function freqRanks(title, terms) {
    const db = await open();
    const idx = db.transaction('freq').objectStore('freq').index('e');
    const out = new Map();
    await Promise.all(terms.map(t => reqP(idx.getAll(IDBKeyRange.only(t), 20)).then(rows => {
      const m = rows.filter(r => r.d === title);
      if (!m.length) return;
      const main = m.filter(r => !r.k);
      out.set(t, Math.min(...(main.length ? main : m).map(r => r.v)));
    })));
    return out;
  }

  // 0.61.0: Yomitan "form of" rows ([["切る", ["imperfective negative"]]] under 切ない; over half of the Japanese
  // Wiktionary) point at another word and define nothing: the tokenizer already gives the dictionary form
  const isFormRow = g => Array.isArray(g) && g.length > 0 && g.every(x => Array.isArray(x) && typeof x[0] === 'string' && Array.isArray(x[1]));

  async function lookup(words) {
    // words: array of candidate strings (dictionary form, surface, reading)
    const db = await open();
    const dicts = (await listDicts()).filter(d => d.enabled);
    const order = new Map(dicts.map(d => [d.title, d]));
    const tx = db.transaction('terms');
    const st = tx.objectStore('terms');
    const seen = new Set();
    const results = [];
    for (const w of words) {
      if (!w) continue;
      for (const idxName of ['expression', 'reading']) {
        const rows = await reqP(st.index(idxName).getAll(IDBKeyRange.only(w), 60));
        for (const r of rows) {
          const key = r.d + '|' + r.e + '|' + r.r + '|' + r.q + '|' + JSON.stringify(r.g).slice(0, 80);
          if (seen.has(key) || !order.has(r.d) || isFormRow(r.g)) continue;
          seen.add(key);
          results.push({ ...r, kind: order.get(r.d).kind, prio: order.get(r.d).priority,
            match: idxName === 'expression' ? 0 : 1, cand: words.indexOf(w) });
        }
      }
      if (results.length) break; // first candidate that hits wins
    }
    results.sort((a, b) => a.match - b.match || a.prio - b.prio || (b.s - a.s) || a.q - b.q);
    return results;
  }

  // ---------- glossary rendering ----------
  const ALLOWED = new Set(['span', 'div', 'ol', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'ruby', 'rt', 'rp', 'br', 'a', 'details', 'summary', 'b', 'i', 'sup', 'sub']);
  function scToDom(node, doc) {
    if (node == null) return doc.createTextNode('');
    if (typeof node === 'string') return doc.createTextNode(node);
    if (Array.isArray(node)) { const f = doc.createDocumentFragment(); node.forEach(n => f.appendChild(scToDom(n, doc))); return f; }
    if (typeof node !== 'object') return doc.createTextNode(String(node));
    if (node.type === 'structured-content') return scToDom(node.content, doc);
    if (node.type === 'text') return doc.createTextNode(node.text || '');
    if (node.type === 'image' || node.tag === 'img') return doc.createTextNode('');
    const tag = ALLOWED.has(node.tag) ? node.tag : 'span';
    const el = doc.createElement(tag === 'a' ? 'span' : tag);
    if (node.data && typeof node.data === 'object') {
      const cls = Object.values(node.data).filter(v => typeof v === 'string').map(v => 'sc-' + v.replace(/[^\w-]/g, '')).join(' ');
      if (cls) el.className = cls;
    }
    if (node.style && typeof node.style === 'object') {
      const s = node.style;
      if (s.fontWeight === 'bold') el.style.fontWeight = 'bold';
      if (s.fontStyle === 'italic') el.style.fontStyle = 'italic';
      if (s.fontSize && /^[\d.]+(em|%)$/.test(s.fontSize)) el.style.fontSize = s.fontSize;
    }
    if (node.content != null) el.appendChild(scToDom(node.content, doc));
    return el;
  }
  function renderGlossary(glossary, doc = document) {
    const wrap = doc.createElement('div');
    wrap.className = 'gloss';
    const list = Array.isArray(glossary) ? glossary : [glossary];
    const plain = list.filter(g => typeof g === 'string');
    if (plain.length === list.length) {
      const ol = doc.createElement('ul');
      plain.forEach(g => { const li = doc.createElement('li'); li.textContent = g; ol.appendChild(li); });
      wrap.appendChild(ol);
    } else {
      list.forEach(g => { const d = doc.createElement('div'); d.appendChild(scToDom(g, doc)); wrap.appendChild(d); });
    }
    return wrap;
  }
  function toText(glossary) {
    const parts = [];
    const walk = n => {
      if (n == null) return;
      if (typeof n === 'string') { parts.push(n); return; }
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (typeof n !== 'object') return;
      if (n.type === 'text') { parts.push(n.text || ''); return; }
      if (n.type === 'image' || n.tag === 'img') return;
      if (n.type === 'structured-content') { walk(n.content); return; }
      const block = ['div', 'li', 'tr', 'br', 'ol', 'ul', 'details'].includes(n.tag);
      if (n.tag === 'rt' || n.tag === 'rp') return;
      walk(n.content);
      if (block) parts.push('\n');
    };
    (Array.isArray(glossary) ? glossary : [glossary]).forEach(g => { walk(g); parts.push('\n'); });
    return parts.join('').replace(/\n{2,}/g, '\n').trim();
  }
  // Only the senses, one numbered line each: no examples, etymology, related words or links (0.61.0, what Claude
  // translates: long quotes would push the later senses past the prompt's limit)
  const EXTRA = /^(details-|backlink|related-words|synonyms|antonyms|preamble|example|extra-info)/;
  function toDef(glossary) {
    const strip = (n, ol, k) => {
      if (Array.isArray(n)) { let i = 0; return n.map(x => strip(x, ol, x && x.tag === 'li' ? ++i : 0)); }
      if (!n || typeof n !== 'object') return n;
      if (n.tag === 'details' || (n.data && EXTRA.test(n.data.content || ''))) return '';
      const c = strip(n.content, n.tag === 'ol');
      return { ...n, content: n.tag === 'li' && ol && k ? [k + '. ', c] : c };
    };
    return toText(strip(glossary)).split('\n').map(x => x.trim()).filter(Boolean).join('\n') || toText(glossary);
  }
  // Simple safe HTML for Anki fields.
  function toHTML(glossary) {
    const d = renderGlossary(glossary, document);
    return d.innerHTML;
  }

  return { open, listDicts, setDict, deleteDict, importZip, lookup, freqOf, freqDicts, freqTop, freqRanks, renderGlossary, toText, toDef, toHTML };
})();
