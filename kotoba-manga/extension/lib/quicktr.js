// Quick translation (his ask, 2027-01-02): one key shows only the English of the line / sentence you point at, no
// breakdown. A small box beside the line, used by Kotoba Mine's player and every Kotoba Web page script.
// Master copy: kotoba-mine/extension/js/quicktr.js. `node tools/sync-curedolly.js` copies it to Kotoba Web lib/.
//
//   const q = KMQuick.create({ parent, onOpen(), onClose(why, event), onError(e, box) })   parent: element or shadow root
//   q.toggle({ key, anchor, ask })   key: the sentence (same key again closes) · anchor(): the line's rect, or null when
//                                    it's gone · ask(): Promise of text or { translation, note }
// It closes by itself when the mouse leaves the line (and the box), on a click elsewhere, and on Esc.
'use strict';
globalThis.KMQuick = globalThis.KMQuick || (() => {
  const CSS = `
    .km-qtr { position: fixed; z-index: 60; box-sizing: border-box; width: max-content; max-width: min(620px, calc(100vw - 16px)); max-height: 45vh; overflow: auto; pointer-events: auto;
      background: rgba(23,24,28,.97); color: #f0f0f4; border: 1px solid #3a3b44; border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.5); padding: 8px 14px;
      font: 17px/1.45 system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; text-align: left; white-space: normal; overflow-wrap: anywhere; }
    .km-qtr[hidden] { display: none; }
    .km-qtr .qn { color: #9a9ca8; font-size: 12px; margin-top: 3px; } .km-qtr .qe { color: #ff8a8a; font-size: 14px; }
    .km-qtr .qw { color: #9a9ca8; font-size: 14px; }
    .km-qtr .qw::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 7px; border-radius: 50%; border: 2px solid #6aa8ff; border-right-color: transparent; vertical-align: -1px; animation: kmqspin .8s linear infinite; }
    @keyframes kmqspin { to { transform: rotate(360deg); } }`;
  const GAP = 8, LEAVE = 24; // px from the line · how far the mouse may stray before the box closes
  const cache = new Map(); // key → answer, while the page is open (AI answers only)
  let mx = -1, my = -1;
  document.addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; }, { capture: true, passive: true });

  function create(o) {
    const st = document.createElement('style'); st.textContent = CSS;
    const box = document.createElement('div'); box.className = 'km-qtr'; box.lang = 'en'; box.hidden = true;
    o.parent.append(st, box);
    let cur = null, seq = 0, inside = false, timer = 0;
    const div = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; return d; };
    const near = (r, pad) => mx >= r.left - pad && mx <= r.right + pad && my >= r.top - pad && my <= r.bottom + pad;
    const rect = () => { const r = cur && cur.anchor(); return r && (r.right > r.left || r.bottom > r.top) ? r : null; };
    function place() {
      if (!cur) return;
      const r = rect(); if (!r) { close('gone'); return; }
      const w = box.offsetWidth, h = box.offsetHeight;
      const above = r.top - GAP - h >= 8, below = r.bottom + GAP + h <= innerHeight - 8;
      // over the line, else under it; a line with no room on either side (very tall): the side with more
      const top = above || (!below && r.top > innerHeight - r.bottom) ? r.top - GAP - h : r.bottom + GAP;
      box.style.left = Math.min(Math.max(8, (r.left + r.right) / 2 - w / 2), Math.max(8, innerWidth - w - 8)) + 'px';
      box.style.top = Math.min(Math.max(8, top), Math.max(8, innerHeight - h - 8)) + 'px';
    }
    function fill(a) {
      box.textContent = ''; box.appendChild(div('qt', a.translation)); if (a.note) box.appendChild(div('qn', a.note));
      place();
    }
    function close(why, e) {
      if (!cur) return;
      cur = null; seq++; clearInterval(timer); box.hidden = true; box.textContent = '';
      if (o.onClose) o.onClose(why || '', e);
    }
    async function toggle(q) {
      if (cur && cur.key === q.key) { close('key'); return; }
      const was = !!cur, id = ++seq;
      cur = q; { const r = rect(); inside = !!r && near(r, 2); } box.hidden = false;
      if (!was && o.onOpen) o.onOpen();
      clearInterval(timer); timer = setInterval(place, 250); // the line can move (scroll, resize, full screen)
      if (cache.has(q.key)) { fill(cache.get(q.key)); return; }
      box.textContent = ''; box.appendChild(div('qw', 'Translating…')); place();
      try {
        const r = await q.ask(), a = typeof r === 'string' ? { translation: r } : r;
        if (!a || !a.translation) throw new Error('No translation.');
        if (!a.note) { cache.set(q.key, a); if (cache.size > 500) cache.delete(cache.keys().next().value); }
        if (id === seq) fill(a);
      } catch (e) {
        if (id !== seq) return;
        box.textContent = ''; const d = div('qe', e.message); box.appendChild(d);
        if (o.onError) o.onError(e, d);
        place();
      }
    }
    document.addEventListener('mousemove', () => {
      if (!cur) return;
      const r = rect(); if (!r) return;
      if (near(r, 2)) { inside = true; return; }
      if (!inside) return; // opened with the mouse somewhere else: it stays until a key or a click
      const b = box.getBoundingClientRect(); // the line, the box and the gap between them
      if (!near({ left: Math.min(r.left, b.left), top: Math.min(r.top, b.top), right: Math.max(r.right, b.right), bottom: Math.max(r.bottom, b.bottom) }, LEAVE)) close('leave');
    }, { capture: true, passive: true });
    document.addEventListener('mousedown', e => { if (cur && !e.composedPath().includes(box)) close('click', e); }, true);
    window.addEventListener('keydown', e => { if (cur && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close('esc'); } }, true);
    for (const t of ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick']) box.addEventListener(t, e => e.stopPropagation()); // not the player's play / pause
    return { toggle, close, place, box, get open() { return !!cur; }, get key() { return cur ? cur.key : null; } };
  }
  return { create, mouse: () => ({ x: mx, y: my }) };
})();
