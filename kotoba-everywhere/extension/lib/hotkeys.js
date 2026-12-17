// Every Kotoba Everywhere hotkey in one place (1.4.0). Same rules and format as Kotoba Web's lib/hotkeys.js
// (UI.md): Shift+letter by default, and each action takes TWO key combinations
// (settings.keys[id] = [combo, combo|null]; a combo = { key, shift, alt, ctrl, meta }).
// Used by content.js (the page) and popup.js (the hotkey editor). Kotoba Web runs on the same pages, so the
// defaults stay off its keys (Shift+T / Shift+R everywhere, its word keys on its own words).
'use strict';
globalThis.KEKeys = globalThis.KEKeys || (() => {
  const sh = key => ({ key, shift: true }), k = key => ({ key });
  const DEFS = [
    ['nav', 'next', 'Next word', [sh('c'), sh('ArrowRight')]],
    ['nav', 'prev', 'Previous word', [sh('z'), sh('ArrowLeft')]],
    ['card', 'say', 'Hear the word', [k('r')]],
    ['card', 'known', 'Mark word known', [sh('k')]],
  ].map(([group, id, name, def]) => ({ group, id, name, def }));
  const GROUPS = { nav: 'Go through the words on the page', card: 'While a word card is open' };
  const byId = Object.fromEntries(DEFS.map(d => [d.id, d]));
  const norm = v => (Array.isArray(v) ? v : v ? [v] : []).slice(0, 2).map(c => (c && c.key ? c : null));
  function defaults() { const o = {}; for (const d of DEFS) o[d.id] = [d.def[0] || null, d.def[1] || null]; return o; }
  const lower = s => (String(s).length === 1 ? String(s).toLowerCase() : String(s));
  const same = (a, b) => !!a && !!b && lower(a.key) === lower(b.key) && !!a.shift === !!b.shift && !!a.alt === !!b.alt && !!a.ctrl === !!b.ctrl && !!a.meta === !!b.meta;
  function hit(e, c) {
    if (!c || !c.key || !e.key) return false;
    if (!!e.shiftKey !== !!c.shift || !!e.altKey !== !!c.alt || !!e.ctrlKey !== !!c.ctrl || !!e.metaKey !== !!c.meta) return false;
    if (lower(e.key) === lower(c.key)) return true;
    // letters by their place on the keyboard too (Alt / Option changes e.key on a Mac)
    return /^[a-z]$/i.test(c.key) && e.code === 'Key' + c.key.toUpperCase();
  }
  const list = (keys, id) => (keys && keys[id] ? norm(keys[id]) : (byId[id] ? byId[id].def : []));
  function match(e, keys, id) { return list(keys, id).some(c => hit(e, c)); }
  function label1(c) { if (!c || !c.key) return ''; const n = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ' ': 'Space' }[c.key] || (c.key.length === 1 ? c.key.toUpperCase() : c.key); return (c.ctrl ? 'Ctrl+' : '') + (c.alt ? 'Alt+' : '') + (c.meta ? '⌘' : '') + (c.shift ? 'Shift+' : '') + n; }
  function label(keys, id) { return list(keys, id).filter(Boolean).map(label1).join(' / '); }
  // which other action already uses combo c (all of them are live on the same page)
  function clash(keys, id, c) {
    for (const d of DEFS) { if (d.id === id) continue; if (list(keys, d.id).some(x => same(x, c))) return d; }
    return null;
  }
  return { DEFS, GROUPS, byId, defaults, match, label, label1, clash, same, norm };
})();
