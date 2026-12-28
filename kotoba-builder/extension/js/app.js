// Kotoba Builder: a sentence made of words you know, one blank, your own meaning in it.
'use strict';
const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const whole = s => s.before + s.fill + s.after, wholeKana = s => s.kBefore + s.kFill + s.kAfter;
const SLOTS = { who: 'Who', what: 'What', where: 'Where', when: 'When', why: 'Why', how: 'How', action: 'Action', description: 'Description', ending: 'Ending' };
const MIN_WORDS = 30;

const S = {
  set: { level: 'simple', words: 'mature', furi: true },
  lists: null,      // {mature, known, synced} from Kotoba Mine
  queues: {},       // level:words → sentences waiting
  recent: [],       // the last sentences shown, so Claude doesn't repeat them
  f: null,          // the sentence on screen
  typed: '',
  out: null,        // the finished sentence: what the card and the breakdown use
  turn: 0,          // goes up with every new sentence or question, so a late answer is dropped
  filling: {},
};
const key = () => S.set.level + ':' + S.set.words;
const save = () => chrome.storage.local.set({ settings: S.set, queues: S.queues, recent: S.recent });
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- words ----------
function wordList() {
  const l = S.lists || { mature: [], known: [] };
  if (S.set.words === 'mature' && l.mature.length >= MIN_WORDS) return l.mature;
  return l.known.length >= MIN_WORDS ? l.known : []; // too few to build sentences from: beginner words
}
function showInfo() {
  const l = S.lists; if (!l) return;
  const n = wordList().length, short = S.set.words === 'mature' && l.mature.length < MIN_WORDS;
  $('#info').textContent = !n ? 'Too few known words yet, so these use beginner words. Sync Anki or Migaku in Kotoba Mine.'
    : short ? `Few mature words in Anki (${l.mature.length}), so this uses all ${n.toLocaleString()} words you know.`
      : `Using your ${n.toLocaleString()} ${S.set.words === 'mature' ? 'mature' : 'known'} words.`;
}

// ---------- sentences ----------
// Claude writes a batch; Kotoba Mine checks each word against your known ones. Sentences with a new word are only kept
// when there are too few without one.
function fill() {
  const k = key();
  return S.filling[k] || (S.filling[k] = (async () => {
    const [level, words] = [S.set.level, wordList()];
    const list = Prompts.parseFrames(await KM.ask(Prompts.frames(level, shuffle(words).slice(0, 250), S.recent)));
    if (!list.length) throw new Error('No sentences came back. Try again.');
    const { lines } = await KM.send({ type: 'km-builder-lines', items: list.flatMap(f => [{ ja: f.before, kana: f.kBefore }, { ja: f.after, kana: f.kAfter }]) });
    list.forEach((f, i) => {
      f.hBefore = lines[i * 2].html; f.hAfter = lines[i * 2 + 1].html;
      f.fresh = words.length ? [...lines[i * 2].unknown, ...lines[i * 2 + 1].unknown].filter(w => !HELP.has(w)) : [];
    });
    const good = list.filter(f => !f.fresh.length);
    const keep = good.length >= 3 ? good : list.sort((a, b) => a.fresh.length - b.fresh.length).slice(0, 3);
    S.queues[k] = [...(S.queues[k] || []), ...keep];
    S.recent = [...S.recent, ...keep.map(f => f.before + Prompts.BLANK + f.after)].slice(-40);
    await save();
  })().finally(() => { delete S.filling[k]; }));
}
const HELP = new Set(['する', 'ある', 'いる', 'なる', 'いい', '良い', 'どう', 'どうして', 'なぜ', 'もう', 'まだ', 'です', 'ます', 'くださる', '下さる', 'ください', '私', '何', '誰', '為る', '有る', '居る', '成る']);

