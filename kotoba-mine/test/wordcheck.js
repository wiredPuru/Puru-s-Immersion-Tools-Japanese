// 0.50.0 (his ask, after cards taught 放つ for 放っておけ and 立てる for そこに立て): Claude confirms which word the card is
// for; when it differs from the splitter's pick, the card teaches Claude's word and the blank covers all of it.
// Also: the potential-form pattern no longer fires on くれる / てる / plain verbs, and short word recordings are kept.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
for (const f of fs.readdirSync(out)) if (/^out_/.test(f)) fs.rmSync(out + f, { force: true, recursive: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-wc-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', aiMode: 'companion', aiOnCards: true, wordAudio: false, pitchAudio: 'off', dupCheck: false, clozeHint: 'english' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);

  // grammar pattern
  const g = await v(() => { const p = Grammar.list.find(x => x.name === 'potential form'); const t = s => p.re.test(s);
    return { yes: ['日本語が話せる', '漢字が読めない', '明日行けます', '一緒に遊べる', 'これ食べられる', '明日来れる'].filter(s => !t(s)), no: ['遊んでてくれる', '手伝ってくれた', '鍵を入れる', '忘れないで', '見てる', '食べる', '見せる', 'そこに立て'].filter(t) }; });
  check('potential form: still found in 話せる, 読めない, 行けます, 遊べる, 食べられる, 来れる', !g.yes.length, g.yes.join());
  check('potential form: not in くれる, 入れる, 忘れない, 見てる, 食べる, 見せる', !g.no.length, g.no.join());
  check('short word recordings kept (no 2 KB cut-off)', !/b\.size < 2000/.test(fs.readFileSync(EXT + '/js/wordaudio.js', 'utf8')));

  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'wordcheck.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 5);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  await v(() => {
    const D = { 放つ: ['はなつ', 'to release; to fire'], 放っておく: ['ほうっておく', 'to leave alone'], 立てる: ['たてる', 'to stand (something) up'], 立つ: ['たつ', 'to stand'] };
    DictDB.lookup = async keys => keys.filter(k => D[k]).map(k => ({ e: k, r: D[k][0], kind: 'en', g: [D[k][1]], dict: 'Test' }));
    for (const i of [0, 1]) window.__km.aiCache.set(window.__km.cues[i].text, { translation: 'x', literal: '', chunks: [], nuance: '', readings: [] });
  });
  const mk = (i, re) => v(async ([i, re]) => { const ws = wordsFor(i), idx = ws.findIndex(w => new RegExp(re).test(w.surface));
    return makeCard({ cue: i, idx, w: ws[idx] }, false, { types: ['cloze'], decks: { cloze: 'Test' } }, { batch: true, force: true }); }, [i, re]);
  const r1 = await mk(0, '^放');
  console.log('  r1:', JSON.stringify(r1));
  const n1 = JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields;
  console.log('  Text:', n1.Text.slice(0, 260));
  check('player card made', r1 && r1.ok, JSON.stringify(r1));
  check('Word 放っておく (not 放つ), Reading ほうっておく', n1.Word === '放っておく' && n1.Reading === 'ほうっておく', n1.Word + ' / ' + n1.Reading);
  check('blank covers 放っておけ, hint "leave alone"', /\{\{c1::[^}]*放[^}]*っておけ[^}]*::leave alone\}\}/.test(n1.Text), (n1.Text.match(/\{\{c1::[^]*?\}\}/) || [])[0]);
  check('sentence furigana ほう, not はな', /<ruby>放<rt>ほう<\/rt><\/ruby>/.test(n1.Text) && !/はな/.test(n1.Text));
  check("the wrong word's definition is gone", !/WRONG WORD/.test(n1.MeaningEN) && /leave alone/.test(n1.MeaningEN), n1.MeaningEN.slice(0, 120));
  // 0.59.0 (his ask): the hint carries the hidden form; the same word in another form in a context line gets its plain meaning
  await v(() => { const s = window.__km.settings; s.ctxBefore = 1; s.ctxAfter = 0; });
  const r5 = await mk(4, '^並べ'), n5 = JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields;
  const plain5 = n5.Text.replace(/<rt>.*?<\/rt>/g, '').replace(/<[^>]+>/g, ' ').replace(/ +/g, '');
  check('並べたくて → [wanting to line up (and so…)], context 並べた → [to line up]', r5 && r5.ok && /\{\{c1::並べたくて::wantingtolineup\(andso…\)\}\}/.test(plain5) && /\{\{c1::並べた::tolineup\}\}/.test(plain5), plain5);
  check('the back keeps the general meaning, Hint field has the form', n5.WordMeaning === 'to line up' && n5.Hint === 'wanting to line up (and so…)', n5.WordMeaning + ' | ' + n5.Hint);
  await v(() => { window.__km.settings.ctxBefore = 0; });
  // a card where the splitter was right: nothing changes (kanafix covers that path too)

  // Kotoba Web card (km-add-card): そこに立て, splitter picked 立てる
  const webWords = await v(() => JP.groupTokens(window.__km.tokenizer.tokenize('そこに立て')).map(w => ({ surface: w.surface, reading: JP.kataToHira(w.reading), base: w.base,
    baseReading: w.baseReading ? JP.kataToHira(w.baseReading) : '', pos: w.pos, content: w.isContent, furi: w.tokens.map(x => [x.surface_form, JP.kataToHira(x.reading || '')]) })));
  const ti = webWords.findIndex(w => w.surface === '立て');
  const r2 = await sw.evaluate(async ([words, ti]) => {
    const D = { 立てる: ['たてる', 'to stand (something) up'], 立つ: ['たつ', 'to stand'] };
    DictDB.lookup = async keys => keys.filter(k => D[k]).map(k => ({ e: k, r: D[k][0], kind: 'en', g: [D[k][1]], dict: 'Test' }));
    const s = (await chrome.storage.local.get('settings')).settings; await chrome.storage.local.set({ settings: { ...s, ct_listenCloze: false } });
    return KMExt.handle({ type: 'km-add-card', fromManga: true, kind: 'word', word: '立てる', reading: 'たてる', surface: '立て', pos: '動詞', words, target: [ti], before: [], after: [],
      plain: 'そこに立て', translation: 'Stand there.', breakdown: null, source: 'YouTube · test', force: true });
  }, [webWords, ti]);
  const n2 = JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields;
  check('Kotoba Web card made', r2 && r2.ok, JSON.stringify(r2).slice(0, 200));
  check('Kotoba Web: Word 立つ (not 立てる), Reading たつ', n2.Word === '立つ' && n2.Reading === 'たつ', n2.Word + ' / ' + n2.Reading);
  check('Kotoba Web: marked as mined 立つ', r2 && r2.mined === '立つ', r2 && r2.mined);
  check('Kotoba Web: hint "stand!" and no wrong definition', /::stand!\}\}/.test(n2.Text) && !/WRONG WORD/.test(n2.MeaningEN), n2.Text.slice(0, 200));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
