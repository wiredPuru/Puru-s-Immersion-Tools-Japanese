// Kotoba Builder with the real Kotoba Mine and Kotoba Web, a stand-in for Claude (the Kotoba helper's port) and for
// AnkiConnect. Run: node kotoba-builder/test/run.js   Screenshots: <tmp>/kbtest/
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { KM, KMG, REPO, launch, sleep } = require('../../kotoba-manga/test/env');
const { sheet } = require('../../kotoba-manga/test/sheet');
const KB = path.join(REPO, 'kotoba-builder/extension'), KB_ID = 'hfnkbphiapflbllchiiajgaplnajldif';
const OUT = path.join(os.tmpdir(), 'kbtest'); fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const ok = (cond, name, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };

const FRAMES = { sentences: [
  { ja: '昨日、＿＿に行きました。', kana: 'きのう、＿＿にいきました。', en: 'I went to ＿＿ yesterday.', slot: 'where', ask: 'a place you went' },
  { ja: '＿＿を食べたいです。', kana: '＿＿をたべたいです。', en: 'I want to eat ＿＿.', slot: 'what', ask: 'a food' },
  { ja: 'どうして__？', kana: 'どうして__？', en: 'Why ＿＿?', slot: 'action', ask: 'something someone did' },
  { ja: '友達と＿＿。', kana: 'ともだちと＿＿。', en: 'I ＿＿ with a friend.', slot: 'action', ask: 'something you do together' },
  { ja: '憂鬱な＿＿です。', kana: 'ゆううつな＿＿です。', en: 'It is a gloomy ＿＿.', slot: 'what', ask: 'a thing' },
  { ja: '壊れた。', kana: 'こわれた。', en: 'no blank', slot: 'what', ask: '' },
] };
const ai = { prompts: [], fail: false, delay: 0 };
function claude(p) {
  if (/Each has ONE blank/.test(p)) return JSON.stringify(FRAMES);
  if (/filled the blank in this sentence/.test(p)) {
    const typed = p.match(/They typed: (.*?)(?:   \(in kana|\n)/)[1];
    if (/gakou/.test(typed)) return '```json\n' + JSON.stringify({ verdict: 'good', fill: '学校', fill_kana: 'がっこう', en: 'I went to school yesterday.', note: '', point: '', better: null }) + '\n```';
    if (/gakkou/.test(typed)) return JSON.stringify({ verdict: 'good', fill: '学校', fill_kana: 'がっこう', en: 'I went to school yesterday.', note: 'Natural and clear.', point: '', better: null });
    if (/taberu/.test(typed)) return JSON.stringify({ verdict: 'wrong', fill: '食べる', fill_kana: 'たべる', en: 'I went to eat yesterday.', note: 'に行く takes the い-stem of the verb, not 食べる <b>.', point: 'に', better: null });
    return JSON.stringify({ verdict: 'odd', fill: '水', fill_kana: 'みず', en: 'I want to eat water.', note: 'Water is drunk, not eaten.', point: '〜たい', better: { fill: 'ご飯', fill_kana: 'ごはん', en: 'I want to eat a meal.' } });
  }
  if (/say in English what they want to say/.test(p)) {
    if (/because/.test(p)) return JSON.stringify({ ja: '疲れたから、早く寝ました。', kana: 'つかれたから、はやくねました。', fill: '早く寝ました', fill_kana: 'はやくねました', en: 'I was tired, so I went to bed early.', same: false, pattern: '〜から', note: 'から marks the reason.' });
    return JSON.stringify({ ja: '昨日、ラーメンを食べに行きました。', kana: 'きのう、ラーメンをたべにいきました。', fill: 'ラーメンを食べ', fill_kana: 'ラーメンをたべ', en: 'I went to eat ramen yesterday.', same: true, pattern: '〜に行く', note: '食べ is the い-stem.' });
  }
  if (/breakdown/i.test(p) && /T:/.test(p)) return 'T: I went to eat ramen yesterday.\nL: Yesterday, to eat ramen, went.\n#1 昨日 #2 yesterday #3 a time word\n#1 ラーメンを食べに #2 to eat ramen #3 食べる = to eat; stem + に\n#1 行きました #2 went #3 行く = to go; polite past\nN: Neutral and polite.\nR: 昨日=きのう';
  if (/in kana|hiragana/.test(p) && /lines/i.test(p) && !/flashcard/.test(p)) return JSON.stringify({ kana: [] });
  if (/flashcard for the word/.test(p)) return JSON.stringify({ definition_en: 'x', meaning_core: 'eat ramen', meaning_here: 'to eat ramen', hint: 'to eat ramen (going to…)', note: '' });
  return '{}';
}
const helper = http.createServer((q, res) => {
  res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-headers', 'content-type'); res.setHeader('content-type', 'application/json');
  if (q.method === 'OPTIONS') return res.end();
  if (q.url === '/health') return res.end('{"ok":true}');
  let b = ''; q.on('data', c => b += c); q.on('end', () => { const { prompt } = JSON.parse(b); ai.prompts.push(prompt); setTimeout(() => res.end(JSON.stringify(ai.fail ? { ok: false, error: 'Claude Code is not signed in.' } : { ok: true, text: claude(prompt) })), ai.delay); });
});
const anki = { notes: [], decks: [], deleted: [], browsed: 0 };
const ankiSrv = http.createServer((q, res) => {
  let b = ''; q.on('data', c => b += c); q.on('end', () => {
    res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'application/json');
    if (q.method !== 'POST') return res.end('{}');
    const { action, params: p = {} } = JSON.parse(b); let result = null;
    if (action === 'modelNames' || action === 'findNotes') result = []; else if (action === 'deckNames') result = ['Default'];
    else if (action === 'createDeck') anki.decks.push(p.deck);
    else if (action === 'addNote') { anki.notes.push(p.note); result = 1000 + anki.notes.length; }
    else if (action === 'deleteNotes') anki.deleted.push(...p.notes);
    else if (action === 'notesInfo') result = [];
    else if (action === 'guiBrowse') anki.browsed++;
    res.end(JSON.stringify({ result, error: null }));
  });
});

