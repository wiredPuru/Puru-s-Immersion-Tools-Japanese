// 0.56.0 (his ask: "a simple sentence with words I already know … one or two simple sentences extra at the bottom of
// the Anki card"): Claude writes 4 short sentences that use the card's word in other situations, built from his known
// words; the 2 with the fewest words he doesn't know go into the Examples field (MORE EXAMPLES on the back), with
// furigana from Claude's kana (家 うち, not いえ) and the word highlighted. Player cards and Kotoba Web cards.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
for (const f of fs.readdirSync(out)) if (/^out_/.test(f)) fs.rmSync(out + f, { force: true, recursive: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ex-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  // known: 手紙, 家, 荷物, 行く, 彼 · not known: 気持ち, 素直, お金
  await page.evaluate(() => chrome.storage.local.set({
    wordMarks: { 手紙: 'KNOWN', 家: 'KNOWN', 荷物: 'KNOWN', 行く: 'KNOWN', 彼: 'KNOWN', 今日: 'KNOWN' },
    settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', aiMode: 'companion', aiOnCards: true, wordAudio: false, pitchAudio: 'off', dupCheck: false, clozeHint: 'english', furiganaCards: true, autoFixReadings: true } }));
  await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);

  // the pure helpers
  const h = await v(() => {
    const list = AI.parseExamples({ examples: [{ ja: '本を読む', kana: 'ほんをよむ', part: '読む', en: 'I read a book.', use: 'x' }, { ja: '本を読む', kana: '', part: '読む', en: 'dup', use: '' },
      { ja: '新聞を読んだ', kana: '', part: '読む', en: 'part not in it', use: '' }, { ja: '空気を読む', kana: '', part: '読む', en: '空気 in English', use: '' }] });
    const pick = AI.pickExamples([{ ja: 'aaaa' }, { ja: 'b' }, { ja: 'cc' }], [2, 0, 0], 2).map(x => x.ja);
    const ws = JP.groupTokens(window.__km.tokenizer.tokenize('家で手紙を受け取った')).map(w => ({ surface: w.surface, reading: w.reading }));
    const ex = JP.exampleHTML(ws, 'うちでてがみをうけとった', '受け取った', w => JP.rubyFor(w.surface, w.reading)).html;
    return { n: list.length, pick, ex };
  });
  check('parseExamples drops duplicates, a part not in the sentence, Japanese in the English', h.n === 1, h.n);
  check('pickExamples keeps the fewest unknown words, in Claude\'s order', h.pick.join() === 'b,cc', h.pick.join());
  check('exampleHTML: kana fixes 家 → うち, word highlighted', /<ruby>家<rt>うち<\/rt><\/ruby>/.test(h.ex) && /<span class="km-target">[^]*受[^]*った<\/span>$/.test(h.ex), h.ex);

  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'kanafix.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 3);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  await v(() => {
    const D = { 受け取る: ['うけとる', 'to receive; to accept'] };
    DictDB.lookup = async keys => keys.filter(k => D[k]).map(k => ({ e: k, r: D[k][0], kind: 'en', g: [D[k][1]], dict: 'Test' }));
    window.__km.aiCache.set(window.__km.cues[0].text, { translation: 'Please take this!', literal: '', chunks: [], nuance: '', readings: [] });
  });
  const mk = () => v(async () => { const ws = wordsFor(0), idx = ws.findIndex(w => /^受け取/.test(w.surface));
    return makeCard({ cue: 0, idx, w: ws[idx] }, false, { types: ['cloze'], decks: { cloze: 'Test' } }, { batch: true, force: true }); });
  const r1 = await mk();
  const n1 = JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields;
  const prompt = await comp.evaluate(() => localStorage.getItem('km-test-exprompt') || '');
  console.log('  Examples:', n1.Examples);
  check('player card made', r1 && r1.ok, JSON.stringify(r1));
  check('prompt: the word, its sentence and his known words', /「受け取る」/.test(prompt) && /これ受け取ってください/.test(prompt) && /手紙/.test(prompt) && /荷物/.test(prompt), prompt.slice(0, 200));
  const exs = (n1.Examples.match(/class="km-ex km-gex km-aex"/g) || []).length;
  check('2 example sentences on the card', exs === 2, exs);
  check('the simplest two (all words known): 手紙 and 荷物, not 気持ち / お金', /手紙/.test(n1.Examples) && /荷物/.test(n1.Examples) && !/気持/.test(n1.Examples) && !/金/.test(n1.Examples));
  check('furigana from Claude\'s kana: 家 うち', /<ruby>家<rt>うち<\/rt><\/ruby>/.test(n1.Examples));
  check('the word is highlighted, English + what it shows under it', /km-target/.test(n1.Examples) && /I got a letter at home\./.test(n1.Examples) && /picking up a delivery/.test(n1.Examples));
  check('top of the card: general meaning, then HERE: this line\'s meaning', n1.WordMeaning === 'to receive; to accept' && /take \(this gift\)/.test(n1.MeaningHere), n1.WordMeaning + ' | ' + n1.MeaningHere);
  const mm = await v(() => [AI.meanings({ meaning_core: 'to line up; to place side by side', meaning_here: 'to sit side by side (at desks)', set_phrase: '机を並べる', set_phrase_meaning: 'sit side by side at desks → study together' }), AI.meanings({ meaning_core: '並ぶ', set_phrase: 'x', set_phrase_meaning: '' })]);
  check('AI.meanings: core + set phrase 机を並べる; Japanese core / phrase without meaning dropped', mm[0].core === 'to line up; to place side by side' && mm[0].phrase === '机を並べる' && !mm[1].core && !mm[1].phrase, JSON.stringify(mm));
  check('templates: HERE under the meaning; examples once, in a closed toggle at the very bottom', await v(() => Object.values(Anki.TYPES).filter(T => /\{\{Examples\}\}/.test(T.back)).every(T => (T.back.match(/\{\{Examples\}\}/g) || []).length === 1 && /<details class="km-more km-exs"><summary>Example sentences<\/summary>/.test(T.back) && T.back.indexOf('{{Examples}}') > T.back.indexOf('{{Breakdown}}') && T.back.indexOf('{{MeaningHere}}') < T.back.indexOf('SENTENCE</h4>'))));
  

  // setting off: no examples
  await v(() => { window.__km.settings.cardExamples = '0'; });
  await mk();
  const n0 = JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields;
  check('Settings › Extra example sentences: Off → none', !n0.Examples, (n0.Examples || '').slice(0, 80));
  await v(() => { window.__km.settings.cardExamples = '1'; });
  await mk();
  const n01 = JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields;
  check('1 sentence → one example', (n01.Examples.match(/km-aex"/g) || []).length === 1, n01.Examples.slice(0, 80));

  // Kotoba Web card (km-add-card)
  const webWords = await v(() => JP.groupTokens(window.__km.tokenizer.tokenize('これ受け取ってください')).map(w => ({ surface: w.surface, reading: JP.kataToHira(w.reading), base: w.base,
    baseReading: w.baseReading ? JP.kataToHira(w.baseReading) : '', pos: w.pos, content: w.isContent, furi: w.tokens.map(x => [x.surface_form, JP.kataToHira(x.reading || '')]) })));
  const ti = webWords.findIndex(w => /^受け取/.test(w.surface));
  const r2 = await sw.evaluate(async ([words, ti]) => {
    const D = { 受け取る: ['うけとる', 'to receive; to accept'] };
    DictDB.lookup = async keys => keys.filter(k => D[k]).map(k => ({ e: k, r: D[k][0], kind: 'en', g: [D[k][1]], dict: 'Test' }));
    const s = (await chrome.storage.local.get('settings')).settings; await chrome.storage.local.set({ settings: { ...s, cardExamples: '2', ct_listenCloze: false } });
    return KMExt.handle({ type: 'km-add-card', fromManga: true, kind: 'word', word: '受け取る', reading: 'うけとる', surface: '受け取って', pos: '動詞', words, target: [ti], before: [], after: [],
      plain: 'これ受け取ってください', translation: 'Please take this.', breakdown: null, source: 'YouTube · test', force: true });
  }, [webWords, ti]);
  const n2 = JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields;
  console.log('  Web Examples:', n2.Examples);
  check('Kotoba Web card made', r2 && r2.ok, JSON.stringify(r2).slice(0, 200));
  check('Kotoba Web: 2 examples, furigana from the kana (家 うち), word highlighted', (n2.Examples.match(/km-aex"/g) || []).length === 2 && /<ruby>家<rt>うち<\/rt><\/ruby>/.test(n2.Examples) && /km-target/.test(n2.Examples), n2.Examples.slice(0, 200));

  // a look at the back of the card
  const css = await v(() => Anki.CSS || '');
  const html = `<html><head><meta charset="utf-8"><style>${css}</style></head><body class="card nightMode" style="margin:0;padding:16px;width:760px"><div class="km-sec"><h4>SENTENCE</h4>Please take this!</div><div class="km-sec"><h4>MORE EXAMPLES</h4>${n1.Examples}</div></body></html>`;
  const shot = await ctx.newPage(); await shot.setViewportSize({ width: 800, height: 400 }); await shot.setContent(html);
  await shot.screenshot({ path: out + 'shot_examples_card.png', fullPage: true });
  await shot.evaluate(() => document.body.classList.remove('nightMode'));
  await shot.screenshot({ path: out + 'shot_examples_card_light.png', fullPage: true });
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
