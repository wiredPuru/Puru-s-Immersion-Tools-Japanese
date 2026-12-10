// 0.29.6: before a card goes to Anki, a word the dictionary or the breakdown reads differently from the line is fixed
// (台詞: line だいし, dictionary せりふ), so the card's sentence furigana match. Run a FRESH `node test/servers.js` first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
for (const f of fs.readdirSync(out)) if (/^out_/.test(f)) fs.rmSync(out + f, { force: true, recursive: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-af-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'companion', aiOnCards: false, wordAudio: false, pitchAudio: 'off', dupCheck: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'autofix.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 3);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  // a stand-in dictionary: 台詞 only as せりふ, 行動 as こうどう
  await v(() => {
    const D = { 台詞: ['せりふ', 'words; speech'], 行動: ['こうどう', 'action; conduct'] };
    DictDB.lookup = async keys => keys.filter(k => D[k]).map(k => ({ e: k, r: D[k][0], kind: 'en', g: [D[k][1]], dict: 'Test' }));
  });
  const read = (i, re) => v(([i, re]) => wordsFor(i).filter(w => new RegExp(re).test(w.surface)).map(w => w.surface + '=' + JP.kataToHira(w.reading)).join(), [i, re]);
  console.log('  line 1 before:', await read(0, '台詞|行動'));
  const card = (i, re, extra = {}) => v(async ([i, re, extra]) => { const ws = wordsFor(i); const idx = ws.findIndex(w => new RegExp(re).test(w.surface));
    return makeCard({ cue: i, idx, w: ws[idx], ...extra }, false, { types: ['cloze'], decks: { cloze: 'Test' } }, { batch: true, force: true }); }, [i, re, extra]);
  const note = () => JSON.parse(fs.readFileSync(out + 'out_note.json', 'utf8'));
  // 1) no breakdown for line 1 (AI answer stubbed as empty): the dictionary fixes 台詞
  await v(() => window.__km.aiCache.set(window.__km.cues[0].text, { translation: 'Your words and actions don\'t match.', literal: '', chunks: [], nuance: '', readings: [] }));
  const before = await read(0, '台詞');
  const r1 = await card(0, '台詞');
  const n1 = note();
  console.log('  sentence:', n1.fields.Sentence.slice(0, 200));
  check('kuromoji read it wrong to begin with', /だいし/.test(before), before);
  check('card made', r1 && r1.ok, JSON.stringify(r1));
  check('card sentence furigana せりふ', /せりふ/.test(n1.fields.Sentence) && !/だいし/.test(n1.fields.Sentence));
  check('cloze text furigana せりふ', /せりふ/.test(n1.fields.Text) && !/だいし/.test(n1.fields.Text));
  check('Reading field せりふ', n1.fields.Reading === 'せりふ', n1.fields.Reading);
  check('subtitle line fixed too (this line only)', (await read(0, '台詞')) === '台詞=せりふ' && (await read(2, '台詞')) !== '台詞=せりふ', await read(0, '台詞') + ' / ' + await read(2, '台詞'));
  check('saved as a line fix', await v(async () => (await chrome.storage.local.get('wordFixes')).wordFixes.lines['おまえ台詞と行動が一致してねえぞ']['台詞'].reading === 'せりふ'));
  check('words the dictionary agrees with stay as they are', (await read(0, '行動')) === '行動=こうどう');
  // 2) the breakdown reads a chunk differently (行った: line おこなった, chunk alone いった): the card uses いった
  await v(() => window.__km.aiCache.set(window.__km.cues[1].text, { translation: 'Yeah, I went too.', literal: '', chunks: [{ chunk: 'うんうん', meaning: 'yeah yeah', explanation: '' }, { chunk: 'あたしも', meaning: 'me too', explanation: '' }, { chunk: '行った', meaning: 'went', explanation: '' }], nuance: '', readings: [] }));
  console.log('  line 2 before:', await read(1, '行'));
  const r2 = await card(1, '行');
  const n2 = note();
  check('breakdown fix: card furigana いった', r2 && r2.ok && /<rt>い<\/rt><\/ruby>った/.test(n2.fields.Sentence) && !/おこな/.test(n2.fields.Sentence), n2.fields.Sentence.slice(0, 160));
  check('breakdown fix keeps the dictionary form 行く', await v(() => { const w = wordsFor(1).find(w => w.surface === '行った'); return w && w.base === '行く' && JP.kataToHira(w.baseReading) === 'いく'; }));
  // 3) the setting turns it off
  await v(async () => { window.__km.settings.autoFixReadings = false; });
  const r3 = await card(2, '台詞');
  check('off in Settings: line left as it was', r3 && r3.ok && /だいし/.test(note().fields.Sentence) && (await read(2, '台詞')) === '台詞=だいし');
  check('option in Settings → Cards', await v(() => !!document.querySelector('[name=autoFixReadings]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
