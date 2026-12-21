// 0.53.1 (his log: "status: silent" while the companion page said Connected; refreshing didn't help him either):
// after Kotoba Mine is reloaded/updated, the bridge inside the open companion page is cut off. Kotoba Mine now puts
// it back by itself (no page reload), only one reload at a time, and the page shows live whether Kotoba Mine reaches it.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-aireattach-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1100, height: 700 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html');
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  let page = await ctx.newPage(); const errors = [];
  const open = async () => {
    page.on('pageerror', e => errors.push(e.stack));
      await page.goto(`chrome-extension://${extId}/player.html`); await page.bringToFront();
    await page.waitForFunction(() => window.__km && window.__km.settings && window.__km.settings.companionUrl);
  };
  await page.goto(`chrome-extension://${extId}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } }));
  await open();
  const v = (js, a) => page.evaluate(js, a);
  const ask = () => v(async () => { try { return await AI.ask('Reply with the single word OK.'); } catch (e) { return 'ERR ' + e.message; } });
  check('works before', await ask() === 'OK');
  await comp.waitForTimeout(2500);
  check('companion page says Kotoba Mine is linked', /linked to this page/.test(await comp.textContent('#kmLinkTxt')), await comp.textContent('#kmLinkTxt'));
  const loads0 = +(await comp.evaluate(() => localStorage.getItem('km-test-loads')));

  // the bridge inside the page is cut off (what an update + reload of Kotoba Mine does; simulated: the live copy
  // is marked as replaced by a dead one, so it stops answering)
  await v(async () => { const t = (await chrome.tabs.query({ url: 'http://127.0.0.1:8766/*' }))[0]; await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => { window.__kmBridge = { alive: () => false }; } }); });
  check('bridge cut off: Kotoba Mine gets no answer from the page', await v(async () => { const t = (await chrome.tabs.query({ url: 'http://127.0.0.1:8766/*' }))[0]; try { return !(await chrome.tabs.sendMessage(t.id, { type: 'km-ping' })); } catch { return true; } }));
  const t0 = Date.now(); const a = await ask();
  check('Kotoba Mine reaches the page again by itself', a === 'OK', a + ' in ' + (Date.now() - t0) + ' ms');
  check('without reloading the companion page', +(await comp.evaluate(() => localStorage.getItem('km-test-loads'))) === loads0);
  await comp.waitForTimeout(3000);
  check('companion page says linked', /linked to this page/.test(await comp.textContent('#kmLinkTxt')), await comp.textContent('#kmLinkTxt'));
  // one copy of the bridge answers: a breakdown reaches Claude once, not twice
  await comp.evaluate(() => { window.__tiers = []; });
  await v(async () => { try { await AI.ask('TARGET: 雨だ'); } catch {} });
  check('one live bridge: the question reached Claude once', (await comp.evaluate(() => (window.__tiers || []).filter(t => /TARGET/.test(t[1])).length)) === 1, String(await comp.evaluate(() => (window.__tiers || []).length)));
  const log = await v(() => AI.logText());
  check('AI log says what was found and done', /bridge put back/.test(log), log.split('\n').slice(-4).join(' / '));
  await comp.screenshot({ path: '/tmp/comp_link.png', clip: { x: 0, y: 0, width: 1100, height: 260 } });
  check('no page errors', !errors.length, errors.join('\n').slice(0, 400));
  // Kotoba Mine really reloaded (extensions page): the page says so live, without a refresh
  await v(() => chrome.runtime.reload()).catch(() => {});
  await comp.waitForTimeout(7000);
  check('companion page shows the link was lost (live, no refresh)', /lost its link/.test(await comp.textContent('#kmLinkTxt')), await comp.textContent('#kmLinkTxt'));
  await comp.screenshot({ path: '/tmp/comp_lost.png', clip: { x: 0, y: 0, width: 1100, height: 260 } });
  await ctx.close();
})();
