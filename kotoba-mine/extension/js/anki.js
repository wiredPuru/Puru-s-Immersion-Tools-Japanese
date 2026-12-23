// AnkiConnect client + the "Kotoba Mine" cloze note type.
'use strict';

const Anki = (() => {
  const MODEL = 'Kotoba Mine';
  const FIELDS = ['Text', 'Word', 'Reading', 'PitchPattern', 'PitchGraph', 'MeaningJA', 'MeaningEN',
    'SentenceEN', 'AIExplanation', 'Breakdown', 'WordAudio', 'PitchAudio', 'Picture', 'Audio', 'Source', 'Timestamp', 'Frequency',
    'Sentence', 'SentenceFront', 'Hint', 'WordSound', 'Examples', 'WordMeaning', 'ClipContext', 'ClipAudio', 'MeaningHere'];

  const CSS = `.card{font-family:"Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",sans-serif;font-size:22px;text-align:center;color:#e8e6e3;background:#1e1f22;line-height:1.6}
.km-pic img{max-width:100%;max-height:45vh;border-radius:6px}
.km-text{font-size:26px;margin:14px 0}
.km-ctx{opacity:.6;font-size:20px}
.cloze{color:#7cc4ff;font-weight:bold}
rt{font-size:.5em;opacity:.85}
.km-text{line-height:2}
.km-word{font-size:30px;margin-top:8px}
.km-reading{font-size:18px;opacity:.85}
.km-pattern{font-size:14px;opacity:.75}
.km-freq{font-size:12px;opacity:.6;margin-top:2px}
.km-sec{text-align:left;max-width:720px;margin:12px auto;padding:10px 14px;background:#2a2c30;border-radius:8px;font-size:17px}
.km-sec h4{margin:0 0 6px;font-size:13px;letter-spacing:.04em;opacity:.6;font-weight:600}
.km-bd{margin:8px 0;padding-left:22px}.km-bd-tr{font-size:18px}.km-bd-lit{opacity:.7;font-size:15px}.km-bd-nu{opacity:.8;font-size:15px;font-style:italic}.km-bd li{margin:6px 0}.km-bd b{font-size:19px}.km-bd-m{color:#ffb547;margin-left:6px}.km-bd-x{font-size:15px;opacity:.85}.km-form{margin:4px 0 2px;font-size:14px;opacity:.9}.km-form summary{cursor:pointer;color:#7cc4ff}.km-form div{margin:3px 0 0 14px}.km-form-ex{font-style:italic;opacity:.85}.km-bd-target b{background:rgba(124,196,255,.18);border-radius:4px;padding:0 3px}
.card:not(.nightMode) .km-bd-m{color:#b06b00}
.km-more{max-width:720px;margin:10px auto;text-align:left;font-size:15px}
.km-more summary{cursor:pointer;opacity:.75;font-size:14px;text-align:center;list-style:none}
.km-more summary::before{content:"▸ "}.km-more[open] summary::before{content:"▾ "}
.km-word-audio{text-align:center;margin:8px 0}
.km-pa-list{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:6px}
.km-btn{font:14px inherit;color:inherit;background:rgba(127,127,127,.15);border:1px solid rgba(127,127,127,.35);border-radius:999px;padding:4px 12px;cursor:pointer}
.km-btn.km-correct{border-color:#3ccf7a;font-weight:bold}
.km-pa-note{font-size:12px;opacity:.6;text-align:center;margin-top:4px}
rt{font-size:.55em}
.km-src{font-size:12px;opacity:.5;margin-top:14px}
.pa-heiban{color:#4c9dff}.pa-atamadaka{color:#ff5c5c}.pa-nakadaka{color:#ff9f40}.pa-odaka{color:#3ccf7a}.pa-kifuku{color:#b57bff}
.pg{display:inline-flex;font-size:20px}.pg-m{padding:0 1px;border-top:2px solid transparent}.pg-h{border-top-color:currentColor}.pg-d{border-right:2px solid currentColor}
.gloss ul{margin:0;padding-left:20px}
.card:not(.nightMode){color:#1d1d1f;background:#fafafa}
.card:not(.nightMode) .km-sec{background:#f0f0f2}
.card:not(.nightMode) .cloze{color:#0a66c2}
.km-q{font-size:16px;opacity:.6;margin:14px 0}
.km-ex{margin:6px 0;line-height:2}
.km-blur{filter:blur(9px);cursor:pointer;user-select:none;transition:filter .2s}
.km-big{font-size:46px;margin:10px 0}
.km-meaning{font:600 24px system-ui,sans-serif;color:#ffd479;margin:-4px 0 12px}.km-meaning-long{font-size:17px;font-weight:400;text-align:left;display:inline-block;max-width:90%}
.km-wa-top{margin:4px 0 8px}.km-wa-top .km-btn{font-size:16px}
.km-target{color:#7cc4ff}
.km-speaker{opacity:.55;font-size:.8em;margin-right:.3em}
.card:not(.nightMode) .km-target{color:#0a66c2}
.km-en{font-size:24px;margin:16px auto;max-width:720px}
.km-hint{max-width:720px;margin:8px auto;font-size:16px}
.km-hint summary{cursor:pointer;opacity:.7;list-style:none}
.km-opts{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;font-size:15px;opacity:.75}
.km-opts span{border:1px solid rgba(127,127,127,.4);border-radius:999px;padding:2px 10px}
.km-clip{line-height:2}.km-clip div{opacity:.55;margin:2px 0}.km-clip .km-clip-cur{opacity:1;background:rgba(124,196,255,.14);border-radius:6px;padding:0 6px}
.card:not(.nightMode) .km-clip .km-clip-cur{background:rgba(10,102,194,.1)}
.km-gram{background:rgba(124,196,255,.2);border-bottom:2px solid #7cc4ff;border-radius:4px;padding:0 2px}
.card:not(.nightMode) .km-gram{background:rgba(10,102,194,.12);border-bottom-color:#0a66c2}
.km-gram-name{font-weight:bold}.km-gram-pt{margin-bottom:4px}
.km-form-cd,.km-cd{font-size:13px;opacity:.75;margin:4px 0}.km-form-cd a,.km-cd a{color:inherit}
.km-gex{line-height:2;margin:8px 0}.km-gex-en{font-size:15px;opacity:.75;line-height:1.4}
.km-aex-use{font-size:13px;opacity:.55;font-style:italic;line-height:1.4}
.km-here{font-size:18px;max-width:720px;margin:-6px auto 10px;opacity:.9}.km-here-k{font-size:12px;letter-spacing:.05em;opacity:.55;margin-right:6px;font-weight:600}.km-here-ph{color:#ffd479;font-weight:600}
.card:not(.nightMode) .km-meaning,.card:not(.nightMode) .km-here-ph{color:#9a6a00}
.km-top-ex{max-width:720px;margin:8px auto 4px;text-align:left;font-size:18px;padding:4px 14px;border-left:3px solid rgba(124,196,255,.45)}.km-top-ex .km-gex{margin:4px 0}`;

  // 0.56.0 (his ask, 並べる card said "to sit side by side (at desks)"): at a glance, near the top of the back: what the
  // word means in general, then what it means HERE (naming the set phrase when one makes that meaning: 机を並べる),
  // and at the very bottom, 1–2 simple sentences that use it elsewhere (Examples; sentences you add from videos land there too)
  const MEANTOP = `{{#WordMeaning}}<div class="km-meaning">{{WordMeaning}}</div>{{/WordMeaning}}{{^WordMeaning}}{{#MeaningEN}}<div class="km-meaning km-meaning-long">{{MeaningEN}}</div>{{/MeaningEN}}{{/WordMeaning}}`;
  const HERETOP = `{{#MeaningHere}}<div class="km-here"><span class="km-here-k">HERE</span>{{MeaningHere}}</div>{{/MeaningHere}}`;
  // his ask (preview deck): the example sentences at the very bottom, shown open ("we don't need a drop down if it's
  // all the way at the bottom")
  const EXAMPLES = `{{#Examples}}<div class="km-top-ex km-exs">{{Examples}}</div>{{/Examples}}`;
  const WORDTOP = `{{#Word}}{{#WordMeaning}}<div class="km-meaning">{{WordMeaning}}</div>{{/WordMeaning}}{{/Word}}\n${HERETOP}`; // (the long English fallback only on the word-audio card: it repeats ENGLISH below)
  const FRONT = `<div class="km-pic">{{Picture}}</div>
<div class="km-text">{{cloze:Text}}</div>`;
  const BACK = `<div class="km-pic">{{Picture}}</div>
<div class="km-text">{{cloze:Text}}</div>
{{Audio}}
<hr>
<div class="km-word">{{PitchGraph}}</div>
{{#Reading}}<div class="km-reading">{{Word}}【{{Reading}}】</div>{{/Reading}}
{{#WordAudio}}<div class="km-word-audio km-wa-top">{{WordAudio}}</div>{{/WordAudio}}
<div class="km-pattern">{{PitchPattern}}</div>
{{#Frequency}}<div class="km-freq">{{Frequency}}</div>{{/Frequency}}
${WORDTOP}
{{#PitchAudio}}<details class="km-more"><summary>Pitch patterns</summary>{{PitchAudio}}</details>{{/PitchAudio}}
{{#SentenceEN}}<div class="km-sec"><h4>SENTENCE</h4>{{SentenceEN}}</div>{{/SentenceEN}}
{{#MeaningJA}}<div class="km-sec"><h4>国語辞典</h4>{{MeaningJA}}</div>{{/MeaningJA}}
{{#MeaningEN}}<div class="km-sec"><h4>ENGLISH</h4>{{MeaningEN}}</div>{{/MeaningEN}}
{{#AIExplanation}}<div class="km-sec"><h4>IN THIS SENTENCE</h4>{{AIExplanation}}</div>{{/AIExplanation}}
{{#Breakdown}}<div class="km-sec"><h4>BREAKDOWN</h4>{{Breakdown}}</div>{{/Breakdown}}
${EXAMPLES}
<div class="km-src">{{Source}} · {{Timestamp}}</div>`;

  // Shared bottom half of the back of every card
  const DETAILS = `{{#PitchAudio}}<details class="km-more"><summary>Pitch patterns</summary>{{PitchAudio}}</details>{{/PitchAudio}}
{{#SentenceEN}}<div class="km-sec"><h4>SENTENCE</h4>{{SentenceEN}}</div>{{/SentenceEN}}
{{#MeaningJA}}<div class="km-sec"><h4>国語辞典</h4>{{MeaningJA}}</div>{{/MeaningJA}}
{{#MeaningEN}}<div class="km-sec"><h4>ENGLISH</h4>{{MeaningEN}}</div>{{/MeaningEN}}
{{#AIExplanation}}<div class="km-sec"><h4>IN THIS SENTENCE</h4>{{AIExplanation}}</div>{{/AIExplanation}}
{{#Breakdown}}<div class="km-sec"><h4>BREAKDOWN</h4>{{Breakdown}}</div>{{/Breakdown}}
{{#ClipContext}}<div class="km-sec"><h4>CLIP</h4>{{#ClipAudio}}<div class="km-word-audio">{{ClipAudio}}</div>{{/ClipAudio}}<div class="km-clip">{{ClipContext}}</div></div>{{/ClipContext}}
${EXAMPLES}
<div class="km-src">{{Source}} · {{Timestamp}}</div>`;
  const WORDHEAD0 = `<div class="km-word">{{PitchGraph}}</div>
{{#Reading}}<div class="km-reading">{{Word}}【{{Reading}}】</div>{{/Reading}}
{{#WordAudio}}<div class="km-word-audio km-wa-top">{{WordAudio}}</div>{{/WordAudio}}
<div class="km-pattern">{{PitchPattern}}</div>
{{#Frequency}}<div class="km-freq">{{Frequency}}</div>{{/Frequency}}`;
  const WORDHEAD = WORDHEAD0 + '\n' + WORDTOP;

  // Card types. Every type uses the same fields, so one mine can make any of them.
  const TYPES = {
    cloze: { model: MODEL, cloze: true, deck: 'Sentence Cloze', label: 'Sentence cloze (picture + sentence, recall the word)',
      front: FRONT, back: BACK },
    listenCloze: { model: 'Kotoba Mine Listening Cloze', cloze: true, deck: 'Listening Cloze', label: 'Listening cloze (line plays, sentence with the word hidden)',
      front: `{{Audio}}<div class="km-q">🎧 Listen first. Click the sentence to reveal it, then recall the hidden word.</div><div class="km-text km-blur" onclick="this.classList.remove('km-blur')">{{cloze:Text}}</div>`,
      back: `<div class="km-text">{{cloze:Text}}</div>{{Audio}}<div class="km-pic">{{Picture}}</div><hr>${WORDHEAD}\n${DETAILS}` },
    listen: { model: 'Kotoba Mine Listening', cloze: false, deck: 'Listening', label: 'Listening (audio only, understand the line)',
      front: `{{Audio}}<div class="km-q">🎧 What did they say? What does it mean?</div>`,
      back: `{{Audio}}<div class="km-pic">{{Picture}}</div><div class="km-text">{{Sentence}}</div><hr>${WORDHEAD}\n${DETAILS}` },
    word: { model: 'Kotoba Mine Word', cloze: false, deck: 'Words', label: 'Word recognition (word + sentence, recall reading and meaning)',
      front: `<div class="km-big">{{Word}}</div><div class="km-text km-blur" title="Click to show the sentence" onclick="this.classList.remove('km-blur')">{{SentenceFront}}</div>`,
      back: `<div class="km-big">{{Word}}</div><div class="km-text">{{Sentence}}</div>{{WordSound}}{{Audio}}<hr>${WORDHEAD}\n<div class="km-pic">{{Picture}}</div>\n${DETAILS}` },
    wordListen: { model: 'Kotoba Mine Word Listening', cloze: false, deck: 'Word Audio', label: 'Word listening (hear the word on its own, recall it and its meaning)',
      front: `{{WordSound}}<div class="km-q">🎧 Which word is this? What does it mean?</div>`,
      back: `{{WordSound}}<div class="km-big">{{Word}}</div>${MEANTOP}${HERETOP}<div class="km-text">{{Sentence}}</div>{{Audio}}<hr>${WORDHEAD0}\n<div class="km-pic">{{Picture}}</div>\n${DETAILS}` },
    production: { model: 'Kotoba Mine Production', cloze: false, deck: 'Production', label: 'Production (English line, say it in Japanese)',
      front: `<div class="km-en">{{SentenceEN}}</div><div class="km-q">Say it in Japanese</div>{{#Word}}<details class="km-hint"><summary>Hint ▸</summary>{{Word}}{{#WordMeaning}} = {{WordMeaning}}{{/WordMeaning}}{{^WordMeaning}}{{#Hint}} = {{Hint}}{{/Hint}}{{/WordMeaning}}</details>{{/Word}}`,
      back: `<div class="km-en">{{SentenceEN}}</div><div class="km-text">{{Sentence}}</div>{{Audio}}<div class="km-pic">{{Picture}}</div><hr>${WORDHEAD}\n${DETAILS}` },
    pitch: { model: 'Kotoba Mine Pitch', cloze: false, deck: 'Pitch', label: 'Pitch accent (hear the word, name its pattern)',
      front: `<div class="km-big">{{Word}}</div><div class="km-reading">{{Reading}}</div>{{WordSound}}<div class="km-q">Which pitch pattern?</div><div class="km-opts"><span class="pa-heiban">平板</span><span class="pa-atamadaka">頭高</span><span class="pa-nakadaka">中高</span><span class="pa-odaka">尾高</span></div>`,
      back: `<div class="km-word km-big">{{PitchGraph}}</div><div class="km-pattern">{{PitchPattern}}</div>{{WordSound}}{{#PitchAudio}}<details class="km-more" open><summary>All patterns</summary>{{PitchAudio}}</details>{{/PitchAudio}}<div class="km-text">{{Sentence}}</div>{{#MeaningEN}}<div class="km-sec"><h4>ENGLISH</h4>{{MeaningEN}}</div>{{/MeaningEN}}` },
    // Episode clips: one card per line, the rest of the clip on the back. Only made from the Clips dialog.
    clip: { model: 'Kotoba Mine Clip', cloze: false, deck: 'Clips', hidden: true, label: 'Clip line (hear the line, sentence blurred; the clip around it on the back)',
      front: `{{Audio}}<div class="km-text km-blur" title="Click to show the line" onclick="this.classList.remove('km-blur')">{{Sentence}}</div>`,
      back: `<div class="km-text">{{Sentence}}</div>{{Audio}}<div class="km-pic">{{Picture}}</div><hr>
{{#SentenceEN}}<div class="km-en">{{SentenceEN}}</div>{{/SentenceEN}}
{{#Breakdown}}<div class="km-sec"><h4>BREAKDOWN</h4>{{Breakdown}}</div>{{/Breakdown}}
{{#ClipContext}}<div class="km-sec"><h4>CLIP</h4>{{#ClipAudio}}<div class="km-word-audio">{{ClipAudio}}</div>{{/ClipAudio}}<div class="km-clip">{{ClipContext}}</div></div>{{/ClipContext}}
<div class="km-src">{{Source}} · {{Timestamp}}</div>` }
  };

  // Word card front: the sentence blurred (click to show), or not there at all
  let wordFront = 'blur';
  function setWordFront(mode) {
    mode = mode === 'hide' ? 'hide' : 'blur';
    if (mode === wordFront) return;
    wordFront = mode;
    TYPES.word.front = mode === 'hide' ? `<div class="km-big">{{Word}}</div>` :
      `<div class="km-big">{{Word}}</div><div class="km-text km-blur" title="Click to show the sentence" onclick="this.classList.remove('km-blur')">{{SentenceFront}}</div>`;
    synced.delete('word'); // template is updated in Anki on the next word card
  }
  let url = 'http://127.0.0.1:8765';
  function setUrl(u) { url = u || url; }

  async function invoke(action, params = {}) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', body: JSON.stringify({ action, version: 6, params }), signal: AbortSignal.timeout(action === 'sync' ? 600000 : 60000) });
    } catch (e) {
      if (e && e.name === 'TimeoutError') throw new Error(`Anki didn't answer for a minute (${action}). Close any open Anki window (Preferences, Check Media, Browse dialogs) or wait for a sync to finish, then try again.`);
      throw new Error('Could not reach Anki. Is Anki open with AnkiConnect installed?');
    }
    if (!res.ok) throw new Error(`AnkiConnect answered HTTP ${res.status}. If it says forbidden, add this extension's origin to AnkiConnect's webCorsOriginList.`);
    const j = await res.json();
    if (j.error) throw new Error(j.error);
    return j.result;
  }

  const synced = new Set();
  async function ensureModel(type = 'cloze') {
    const T = TYPES[type];
    if (synced.has(type)) return T.model;
    const tname = T.cloze ? 'Cloze' : 'Card 1';
    const names = await invoke('modelNames');
    // A note type with this name but the wrong kind (cloze vs normal) can never take our
    // notes, so use a fresh "(fixed)" type next to it instead of failing every time.
    if (names.includes(T.model)) {
      const info = await invoke('findModelsByName', { modelNames: [T.model] }).catch(() => null);
      const isCloze = info && info[0] ? info[0].type === 1 : null;
      if (isCloze !== null && isCloze !== !!T.cloze) T.model = T.model.replace(/ \(fixed\)$/, '') + ' (fixed)';
    }
    if (names.includes(T.model)) {
      const have = await invoke('modelFieldNames', { modelName: T.model });
      for (const f of FIELDS.filter(f => !have.includes(f))) await invoke('modelFieldAdd', { modelName: T.model, fieldName: f, index: FIELDS.indexOf(f) });
      // keep templates and styling current (once per session)
      const tmpl = await invoke('modelTemplates', { modelName: T.model }).catch(() => ({}));
      const key = Object.keys(tmpl)[0] || tname;
      await invoke('updateModelTemplates', { model: { name: T.model, templates: { [key]: { Front: T.front, Back: T.back } } } });
      await invoke('updateModelStyling', { model: { name: T.model, css: CSS } });
    } else {
      await invoke('createModel', { modelName: T.model, inOrderFields: FIELDS, css: CSS, isCloze: T.cloze,
        cardTemplates: [{ Name: tname, Front: T.front, Back: T.back }] });
    }
    synced.add(type);
    return T.model;
  }
  async function ensureDeck(deck) {
    const decks = await invoke('deckNames');
    if (!decks.includes(deck)) await invoke('createDeck', { deck });
  }
  async function storeMedia(filename, base64) {
    return invoke('storeMediaFile', { filename, data: base64 });
  }
  async function addNote(deck, fields, tags, type = 'cloze') {
    return invoke('addNote', { note: { deckName: deck, modelName: TYPES[type].model, fields, tags,
      options: { allowDuplicate: true } } });
  }
  // Anki refuses a note (AnkiConnect: "cannot create note for unknown reason") when
  // cloze markup sits in a non-cloze note type or in a field the cloze template doesn't
  // cloze, or when a cloze note has no {{c1::}}. So send cloze markup only where it belongs.
  const CLOZE_RE = /\{\{c\d+::([\s\S]*?)(?:::[^{}]*?)?\}\}/g;
  const stripCloze = v => typeof v === 'string' ? v.replace(CLOZE_RE, '$1').replace(/\{\{c\d+::/g, '') : v;
  function fieldsFor(type, fields) {
    const T = TYPES[type], out = {};
    for (const [k, v] of Object.entries(fields)) out[k] = (T.cloze && k === 'Text') ? v : stripCloze(v);
    if (T.cloze && !/\{\{c\d+::[\s\S]+?\}\}/.test(out.Text || '')) out.Text = `{{c1::${stripCloze(out.Text || out.Sentence || '…')}}}`;
    if (!T.cloze && !String(out.Text || '').trim()) out.Text = out.Sentence || out.Word || '…'; // first field must not be empty
    return out;
  }
  function explainError(msg) {
    if (/unknown reason/i.test(msg)) return 'Anki says this note would make no card (cloze/template mismatch). Try once more (the note type gets repaired automatically); if it keeps happening, tell me which card type it was.';
    if (/empty/i.test(msg)) return 'Anki says the card front would be empty.';
    if (/model was not found|note type/i.test(msg)) return 'the note type is missing; it will be recreated next time.';
    return msg;
  }
  // Notes that already have this word: in Kotoba Mine's Word field, and anywhere else
  const q = t => '"' + String(t).replace(/["\\]/g, '\\$&').replace(/[*_]/g, '\\$&') + '"';
  async function findWord(word) {
    const mine = `(${Object.values(TYPES).map(t => `"note:${t.model}"`).join(' OR ')}) ${q('Word:' + word)}`;
    const any = q(word);
    const [a, b] = await Promise.all([invoke('findNotes', { query: mine }), invoke('findNotes', { query: any })]);
    return { mine: a.length, other: b.filter(id => !a.includes(id)).length, mineQuery: mine, anyQuery: any };
  }
  // 0.45.2: Kotoba Mine's own notes for a word, with their decks (the pop-up's / Kotoba Web's 🗑 Remove from Anki)
  async function wordNotes(word) {
    const f = await findWord(word), ids = await invoke('findNotes', { query: f.mineQuery });
    if (!ids.length) return { ids, notes: [], other: f.other };
    const info = await invoke('notesInfo', { notes: ids });
    const cardIds = info.flatMap(n => n.cards || []), cards = cardIds.length ? await invoke('cardsInfo', { cards: cardIds }) : [];
    const deckOf = new Map(cards.map(c => [c.cardId, c.deckName]));
    const plain = v => String(v || '').replace(/<rt>.*?<\/rt>/g, '').replace(/<[^>]+>/g, '').replace(/\{\{c\d+::(.*?)(::.*?)?\}\}/g, '$1').replace(/\s+/g, ' ').trim();
    const notes = info.map(n => ({ id: n.noteId, model: n.modelName, decks: [...new Set((n.cards || []).map(c => deckOf.get(c)).filter(Boolean))], sentence: plain((n.fields.Sentence || n.fields.Text || {}).value).slice(0, 80) }));
    return { ids, notes, other: f.other };
  }
  // 0.57.1 (his ask: leftover files made his phone's sync heavy): every note Kotoba Mine deletes takes its pictures and
  // audio along. Only files Kotoba Mine made (kotobamine_…), and only when no other note in Anki still uses them;
  // AnkiConnect moves them to Anki's media trash. Trouble with the files never stops the delete itself.
  const FILE_RE = /kotobamine_[\w-]+\.\w+/g;
  async function deleteNotes(ids) {
    ids = (ids || []).map(Number).filter(Boolean);
    if (!ids.length) return;
    const info = await invoke('notesInfo', { notes: ids }).catch(() => []);
    const files = new Set((info || []).flatMap(n => Object.values((n && n.fields) || {}).flatMap(f => String((f && f.value) || '').match(FILE_RE) || [])));
    await invoke('deleteNotes', { notes: ids });
    for (const filename of files) {
      try {
        const used = await invoke('findNotes', { query: q(filename) });
        if (Array.isArray(used) && !used.length) await invoke('deleteMediaFile', { filename });
      } catch (e) { console.warn('card file kept', filename, e); }
    }
  }
  // deletes only ids that are Kotoba Mine notes for this word
  async function deleteWordNotes(word, want) {
    const f = await findWord(word), ids = await invoke('findNotes', { query: f.mineQuery });
    const del = (want || []).map(Number).filter(id => ids.includes(id));
    await deleteNotes(del);
    return { deleted: del.length, left: ids.length - del.length };
  }
  async function guiBrowse(query) { return invoke('guiBrowse', { query }); }
  async function guiBrowseNote(id) { return invoke('guiBrowse', { query: `nid:${id}` }); }

  return { TYPES, setWordFront, fieldsFor, explainError, stripCloze, invoke, setUrl, ensureModel, ensureDeck, storeMedia, addNote, guiBrowseNote, findWord, wordNotes, deleteNotes, deleteWordNotes, guiBrowse, MODEL, FIELDS, CSS };
})();
