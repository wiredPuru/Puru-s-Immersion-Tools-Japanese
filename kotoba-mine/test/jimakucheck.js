// 0.20.0 quick Jimaku check: start-screen box, search as you type, file counts, #jimaku= link, address bar keyword.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-jc-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const seen = [];
  const SHOWS = [{ id: 42, name: 'Sousou no Frieren', english_name: "Frieren: Beyond Journey's End", japanese_name: '葬送のフリーレン' }, { id: 43, name: 'Frieren Mini', english_name: 'Frieren Mini Anime', japanese_name: '' }];
  await ctx.route('https://jimaku.cc/**', r => {
    const u = r.request().url(); seen.push(u.replace('https://jimaku.cc', ''));
    if (u.includes('/api/entries/search')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(/query=fri/i.test(u) ? SHOWS : []) });
    if (u.includes('/api/entries/42/files')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Array.from({ length: 28 }, (_, i) => ({ name: `Frieren - ${String(i + 1).padStart(2, '0')}.ja.srt`, url: 'x', size: 4000 }))) });
    if (u.includes('/api/entries/43/files')) return r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    r.fulfill({ status: 404, body: '' });
  });
  await sw.evaluate(() => chrome.storage.local.set({ jimakuKey: 'JKEY' }));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  console.log('start-screen box visible:', await page.isVisible('#jmCheckQ'));
  await page.fill('#jmCheckQ', 'frieren'); await page.press('#jmCheckQ', 'Enter');
  await page.waitForSelector('[data-entry]'); await page.waitForFunction(() => document.querySelectorAll('.ss-count.yes, .ss-count.no').length === 2);
  console.log('msg:', await page.textContent('#ssMsg'));
  console.log('rows:', await page.$$eval('[data-entry]', es => es.map(e => e.innerText.replace(/\s+/g, ' '))));
  await page.screenshot({ path: out + 'shot_jimakucheck.png' });
  // typing a new name searches by itself
  await page.fill('#ssQ', 'zzz nothing'); await page.waitForTimeout(900);
  console.log('typed (no Enter):', await page.textContent('#ssMsg'));
  // address bar result link → player opens with the dialog
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errors.push(e.message));
  await p2.goto(`chrome-extension://${id}/player.html#jimaku=${encodeURIComponent('frieren')}`);
  await p2.waitForSelector('#dlgSubSearch[open] [data-entry]', { timeout: 15000 });
  console.log('#jimaku= link:', await p2.inputValue('#ssQ'), (await p2.$$('[data-entry]')).length, 'shows; hash cleared:', await p2.evaluate(() => location.hash === ''));
  console.log('manifest omnibox:', JSON.stringify(await sw.evaluate(() => chrome.runtime.getManifest().omnibox)));
  console.log('requests:', seen.length, seen.slice(0, 6));
  console.log('errors', errors);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
