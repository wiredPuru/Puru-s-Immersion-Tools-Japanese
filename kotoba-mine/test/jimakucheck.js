// 0.20.x quick Jimaku check, without spamming Jimaku:
//  A) Jimaku hands out the whole show list → downloaded once, typing searches it locally (0 requests).
//  B) It doesn't → typing sends nothing, Enter sends one search, the same search again is cached.
// File counts are saved when a show is opened, never fetched just to count.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
const FRIEREN = [{ id: 42, name: 'Sousou no Frieren', english_name: "Frieren: Beyond Journey's End", japanese_name: '葬送のフリーレン' }, { id: 43, name: 'Frieren Mini', english_name: 'Frieren Mini Anime', japanese_name: '' }];
const CATALOG = FRIEREN.concat(Array.from({ length: 300 }, (_, i) => ({ id: 1000 + i, name: 'Show ' + i, english_name: 'Show ' + i, japanese_name: '' })));
async function run(mode) {
  const ctx = await chromium.launchPersistentContext('/tmp/km-jc-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const seen = [];
  await ctx.route('https://jimaku.cc/**', r => {
    const u = r.request().url(); seen.push(u.replace('https://jimaku.cc/api', ''));
    if (u.includes('/entries/search')) {
      const q = new URL(u).searchParams.get('query');
      if (!q) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mode === 'A' ? CATALOG : CATALOG.slice(0, 50)) });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(/fri/i.test(q) ? FRIEREN : []) });
    }
    if (u.includes('/entries/42/files')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Array.from({ length: 28 }, (_, i) => ({ name: `Frieren - ${String(i + 1).padStart(2, '0')}.ja.srt`, url: 'x', size: 4000 }))) });
    r.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await sw.evaluate(() => chrome.storage.local.set({ jimakuKey: 'JKEY' }));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.fill('#jmCheckQ', 'frieren'); await page.press('#jmCheckQ', 'Enter');
  await page.waitForSelector('[data-entry]');
  const n0 = seen.length;
  await page.fill('#ssQ', ''); await page.type('#ssQ', 'sousou no fri', { delay: 60 }); await page.waitForTimeout(600);
  const typed = seen.length - n0;
  console.log(`[${mode}] first search requests:`, seen.slice(0, n0), '| requests while typing 13 letters:', typed, '| rows:', (await page.$$('[data-entry]')).length, '|', await page.textContent('#ssMsg'));
  if (mode === 'B') { const n1 = seen.length; await page.press('#ssQ', 'Enter'); await page.waitForSelector('[data-entry]'); await page.press('#ssQ', 'Enter'); await page.waitForTimeout(400); console.log('[B] Enter twice →', seen.length - n1, 'request(s)'); }
  await page.click('[data-entry="0"]'); await page.waitForSelector('[data-file]');
  await page.click('[data-back]'); await page.waitForSelector('[data-entry]'); await page.waitForTimeout(300);
  console.log(`[${mode}] after opening the show once, its row says:`, await page.$eval('[data-entry="0"] .ss-count', e => e.textContent));
  if (mode === 'A') await page.screenshot({ path: out + 'shot_jimakucheck.png' });
  console.log(`[${mode}] total requests:`, seen.length, 'errors', errors);
  await ctx.close();
}
(async () => { await run('A'); await run('B'); })().catch(e => { console.error(e); process.exit(1); });
