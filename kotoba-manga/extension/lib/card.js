// Kotoba Mine dictionary card: pitch, audio, your dictionaries, Known / Learning, and (when the page
// gives an `anki` function) Add to Anki. Shared by web.js (web pages), yt.js (subtitles) and watch.js (game window).
// KMCard.create(o) → { show, hide, hideLater, cancelHide, place, open, sticky, inModal, hovered, contains }
//   o.layer       element the floating card lives in
//   o.send        message to the background
//   o.onEnter()   mouse went into the card;  o.onLeave() mouse left it
//   o.onMarked()  Known / Learning changed
//   o.placeSlot() card is inside a slot (pop-up / side panel): let the slot place itself
//   o.anki(word, cur) → Promise<{ok}|{error}>  optional: adds "＋ Anki"
//   o.quick()  optional: adds "Translate" (only the English of the line / sentence) · o.onShow()  the card opens
//   o.breakdown(word, cur)  optional: adds "Breakdown" (the line / sentence the word is in)
//   o.avoid() → viewport rect the card must not cover (the game's text box): card goes below or above it
// card.intent(wordEl, fn, ms) → timer: hover a word → fn after ms; but while the mouse is on its way to the open
//   card (passing over other words, e.g. the line below), it waits and only switches if you stop on that word.
'use strict';
const KMCard = {
  // the last mouse positions, shared by every card on the page (for "on its way to the card")
  pts: [],
  track() {
    if (KMCard.tracking) return; KMCard.tracking = true;
    // mouseover comes before the mousemove of the same step, so both count
    const add = e => { const a = KMCard.pts, l = a[a.length - 1]; if (l && l.x === e.clientX && l.y === e.clientY) return; a.push({ x: e.clientX, y: e.clientY, t: performance.now() }); if (a.length > 8) a.shift(); };
    window.addEventListener('mouseover', add, { capture: true, passive: true });
    window.addEventListener('mousemove', add, { capture: true, passive: true });
  },
  create(o) {
    KMCard.track();
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    let ctBox = null;
    let box = null, cur = null, curEl = null, seq = 0, sticky = false, hovered = false, inModal = false, outTimer = null;
    const PAT = { heiban: '平板 heiban', atamadaka: '頭高 atamadaka', nakadaka: '中高 nakadaka', odaka: '尾高 odaka', kifuku: '起伏 kifuku' };
    function ensure() {
      if (box) return;
      box = el('div', 'card'); box.hidden = true; box.style.pointerEvents = 'auto';
      o.layer.appendChild(box);
      box.addEventListener('mouseenter', () => { hovered = true; clearTimeout(outTimer); if (o.onEnter) o.onEnter(); });
      box.addEventListener('mouseleave', () => { hovered = false; if (!sticky && !inModal) hideLater(); if (o.onLeave) o.onLeave(); });
      // 1.20.9 (his ask): Shift+O (keys openAnki / vnOpenAnki) = "Open in Anki ↗" while the pop-up is open and Anki has the word
      (box.ownerDocument.defaultView || window).addEventListener('keydown', e => {
        if (!box || box.hidden || e.repeat || typeof KMKeys === 'undefined') return;
        const t = e.composedPath()[0] || e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        const keys = o.keys ? o.keys() : null;
        if (!KMKeys.match(e, keys, 'openAnki') && !KMKeys.match(e, keys, 'vnOpenAnki')) return;
        const b = box.querySelector('.open-anki'); if (!b || b.disabled) return;
        e.preventDefault(); e.stopImmediatePropagation(); b.click();
      }, true);
    }
    function hideLater(ms = 350) { clearTimeout(outTimer); outTimer = setTimeout(() => hide(), ms); }
    function cancelHide() { clearTimeout(outTimer); }
    // is the mouse heading for the open card? (inside the triangle from where it was ~60 ms ago to the card's near edge)
    function aiming(ev) {
      if (!box || box.hidden) return false;
      let a = KMCard.pts;
      if (ev && ev.clientX != null) a = a.concat({ x: ev.clientX, y: ev.clientY, t: performance.now() }); // the event that's happening now (its mousemove may not have come yet)
      if (a.length < 2) return false;
      const p1 = a[a.length - 1]; let p0 = null;
      for (let i = a.length - 2; i >= 0 && p1.t - a[i].t <= 250; i--) { p0 = a[i]; if (p1.t - a[i].t >= 60) break; } // ~60 ms back, never older than 250 ms
      if (!p0 || performance.now() - p1.t > 250 || Math.hypot(p1.x - p0.x, p1.y - p0.y) < 2) return false;
      const r = box.getBoundingClientRect(), m = 40; // a little wider than the card: hands aren't exact
      if (p1.x >= r.left && p1.x <= r.right && p1.y >= r.top && p1.y <= r.bottom) return true;
      let c1, c2;
      if (r.top >= p0.y) { c1 = [r.left - m, r.top]; c2 = [r.right + m, r.top]; }
      else if (r.bottom <= p0.y) { c1 = [r.left - m, r.bottom]; c2 = [r.right + m, r.bottom]; }
      else if (r.left >= p0.x) { c1 = [r.left, r.top - m]; c2 = [r.left, r.bottom + m]; }
      else { c1 = [r.right, r.top - m]; c2 = [r.right, r.bottom + m]; }
      const side = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      const d1 = side(p0.x, p0.y, c1[0], c1[1], p1.x, p1.y), d2 = side(c1[0], c1[1], c2[0], c2[1], p1.x, p1.y), d3 = side(c2[0], c2[1], p0.x, p0.y, p1.x, p1.y);
      return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    }
    // ms over 150 = a set pop-up delay (1.21.0, his ask): it only opens if the mouse is still on the word then
    function intent(wordEl, fn, ms = 100, ev) {
      const still = () => !wordEl || !wordEl.matches || wordEl.matches(':hover');
      if (aiming(ev)) return setTimeout(() => { if (!hovered && still()) fn(); }, Math.max(450, ms));
      return setTimeout(ms > 150 ? () => { if (still()) fn(); } : fn, ms);
    }
    function rubyEl(form, reading) {
      const s = el('span', 'hw');
      for (const [txt, furi] of JA.rubyParts(form, reading)) {
        if (furi) { const r = el('ruby'); r.appendChild(document.createTextNode(txt)); r.appendChild(el('rt', null, furi)); s.appendChild(r); }
        else s.appendChild(document.createTextNode(txt));
      }
      return s;
    }
    function pitchGraph(reading, accent) {
      const ms = JA.morae(reading); const g = el('span', 'pg');
      ms.forEach((mo, i) => {
        const n = i + 1;
        let high = accent === 0 ? n !== 1 : accent === 1 ? n === 1 : n !== 1 && n <= accent;
        if (ms.length === 1 && accent === 0) high = false;
        g.appendChild(el('span', 'pg-m ' + (high ? 'pg-h' : 'pg-l') + (accent > 0 && n === accent ? ' pg-d' : ''), mo));
      });
      if (accent > 0 && accent >= ms.length) g.appendChild(el('span', 'pg-m pg-l pg-tail', '​'));
      return g;
    }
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
      if (node.style && typeof node.style === 'object') { if (node.style.fontWeight === 'bold') e.style.fontWeight = 'bold'; if (node.style.fontStyle === 'italic') e.style.fontStyle = 'italic'; }
      if (node.content != null) e.appendChild(sc(node.content));
      return e;
    }
    function gloss(g) {
      const wrap = el('div', 'gloss'); const list = Array.isArray(g) ? g : [g];
      if (list.every(x => typeof x === 'string')) { const ul = el('ul'); list.forEach(x => ul.appendChild(el('li', null, x))); wrap.appendChild(ul); }
      else list.forEach(x => { const d = el('div'); d.appendChild(sc(x)); wrap.appendChild(d); });
      return wrap;
    }
    function section(title, rows) {
      const sec = el('div', 'sec'); sec.appendChild(el('h4', null, title));
      for (const r of rows) {
        const d = el('div', 'entry'); const h = el('div', 'ehead');
        h.appendChild(el('span', 'ehw', r.e)); if (r.r && r.r !== r.e) h.appendChild(document.createTextNode('【' + r.r + '】'));
        h.appendChild(el('span', 'src', r.d)); d.appendChild(h); d.appendChild(gloss(r.g)); sec.appendChild(d);
      }
      return sec;
    }
    const statusText = st => st === 'KNOWN' ? 'Known' : st === 'LEARNING' ? 'Learning' : st === 'IGNORED' ? 'Ignored' : 'New';

    async function show(wEl, w, status, isSticky, slot) {
      ensure();
      if (curEl === wEl && !box.hidden) { if (isSticky) { sticky = !sticky || isSticky; } return; }
      if (o.onShow) o.onShow();
      inModal = !!slot;
      if (slot) { if (box.parentNode !== slot) slot.appendChild(box); } else if (box.parentNode !== o.layer) o.layer.appendChild(box);
      curEl = wEl; sticky = !!isSticky;
      const dict = w.base || w.surface;
      const reading = w.baseReading || (w.base === w.surface ? w.reading : '');
      cur = { word: dict, reading, verbOrAdj: w.pos === '動詞' || w.pos === '形容詞' };
      const my = ++seq;
      box.textContent = ''; box.className = 'card' + (inModal ? ' inmodal' : '');
      const head = el('div', 'head');
      const hw = rubyEl(dict, reading); head.appendChild(hw);
      const pgWrap = el('span', 'read'); head.appendChild(pgWrap);
      const pat = el('span', 'pat'); head.appendChild(pat);
      const say = el('button', 'say', '🔊'); say.title = 'Hear the word'; say.onclick = () => sayWord(); head.appendChild(say);
      box.appendChild(head);
      if (w.surface !== dict) box.appendChild(el('div', 'sub', 'as written: ' + w.surface));
      const meta = el('div', 'meta'); box.appendChild(meta);
      const stat = el('span', 'badge st-' + String(status || 'new').toLowerCase(), statusText(status)); meta.appendChild(stat);
      const freq = el('span', 'freq'); meta.appendChild(freq);
      const body = el('div', 'body', 'Loading from Kotoba Mine…'); box.appendChild(body);
      const acts = el('div', 'acts');
      if (o.anki) {
        const ab = el('button', 'btn anki', '＋ Anki'); ab.title = 'Make a Kotoba Mine card for this word';
        const word = w, mine = cur;
        ab.onclick = async e => {
          e.stopPropagation(); ab.disabled = true; ab.textContent = 'Making card…';
          const r = await o.anki(word, mine).catch(err => ({ error: err.message }));
          ab.disabled = false; ab.textContent = r.error ? r.error : '✓ Added' + (r.made && r.made > 1 ? ` (${r.made} cards)` : '');
          ab.classList.toggle('err', !!r.error);
          if (!r.error && curEl) ankiButton(acts, dict, seq); // the card is in Anki now
          place();
        };
        acts.appendChild(ab);
        // ⚙: which card types ＋ Anki makes, and their decks (Kotoba Mine's setting), right here (his ask, 1.20.1)
        if (typeof KMCardTypes !== 'undefined') {
          const cg = el('button', 'btn ghost ctbtn', '⚙'); cg.title = 'Card types and decks';
          const ctb = el('div', 'ctbox'); ctb.hidden = true;
          cg.onclick = async e => { e.stopPropagation(); ctb.hidden = !ctb.hidden; cg.classList.toggle('on', !ctb.hidden); if (!ctb.hidden) { sticky = true; ctb.appendChild(document.createTextNode('')); await KMCardTypes.render(ctb, o.send); } place(); };
          acts.appendChild(cg); box.appendChild(ctb); ctBox = ctb;
        }
      }
      if (o.breakdown) {
        const bb = el('button', 'btn ghost bdbtn', 'Breakdown'); bb.title = 'Break down the line / sentence this word is in' + (o.breakdownKey ? ' (' + o.breakdownKey() + ')' : '');
        const word = w, mine = cur;
        bb.onclick = e => { e.stopPropagation(); o.breakdown(word, mine); };
        acts.appendChild(bb);
      }
      if (o.quick) { // 1.27.0: only the English of the line, no breakdown
        const qb = el('button', 'btn ghost qtbtn', 'Translate'); qb.title = 'Only the English of this line / sentence' + (o.quickKey ? ' (' + o.quickKey() + ')' : '');
        qb.onclick = e => { e.stopPropagation(); o.quick(); };
        acts.insertBefore(qb, acts.querySelector('.bdbtn'));
      }
      const mk = (label, st) => { const b = el('button', 'btn' + (st === 'LEARNING' ? ' ghost' : ''), label); b.onclick = async () => { b.disabled = true; const r = await o.send({ type: 'mm-mark', word: dict, status: st }); b.disabled = false; b.textContent = r.error ? r.error : (r.on ? '✓ ' : '') + label; if (!r.error && o.onMarked) o.onMarked(); }; return b; };
      acts.append(mk('Known', 'KNOWN'), mk('Learning', 'LEARNING'));
      box.appendChild(acts);
      if (ctBox) { box.appendChild(ctBox); ctBox = null; } // the card types list goes under the buttons
      box.hidden = false; place();
      const k = await o.send({ type: 'mm-lookup', word: dict, reading, verbOrAdj: cur.verbOrAdj });
      if (my !== seq) return;
      body.textContent = '';
      if (k.error) { body.appendChild(el('div', 'hint', k.error)); place(); return; }
      const p = k.pitch;
      if (p) {
        pgWrap.appendChild(pitchGraph(p.reading, p.accent));
        const name = JA.patternName ? (JA.patternName(p.accent, JA.morae(p.reading).length, cur.verbOrAdj) || p.pattern) : p.pattern;
        pgWrap.className = 'read pa-' + name; pat.className = 'pat pa-' + name; pat.textContent = (PAT[name] || name || '') + ' [' + p.accent + ']';
        hw.className = 'hw pa-' + name; cur.accent = p.accent; if (!cur.reading) cur.reading = p.reading;
      } else if (reading) pgWrap.textContent = reading;
      stat.textContent = statusText(k.status || status) + (k.anki ? ` · Anki ${k.anki.ivl}d` : '') + (k.mark ? ' · marked' : '');
      stat.className = 'badge st-' + String(k.status || status || 'new').toLowerCase();
      if (k.freq && k.freq.length) freq.textContent = k.freq.slice(0, 2).map(f => `${String(f.dict).replace(/\s*\(.*\)/, '')} #${f.rank}`).join(' · ');
      if (k.en && k.en.length) body.appendChild(section('ENGLISH', k.en));
      if (k.ja && k.ja.length) { const sct = section('国語辞典', k.ja); sct.classList.add('ja'); body.appendChild(sct); }
      if (!(k.en && k.en.length) && !(k.ja && k.ja.length)) body.appendChild(el('div', 'hint', k.dictCount ? 'Not in your Kotoba Mine dictionaries.' : 'No dictionaries in Kotoba Mine yet (open Kotoba Mine → Dictionaries).'));
      place();
      ankiButton(acts, dict, my);
    }
    // "Open in Anki ↗" when Anki already has notes with this word (Kotoba Mine 0.40.1 km-anki-find / km-anki-open)
    async function ankiButton(acts, word, my) {
      const r = await o.send({ type: 'mm-anki-find', word });
      if (my !== seq || !r || r.error || r.off || !(r.mine || r.other)) return;
      let b = acts.querySelector('.open-anki');
      if (!b) { b = el('button', 'btn ghost open-anki', 'Open in Anki ↗'); acts.appendChild(b); }
      const ok = typeof KMKeys !== 'undefined' ? KMKeys.short(o.keys ? o.keys() : null, 'openAnki') : '';
      b.title = `Show ${r.mine ? `${r.mine} Kotoba Mine card${r.mine > 1 ? 's' : ''}` : ''}${r.mine && r.other ? ' and ' : ''}${r.other ? `${r.other} other note${r.other > 1 ? 's' : ''}` : ''} for ${word} in Anki's browser` + (ok ? ` (${ok})` : '');
      b.onclick = async e => { e.stopPropagation(); b.disabled = true; const x = await o.send({ type: 'mm-anki-open', word }); b.disabled = false; b.textContent = x.error ? x.error : 'Open in Anki ↗'; b.classList.toggle('err', !!x.error); place(); };
      // Remove from Anki (his ask, 1.20.1): Kotoba Mine's cards for this word, pick the decks, delete
      if (r.mine && !acts.querySelector('.rm-anki')) {
        const rb = el('button', 'btn ghost rm-anki', '🗑'); rb.title = 'Remove this word\'s Kotoba Mine cards from Anki (you pick the decks)';
        rb.onclick = e => { e.stopPropagation(); removeBox(acts, word, my); };
        acts.appendChild(rb);
      }
      place();
    }
    async function removeBox(acts, word, my) {
      let rm = box.querySelector('.rmbox');
      if (rm) { rm.remove(); place(); return; }
      sticky = true;
      rm = el('div', 'rmbox'); rm.appendChild(el('div', 'ct-hint', 'Looking in Anki…')); acts.after(rm); place();
      const r = await o.send({ type: 'mm-km', req: { type: 'km-anki-notes', word } });
      if (my !== seq) return;
      rm.textContent = '';
      if (r.error) { rm.appendChild(el('div', 'ct-err', /not allowed|unknown request/.test(r.error) ? 'Update Kotoba Mine to 0.45.1 or newer.' : r.error)); place(); return; }
      if (!r.notes || !r.notes.length) { rm.appendChild(el('div', 'ct-hint', 'No Kotoba Mine cards for ' + word + ' in Anki.')); place(); return; }
      rm.appendChild(el('div', 'rmtitle', 'Remove ' + word + ' from Anki'));
      const byDeck = new Map();
      for (const n of r.notes) { const d = n.decks[0] || '?'; if (!byDeck.has(d)) byDeck.set(d, []); byDeck.get(d).push(n); }
      const boxes = [];
      for (const [deck, ns] of byDeck) {
        const lab = el('label', 'ct-row rmrow'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = byDeck.size === 1; cb.__ids = ns.map(n => n.id);
        const t = el('span', 'ct-lab'); t.append(el('b', null, deck), document.createTextNode(' · ' + ns.length + ' card' + (ns.length > 1 ? 's' : '')));
        const sub = el('div', 'rmsent', [...new Set(ns.map(n => n.sentence).filter(Boolean))].slice(0, 2).join(' / ')); t.appendChild(sub);
        lab.append(cb, t); rm.appendChild(lab); boxes.push(cb);
      }
      if (r.other) rm.appendChild(el('div', 'ct-hint', r.other + ' other note' + (r.other > 1 ? 's' : '') + ' with this word (not made by Kotoba Mine) stay.'));
      const row = el('div', 'acts'), go = el('button', 'btn', 'Delete'), no = el('button', 'btn ghost', 'Cancel');
      const upd = () => { const n = boxes.filter(b => b.checked).reduce((a, b) => a + b.__ids.length, 0); go.textContent = n ? 'Delete ' + n : 'Delete'; go.disabled = !n; };
      boxes.forEach(b => { b.onchange = upd; }); upd();
      no.onclick = e => { e.stopPropagation(); rm.remove(); place(); };
      go.onclick = async e => {
        e.stopPropagation(); const ids = boxes.filter(b => b.checked).flatMap(b => b.__ids); if (!ids.length) return;
        go.disabled = true; go.textContent = 'Deleting…';
        const x = await o.send({ type: 'mm-km', req: { type: 'km-anki-delete', word, ids } });
        if (my !== seq) return;
        rm.textContent = '';
        if (x.error) { rm.appendChild(el('div', 'ct-err', x.error)); place(); return; }
        rm.appendChild(el('div', 'ct-hint', '✓ Deleted ' + x.deleted + ' card' + (x.deleted === 1 ? '' : 's') + ' from Anki' + (x.left ? ' · ' + x.left + ' left' : '')));
        if (!x.left) { const a = acts.querySelector('.open-anki'), b = acts.querySelector('.rm-anki'); if (a) a.remove(); if (b) b.remove(); if (o.onMarked) o.onMarked(); } // no card left: the word isn't mined any more
        place();
      };
      row.append(go, no); rm.appendChild(row); place();
    }
    async function sayWord() {
      if (!cur) return;
      const b = box.querySelector('.say'); if (b) b.classList.add('busy');
      const r = await o.send({ type: 'mm-audio', word: cur.word, reading: cur.reading, accent: cur.accent });
      if (b) { b.classList.remove('busy'); if (r.none || r.error) { b.textContent = '🔇'; b.title = r.error || 'No recording for this word'; } }
    }
    function place() {
      if (!box || box.hidden || !curEl) return;
      if (!curEl.isConnected && !inModal) { hide(); return; } // in a slot the card stays when its word is redrawn
      if (inModal) { box.style.left = box.style.top = ''; if (o.placeSlot) o.placeSlot(); return; }
      const view = box.ownerDocument.defaultView || window; // the card can live in a floating window
      box.style.maxHeight = '';
      const r = curEl.getBoundingClientRect(); const bw = box.offsetWidth; let bh = box.offsetHeight;
      const left = Math.min(Math.max(6, r.left + r.width / 2 - bw / 2), view.innerWidth - bw - 6);
      const av = o.avoid && o.avoid(), a = av ? { top: Math.min(r.top, av.top), bottom: Math.max(r.bottom, av.top + av.height), left: Math.min(r.left, av.left), right: Math.max(r.right, av.left + av.width) } : r;
      let top = a.bottom + 8, x = left;
      if (top + bh > view.innerHeight - 6) {
        if (a.top - bh - 8 > 6) top = a.top - bh - 8;
        else if (av) { // no room above or below what it must not cover (e.g. the line + an open breakdown): beside it
          const t = Math.min(Math.max(6, r.top + r.height / 2 - bh / 2), view.innerHeight - bh - 6);
          if (a.right + 8 + bw <= view.innerWidth - 6) { x = a.right + 8; top = t; }
          else if (a.left - 8 - bw >= 6) { x = a.left - 8 - bw; top = t; }
          else { // nowhere it fits whole (1.20.9, his ask: never over the breakdown): the bigger free space above or below, the card scrolls
            const up = a.top - 14, down = view.innerHeight - a.bottom - 14;
            if (Math.max(up, down) >= 140) { bh = Math.max(up, down); box.style.maxHeight = bh + 'px'; top = down >= up ? a.bottom + 8 : a.top - bh - 8; }
            else top = Math.min(top, view.innerHeight - bh - 6); // really no room: at least fully on screen
          }
        } else top = Math.min(top, view.innerHeight - bh - 6);
      }
      box.style.left = x + 'px'; box.style.top = Math.max(6, top) + 'px';
    }
    function hide() { if (box) box.hidden = true; cur = null; curEl = null; sticky = false; seq++; }
    // a card was just made for the open word (Q): show "Open in Anki ↗"
    function ankiCheck() { if (box && !box.hidden && cur) { const a = box.querySelector('.acts'); if (a) ankiButton(a, cur.word, seq); } }
    return { show, hide, hideLater, cancelHide, place, intent, aiming, ankiCheck, get inModal() { return inModal && !!box && !box.hidden; }, get hovered() { return hovered; }, get sticky() { return sticky; }, get open() { return !!(box && !box.hidden); }, contains: t => !!box && box.contains(t) };
  },
};
