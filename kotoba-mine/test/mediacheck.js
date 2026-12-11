// 0.31.6: Settings → Cards "Check card audio + pictures in Anki". FRESH node test/servers.js first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs'), path = require('path');
for (const f of fs.readdirSync(__dirname)) if (f.startsWith('out_kotobamine_')) fs.rmSync(__dirname + '/' + f);
const EXT = path.join(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-mc-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await v(async () => {
    await Anki.storeMedia('kotobamine_1.mp3', btoa('x')); await Anki.storeMedia('kotobamine_1.jpg', btoa('x'));
    await Anki.invoke('addNote', { note: { deckName: 'D', modelName: 'Kotoba Mine Cloze', fields: { Word: '猫', Audio: '[sound:kotobamine_1.mp3]', Picture: '<img src="kotobamine_1.jpg">' }, tags: [] } });
    document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('dlgSettings').showModal();
  });
  const run = async () => { await v(() => document.getElementById('setCheckMedia').click()); await page.waitForFunction(() => !/Checking/.test(document.getElementById('setCheckMediaMsg').textContent)); return page.textContent('#setCheckMediaMsg'); };
  let m = await run(); console.log('  ', m.slice(0, 120));
  check('all files present → points to media sync', /All 2 audio and picture files/.test(m) && /Synchronize audio and images too/.test(m));
  await v(() => Anki.invoke('addNote', { note: { deckName: 'D', modelName: 'Kotoba Mine Cloze', fields: { Word: '犬', Audio: '[sound:kotobamine_2.mp3]' }, tags: [] } }));
  m = await run(); console.log('  ', m.slice(0, 120));
  check('a missing file is named', /1 of 3 .*missing.*kotobamine_2\.mp3/.test(m));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
