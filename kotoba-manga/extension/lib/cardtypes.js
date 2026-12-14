// Cards: which Kotoba Mine card types (and decks) a mine makes. The setting lives in Kotoba Mine
// (Settings › Cards in the player); this shows and changes the same values from Kotoba Manga.
// Used by the Game window's 🃏 Cards menu and the toolbar popup. KMCardTypes.render(box, send)
'use strict';
const KMCardTypes = {
  async render(box, send) {
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    box.textContent = ''; box.appendChild(el('div', 'ct-hint', 'Loading from Kotoba Mine…'));
    const r = await send({ type: 'mm-km', req: { type: 'km-card-types' } });
    box.textContent = '';
    if (r.error) { box.appendChild(el('div', 'ct-err', r.error)); return; }
    const save = patch => send({ type: 'mm-km', req: { type: 'km-card-types-set', patch } });
    const listId = 'ct-decks-' + Math.random().toString(36).slice(2);
    if (r.decks) { const dl = el('datalist'); dl.id = listId; r.decks.forEach(d => { const o = el('option'); o.value = d; dl.appendChild(o); }); box.appendChild(dl); }
    for (const t of r.types) {
      const row = el('div', 'ct-row');
      const lab = el('label', 'ct-lab'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = t.on;
      const name = t.label.replace(/\s*\(.*$/, '');
      lab.append(cb, document.createTextNode(' ' + name + (t.needsAudio ? ' 🎧' : '')));
      lab.title = t.label + (t.needsAudio ? '. Only when the line has voice (shared Chrome tab).' : '');
      const deck = el('input', 'ct-deck'); deck.type = 'text'; deck.value = t.deck; deck.placeholder = t.defaultDeck; deck.title = 'Deck (empty = ' + t.defaultDeck + ')';
      if (r.decks) deck.setAttribute('list', listId);
      cb.onchange = () => save({ ['ct_' + t.id]: cb.checked });
      deck.onchange = () => save({ ['ctDeck_' + t.id]: deck.value.trim() });
      row.append(lab, deck); box.appendChild(row);
    }
    if (!r.decks) box.appendChild(el('div', 'ct-hint', 'Anki is closed: deck names can still be typed.'));
  },
};
