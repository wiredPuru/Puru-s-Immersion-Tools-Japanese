// 0.53.0 (his report, after 0.50.1: "AI keeps disconnecting… I have to refresh the page and hit Connect again").
// The companion page connects by itself after every load (no saved "connected" flag); a reload under a question
// (a new artifact version) only means asking again; a page that needs his OK is brought to the front and the
// question goes on after his click; every drop is in the AI log.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-aireconnect-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  // a fresh companion page, never Connected by hand, with no saved flag
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html');
  await comp.evaluate(() => localStorage.clear()); await comp.reload();
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent), null, { timeout: 10000 }).catch(() => {});
  check('companion connects by itself on load (no Connect press, nothing saved)', /Connected/.test(await comp.textContent('#status')) && await comp.isHidden('#connBanner'), await comp.textContent('#status'));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.settings && window.__km.settings.companionUrl);
  const v = (js, a) => page.evaluate(js, a);
  const compPage = () => ctx.pages().find(p => /8766/.test(p.url()));
  const ask = p => v(async p => { try { return await AI.ask(p || 'Reply with the single word OK.'); } catch (e) { return 'ERR ' + e.message; } }, p);
  const activeIsCompanion = () => v(async () => /8766/.test(((await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0] || {}).url || ''));
  check('asks work without ever pressing Connect', await ask() === 'OK');

  // 1. a new artifact version reloads the page while a breakdown is running: asked again, answered, logged
  await compPage().evaluate(() => localStorage.setItem('km-test-serial', '5000'));
  const t0 = Date.now(); const bd = ask('TARGET: 雨だ');
  await page.waitForTimeout(2500);
  await compPage().reload(); // what claude.ai does to an open page when the artifact is republished
  const bdR = await bd;
  check('page reloaded under a question (new version): asked again and answered', !/^ERR/.test(bdR), String(bdR).slice(0, 50) + ' in ' + (Date.now() - t0) + ' ms');
  await compPage().evaluate(() => localStorage.removeItem('km-test-serial'));
  await v(() => checkAI()); await page.waitForTimeout(300);
  check('status green after that reload (no Connect needed)', await v(() => STATUS.ai.s) === 'ok', JSON.stringify(await v(() => STATUS.ai)));

  // 2. Claude refuses until he clicks (permission per page): the companion comes to the front, his click → answered
  await compPage().evaluate(() => localStorage.setItem('km-test-consent', 'refuse'));
  await compPage().reload(); await compPage().waitForFunction(() => !document.getElementById('connBanner').hidden, null, { timeout: 8000 }).catch(() => {});
  check('refused page shows its Connect banner', await compPage().isVisible('#connect'));
  await page.bringToFront();
  const a2 = ask();
  let shown = false; for (let i = 0; i < 20 && !shown; i++) { await page.waitForTimeout(500); shown = await activeIsCompanion(); }
  check('asking: the companion tab is brought to the front for his click', shown);
  await compPage().click('#connect');
  const r2 = await a2;
  check('after his one click the question goes on by itself', r2 === 'OK', r2);
  check('and the player tab is in front again', !(await activeIsCompanion()));

  // 3. the permission prompt can't be seen (first question just hangs): same, after 10 s
  await compPage().evaluate(() => localStorage.setItem('km-test-consent', 'hidden'));
  await compPage().reload(); await page.bringToFront();
  const t3 = Date.now(); const a3 = ask();
  shown = false; for (let i = 0; i < 40 && !shown; i++) { await page.waitForTimeout(500); shown = await activeIsCompanion(); }
  check('waiting page (hidden prompt): brought to the front', shown, Math.round((Date.now() - t3) / 1000) + ' s');
  await compPage().click('#connect');
  const r3 = await a3;
  check('his click: answered', r3 === 'OK', r3);
  await compPage().evaluate(() => localStorage.removeItem('km-test-consent'));

  // 4. claude.use('sample') gave nothing after a load: reloaded by itself
  await compPage().evaluate(() => localStorage.setItem('km-test-nosample', '1'));
  await compPage().reload(); await page.bringToFront(); await page.waitForTimeout(800);
  for (let i = 0; i < 8; i++) { await v(() => checkAI()); await page.waitForTimeout(700); }
  check('page that could not reach Claude: reloaded, asks work', await ask() === 'OK');

  // 5. the log says what happened
  const log = await v(() => AI.logText());
  for (const [what, re] of [['new-version reload', /reloaded \(not by Kotoba Mine/], ['needs a click', /companion needs a click/], ['connected again', /companion connected again/], ['no claude.use reload', /claude\.use gave nothing/]])
    check('AI log has: ' + what, re.test(log));
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('statusChip').click(); });
  await page.waitForSelector('#statusPanel [data-sp="ailog"]');
  check('status panel has Copy AI log', true);
  await page.waitForTimeout(300);
  await page.screenshot({ path: __dirname + '/shot_ailog.png', clip: await v(() => { const r = document.getElementById('statusPanel').getBoundingClientRect(); return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: r.width + 16, height: r.height + 16 }; }) });
  console.log(log.split('\n').slice(-14).join('\n'));
  check('no page errors', !errors.length, errors.join('\n').slice(0, 500));
  await ctx.close();
})();