(async () => {
  await new Promise(r => helper.listen(8767, '127.0.0.1', r)); await new Promise(r => ankiSrv.listen(8765, '127.0.0.1', r));
  const ctx = await launch([KM, KMG, KB], { viewport: { width: 1280, height: 720 } });
  let sws = []; for (let i = 0; i < 60 && sws.length < 3; i++) { await sleep(250); sws = ctx.serviceWorkers(); }
  ok(sws.some(s => s.url().includes(KB_ID)), 'Kotoba Builder has its fixed ID');
  let kmSW = null; for (const s of sws) if (await s.evaluate(() => chrome.runtime.getManifest().name) === 'Kotoba Mine') kmSW = s;
  const MATURE = ['昨日', '行く', '食べる', '友達', '学校', '水', ...'春夏秋冬朝昼夜犬猫鳥魚花木山川海空雨雪風駅店家車本紙'];
  await kmSW.evaluate(m => chrome.storage.local.set({
    settings: { aiMode: 'companion', companionUrl: '', wordAudio: false, cardExamples: '0', ct_cloze: true, ct_listenCloze: true, ct_word: true, ct_production: true },
    ankiWords: [...m.map(w => [w, 'KNOWN', 30, 0]), ['憂鬱', 'LEARNING', 3, 0], ['〜に行く', 'KNOWN', 40, 0]], ankiMeta: { at: 1, counts: {} }, wordMarks: { 春: 'IGNORED' } }), MATURE);

  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  const shots = []; const shot = async n => { const f = path.join(OUT, n + '.png'); await page.screenshot({ path: f }); shots.push(f); };
  const text = s => page.locator(s).innerText(), vis = s => page.locator(s).isVisible();
  const ja = () => page.evaluate(() => { const c = document.querySelector('#ja').cloneNode(true); c.querySelectorAll('rt').forEach(x => x.remove()); return c.textContent; });
  await page.goto(`chrome-extension://${KB_ID}/app.html`);
  await page.waitForSelector('#card:not([hidden])', { timeout: 60000 });

  // sentences
  const p0 = ai.prompts.find(p => /ONE blank/.test(p));
  ok(/Level: Simple/.test(p0) && /学校/.test(p0) && !/憂鬱/.test(p0) && !/〜に行く/.test(p0) && !/春/.test(p0), 'asks for simple sentences from mature words only (not learning, grammar or ignored ones)');
  ok(/Using your 35 mature words|Using your \d+ mature words/.test(await text('#info')), 'says how many mature words', await text('#info'));
  const q = await page.evaluate(() => S.queues['simple:mature'].map(f => f.before + '|' + f.after));
  ok(!q.some(x => /憂鬱|壊れた/.test(x)) && q.includes('どうして|？'), 'a sentence with a word you are still learning, or no blank, is dropped', q.join(' '));
  ok(await ja() === '昨日、に行きました。' && await page.locator('#ja ruby').count() >= 2, 'the sentence shows with furigana and a blank');
  await shot('1_question');

  // romaji
  await page.fill('#typed', 'gakkou'); ok(await ja() === '昨日、がっこうに行きました。', 'romaji turns into kana in the blank while typing');
  const kana = await page.evaluate(() => ({ a: Romaji.toKana('konnichiwa', true), b: Romaji.toKana('watashi wa mizu o nomu'), c: Romaji.toKana('hon', true), d: Romaji.toKana('hon'), e: Romaji.toKana("kin'en matcha zasshi"), f: Romaji.toKana('konna onna', true), g: Romaji.toKana('ryokou'), h: Romaji.toKana('学校'), i: Romaji.toKana('onna no hito to'), j: Romaji.sound('コーヒー') === Romaji.sound('こおひい') }));
  ok(kana.a === 'こんにちわ' && kana.b === 'わたしはみずをのむ' && kana.c === 'ほん' && kana.d === 'ほn' && kana.e === 'きんえんまっちゃざっし' && kana.f === 'こんなおんな' && kana.g === 'りょこう' && kana.h === '学校' && kana.i === 'おんなのひとと' && kana.j, 'romaji rules', JSON.stringify(kana));

  // correct
  await page.press('#typed', 'Enter'); await page.waitForSelector('#send', { state: 'visible' });
  ok(/Correct/.test(await text('#result')) && await ja() === '昨日、学校に行きました。' && !/You typed/.test(await text('#result')), 'a right answer: shown in kanji, no false typo note');
  ok(ai.prompts.some(p => /They typed: gakkou   \(in kana: がっこう\)/.test(p) && /Cure Dolly/.test(p)), 'Claude sees exactly what was typed, and explains the Cure Dolly way');
  await shot('2_correct');
  await page.click('#again'); await page.fill('#typed', 'gakou'); await page.press('#typed', 'Enter'); await page.waitForSelector('#send', { state: 'visible' });
  ok(/You typed がこう, read as がっこう/.test(await text('#result')), 'a repaired typo is pointed out');

  // wrong → what did you want to say → same pattern
  await page.click('#again'); await page.fill('#typed', 'taberu'); await page.press('#typed', 'Enter'); await page.waitForSelector('#meant:not([hidden])');
  ok(/Not quite/.test(await text('#result')) && /<b>/.test(await text('#result')) && !(await vis('#send')), 'a wrong answer says why (as text) and asks what you meant; nothing to send yet');
  await shot('3_wrong');
  await page.fill('#english', 'I went to eat ramen'); await page.press('#english', 'Enter'); await page.waitForSelector('#send', { state: 'visible' });
  ok(/Say it like this/.test(await text('#result')) && ai.prompts.some(p => /They filled the blank with: たべる/.test(p)), 'your English gets the Japanese in the same pattern');
  await page.click('#bdBtn'); await page.waitForSelector('#bd li');
  ok(await page.locator('#bd li').count() === 3 && await page.locator('#bd rt').count() >= 3 && /きのう/.test(await page.locator('#bd').innerHTML()), 'breakdown with furigana that matches the sentence');
  await shot('4_meant_breakdown');

  // Anki
  const nBd = () => ai.prompts.filter(p => /T: a natural English translation/.test(p)).length, bd0 = nBd();
  await page.click('#send'); await page.waitForSelector('.sent.ok', { timeout: 60000 });
  const n = anki.notes[0], strip = h => String(h || '').replace(/<rt>.*?<\/rt>/g, '').replace(/<[^>]+>/g, '');
  ok(anki.notes.length === 2 && anki.notes.every(x => x.deckName === 'Kotoba Mine::My Sentences') && n.tags.includes('km-own') && !n.tags.includes('km-game'), 'one cloze and one production card in Kotoba Mine::My Sentences', anki.notes.map(x => x.modelName).join(', '));
  ok(/^昨日、\{\{c1::ラーメンを食べ(::[^}]+)?\}\}に行きました。$/.test(strip(n.fields.Text)), 'the part you filled in is the blank on the card', strip(n.fields.Text));
  ok(/ラーメン/.test(strip(n.fields.Breakdown)) && /I went to eat ramen/.test(n.fields.SentenceEN) && bd0 === nBd(), 'the card has the breakdown shown on screen (not asked twice)');
  await shot('5_sent');
  await page.click('.sent .link:text("Open")'); await sleep(300); ok(anki.browsed === 1, 'Open shows it in Anki');
  await page.click('.sent .link:text("Undo")'); await page.waitForSelector('.sent', { state: 'detached' });
  ok(anki.deleted.length === 2 && await page.locator('#send').isEnabled(), 'Undo deletes both cards and you can send again');

  // odd, then stuck → another pattern → practise it
  await page.click('#next'); await page.waitForSelector('#answer:not([hidden])');
  await page.fill('#typed', 'mizu'); await page.press('#typed', 'Enter'); await page.waitForSelector('#send', { state: 'visible' });
  ok(/people say it differently/.test(await text('#result')) && await page.evaluate(() => whole(S.out)) === 'ご飯を食べたいです。', 'an odd sentence shows the natural one, and that one goes on the card');
  await shot('6_odd');
  await page.click('#next'); await page.waitForSelector('#answer:not([hidden])');
  await page.click('#stuck'); await page.fill('#english', 'I went to bed early because I was tired'); await page.press('#english', 'Enter'); await page.waitForSelector('#send', { state: 'visible' });
  ok(/Another pattern fits better: 〜から/.test(await text('#result')) && ai.prompts.some(p => /They got stuck/.test(p)), "I'm stuck goes straight to your English, and can teach another pattern");
  await shot('7_other_pattern');
  await page.click('#again'); ok(await ja() === '疲れたから、。', 'Try it again practises the new pattern', await ja());

  // level, failure, reload, too few words
  ai.fail = true; await page.click('#levels button:text("Longer")'); await page.waitForSelector('#error:not([hidden])', { timeout: 60000 });
  ok(/not signed in/.test(await text('#error')) && await vis('#retry'), 'Claude not answering: says why, with Try again'); await shot('8_error');
  ai.fail = false; await page.click('#retry'); await page.waitForSelector('#card:not([hidden])');
  ok(ai.prompts.some(p => /Level: Longer/.test(p)), 'a harder level asks for harder sentences');
  const before = ai.prompts.length; await page.reload(); await page.waitForSelector('#card:not([hidden])');
  ok(await page.locator('#levels [aria-checked=true]').innerText() === 'Longer' && ai.prompts.length - before <= 1, 'level and waiting sentences survive a reload');
  await page.uncheck('#furi'); ok(!(await page.locator('#ja rt').first().isVisible()), 'furigana can be turned off'); await page.check('#furi');
  await kmSW.evaluate(() => chrome.storage.local.set({ ankiWords: [['昨日', 'KNOWN', 30, 0]], wordMarks: Object.fromEntries([...'春夏秋冬朝昼夜犬猫鳥魚花木山川海空雨雪風駅店家車本紙人口目耳手足'].map(w => [w, 'KNOWN'])) })); await page.reload(); await page.waitForSelector('#card:not([hidden])');
  ok(/Few mature words in Anki \(1\), so this uses all \d\d/.test(await text('#info')), 'few mature words: says it uses all known words', await text('#info'));
  await kmSW.evaluate(() => chrome.storage.local.set({ wordMarks: {} })); await page.reload(); await page.waitForSelector('#card:not([hidden])');
  ok(/beginner words/.test(await text('#info')), 'hardly any known words: beginner words instead', await text('#info'));
  const denied = await page.evaluate(async () => { try { await KM.send({ type: 'km-grammar-ai' }); return 'answered'; } catch (e) { return e.message; } });
  ok(denied === 'not allowed', 'Kotoba Mine only opens what the builder needs');

  for (const [w, h] of [[1024, 600], [420, 800], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h });
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('button,select,input')].filter(e => e.offsetParent).every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; })), `nothing spills at ${w}×${h}`);
    await shot(`9_${w}`);
  }
  ok(!errors.length, 'no page errors', errors.join(' | '));
  await ctx.close(); helper.close(); ankiSrv.close();
  console.log('sheet:', await sheet(path.join(OUT, 'sheet.png'), shots, { title: 'Kotoba Builder' }));
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
