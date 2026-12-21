#!/usr/bin/env node
// Preview a new card layout on copies of real cards, without touching the real ones (0.56.0, his ask: "make another
// deck, clone the cards to look like this (maybe try 5) and I can give the okay").
// Needs Anki open with AnkiConnect (127.0.0.1:8765). Node 18+.
//
//   node preview-cards.js list [n]        → JSON of your n newest Kotoba Mine word notes (one per word)
//   node preview-cards.js make <file.json> → copies them into the deck "Kotoba Mine Preview", note types "… (Preview)",
//                                           with the new top (general meaning, HERE line, simple example sentences)
//   node preview-cards.js restyle            → the Preview note types get the current templates (after a layout change)
//   node preview-cards.js clean            → deletes the Preview deck's notes (the real cards are never touched)
//
// file.json: [{ id, meaning_core, meaning_here, set_phrase, set_phrase_meaning,
//              examples: [{ ja, kana, part, en, use }] }]   (the same fields as AI.cardPrompt / AI.examplesPrompt)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const EXT = path.join(__dirname, '../extension');
const ctx = { console, fetch, AbortSignal, setTimeout }; vm.createContext(ctx);
for (const f of ['js/jp.js', 'js/anki.js', 'js/ai.js']) vm.runInContext(fs.readFileSync(path.join(EXT, f), 'utf8').replace(/^const (\w+) = /m, 'this.$1 = '), ctx);
const { Anki, JP, AI } = ctx;
const DECK = 'Kotoba Mine Preview', TAG = 'km-preview';
const plain = v => String(v || '').replace(/<rt>.*?<\/rt>/g, '').replace(/<[^>]+>/g, '').replace(/\{\{c\d+::(.*?)(::.*?)?\}\}/g, '$1').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const esc = JP.esc;
const REAL = Object.fromEntries(Object.entries(Anki.TYPES).map(([k, t]) => [k, t.model])); // names before "(Preview)" is added
const typeOf = model => Object.keys(REAL).find(k => REAL[k] === model);

async function list(n = 5) {
  const real = Object.values(REAL).map(m => `"note:${m}"`).join(' OR ');
  const ids = (await Anki.invoke('findNotes', { query: `(${real}) -tag:${TAG}` })).sort((a, b) => b - a).slice(0, 400);
  const out = [], seen = new Set();
  for (let i = 0; i < ids.length && out.length < n; i += 50) {
    for (const x of await Anki.invoke('notesInfo', { notes: ids.slice(i, i + 50) })) {
      const f = k => (x.fields[k] || {}).value || '', w = plain(f('Word'));
      if (!w || seen.has(w) || out.length >= n) continue;
      seen.add(w);
      out.push({ id: x.noteId, model: x.modelName, word: w, reading: plain(f('Reading')), sentence: plain(f('Sentence') || f('Text')), sentence_en: plain(f('SentenceEN')),
        meaning_en: plain(f('MeaningEN')).slice(0, 300), word_meaning: plain(f('WordMeaning')), in_this_sentence: plain(f('AIExplanation')).slice(0, 400) });
    }
  }
  console.log(JSON.stringify(out, null, 2));
}

// one example sentence: furigana from the kana (kanji runs get their reading from it), the word highlighted
function exampleHTML(x) {
  const ws = (x.ja.match(/[\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]+|[^\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]/g) || [x.ja]).map(t => ({ surface: t, reading: '' }));
  const { html } = JP.exampleHTML(ws, x.kana, x.part, w => esc(w.surface));
  return `<div class="km-ex km-gex km-aex"><div>${html}</div><div class="km-gex-en">${esc(x.en)}</div>${x.use ? `<div class="km-aex-use">${esc(x.use)}</div>` : ''}</div>`;
}
const furi = t => { // a Japanese phrase with its kana in brackets: 机を並べる[つくえをならべる] → ruby over the kanji runs
  const m = String(t || '').match(/^(.*?)\s*[\[［(（]([ぁ-ゖー]+)[\]］)）]\s*$/);
  if (!m) return esc(t);
  const ws = (m[1].match(/[\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]+|[^\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]/g) || [m[1]]).map(s => ({ surface: s, reading: '' }));
  return JP.exampleHTML(ws, m[2], '', w => esc(w.surface)).html;
};

async function make(file) {
  const want = JSON.parse(fs.readFileSync(file, 'utf8'));
  const notes = await Anki.invoke('notesInfo', { notes: want.map(w => w.id) });
  await Anki.ensureDeck(DECK);
  const made = [];
  for (const w of want) {
    const n = notes.find(x => x.noteId === w.id); if (!n) { console.log('not found', w.id); continue; }
    const t = typeOf(n.modelName); if (!t) { console.log('not a Kotoba Mine note type:', n.modelName); continue; }
    const fields = {}; for (const [k, v] of Object.entries(n.fields)) fields[k] = v.value;
    const mn = AI.meanings(w), list = AI.parseExamples({ examples: w.examples || [] }).slice(0, 2);
    fields.WordMeaning = esc(mn.core || plain(fields.WordMeaning));
    fields.MeaningHere = mn.phrase ? `<span class="km-here-ph">${furi(mn.phrase)}</span> <span class="km-here-k">set phrase</span>= ${esc(mn.phraseMeaning)}`
      : mn.here && mn.here.toLowerCase() !== mn.core.toLowerCase() ? esc(mn.here) : '';
    fields.Examples = list.map(exampleHTML).join('');
    const T = Anki.TYPES[t]; if (!/\(Preview\)$/.test(T.model)) T.model += ' (Preview)';
    await Anki.ensureModel(t);
    const id = await Anki.addNote(DECK, Anki.fieldsFor(t, fields), [TAG], t);
    made.push({ word: plain(fields.Word), id, model: T.model, examples: list.length, phrase: mn.phrase });
  }
  console.log(JSON.stringify(made, null, 2));
}

// the preview note types get the current templates and styling (after a layout change)
async function restyle() {
  const names = await Anki.invoke('modelNames'), done = [];
  for (const [k, m] of Object.entries(REAL)) {
    if (!names.includes(m + ' (Preview)')) continue;
    Anki.TYPES[k].model = m + ' (Preview)'; await Anki.ensureModel(k); done.push(Anki.TYPES[k].model);
  }
  console.log('updated', done.join(', ') || 'nothing (no preview note types)');
}

async function clean() {
  const ids = await Anki.invoke('findNotes', { query: `tag:${TAG}` });
  if (ids.length) await Anki.invoke('deleteNotes', { notes: ids });
  console.log('deleted', ids.length, 'preview notes');
}

const [cmd, arg] = process.argv.slice(2);
(cmd === 'list' ? list(+arg || 5) : cmd === 'make' ? make(arg) : cmd === 'clean' ? clean() : cmd === 'restyle' ? restyle() : Promise.reject(new Error('use: list [n] | make <file.json> | clean')))
  .catch(e => { console.error(e.message); process.exit(1); });
