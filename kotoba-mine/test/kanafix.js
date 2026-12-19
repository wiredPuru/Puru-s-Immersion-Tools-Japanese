// 0.49.6 (his ask, card 生む: the sentence showed 生(な)んでない while the explanation said 生む うむ): before a card goes
// to Anki the AI writes every card line in kana and any word the tokenizer read differently is fixed: the sentence,
// its furigana, the Reading field and the breakdown all agree. Player cards (makeCard) and Kotoba Web cards (km-add-card).
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
for (const f of fs.readdirSync(out)) if (/^out_/.test(f)) fs.rmSync(out + f, { force: true, recursive: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-kf-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', aiMode: 'companion', aiOnCards: false, wordAudio: false, pitchAudio: 'off', dupCheck: false, ctxBeforeExt: 1, ctxAfterExt: 1 } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);

  // the matching itself
  const unit = await v(() => {
    const t = s => JP.groupTokens(window.__km.tokenizer.tokenize(s));
    const a = JP.kanaFix(t('何か誤解生んでないかこれ'), 'なにかごかいうんでないかこれ');
    const b = JP.kanaFix(t('生んでないか'), 'うんでないか');
    const c = JP.kanaFix(t('今日は台詞の練習だ'), 'きょうはせりふのれんしゅうだ');
    const d = JP.kanaFix(t('何か誤解'), 'まったくちがう');
    const e = JP.kanaFix(t('3人で東京へ'), 'さんにんでとうきょうへ');
    return { a, b, c, d, e, patched: JP.patchRuby('<ruby>生<rt>な</rt></ruby>んでないか <ruby>生<rt>なま</rt></ruby>ビール', JP.rubyKeys('生んでない', 'うんでない')) };
  });
  check('kanaFix: 生 (せい) in 誤解生んでない → う, nothing else', JSON.stringify(unit.a) === '[{"k":3,"reading":"う"}]', JSON.stringify(unit.a));
  check('kanaFix: 生んでない (なんでない) → うんでない', JSON.stringify(unit.b) === '[{"k":0,"reading":"うんでない"}]', JSON.stringify(unit.b));
  check('kanaFix: 台詞 だいし → せりふ only', unit.c && unit.c.length === 1 && unit.c[0].reading === 'せりふ', JSON.stringify(unit.c));
  check('kanaFix: kana that does not fit the line changes nothing', unit.d === null);
  check('kanaFix: fewest changes (3 → さん, 人 stays にん)', JSON.stringify(unit.e) === '[{"k":0,"reading":"さん"}]', JSON.stringify(unit.e));
  check('patchRuby: 生ん gets う, 生ビール keeps なま', unit.patched === '<ruby>生<rt>う</rt></ruby>んでないか <ruby>生<rt>なま</rt></ruby>ビール', unit.patched);

  // a player card, his line, with the breakdown chunk 生んでないか (parsed alone it reads 生る なる: the old fix made it worse)
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'kanafix.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 3);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  await v(() => {
    const D = { 生む: ['うむ', 'to give birth; to produce'], 生る: ['なる', 'to bear fruit'] };
    DictDB.lookup = async keys => keys.filter(k => D[k]).map(k => ({ e: k, r: D[k][0], kind: 'en', g: [D[k][1]], dict: 'Test' }));
    window.__km.aiCache.set(window.__km.cues[1].text, { translation: "Isn't this causing some misunderstanding?", literal: '', chunks: [
      { chunk: '何か', meaning: 'some', explanation: '' }, { chunk: '誤解', meaning: 'misunderstanding', explanation: '' },
      { chunk: '生んでないか', meaning: "isn't it causing", explanation: '生む = to cause; 生んで + ない + か' }, { chunk: 'これ', meaning: 'this', explanation: '' }], nuance: '', readings: [] });
  });
  const read = i => v(i => wordsFor(i).filter(w => JP.hasKanji(w.surface)).map(w => w.surface + '=' + JP.kataToHira(w.reading)).join(' '), i);
  const before = await read(1);
  const r1 = await v(async () => { const ws = wordsFor(1), idx = ws.findIndex(w => w.surface[0] === '生');
    return makeCard({ cue: 1, idx, w: ws[idx] }, true, { types: ['cloze'], decks: { cloze: 'Test' } }, { batch: true, force: true }); });
  const n1 = JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields; fs.copyFileSync(out + 'out_note.json', out + 'out_note_player.json');
  console.log('  before:', before, '| after:', await read(1));
  console.log('  Sentence:', n1.Sentence.slice(0, 400));
  check('the tokenizer read 生 as せい to begin with', /生=せい/.test(before), before);
  check('card made', r1 && r1.ok, JSON.stringify(r1));
  check('sentence furigana: 生 is う, never な or せい', /<ruby>生<rt>う<\/rt><\/ruby>/.test(n1.Sentence) && !/<rt>(な|せい|なん)<\/rt>/.test(n1.Sentence), n1.Sentence.match(/<ruby>生[^]*?<\/ruby>/g));
  check('cloze text the same', /<ruby>生<rt>う<\/rt><\/ruby>/.test(n1.Text) && !/<rt>(な|せい)<\/rt>/.test(n1.Text));
  check('context lines too: 受け取って read うけと', /<ruby>受<rt>う<\/rt><\/ruby>け<ruby>取<rt>と<\/rt><\/ruby>/.test(n1.Sentence));
  check('Word 生む, Reading うむ (not なる)', n1.Word === '生む' && n1.Reading === 'うむ', n1.Reading + ' / Word ' + n1.Word);
  check('breakdown chunk 生んでないか: う, not な', /<ruby>生<rt>う<\/rt><\/ruby>んでないか/.test(n1.Breakdown) && !/<ruby>生<rt>な<\/rt>/.test(n1.Breakdown), (n1.Breakdown.match(/<b>[^]*?<\/b>/g) || []).join(' '));
  check('the player line is fixed too (saved for this line)', /生んでない=うんでない/.test(await read(1)) && !/せい|なん/.test(await read(1)), await read(1));
  check('split verb joined again: 生んでない is one word, base 生む (like the breakdown)', await v(() => { const w = wordsFor(1).find(w => w.surface === '生んでない'); return !!w && w.base === '生む' && JP.kataToHira(w.baseReading) === 'うむ'; }));
  check('cloze covers 生んでない, not just 生', /\{\{c1::[^}]*生[^}]*んでない[^}]*\}\}/.test(n1.Text), n1.Text.match(/\{\{c1::[^]*?\}\}/));
  check('kana asked for all 3 card lines', await comp.evaluate(() => (window.__tiers || []).some(([t, p]) => /^Write each Japanese line/.test(p))));

  // a Kotoba Web card (km-add-card), words as Kotoba Web sends them, reading なる from its parser
  const webWords = await v(() => JP.groupTokens(window.__km.tokenizer.tokenize('何か誤解生んでないかこれ')).map(w => ({ surface: w.surface, reading: JP.kataToHira(w.reading), base: w.base,
    baseReading: w.baseReading ? JP.kataToHira(w.baseReading) : '', pos: w.pos, content: w.isContent, furi: w.tokens.map(x => [x.surface_form, JP.kataToHira(x.reading || '')]) })));
  const ti = webWords.findIndex(w => w.surface === '生');
  const r2 = await sw.evaluate(async ([words, ti]) => {
    const D = { 生む: ['うむ', 'to give birth; to produce'] };
    DictDB.lookup = async keys => keys.filter(k => D[k]).map(k => ({ e: k, r: D[k][0], kind: 'en', g: [D[k][1]], dict: 'Test' }));
    const s = (await chrome.storage.local.get('settings')).settings; await chrome.storage.local.set({ settings: { ...s, ct_listenCloze: false } });
    return KMExt.handle({ type: 'km-add-card', fromManga: true, kind: 'word', word: '生む', reading: 'なる', surface: '生', pos: '名詞', words, target: [ti], before: [], after: [],
      plain: '何か誤解生んでないかこれ', translation: "Isn't this causing a misunderstanding?", breakdown: null, source: 'YouTube · test', force: true });
  }, [webWords, ti]);
  const n2 = JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields; fs.copyFileSync(out + 'out_note.json', out + 'out_note_web.json');
  console.log('  Web Text:', n2.Text.slice(0, 300));
  check('Kotoba Web card made', r2 && r2.ok, JSON.stringify(r2).slice(0, 200));
  check('Kotoba Web card: 生 is う in the sentence', /<ruby>生<rt>う<\/rt><\/ruby>/.test(n2.Text) && !/<rt>(な|せい)<\/rt>/.test(n2.Text));
  check('Kotoba Web card: Reading うむ (it sent なる)', n2.Reading === 'うむ', n2.Reading);
  check('Kotoba Web card: cloze covers 生んでない', /\{\{c1::[^}]*生[^}]*んでない[^}]*\}\}/.test(n2.Text), n2.Text.match(/\{\{c1::[^]*?\}\}/));
  check('Kotoba Web gets the fix back for its subtitles (one word, where it starts)', r2 && r2.kana && r2.kana['生んでない'] && r2.kana['生んでない'].reading === 'うんでない' && r2.kana['生んでない'].at === 4 && r2.kana['生んでない'].base === '生む', JSON.stringify(r2 && r2.kana));

  // AI off: nothing asked, card still made
  await v(() => { window.__km.settings.autoFixReadings = false; });
  const r3 = await v(async () => { const ws = wordsFor(2); return makeCard({ cue: 2, idx: 0, w: ws[0] }, false, { types: ['cloze'], decks: { cloze: 'Test' } }, { batch: true, force: true }); });
  check('Fix readings off: card still made', r3 && r3.ok, JSON.stringify(r3));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
