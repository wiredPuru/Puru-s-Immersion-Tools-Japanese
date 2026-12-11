// 0.31.9: start-screen "Get set up" for new users: Claude companion on their own account, AnkiConnect link, optional Jimaku/Migaku/folder, quick tour. FRESH node test/servers.js first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-su-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { ankiUrl: 'http://127.0.0.1:8798' } })); await page.reload(); // a new user: no Anki yet
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.waitForTimeout(1500);
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  const txt = await page.textContent('#setup');
  check('checklist shows for a new user', await v(() => !document.getElementById('setup').hidden));
  check('Connect Claude row says it uses their own account', /Connect Claude/.test(txt) && /your own/.test(txt) && !!(await page.$('#setup [data-su=aiopen]')));
  check('AnkiConnect link with the add-on code', /2055492159/.test(txt));
  check('optional rows marked (folder, Jimaku, Migaku)', (txt.match(/optional/g) || []).length === 3 && /Jimaku key/.test(txt));
  check('companion link is the shared default', await v(() => /claude\.ai\/artifact\//.test(window.__km.settings.companionUrl)), await v(() => window.__km.settings.companionUrl));
  await page.click('.su-tour summary');
  const tour = await page.textContent('.su-tour');
  check('quick tour lists the main keys', /Hover a word/.test(tour) && /makes a card/.test(tour) && (await page.$$('.su-tour kbd')).length >= 8);
  await page.click('#setup [data-su=hide]'); await page.waitForTimeout(200);
  check('× hides it', await v(() => document.getElementById('setup').hidden));
  await v(() => { document.getElementById('dlgSettings').showModal(); document.getElementById('setShowSetup').click(); });
  await page.waitForTimeout(500);
  check('Settings → Player brings it back', await v(() => !document.getElementById('setup').hidden && !window.__km.settings.setupDismissed));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
