const http = require('http'), fs = require('fs'), path = require('path');
const log = [];
const notes = [];
const models = {};
http.createServer((req, res) => {
  let body = '';
  req.on('data', c => body += c);
  req.on('end', () => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.method !== 'POST') { res.end('ok'); return; }
    const j = JSON.parse(body); log.push(j.action);
    let result = null;
    const p = j.params || {};
    if (j.action === 'modelNames') result = ['Basic'];
    else if (j.action === 'getNumCardsReviewedToday') result = 42;
    else if (j.action === 'getReviewsOfCards') { const now = Date.now(); result = Object.fromEntries(p.cards.map(c => [String(c), typeof c === 'string' ? [] : [{ id: now - 600000, time: +c === 5003 ? 45000 : 6000, ease: 3, type: 1 }].concat(+c === 5002 || +c === 5003 ? [] : [{ id: now - 86400000 * 3, time: 9000, ease: 3, type: 1 }])])); } // like real AnkiConnect: string ids get empty lists, no error // 5002 + 5003: first answered today = new
    else if (j.action === 'deckNames') result = ['Default'];
    else if (j.action === 'findNotes' && /"deck:/.test(p.query)) { const d = p.query.match(/"deck:(.*)"$/)[1].replace(/\\(.)/g, '$1'); result = notes.map((n, k) => n.deckName === d || n.deckName.startsWith(d + '::') ? 1235 + k : -1).filter(x => x > 0); }
    // 0.45.2 rmanki.js: notes tagged rmtest are found by Word with real ids, have cards with decks, and can be deleted
    else if (j.action === 'findNotes' && /Word:/.test(p.query) && notes.some(n => (n.tags || []).includes('rmtest'))) { const w = (p.query.match(/Word:([^"]+)/) || [])[1]; result = notes.map((n, i) => n.fields.Word === w && !n.deleted ? 1235 + i : -1).filter(x => x > 0); }
    else if (j.action === 'cardsInfo' && p.cards.every(c => c >= 20000)) result = p.cards.map(c => ({ cardId: c, deckName: notes[c - 20000 - 1235].deckName }));
    else if (j.action === 'notesInfo' && p.notes.every(id => notes[id - 1235])) { result = p.notes.map(id => ({ noteId: id, modelName: notes[id - 1235].modelName, cards: [id + 20000], fields: Object.fromEntries(Object.entries(notes[id - 1235].fields).map(([k, v]) => [k, { value: v }])) })); }
    else if (j.action === 'findNotes' && /note:Kotoba Mine\*/.test(p.query)) result = notes.map((n, k) => 1235 + k);
    else if (j.action === 'getMediaFilesNames') result = fs.readdirSync(__dirname).filter(f => f.startsWith('out_kotobamine_')).map(f => f.slice(4));
    else if (j.action === 'findNotes') { fs.appendFileSync(__dirname + '/out_find.log', p.query + '\n'); const w = (p.query.match(/Word:([^"]+)/) || [])[1]; result = notes.filter(n => w ? n.fields.Word === w : JSON.stringify(n.fields).includes(p.query.replace(/"/g, ''))).map((n, k) => 1000 + k); }
    else if (j.action === 'storeMediaFile') { fs.writeFileSync(__dirname + '/out_' + p.filename, Buffer.from(p.data, 'base64')); result = p.filename; }
    else if (j.action === 'changeDeck') { fs.appendFileSync(__dirname + '/out_change.log', JSON.stringify(p) + '\n'); result = null; }
    else if (j.action === 'findCards') { fs.appendFileSync(__dirname + '/out_find.log', 'cards: ' + p.query + '\n'); result = /is:due/.test(p.query) ? [5001] : [5001, 5002, 5003, 5004]; }
    else if (j.action === 'cardsInfo') { const W = { 5001: ['特徴', 30, 2], 5002: ['完璧', 5, 2], 5003: ['顔', 0, 0], 5004: ['<b>気持ち</b>', 40, 2] }; result = p.cards.map(c => ({ cardId: c, interval: W[c][1], type: W[c][2], queue: W[c][2], due: 0, deckName: c === 5003 ? 'Clips::K-On Ep 01' : 'Mining', modelName: 'X', fields: { Word: { value: W[c][0], order: 0 } } })); }
    else if (j.action === 'deleteNotes') { p.notes.forEach(id => { if (notes[id - 1235]) notes[id - 1235].deleted = true; }); fs.appendFileSync(__dirname + '/out_deleted.log', JSON.stringify(p.notes) + '\n'); result = null; }
    else if (j.action === 'notesInfo') { result = p.notes.map(id => ({ noteId: id, fields: { Examples: { value: '' } } })); }
    else if (j.action === 'updateNoteFields') { fs.appendFileSync(__dirname + '/out_updated.log', JSON.stringify(p.note).slice(0, 400) + '\n'); result = null; }
    else if (j.action === 'guiBrowse') { fs.appendFileSync(__dirname + '/out_browse.log', p.query + '\n'); result = []; }
    else if (j.action === 'setDueDate') { fs.appendFileSync(__dirname + '/out_due.log', JSON.stringify(p) + '\n'); result = true; }
    else if (j.action === 'addNote' && models[p.note.modelName] !== undefined && (models[p.note.modelName] ? !/\{\{c\d+::/.test(p.note.fields.Text || '') : Object.values(p.note.fields).some(v => /\{\{c\d+::/.test(v)))) {
      fs.appendFileSync(__dirname + '/out_rejected.log', p.note.modelName + '\n');
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ result: null, error: 'cannot create note for unknown reason' })); return; }
    else if (j.action === 'addNote') { notes.push(p.note); fs.appendFileSync(__dirname + '/out_notes.jsonl', JSON.stringify(p.note) + '\n'); fs.writeFileSync(__dirname + '/out_note.json', JSON.stringify(p.note, null, 1)); result = 1234 + notes.length; }
    else if (j.action === 'createModel') { models[p.modelName] = !!p.isCloze; }
    if (j.action === 'createModel') { fs.writeFileSync(__dirname + '/out_model.json', JSON.stringify(p, null, 1)); fs.writeFileSync(__dirname + '/out_model_' + p.modelName.replace(/\W+/g, '_') + '.json', JSON.stringify(p)); result = {}; }
    fs.writeFileSync(__dirname + '/out_log.json', JSON.stringify(log));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ result, error: null }));
  });
}).listen(8765, '127.0.0.1');

const stub = `<script>
// fake artifact database (db + user capabilities) for the tracker, kept in localStorage so it survives reloads
const FDB = (() => {
  const load = () => JSON.parse(localStorage.getItem('fake-db') || '{}'), save = o => localStorage.setItem('fake-db', JSON.stringify(o));
  const subs = new Set(), fire = () => setTimeout(() => subs.forEach(f => f()), 0);
  const snap = (id, v) => ({ id, exists: v !== undefined, data: () => v, metadata: { fromCache: false, hasPendingWrites: false } });
  const q = c => { const o = load(), n = c.split('/').length + 1; const docs = Object.keys(o).filter(k => k.startsWith(c + '/') && k.split('/').length === n).sort().map(k => snap(k.split('/').pop(), o[k])); return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } }; };
  const doc = p => ({ id: p.split('/').pop(), path: p, get: async () => snap(p.split('/').pop(), load()[p]),
    set: async v => { if (localStorage.getItem('km-test-slowdb')) await new Promise(r => setTimeout(r, +localStorage.getItem('km-test-slowdb'))); if (window.__dbReadOnly) throw { code: 'invalid_argument', message: 'no write' }; const o = load(); o[p] = JSON.parse(JSON.stringify(v)); save(o); window.__dbWrites = (window.__dbWrites || 0) + 1; fire(); },
    update: async v => { const o = load(); if (!o[p]) throw { code: 'invalid_argument' }; o[p] = { ...o[p], ...JSON.parse(JSON.stringify(v)) }; save(o); fire(); },
    delete: async () => { const o = load(); delete o[p]; save(o); fire(); } });
  const collection = c => ({ path: c, doc: id => doc(c + '/' + id), get: async () => q(c),
    onSnapshot(next) { const f = () => next(q(c)); subs.add(f); setTimeout(f, 30); return () => subs.delete(f); } });
  return { doc, collection };
})();
const FUSER = { id: async () => 'u-test', isOwner: async () => true, canEdit: async () => true, can: async () => true };
// aidrop test: km-test-loads counts page loads (= reloads); km-test-serial = Claude answers one call at a time,
// km-test-serialms long each (like a busy link); km-test-cold = the first call after a load waits that long
localStorage.setItem('km-test-loads', String(+(localStorage.getItem('km-test-loads') || 0) + 1));
let __queue = Promise.resolve(), __first = true;
// 0.53.0 aireconnect test: km-test-consent = 'refuse' (calls without a click are refused, not_granted, until one call
// from a click on this page load) or 'hidden' (they hang until then: a permission prompt nobody sees);
// km-test-nosample = claude.use('sample') gives null on the next N loads
let __granted = false; const __waiters = [];
const __consent = async () => {
  const m = localStorage.getItem('km-test-consent'); if (!m || __granted) return;
  if (navigator.userActivation && navigator.userActivation.isActive) { __granted = true; __waiters.splice(0).forEach(f => f()); return; }
  if (m === 'refuse') throw { code: 'not_granted', message: 'This page is not allowed to ask Claude.' };
  await new Promise(r => __waiters.push(r));
};
const __sample = async (input, opts) => {
  await __consent();
  if (localStorage.getItem('km-test-serial')) { const mine = __queue.then(() => new Promise(r => setTimeout(r, +localStorage.getItem('km-test-serial')))); __queue = mine.catch(() => {}); await mine; }
  if (__first && localStorage.getItem('km-test-cold')) { __first = false; await new Promise(r => setTimeout(r, +localStorage.getItem('km-test-cold'))); }
  __first = false;
  if (opts && opts.onText) opts.onText({ text: 'Thinking...', delta: '' });
  return __sampleInner(input, opts);
};
const __sampleInner = async (input, opts) => {
  const p = typeof input === 'string' ? input : input[input.length-1].content;
  (window.__tiers = window.__tiers || []).push([(opts && opts.modelTier) || '', p.slice(0, 40)]); localStorage.setItem('km-test-tiers', JSON.stringify(window.__tiers.slice(-40)));
  await new Promise(r => setTimeout(r, 300));
  if (/^A Japanese learner is looking at the chunk/.test(p)) { await new Promise(r => setTimeout(r, +(localStorage.getItem('km-test-deepms') || 0))); return { text: '#4 話して = 話す (to speak), te-form ; もらえ = もらう (to receive a favor), potential form ; ます (polite) ; か (question)\\n#5 can I receive the favor of you speaking?\\n#6 〜てもらえますか | asks someone to do something for you, politely | politer: 〜てもらえませんか？ ; casual: 〜てもらえる？ | 写真を撮ってもらえますか？ = Could you take a picture for me?' }; }
  if (/^Translate the Japanese TARGET line/.test(p)) return { text: 'T: QUICK ' + (p.match(/TARGET: (.*)/) || [])[1] };
  if (/TARGET:/.test(p) && localStorage.getItem('km-test-slowbd')) await new Promise(r => setTimeout(r, +localStorage.getItem('km-test-slowbd')));
  if (window.__hang || localStorage.getItem('km-test-hang')) await new Promise(() => {});
  if (/TARGET: 唯/.test(p)) return { text: ['T: Yui is the type who never reads the manual.', 'L: Yui, even buying a game, manual not-read type', '#1 唯は', '#2 as for Yui', '#3', '#1 ゲーム買っても', '#2 even when she buys a game', '#3', '#1 説明書読まない', '#2 does not read the manual', '#3', '#1 タイプなんだよ', '#2 is that type, you see', '#3', 'N: Teasing.', 'R: 唯=ゆい(name), 説明書=せつめいしょ'].join('\\n') };
  if (/List every person/.test(p)) return { text: '唯|ゆい|Yui (Hirasawa Yui)\\n澪|みお|Mio (Akiyama Mio)\\n東京|とうきょう|Tokyo' };
  if (/TARGET:/.test(p)) return { text: ['T: The jaw features are perfect, but this face is a bit creepy.', 'L: lower-jaw features TOPIC perfect but, this face TOPIC a little creepy', '#1 下顎の', '#2 of the lower jaw', '#3 Noun meaning lower jaw, followed by の which links it to the next noun.', '', '#1 特徴は', '#2 the features (as the topic)', '#3 Noun for characteristics, marked as the topic by は.', '', '#1 完璧だけど', '#2 are flawless, but', '#3 だ plus けど for contrast', '#1 気持ち悪いね', '#2 creepy, right', '#3', 'N: Casual, half-joking disgust.'].join(String.fromCharCode(10)) };
  if (/^Write each Japanese line below in hiragana/.test(p)) { const K = { '放っておけ理樹': 'ほうっておけりき', 'そこに立て': 'そこにたて', '何か誤解生んでないかこれ': 'なにかごかいうんでないかこれ', 'これ受け取ってください！': 'これうけとってください', 'ほほう': 'ほほう' }; return { text: JSON.stringify({ kana: (p.match(/^\\d+\\. .*$/gm) || []).map(l => { const t = l.replace(/^\\d+\\. /, ''); return K[t] || t; }) }) }; }
  if (/NEW, very simple everyday Japanese sentences/.test(p)) { localStorage.setItem('km-test-exprompt', p); const w = (p.match(/flashcard for 「([^」]+)」/) || [])[1]; return { text: JSON.stringify(w === '受け取る' ? { examples: [
    { ja: '家で手紙を受け取った。', kana: 'うちでてがみをうけとった', part: '受け取った', en: 'I got a letter at home.', use: 'getting something sent to you' },
    { ja: '彼の気持ちを素直に受け取る。', kana: 'かれのきもちをすなおにうけとる', part: '受け取る', en: 'I take his feelings as they are.', use: 'accepting feelings or words' },
    { ja: 'お金は受け取らない。', kana: 'おかねはうけとらない', part: '受け取らない', en: "I won't take money.", use: 'refusing to accept' },
    { ja: '荷物を受け取りに行く。', kana: 'にもつをうけとりにいく', part: '受け取り', en: 'I go to pick up a package.', use: 'picking up a delivery' }] } : { examples: [] }) }; }
  if (/flashcard for the word 「受け取る」/.test(p)) return { text: JSON.stringify({ definition_en: 'to receive; to accept', meaning_core: 'to receive; to accept', meaning_here: 'take (this gift)', hint: 'take', sentence_en: 'Please take this!', note: 'te-form + ください: a polite request.', set_phrase: '', set_phrase_meaning: '', word_check: { surface: '受け取って', dictionary_form: '受け取る', reading: 'うけとる' } }) };
  if (/flashcard for the word 「並べる」/.test(p)) return { text: JSON.stringify({ definition_en: 'to line up', meaning_core: 'to line up', meaning_here: 'to sit side by side (at desks)', hint: (p.match(/blank that replaces 「([^」]+)」/) || [])[1] === '並べたくて' ? 'wanting to line up (and so…)' : 'WRONG FORM', sentence_en: 'I came because I wanted to sit next to you again.', note: 'たい + て.', set_phrase: '', set_phrase_meaning: '', word_check: { surface: '並べたくて', dictionary_form: '並べる', reading: 'ならべる' } }) };
  if (/flashcard for the word 「(放つ|立てる)」/.test(p)) { const w = p.match(/「(放つ|立てる)」/)[1]; return { text: JSON.stringify(w === '放つ' ? { definition_en: 'WRONG WORD DEF', meaning_here: 'leave him alone', hint: 'leave alone', sentence_en: 'Leave him alone, Riki.', note: 'おく after て: leave as it is.', word_check: { surface: '放っておけ', dictionary_form: '放っておく', reading: 'ほうっておく' } } : { definition_en: 'WRONG WORD DEF', meaning_here: 'stand', hint: 'stand!', sentence_en: 'Stand there.', note: 'Command form of 立つ.', word_check: { surface: '立て', dictionary_form: '立つ', reading: 'たつ' } }) }; }
  if (/flashcard/.test(p)) return { text: JSON.stringify({ definition_en: '1. A point that stands out compared with others. 2. A special mark.', meaning_here: 'feature', sentence_en: 'The jaw features are perfect, but...', note: 'Used as the topic with は.' }) };
  if (/Lines to translate:/.test(p)) return { text: p.split('Lines to translate:')[1].split('\\n').map(l => l.match(/^(\\d+): (.*)/)).filter(Boolean).map(m => m[1] + ': EN(' + m[2].slice(0, 6) + ')').join('\\n') };
  if (/Which of these Jimaku entries/.test(p)) return { text: JSON.stringify({ pick: 2 }) };
  if (/Match Japanese subtitle files/.test(p)) { const v = (p.match(/^(\\d+)\\. .*Special.*\\.webm$/m) || [])[1], f = (p.split('Subtitle files:')[1].match(/^(\\d+)\\. .*Special.*$/m) || [])[1]; return { text: JSON.stringify({ pairs: v && f ? [{ video: +v, subtitle: +f }] : [] }) }; }
  if (/short, common title/.test(p)) { const t = {}; (p.match(/^\\d+\\. .+$/gm) || []).forEach(l => { const k = l.split('.')[0]; t[k] = /imouto/i.test(l) ? 'OreImo' : 'Clips Show'; }); return { text: JSON.stringify({ titles: t }) }; }
  if (/tell who is speaking/.test(p)) { const ids = (p.match(/^\\d+\\. [^　\\n]+/gm) || []).filter(l => /\\. (京介|桐乃|母|店員)$/.test(l)).map(l => +l.split('.')[0]); return { text: JSON.stringify({ speakers: ids }) }; }
  if (/NOT vocabulary a learner/.test(p)) return { text: (p.match(/^\\S+(?= ←)/gm) || []).filter(w => /^(ケンタ|ガタン|ガタンッ|うわあ)$/.test(w)).map(w => w + ' | ' + (w === 'ケンタ' ? 'name' : w === 'うわあ' ? 'cry' : 'sound')).join('\\n') || 'NONE' };
  if (/^Below is the Japanese monolingual dictionary entry/.test(p)) { localStorage.setItem('km-test-defs', +(localStorage.getItem('km-test-defs') || 0) + 1); localStorage.setItem('km-test-defprompt', p); return { text: /「特徴」/.test(p) ? 'M: a point that stands out\\n1. A point that stands out especially when compared with others.\\n2. A special mark.' : 'M: to put food in the mouth and swallow\\n1. To put food in the mouth, chew it and swallow it.' }; }
  if (/Reply with the single word OK/.test(p)) return { text: 'OK' };
  return { text: 'English translation of the definition.' };
};
window.claude = { use: async n => n === 'db' ? (window.__noDb || localStorage.getItem('km-test-nodb') ? null : FDB) : n === 'user' ? FUSER : n === 'sample' ? (+(localStorage.getItem('km-test-nosample') || 0) > 0 ? (localStorage.setItem('km-test-nosample', String(+localStorage.getItem('km-test-nosample') - 1)), null) : Object.assign(__sample, {})) : null };
</script>`;
http.createServer((req, res) => {
  const html = fs.readFileSync(path.join(__dirname, '../companion/index.html'), 'utf8').replace('<head>', '<head>' + stub);
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(html);
}).listen(8766, '127.0.0.1');
console.log('servers up');
// mock VOICEVOX
const vvlog = [];
http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    const u = new URL(req.url, 'http://x');
    vvlog.push({ path: u.pathname, text: u.searchParams.get('text'), origin: req.headers.origin || null });
    fs.writeFileSync(__dirname + '/out_vv.json', JSON.stringify(vvlog));
    if (u.pathname === '/version') return res.end('"0.20.0"');
    if (u.pathname === '/audio_query') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ accent_phrases: [], speedScale: 1, outputSamplingRate: 24000 })); }
    if (u.pathname === '/accent_phrases') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify([{ moras: [], accent: 1 }])); }
    if (u.pathname === '/synthesis') {
      const n = 12000, b = Buffer.alloc(44 + n * 2);
      b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
      for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 10) * 8000), 44 + i * 2);
      res.setHeader('content-type', 'audio/wav'); return res.end(b);
    }
    res.statusCode = 404; res.end();
  });
}).listen(50021, '127.0.0.1');
