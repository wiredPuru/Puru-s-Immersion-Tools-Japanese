// Every Kotoba Web hotkey in one place (his ask, 1.20.0): Shift+letter by default, and each action takes
// TWO key combinations (settings.keys[id] = [combo, combo|null]; a combo = { key, shift, alt, ctrl, meta }).
// Used by the page scripts (web.js, yt.js, vnlayer.js), the Game window, the popup's hotkey editor and
// background.js (defaults). Old saved single combos ({ key }) still work.
'use strict';
globalThis.KMKeys = globalThis.KMKeys || (() => {
  const sh = key => ({ key, shift: true }), k = key => ({ key });
  // group: which keys run at the same time (a combo may be used once per group)
  const DEFS = [
    ['web', 'translate', 'Translate the page', [sh('t')]],
    ['web', 'parse', 'Read the page (parse words)', [sh('r')]],
    ['web', 'siteToggle', 'Kotoba Web on / off on this site', [sh('h')]],
    ['words', 'card', 'Card for the word / line', [sh('q')]],
    ['words', 'known', 'Mark word Known', [sh('k')]],
    ['words', 'learning', 'Mark word Learning', [sh('l')]],
    ['words', 'unknown', 'Mark word Unknown', [sh('u')]],
    ['words', 'ignore', 'Mark word Ignored', [sh('i')]],
    ['words', 'queue', 'Queue the word', [sh('w')]],
    ['words', 'quickTr', 'Quick translation of the line / sentence (no breakdown)', [sh('v')]],
    ['words', 'ytBd', 'Breakdown of the line / sentence', [sh('b')]],
    ['words', 'openAnki', 'Open the pop-up word in Anki', [sh('o')]],
    ['yt', 'ytPrev', 'Previous line', [sh('a')]],
    ['yt', 'ytNext', 'Next line', [sh('d')]],
    ['yt', 'ytReplay', 'Replay the line', [sh('s')]],
    ['yt', 'ytTx', 'Transcript', [sh('g')]],
    ['yt', 'ytStats', 'Comprehension bar', [sh('x')]],
    ['yt', 'ytEn', 'English show / blur / hide', [sh('e')]],
    ['yt', 'ytJa', 'Japanese show / blur / hide', [sh('j')]],
    ['yt', 'ytListen', 'Listening mode', [sh('n')]],
    ['yt', 'ytAutoPause', 'Pause after each line', [sh('p')]],
    ['yt', 'ytSkip', 'Skip silence (jump over parts with no talking)', [sh('z')]],
    ['yt', 'ytEarlier', 'Subtitles earlier', [k('[')]],
    ['yt', 'ytLater', 'Subtitles later', [k(']')]],
    ['game', 'vnQuick', 'Quick translation (no breakdown)', [sh('v')]],
    ['game', 'vnBd', 'Breakdown', [sh('b'), k('ArrowUp')]],
    ['game', 'vnOlder', 'Older line', [k('ArrowLeft')]],
    ['game', 'vnNewer', 'Newer line', [k('ArrowRight')]],
    ['game', 'vnHear', 'Hear the line', [sh('a')]],
    ['game', 'vnRec', 'Record / stop (Manual)', [sh('m')]],
    ['game', 'vnPic', 'Hide / show the picture', [sh('i')]],
    ['game', 'vnRead', 'Read again', [sh('r')]],
    ['game', 'vnPause', 'Pause', [sh('p')]],
    ['game', 'vnOpenAnki', 'Open the pop-up word in Anki', [sh('o')]],
  ].map(([group, id, name, def]) => ({ group, id, name, def }));
  const GROUPS = { web: 'Any page', words: 'Words (subtitles and read pages)', yt: 'YouTube · bettermelon subtitles', game: 'Game window' };
  // groups whose keys are live on the same page at once
  const TOGETHER = { web: ['web', 'words', 'yt'], words: ['web', 'words', 'yt'], yt: ['web', 'words', 'yt'], game: ['game'] };
  const byId = Object.fromEntries(DEFS.map(d => [d.id, d]));
  const norm = v => (Array.isArray(v) ? v : v ? [v] : []).slice(0, 2).map(c => (c && c.key ? c : null));
  function defaults() { const o = {}; for (const d of DEFS) o[d.id] = [d.def[0] || null, d.def[1] || null]; return o; }
  // saved keys over the defaults; old ids and single combos carried over
  function merge(saved) {
    const out = defaults();
    if (saved && typeof saved === 'object') for (const id in saved) if (byId[id]) { const l = norm(saved[id]); out[id] = [l[0] || null, l[1] || null]; }
    // a new action whose default key you already gave to something else: no key until you pick one
    if (saved && typeof saved === 'object') for (const d of DEFS) if (!saved[d.id]) out[d.id] = out[d.id].map(c => (c && clash(out, d.id, c) ? null : c));
    return out;
  }
  const lower = s => (String(s).length === 1 ? String(s).toLowerCase() : String(s));
  const same = (a, b) => !!a && !!b && lower(a.key) === lower(b.key) && !!a.shift === !!b.shift && !!a.alt === !!b.alt && !!a.ctrl === !!b.ctrl && !!a.meta === !!b.meta;
  function hit(e, c) {
    if (!c || !c.key || !e.key) return false;
    if (!!e.shiftKey !== !!c.shift || !!e.altKey !== !!c.alt || !!e.ctrlKey !== !!c.ctrl || !!e.metaKey !== !!c.meta) return false;
    if (lower(e.key) === lower(c.key)) return true;
    // letters by their place on the keyboard too (Alt / Option changes e.key on a Mac)
    return /^[a-z]$/i.test(c.key) && e.code === 'Key' + c.key.toUpperCase();
  }
  // does the key event match action id? keys = settings.keys (merged or not)
  function match(e, keys, id) { const l = keys && keys[id] ? norm(keys[id]) : (byId[id] ? byId[id].def : []); return l.some(c => hit(e, c)); }
  function label1(c) { if (!c || !c.key) return ''; const n = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ' ': 'Space' }[c.key] || (c.key.length === 1 ? c.key.toUpperCase() : c.key); return (c.ctrl ? 'Ctrl+' : '') + (c.alt ? 'Alt+' : '') + (c.meta ? '⌘' : '') + (c.shift ? 'Shift+' : '') + n; }
  // "Shift+T" or "Shift+T / Ctrl+T"
  function label(keys, id) { const l = keys && keys[id] ? norm(keys[id]) : (byId[id] ? byId[id].def : []); return l.filter(Boolean).map(label1).join(' / '); }
  // the first label only (short, for buttons)
  function short(keys, id) { return label(keys, id).split(' / ')[0] || ''; }
  // which other action (in a group that runs at the same time) already uses combo c
  function clash(keys, id, c) {
    const g = byId[id] && byId[id].group, live = TOGETHER[g] || [g];
    for (const d of DEFS) { if (!live.includes(d.group)) continue; const l = norm(keys[d.id]); for (let n = 0; n < l.length; n++) if (same(l[n], c) && d.id !== id) return d; }
    return null;
  }
  return { DEFS, GROUPS, byId, defaults, merge, match, label, label1, short, clash, same, norm };
})();