async function next() {
  const turn = ++S.turn, k = key();
  S.f = null; S.out = null;
  $('#card').hidden = true; error('');
  try {
    if (!S.lists) { wait('Reading your words…'); S.lists = await KM.send({ type: 'km-builder-words' }, 20000); if (turn !== S.turn) return; showInfo(); }
    if (!(S.queues[k] || []).length) { wait('Writing sentences…'); await fill(); }
  } catch (e) { if (turn === S.turn) error(e.message, next); return; }
  if (turn !== S.turn) return;
  const f = S.queues[k].shift(); save();
  if (S.queues[k].length < 3) fill().catch(() => {}); // asked again, with its error, when the queue is empty
  start(f);
}
function start(f) {
  S.turn++; S.f = f; S.typed = ''; S.out = null;
  wait(''); error('');
  $('#slot').textContent = [SLOTS[f.slot], f.ask].filter(Boolean).join(': ');
  $('#en').textContent = f.en;
  $('#new').textContent = f.fresh && f.fresh.length ? 'New for you: ' + f.fresh.join('、') : '';
  $('#typed').value = ''; $('#english').value = '';
  sentence();
  stage('answer');
  $('#typed').focus();
}
function blank(state, text, html) {
  const b = el('span', 'blank ' + state);
  if (html) b.innerHTML = html; else b.textContent = text || '';
  return b;
}
// h* fields are furigana built and escaped by Kotoba Mine (JP.rubyFor)
function sentence(state = '', html = '') {
  const f = S.f, text = Romaji.toKana($('#typed').value), box = $('#ja');
  box.innerHTML = f.hBefore || '';
  box.append(blank(html || text ? state : 'empty', text, html));
  box.insertAdjacentHTML('beforeend', f.hAfter || '');
}
// answer: typing · meant: asking for the English · done: finished, card and breakdown
function stage(s) {
  $('#card').hidden = false;
  $('#answer').hidden = s !== 'answer';
  if (s === 'answer') $('#result').hidden = true;
  $('#meant').hidden = s !== 'meant';
  $('#acts').hidden = s === 'answer';
  for (const id of ['#send', '#bdBtn']) $(id).hidden = s !== 'done';
  $('#next').className = s === 'done' ? 'btn' : 'btn ghost';
  $('#send').disabled = false; $('#send').textContent = 'Send card to Anki';
  $('#bdBtn').disabled = false;
  $('#bd').hidden = true; $('#bd').replaceChildren();
}
function wait(text) {
  $('#wait').hidden = !text; $('#waitText').textContent = text || '';
  for (const id of ['#check', '#stuck', '#skip', '#show']) $(id).disabled = !!text;
}
let retry = null;
function error(text, again) {
  if (text) wait('');
  $('#error').hidden = !text; $('#error span').textContent = text || '';
  retry = again || null; $('#retry').hidden = !again;
}

