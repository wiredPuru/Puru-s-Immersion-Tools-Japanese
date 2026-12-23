// 0.59.1: deleting a card also deletes its pictures and audio, but never a file another note uses. Runs the real js/anki.js in Node.
const fs = require('fs'), path = require('path'), vm = require('vm');
const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
const EXT = path.join(__dirname, '../extension/');
const setup = (failOn) => {
  const notes = new Map([
    [1, { Picture: '<img src="kotobamine_100.jpg">', Audio: '[sound:kotobamine_100.mp3]', WordAudio: '<audio src="kotobamine_100_word.mp3"></audio>', Notes: '<img src="my_photo.jpg">' }],
    [2, { Audio: '[sound:kotobamine_100.mp3]' }], // another card type of the same mine shares the sentence audio
    [3, { Audio: '[sound:kotobamine_200.mp3]' }]]);
  const media = new Set(['kotobamine_100.jpg', 'kotobamine_100.mp3', 'kotobamine_100_word.mp3', 'my_photo.jpg', 'kotobamine_200.mp3']);
  const ctx = vm.createContext({ console: { warn() {} }, AbortSignal, fetch: async (u, o) => {
    const { action, params: p } = JSON.parse(o.body); let result = null;
    if (action === failOn) return { ok: true, json: async () => ({ result: null, error: 'broken' }) };
    if (action === 'notesInfo') result = p.notes.map(id => notes.has(id) ? { noteId: id, fields: Object.fromEntries(Object.entries(notes.get(id)).map(([k, value]) => [k, { value }])) } : {});
    if (action === 'deleteNotes') p.notes.forEach(id => notes.delete(id));
    if (action === 'findNotes') { const t = p.query.replace(/^"|"$/g, '').replace(/\\([_*"\\])/g, '$1'); result = [...notes].filter(([, f]) => Object.values(f).join().includes(t)).map(([id]) => id); }
    if (action === 'deleteMediaFile') media.delete(p.filename);
    return { ok: true, json: async () => ({ result, error: null }) };
  } });
  vm.runInContext(fs.readFileSync(EXT + 'js/anki.js', 'utf8') + '\n;globalThis.A = Anki;', ctx);
  return { A: ctx.A, notes, media };
};
(async () => {
  let t = setup();
  await t.A.deleteNotes([1]);
  check('the note is gone with the files only it used', !t.notes.has(1) && !t.media.has('kotobamine_100.jpg') && !t.media.has('kotobamine_100_word.mp3'), [...t.media].join());
  check('a file another note uses stays', t.media.has('kotobamine_100.mp3'));
  check("a file Kotoba Mine didn't make stays, other cards' files too", t.media.has('my_photo.jpg') && t.media.has('kotobamine_200.mp3'));
  await t.A.deleteNotes(['2']);
  check('the last note using it takes the shared file along', !t.media.has('kotobamine_100.mp3'));
  t = setup('findNotes'); await t.A.deleteNotes([1]);
  check("can't check who uses a file: card deleted, files kept", !t.notes.has(1) && t.media.size === 5);
  t = setup('deleteNotes'); const err = await t.A.deleteNotes([1]).catch(e => e.message);
  check('the delete itself fails: error shown, files kept', err === 'broken' && t.media.size === 5);
  const src = ['player.js', 'js/external.js'].map(f => fs.readFileSync(EXT + f, 'utf8')).join('');
  check('undo and Kotoba Web undo go through it', !/invoke\('deleteNotes'/.test(src) && (src.match(/Anki\.deleteNotes\(/g) || []).length === 2);
})().catch(e => { console.log('FAIL crashed | ' + e.stack); process.exitCode = 1; });
