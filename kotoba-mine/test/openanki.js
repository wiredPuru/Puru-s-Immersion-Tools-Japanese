// 0.31.2: pop-up "Open in Anki ↗" button when the word already has a card. FRESH node test/servers.js first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs'), path = require('path'); fs.rmSync(__dirname + '/out_browse.log', { force: true });
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-oa-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'xn.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 8);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const x = document.getElementById('video'); x.pause(); x.currentTime = 10.8; });
  await page.waitForTimeout(300); await v(() => { window.__km.lastActive = -2; renderSubtitle(true); }); await page.waitForTimeout(300);
  const hover = async k => { await page.mouse.move(5, 5); await v(() => { hidePopup(); ankiFindCache.clear(); }); await page.waitForTimeout(200);
    const w = (await page.$$('#subLine .w.content'))[k]; await w.hover(); await page.waitForSelector('#popup:not([hidden]) #ppStatus .ps', { timeout: 6000 }); await page.waitForTimeout(800); };
  await hover(0);
  const word = await v(() => window.__km.popupWord.info.word);
  check('no card yet: no Open in Anki button', !(await page.$('#popup .pp-anki')) && /no card yet/.test(await page.textContent('#ppStatus')), await page.textContent('#ppStatus'));
  // a Kotoba Mine note with this word now exists in Anki
  await v(w => Anki.invoke('addNote', { note: { deckName: 'Kotoba Mine', modelName: 'Kotoba Mine Cloze', fields: { Word: w }, tags: [] } }), word);
  await hover(0);
  check('card exists: Open in Anki button shows', !!(await page.$('#popup .pp-anki')), await page.textContent('#ppStatus'));
  await page.click('#popup .pp-anki'); await page.waitForTimeout(500);
  const log = fs.existsSync(out + 'out_browse.log') ? fs.readFileSync(out + 'out_browse.log', 'utf8') : '';
  check('click opens Anki browser on that word', log.includes('Word:' + word), log.trim());
  check('pop-up stays open after the click', await v(() => !document.getElementById('popup').hidden));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
