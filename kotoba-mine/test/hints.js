// 0.49.9: cloze hints. Short, whole phrases about the hidden word only; the fuller meaning stays on the back.
// Runs the real js/ai.js and js/external.js in Node with a pretend Anki and Claude (no browser, no ports).
const fs = require('fs'), path = require('path'), vm = require('vm');
const JSDIR = path.join(__dirname, '../extension/js/');
const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
const load = (names, extra = {}) => {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, URL, Blob, TextEncoder, TextDecoder, btoa, atob, ...extra });
  vm.runInContext(names.map(f => fs.readFileSync(JSDIR + f, 'utf8')).join('\n;\n') + '\n;globalThis.__x = { AI, JP: typeof JP === "undefined" ? null : JP, KMExt: typeof KMExt === "undefined" ? null : KMExt };', ctx);
  return ctx.__x;
};
(async () => {
  const { AI } = load(['ai.js']);
  const h = (...a) => AI.shortHint(...a);
  const eq = (name, got, want) => check(name, got === want, JSON.stringify(got));
  eq('a short hint is kept as it is', h('welcome; appreciated'), 'welcome; appreciated');
  eq('whole alternatives that fit, not a cut one', h('a good thing for both; mutually beneficial'), 'a good thing for both');
  eq('brackets go, the phrase stays whole', h('to be swept away (by the current)'), 'to be swept away');
  eq('a / b / c keeps what fits', h('a fuss / a scene / a commotion'), 'a fuss; a scene');
  eq('a first phrase over 5 words is never cut', h('to become unable to do something any longer'), 'to become unable to do something any longer');
  eq('a long list of commas drops the extra ones', h('easy, no sweat at all, a piece of cake'), 'easy; no sweat at all');
  eq('time/situation is one word', h('the time/situation for'), 'the time/situation for');
  eq('a hint with Japanese in it is skipped', h('like ありがたい', 'grateful'), 'grateful');
  eq('only brackets: their text is used', h('(polite) '), 'polite');
  eq('nothing to use', h('', null, undefined), '');
  const p = AI.cardPrompt('ありがたい', 'お互い ありがたいってやつだ', '');
  check('Claude is asked for the hint and the fuller meaning', /"hint":/.test(p) && /"meaning_here":/.test(p) && /English words for 「ありがたい」/.test(p));
  // 0.57.0 (his ask: 並べたくて showed [to sit side by side]): the hint is for the hidden form, endings and all
  const p2 = AI.cardPrompt('並べる', 'また君と 机を並べたくて来てしまった', '', '並べたくて');
  check('the prompt asks for the hidden form, not the dictionary form', /blank that replaces 「並べたくて」/.test(p2) && /English words for 「並べたくて」/.test(p2) && /general, on its own/.test(p2));
  const fh = AI.formHint;
  eq('an ending in brackets is kept', fh('wanting to line up (and so…)'), 'wanting to line up (and so…)');
  eq('polite is kept', fh('went (polite)'), 'went (polite)');
  eq('longer conjugated hints fit', fh('had to make them wait for me'), 'had to make them wait for me');
  eq('a hint that gives the answer away is refused', fh('並べたい (want)'), '');
  eq('Japanese in the bracket goes, the hint stays', fh('wanting to line up (たい)'), 'wanting to line up');
  const bd = { chunks: [{ chunk: '机を', meaning: 'desks' }, { chunk: '並べたくて…', meaning: 'wanting to line up side by side' }, { chunk: '君と', meaning: 'with you' }] };
  eq('no hint from Claude: the breakdown chunk that is exactly the hidden text', AI.chunkHint(bd, '並べたくて'), 'wanting to line up side by side');
  eq('a chunk with more than the hidden text is not used', AI.chunkHint(bd, '君'), '');
  // both card makers use it, and no 6-word cut is left
  const src = f => fs.readFileSync(path.join(__dirname, '../extension/', f), 'utf8');
  for (const f of ['player.js', 'js/external.js']) check(f + ' uses shortHint and has no word cut on hints', /AI\.formHint\(ai && ai\.hint\)/.test(src(f)) && !/slice\(0, 6\)\.join\(' '\)/.test(src(f)));
  // a real card from Kotoba Web's path (external.js addCard): hint on the front, the uncut meaning on the back
  const card = async (reply, aiMode = 'apikey') => {
    let note = null;
    const none = async () => null, store = { settings: { aiMode, apiKey: 'x', ct_cloze: true, ct_listenCloze: false, wordAudio: false, autoFixReadings: false } };
    const { AI: ai2, JP: jp2, KMExt } = load(['jp.js', 'ai.js', 'external.js'], {
      chrome: { storage: { local: { get: async () => store, set: none }, onChanged: { addListener() {} } }, runtime: { sendMessage: none, onMessageExternal: { addListener() {} }, onMessage: { addListener() {} }, onConnectExternal: { addListener() {} } }, tabs: {} },
      fetch: async () => ({ ok: true, json: async () => ({}), text: async () => '' }), Migaku: { load: none, markMined: none }, Grammar: { list: [], LEVELS: [] },
      DictDB: { lookup: async () => [{ kind: 'en', e: 'ありがたい', r: 'ありがたい', g: 'grateful' }], toText: g => String(g), toHTML: g => String(g), freqOf: async () => [], all: async () => [], pitchMap: async () => new Map() },
      WordAudio: { get: none }, Clipper: {},
      Anki: { setUrl() {}, findWord: none, ensureModel: none, ensureDeck: none, storeMedia: none, explainError: e => e, TYPES: { cloze: { label: 'Cloze' } }, fieldsFor: (t, f) => f, addNote: async (d, f) => { note = f; return 1; } },
    });
    ai2.ask = async () => reply; jp2.loadPitch = none;
    const w = (surface, content) => ({ surface, reading: surface, base: surface, pos: '形容詞', content });
    const r = await KMExt.handle({ type: 'km-add-card', fromManga: true, kind: 'word', word: 'ありがたい', reading: 'ありがたい', surface: 'ありがたい', pos: '形容詞', meaning: '', plain: 'お互い ありがたいってやつだ', words: [w('お互い '), w('ありがたい', true), w('ってやつだ')], target: [1] });
    return { r, note: note || {} };
  };
  const full = 'a good thing for both; mutually beneficial';
  let c = await card({ meaning_here: full, hint: 'welcome; appreciated', note: 'x' });
  check('card: the blank shows the hint', /\{\{c1::.*ありがたい.*::welcome; appreciated\}\}/.test(c.note.Text || ''), c.note.Text || JSON.stringify(c.r));
  eq('card: the back keeps the whole meaning (0.56.0: on the HERE line, the general meaning on top)', c.note.MeaningHere, full);
  eq('card: Hint field', c.note.Hint, 'welcome; appreciated');
  c = await card({ meaning_here: full, hint: 'is welcome (casual)', note: 'x' });
  check('card: the bracket reaches the blank', /::is welcome \(casual\)\}\}/.test(c.note.Text || ''), c.note.Text);
  c = await card({ meaning_here: full, note: 'x' });
  eq('no hint in the answer → the meaning, not cut', c.note.Hint, 'a good thing for both');
  c = await card(null, 'off');
  eq('AI off → the dictionary', c.note.Hint, 'grateful');
})().catch(e => { console.log('FAIL crashed | ' + e.stack); process.exitCode = 1; });