// ---------- checking ----------
async function furigana(s) {
  const { lines } = await KM.send({ type: 'km-builder-lines', items: [{ ja: s.before, kana: s.kBefore }, { ja: s.fill, kana: s.kFill }, { ja: s.after, kana: s.kAfter }] });
  const words = [], target = [];
  lines.forEach((l, i) => l.words.forEach(w => { if (i === 1) target.push(words.length); words.push(w); }));
  return { ...s, hBefore: lines[0].html, hFill: lines[1].html, hAfter: lines[2].html, words, target };
}
const lesson = async point => (point ? (await KM.send({ type: 'km-lesson', name: point }).catch(() => ({}))).lessons || [] : []);
async function working(text, again, job) {
  const turn = ++S.turn;
  error(''); wait(text);
  try { const r = await job(); if (turn !== S.turn) return null; wait(''); return r; }
  catch (e) { if (turn === S.turn) error(e.message, again); return null; }
}
async function checkIt() {
  const typed = $('#typed').value.trim(); if (!typed) return $('#typed').focus();
  const f = S.f, kana = Romaji.toKana(typed, true);
  const r = await working('Checking…', checkIt, async () => {
    const c = Prompts.parseCheck(await KM.ask(Prompts.check(f, typed, kana), { grammar: true }), f);
    const [mine, better, lessons] = await Promise.all([furigana(c.mine), c.better && furigana(c.better), lesson(c.verdict === 'good' ? '' : c.point)]);
    return { ...c, mine, better, lessons };
  });
  if (!r) return;
  S.typed = kana;
  S.out = r.verdict === 'wrong' ? null : r.better || r.mine;
  sentence(r.verdict === 'wrong' ? 'wrong' : 'good', r.mine.hFill);
  $('#en').textContent = r.mine.en;
  stage(r.verdict === 'wrong' ? 'meant' : 'done');
  const box = resultBox(r.verdict, { good: 'Correct', odd: 'Correct, but people say it differently', wrong: 'Not quite' }[r.verdict], r.note, r.lessons);
  // Claude may read past a typo: say so when what it read isn't what was typed
  if (r.mine.kFill && !/[\u4e00-\u9fffa-z]/i.test(kana) && Romaji.sound(kana) !== Romaji.sound(r.mine.kFill)) box.append(el('p', 'sub', `You typed ${kana}, read as ${r.mine.kFill}.`));
  if (r.better) box.append(line(r.better), el('p', 'sub', r.better.en + ' (this one goes on the card)'));
  (r.verdict === 'wrong' ? $('#english') : $('#next')).focus();
}
function resultBox(cls, title, note, lessons) {
  const box = $('#result'); box.replaceChildren(el('h2', cls, title)); box.hidden = false;
  if (note) box.append(el('p', '', note));
  for (const l of lessons || []) { const p = el('p', 'sub', 'Cure Dolly · '), a = el('a', '', l.label); a.href = l.url; a.target = '_blank'; a.rel = 'noopener'; p.append(a); box.append(p); }
  return box;
}
function line(s) {
  const d = el('div', 'better'); d.lang = 'ja';
  d.innerHTML = s.hBefore; d.append(blank('good', s.fill, s.hFill)); d.insertAdjacentHTML('beforeend', s.hAfter);
  return d;
}
function stuck() {
  S.typed = ''; S.turn++;
  $('#result').hidden = true; stage('meant'); $('#english').focus();
}
async function showMe() {
  const en = $('#english').value.trim(); if (!en) return $('#english').focus();
  const r = await working('Finding how to say it…', showMe, async () => {
    const m = Prompts.parseMean(await KM.ask(Prompts.mean(S.f, S.typed, en, shuffle(wordList()).slice(0, 200)), { grammar: true }));
    const [s, lessons] = await Promise.all([furigana(m.s), lesson(m.pattern)]);
    return { ...m, s, lessons };
  });
  if (!r) return;
  S.out = r.s;
  stage('done');
  const box = resultBox('good', r.same ? 'Say it like this' : 'Another pattern fits better' + (r.pattern ? ': ' + r.pattern : ''), '', []);
  box.append(line(r.s), el('p', 'sub', r.s.en));
  if (r.note) box.append(el('p', '', r.note));
  for (const l of r.lessons) { const p = el('p', 'sub', 'Cure Dolly · '), a = el('a', '', l.label); a.href = l.url; a.target = '_blank'; a.rel = 'noopener'; p.append(a); box.append(p); }
  $('#again').focus();
}
// After "Show me" you practise the sentence it showed, which can be another pattern than the one you started with
function again() {
  const o = S.out;
  start(o ? { ...o, slot: S.f.slot, ask: S.f.ask, en: o.en, fresh: [] } : S.f);
}

