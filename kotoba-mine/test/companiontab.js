// 0.63.1 (his report: Helium keeps pinning the tracker / companion page): Kotoba Mine never opens a pinned tab, unpins
// the ones older versions pinned (once), and closes a tab that a tracker send left behind.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), URL0 = 'http://127.0.0.1:8766/companion.html';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ctab-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const tabs = () => sw.evaluate(u => chrome.tabs.query({ url: u + '*' }).then(t => t.map(x => ({ id: x.id, pinned: x.pinned, active: x.active }))), URL0);
  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(u => chrome.storage.local.set({ settings: { companionUrl: u, autoBreakdownAI: false, useHelper: false, trackAutoSync: false } }), URL0); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.settings && window.__km.settings.companionUrl);
  // 1. an AI question with no companion open: a normal tab in the background
  await page.evaluate(() => AI.ensureCompanion(true));
  let t = await tabs();
  check('AI opens the companion unpinned, in the background', t.length === 1 && !t[0].pinned && !t[0].active, JSON.stringify(t));
  // 2. pinned by an older version: unpinned once; pinned by him later: left alone
  const pin = () => sw.evaluate(id => chrome.tabs.update(id, { pinned: true }), t[0].id);
  await pin(); await sw.evaluate(async () => { await chrome.storage.local.remove('companionUnpinned'); await Tracker.tidyTabs(); });
  t = await tabs(); check('a companion tab pinned before the update is unpinned and stays open', t.length === 1 && !t[0].pinned, JSON.stringify(t));
  await pin(); await sw.evaluate(() => Tracker.tidyTabs());
  t = await tabs(); check('one he pins himself afterwards stays pinned', t.length === 1 && t[0].pinned, JSON.stringify(t));
  // 3. a send was cut off: only the tab it opened is closed
  await sw.evaluate(async u => { const x = await chrome.tabs.create({ url: u, active: false }); await new Promise(r => setTimeout(r, 1500)); await chrome.storage.local.set({ trackTab: x.id }); await Tracker.tidyTabs(); }, URL0);
  const left = await tabs();
  check('the tab a cut-off send left behind is closed, the other stays', left.length === 1 && left[0].id === t[0].id, JSON.stringify(left));
  check('nothing left to close remembered', !(await sw.evaluate(async () => (await chrome.storage.local.get('trackTab')).trackTab)));
  await ctx.close();
  process.exit(0);
})().catch(e => { console.log('FAIL crashed | ' + e.message); process.exit(1); });
