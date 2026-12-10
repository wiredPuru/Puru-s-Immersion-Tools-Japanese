// 0.29.5: Episode → clips can also make word cards for each clip's new words, in "<clip deck> · Words"
// Run a FRESH `node test/servers.js` first (mock AnkiConnect :8765 + stub companion :8766).
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
for (const f of fs.readdirSync(out)) if (/^out_/.test(f)) fs.rmSync(out + f, { force: true, recursive: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-cw-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  // one new word per line (its first content word); lines 1 and 6 share the same "new word" key, so the second is skipped
  const plan = await v(() => { const S = window.__km; const lines = S.cues.map((c, i) => { const ws = wordsFor(i) || []; const k = ws.findIndex(w => w.isContent); return { i, unk: new Map(k >= 0 ? [[i === 6 ? wordKey(ws[k]) + '' : wordKey(ws[k]), k]] : []) }; });
    lines[6].unk = new Map([[[...lines[1].unk.keys()][0], [...lines[6].unk.values()][0]]]);
    S.mine = { lines, knownLines: new Set(), i1: new Set(lines.map((l, i) => i)), list: [] }; return lines.map(l => [...l.unk.keys()][0]); });
  console.log('  new words:', plan.join(' '));
  await page.click('.tab[data-tab=library]'); await page.waitForSelector('#libClips'); await page.click('#libClips'); await page.waitForTimeout(400);
  check('word option in the dialog, off by default', await v(() => !!document.getElementById('clipWords') && !document.getElementById('clipWords').checked));
  await page.fill('#clipN', '4'); await page.keyboard.press('Tab'); await page.waitForTimeout(400);
  await page.click('#clipNone'); await page.check('#clipList .clip-row[data-key] >> nth=0'); await page.check('#clipList .clip-row[data-key] >> nth=1');
  await page.uncheck('#clipCards'); await page.uncheck('#clipAudio'); await page.check('#clipWords');
  await page.screenshot({ path: out + 'shot_clipwords.png' });
  await page.click('#clipGo');
  await page.waitForFunction(() => !window.__km.clipRun, null, { timeout: 180000 });
  console.log('  msg:', await page.textContent('#clipMsg'));
  const notes = fs.existsSync(out + 'out_notes.jsonl') ? fs.readFileSync(out + 'out_notes.jsonl', 'utf8').trim().split('\n').map(JSON.parse) : [];
  const decks = notes.map(n => n.deckName);
  console.log('  decks:', [...new Set(decks)].join(' | '), '| models:', [...new Set(notes.map(n => n.modelName))].join(', '));
  check('word cards only (line cards off): 7 notes (8 lines, one word repeats)', notes.length === 7, notes.length);
  check('word decks sit beside the clip decks', decks.every(d => / · Words$/.test(d)) && decks.some(d => /Clip 01 · Words$/.test(d)) && decks.some(d => /Clip 02 · Words$/.test(d)));
  check('word card type', notes.every(n => n.modelName === 'Kotoba Mine Word'));
  check('summary says how many', /7 word cards/.test(await page.textContent('#clipMsg')));
  check('option also in Settings → Clips', await v(() => !!document.querySelector('[name=clipWords]') && !!document.querySelector('[name=clipWordType]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
