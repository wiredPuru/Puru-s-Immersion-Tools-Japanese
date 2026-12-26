// 0.61.0 (his ask: "I would rather use the Japanese dictionary, the monolingual one, and just have the meaning
// translated to English. Have that as an option"): Settings › Dictionaries › Meanings from. Pop-up, lists, cards.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-jad-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html');
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', aiMode: 'companion', useHelper: false, wordAudio: false, pitchAudio: 'off', dupCheck: false, cardExamples: '0' } }));
  const ready = async () => { await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 }); await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); };
  await ready();
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  const imp = f => v(async b => { await DictDB.importZip(new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))]), null); }, fs.readFileSync(out + f).toString('base64'));
  const defs = () => comp.evaluate(() => +(localStorage.getItem('km-test-defs') || 0));
  const load = async () => {
    await page.setInputFiles('#pickVideo', [out + 'clips.webm', '/tmp/jadict.srt']);
    await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 2);
    await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); video.pause(); video.currentTime = 1.5; });
    await page.waitForSelector('#subLine .w');
  };
  const pop = async word => {
    await v(() => closePopup(false));
    await v(w => { const k = wordsFor(0).findIndex(x => x.surface === w), el = document.querySelectorAll('#subLine .w')[0].parentElement.querySelector(`[data-w="${k}"]`);
      const h = { cue: 0, idx: k, w: wordsFor(0)[k], el }; S.hover = h; return showPopup(h); }, word);
  };
  fs.writeFileSync('/tmp/jadict.srt', '1\n00:00:01,000 --> 00:00:04,000\n特徴と発色は完璧\n\n2\n00:00:05,000 --> 00:00:08,000\n特徴がある\n');

  // real rows from the Japanese Wiktionary (CC BY-SA)
  const real = await v(async () => {
    const z = new JSZip(), row = (e, r, t, g, q) => [e, r, t, '', 0, g, q, ''];
    const ex = { tag: 'details', data: { content: 'details-entry-examples' }, content: [{ tag: 'summary', content: '1 例' }, { tag: 'div', content: '御託を並べる' }] };
    z.file('index.json', JSON.stringify({ title: 'wty', format: 3, targetLanguage: 'ja' }));
    z.file('term_bank_1.json', JSON.stringify([row('並べる', 'ならべる', '動', [{ type: 'structured-content', content: [
      { tag: 'details', data: { content: 'details-entry-Etymology' }, content: '語源' },
      { tag: 'ol', data: { content: 'glosses' }, content: [{ tag: 'li', content: [{ tag: 'div', content: ['二つのものを隣り合わせて置く。対比させる。'] }] }, { tag: 'li', content: [{ tag: 'div', content: ['あることを次々に言う。', ex] }] }] },
      { tag: 'div', data: { content: 'backlink' }, content: 'Wiktionary | Kaikki' }] }], 1),
      row('切ない', 'せつない', '形', ['心が締め付けられるような気持ち。'], 2), row('切ない', '', 'non-lemma', [['切る', ['imperfective negative']]], 3), row('並べた', '', 'non-lemma', [['並べる', ['past']]], 4)]));
    await DictDB.importZip(await z.generateAsync({ type: 'blob' }), null);
    const r = { def: DictDB.toDef((await DictDB.lookup(['並べる']))[0].g), n: (await DictDB.lookup(['切ない'])).length, next: (await DictDB.lookup(['並べた', '並べる'])).map(x => x.e).join() };
    await DictDB.deleteDict('wty'); return r;
  });
  check('Claude gets only the numbered senses (no examples, etymology, links)', real.def === '1. 二つのものを隣り合わせて置く。対比させる。\n2. あることを次々に言う。', JSON.stringify(real.def));
  check('"form of" rows are not shown as meanings, the next form is looked up', real.n === 1 && real.next === '並べる', JSON.stringify(real));

  // the setting: warns while no Japanese dictionary is installed, is saved
  await imp('en.zip');
  await page.click('#btnSettings'); await page.click('#setTabs .set-tab >> text="Dictionaries"');
  check('default: English dictionary, no warning', await v(() => document.querySelector('[name=meaningSource]').value === 'en' && document.getElementById('meanHint').hidden));
  await page.selectOption('[name=meaningSource]', 'ja'); await page.waitForTimeout(200);
  check('Japanese picked, none installed: says so', await v(() => !document.getElementById('meanHint').hidden));
  await page.screenshot({ path: out + 'shot_jadict_settings.png' });
  await page.click('#saveSettings'); await page.waitForTimeout(200);
  check('setting saved', await v(async () => (await chrome.storage.local.get('settings')).settings.meaningSource === 'ja'));
  await imp('ja.zip');

  await load();
  // pop-up
  await pop('特徴');
  check('English dictionary is folded away', await v(() => { const d = document.getElementById('ppEn'); return d.tagName === 'DETAILS' && !d.open; }));
  await page.waitForFunction(() => /stands out/.test(document.getElementById('ppJaEn').textContent));
  const t = await v(() => document.getElementById('ppJaEn').innerText);
  check('pop-up: main sense, then every sense in English, no M: label', /^a point that stands out\n1\. .*compared with others\.\n2\. A special mark\.$/.test(t.trim()), JSON.stringify(t));
  check('English sits above the 国語 entry', await v(() => !!(document.getElementById('ppJaEn').compareDocumentPosition(document.getElementById('ppJa')) & 4)));
  check('the prompt holds the Japanese definition', /他と比べて特に目立つ点/.test(await comp.evaluate(() => localStorage.getItem('km-test-defprompt'))));
  await page.screenshot({ path: out + 'shot_jadict_popup.png' });
  const n1 = await defs(); await pop('特徴');
  check('second look: from the cache, no new question', n1 === 1 && await v(() => /stands out/.test(document.getElementById('ppJaEn').textContent)) && await defs() === 1, n1);
  await pop('発色'); await page.waitForTimeout(600);
  check('no Japanese entry: English dictionary shown open, nothing asked', await v(() => /no Japanese entry/.test(document.getElementById('ppEn').textContent) && /coloring/.test(document.getElementById('ppEn').innerText)) && await defs() === 1);
  await page.screenshot({ path: out + 'shot_jadict_fallback.png' });
  await v(async w => { const k = wordsFor(0).findIndex(x => x.surface === w); const h = { cue: 0, idx: k, w: wordsFor(0)[k], el: document.querySelector('#subLine .w') }; S.hover = h; await showPopup(h); closePopup(false); }, '完璧');
  await page.waitForTimeout(700);
  check('a word you only pass over is not sent to Claude', await defs() === 1, await defs());

  // lists use the translated meaning once it is there
  const lm = await v(async () => { const f = w => lookupWord(wordsFor(0).find(x => x.surface === w)); return [listMeaning(await f('特徴')), listMeaning(await f('発色'))]; });
  check('word lists: Japanese dictionary meaning, else JMdict', lm[0] === 'a point that stands out' && /^coloring/.test(lm[1]), lm.join(' | '));

  // cards
  const card = () => v(async () => { const ws = wordsFor(0), idx = ws.findIndex(w => w.surface === '特徴'); return makeCard({ cue: 0, idx, w: ws[idx] }, false, { types: ['cloze'], decks: { cloze: 'Test' } }, { batch: true, force: true }); });
  const fields = () => JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8')).fields;
  await card(); let f = fields();
  check('card: translated definition, no JMdict block, 国語 kept', /A point that stands out/.test(f.MeaningEN) && !/km-jmdict/.test(f.MeaningEN) && /目立/.test(f.MeaningJA), f.MeaningEN);
  check('card top: meaning from the Japanese dictionary', f.WordMeaning === 'a point that stands out', f.WordMeaning);
  const web = () => sw.evaluate(() => KMExt.handle({ type: 'km-add-card', fromManga: true, kind: 'word', word: '特徴', reading: 'とくちょう', surface: '特徴', pos: '名詞', words: [{ surface: '特徴', reading: 'とくちょう', base: '特徴', pos: '名詞', content: true }, { surface: 'がある', reading: 'がある' }], target: [0], before: [], after: [], plain: '特徴がある', translation: 'x', breakdown: null, source: 'YouTube · test', force: true }));
  await web(); f = fields();
  check('Kotoba Web card: no JMdict text', /A point that stands out/.test(f.MeaningEN) && !/characteristic/.test(f.MeaningEN), f.MeaningEN);

  // Claude can't answer: the English dictionary opens
  await v(() => { defEN.clear(); window.__td = AI.translateDef; AI.translateDef = async () => { throw new Error('No answer'); }; });
  await pop('特徴'); await page.waitForFunction(() => /No answer/.test(document.getElementById('ppJaEn').textContent));
  check('Claude fails: message + English dictionary opens', await v(() => document.getElementById('ppEn').open));
  await page.screenshot({ path: out + 'shot_jadict_fail.png' });
  await v(() => { AI.translateDef = window.__td; S.settings.aiMode = 'off'; });
  await pop('特徴');
  check('AI off: English dictionary open, no spinner', await v(() => document.getElementById('ppEn').open && !document.getElementById('ppJaEn').textContent));

  // saved across a reload
  await v(() => { S.settings.aiMode = 'companion'; }); await pop('特徴'); await page.waitForFunction(() => /stands out/.test(document.getElementById('ppJaEn').textContent)); await page.waitForTimeout(1000);
  check('translations are saved', await v(async () => { defEN.clear(); await loadDefCache(); return defEN.size === 1; }));

  // 0.62.0: JMdict for lookups, the Japanese definition on cards only
  await v(async () => { S.settings.meaningSource = 'cards'; await saveSettings(); defEN.clear(); });
  const n2 = await defs(); await pop('特徴'); await page.waitForTimeout(600);
  check('cards only: pop-up shows JMdict on top, 国語 folded, Claude not asked', await v(() => { const en = document.getElementById('ppEn'), ja = document.getElementById('ppJa'); return en.tagName === 'DIV' && /characteristic/.test(en.innerText) && ja.tagName === 'DETAILS' && !ja.open && !!(en.compareDocumentPosition(ja) & 4); }) && await defs() === n2);
  await page.screenshot({ path: out + 'shot_jadict_cards_popup.png' });
  check('cards only: lists stay on JMdict', /^feature/.test(await v(async () => listMeaning(await lookupWord(wordsFor(0).find(x => x.surface === '特徴'))))));
  await card(); f = fields();
  check('cards only: card has the translated Japanese definition, no JMdict block', /A point that stands out/.test(f.MeaningEN) && !/km-jmdict/.test(f.MeaningEN) && /目立/.test(f.MeaningJA), f.MeaningEN);
  await web(); f = fields();
  check('cards only: Kotoba Web card too', /A point that stands out/.test(f.MeaningEN) && !/characteristic/.test(f.MeaningEN), f.MeaningEN);
  await pop('特徴'); await page.click('#ppJa summary'); await page.click('#ppTranslate'); await page.waitForFunction(() => /stands out/.test(document.getElementById('ppJaEn').textContent));
  await page.screenshot({ path: out + 'shot_jadict_cards_open.png' });
  await v(() => closePopup(false)); await page.click('#btnSettings'); await page.click('#setTabs .set-tab >> text="Dictionaries"');
  check('cards only: Settings shows it', await v(() => document.querySelector('[name=meaningSource]').value === 'cards'));
  await page.screenshot({ path: out + 'shot_jadict_cards_settings.png' });
  await v(() => document.getElementById('dlgSettings').close('cancel')); // its last returnValue was 'save'

  // back to the English dictionary: as before
  await v(async () => { S.settings.meaningSource = 'en'; await saveSettings(); });
  await pop('特徴');
  check('English dictionary: both sections, English button on demand', await v(() => document.getElementById('ppEn').tagName === 'DIV' && !!document.getElementById('ppTranslate') && !document.getElementById('ppJaEn').textContent));
  await page.click('#ppTranslate'); await page.waitForFunction(() => /stands out/.test(document.getElementById('ppJaEn').textContent));
  await card(); check('English dictionary: card keeps the JMdict block', /km-jmdict/.test(fields().MeaningEN));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