// ---------- breakdown and Anki ----------
const breakdown = s => s.bd || (s.bd = KM.send({ type: 'km-breakdown', sentence: whole(s) }).catch(e => { s.bd = null; throw e; }));
async function showBreakdown() {
  const s = S.out, box = $('#bd');
  $('#bdBtn').disabled = true;
  box.hidden = false; box.replaceChildren(el('p', 'sub', 'Breaking it down…'));
  try {
    const bd = await breakdown(s), chunks = bd.chunks || [];
    const { lines } = await KM.send({ type: 'km-builder-lines', items: chunks.map(c => ({ ja: c.chunk })), like: { ja: whole(s), kana: wholeKana(s) } });
    if (S.out !== s) return;
    const ol = el('ol');
    chunks.forEach((c, i) => {
      const li = el('li'), b = el('b'); b.lang = 'ja'; b.innerHTML = lines[i].html;
      li.append(b, c.meaning || '');
      if (c.explanation) li.append(el('div', 'sub', c.explanation));
      ol.append(li);
    });
    box.replaceChildren(...[bd.literal && el('p', 'sub', bd.literal), ol, bd.nuance && el('p', '', bd.nuance)].filter(Boolean));
  } catch (e) { if (S.out === s) { box.replaceChildren(el('p', 'sub', e.message)); $('#bdBtn').disabled = false; } }
}
let sending = 0;
async function send() {
  const s = S.out; if (!s || s.sent) return;
  s.sent = true; $('#send').disabled = true; $('#send').textContent = 'Sending…';
  const row = el('div', 'sent'), text = el('span', 't', whole(s)), st = el('span', 's', 'Making the card…');
  text.lang = 'ja'; row.append(text, st); $('#sends').append(row);
  const say = (cls, t, btn) => { row.className = 'sent ' + cls; st.textContent = t; if (S.out === s) { $('#send').textContent = btn; $('#send').disabled = !!s.sent; } };
  const act = (label, fn) => { const b = el('button', 'link', label); b.onclick = () => fn(b); row.append(b); };
  sending++;
  try {
    const bd = await breakdown(s);
    const r = await KM.send({ type: 'km-add-card', kind: 'chunk', force: true, word: s.fill, surface: s.fill, reading: s.kFill, plain: whole(s), words: s.words, target: s.target, translation: s.en, breakdown: bd, source: 'Kotoba Builder' }, 240000);
    say('ok', '✓ In Anki', 'In Anki');
    act('Open', () => KM.send({ type: 'km-open-note', id: r.ids[0] }).catch(e => { st.textContent = e.message; }));
    act('Undo', async b => {
      b.disabled = true;
      try { await KM.send({ type: 'km-undo-card', ids: r.ids }); s.sent = false; if (S.out === s) { $('#send').disabled = false; $('#send').textContent = 'Send card to Anki'; } row.remove(); }
      catch (e) { st.textContent = e.message; b.disabled = false; }
    });
    setTimeout(() => row.remove(), 20000);
  } catch (e) {
    s.sent = false; say('bad', e.message, 'Send card to Anki');
    act('Dismiss', () => row.remove());
  } finally { sending--; }
}
window.addEventListener('beforeunload', e => { if (sending) e.preventDefault(); });

// ---------- controls ----------
function levels() {
  $('#levels').replaceChildren(...Prompts.LEVELS.map(l => {
    const b = el('button', '', l.label); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(S.set.level === l.id));
    b.onclick = () => { if (S.set.level === l.id) return; S.set.level = l.id; save(); levels(); next(); };
    return b;
  }));
}
$('#answer').onsubmit = e => { e.preventDefault(); if (!$('#check').disabled) checkIt(); };
$('#meant').onsubmit = e => { e.preventDefault(); if (!$('#show').disabled) showMe(); };
$('#typed').oninput = () => sentence();
$('#stuck').onclick = stuck;
$('#skip').onclick = next;
$('#next').onclick = next;
$('#again').onclick = again;
$('#send').onclick = send;
$('#bdBtn').onclick = showBreakdown;
$('#retry').onclick = () => { const r = retry; if (r) r(); };
$('#words').onchange = e => { S.set.words = e.target.value; save(); showInfo(); next(); };
$('#furi').onchange = e => { S.set.furi = e.target.checked; document.body.classList.toggle('nofuri', !S.set.furi); save(); };

(async () => {
  const st = await chrome.storage.local.get(['settings', 'queues', 'recent']);
  Object.assign(S.set, st.settings); S.queues = st.queues || {}; S.recent = st.recent || [];
  $('#words').value = S.set.words; $('#furi').checked = S.set.furi;
  document.body.classList.toggle('nofuri', !S.set.furi);
  levels(); next();
})();
