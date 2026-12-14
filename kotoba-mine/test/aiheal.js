// 0.37.2: the companion heals itself — a stuck or sleeping companion tab is reloaded and the request retried;
// if that fails too, the AI status turns red with a Reconnect button (no more "connected" while it isn't).
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-aiheal-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false, aiTimeoutMs: 4000 } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.settings && window.__km.settings.aiTimeoutMs === 4000);
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const ask = () => v(async () => { try { return await AI.ask('Reply with the single word OK.'); } catch (e) { return 'ERR ' + e.message + (e.needsReconnect ? ' [reconnect]' : ''); } });
  check('normal ask works', await ask() === 'OK');
  const pong = await v(async () => { const st = await AI.ensureCompanion(false); return st; });
  check('companion tab kept awake (not discardable)', await v(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1:8766/*' }))[0].autoDiscardable === false));

  // 1. the page gets stuck (lost its link to Claude): reloaded and asked again by itself
  await comp.evaluate(() => { window.__hang = true; });
  const t0 = Date.now(); const a1 = await ask();
  check('stuck companion: reloaded and answered without you doing anything', a1 === 'OK', a1 + ' in ' + (Date.now() - t0) + ' ms');
  check('status still green', await v(async () => { await checkAI(); return STATUS.ai.s; }) === 'ok');

  // 2. Chrome put the tab to sleep: woken up
  await v(async () => { const t = (await chrome.tabs.query({ url: 'http://127.0.0.1:8766/*' }))[0]; await chrome.tabs.update(t.id, { autoDiscardable: true }); await chrome.tabs.discard(t.id).catch(() => {}); });
  const a2 = await ask();
  check('sleeping (discarded) tab: reloaded and answered', a2 === 'OK', a2);

  // 3. stays broken after the reload: red status + Reconnect, then Reconnect fixes it
  const compPage = () => ctx.pages().find(p => /8766/.test(p.url()));
  await compPage().evaluate(() => localStorage.setItem('km-test-hang', '1'));
  const a3 = await ask();
  check('still broken: clear error with Reconnect', /^ERR/.test(a3) && /\[reconnect\]/.test(a3), a3);
  await v(() => checkAI()); await page.waitForTimeout(300);
  const st = await v(() => STATUS.ai);
  check('AI status is red "stopped answering", not "connected"', st.s === 'bad' && /stopped answering/.test(st.t), JSON.stringify(st));
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('statusChip').click(); });
  await page.waitForSelector('#statusPanel [data-sp="aire"]');
  check('status panel has Reconnect', true);
  await compPage().evaluate(() => localStorage.removeItem('km-test-hang'));
  await page.click('#statusPanel [data-sp="aire"]');
  await page.waitForFunction(() => STATUS.ai.s === 'ok', null, { timeout: 30000 }).catch(() => {});
  check('Reconnect: reloads the companion, green again', await v(() => STATUS.ai.s) === 'ok', JSON.stringify(await v(() => STATUS.ai)));
  check('asks work again', await ask() === 'OK');
  check('no page errors', !errors.length, errors.join('\n').slice(0, 500));
  await ctx.close();
})();
