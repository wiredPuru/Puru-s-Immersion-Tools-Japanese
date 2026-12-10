// 0.29.0: transcript Known / i+1 filter → "Play in a row" plays those lines one after another
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-pr-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', runGap: 0.5 } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 0; v.muted = true; });
  // pretend lines 1, 3, 5 are known and 2 is i+1
  await page.evaluate(() => { const S = window.__km; S.mine = Object.assign(S.mine || {}, { knownLines: new Set([1, 3, 5]), i1: new Set([2]) }); });
  check('button hidden on All lines', await page.evaluate(() => document.getElementById('runWrap').hidden));
  await page.selectOption('#lineFilter', 'known'); await page.waitForTimeout(200);
  check('button shown on Known lines', await page.evaluate(() => !document.getElementById('runWrap').hidden));
  await page.click('#runBtn');
  const played = []; const t0 = Date.now();
  while (Date.now() - t0 < 14000) {
    const st = await page.evaluate(() => { const S = window.__km; const v = document.getElementById('video'); return { run: !!S.run, a: v.paused ? -1 : S.cues.findIndex(c => v.currentTime - S.offset >= c.start && v.currentTime - S.offset <= c.end), btn: document.getElementById('runBtn').textContent }; });
    if (st.a >= 0 && played[played.length - 1] !== st.a) played.push(st.a);
    if (!st.run) break;
    await page.waitForTimeout(100);
  }
  check('played lines 1, 3, 5 in order', played.join() === '1,3,5', played.join());
  check('stops after the last line', await page.evaluate(() => !window.__km.run && document.getElementById('video').paused));
  check('button back to Play', /Play in a row/.test(await page.textContent('#runBtn')));
  // repeat each line twice
  await page.evaluate(() => { window.__km.settings.runRepeat = 2; window.__km.pick = null; const v = document.getElementById('video'); v.currentTime = 0; });
  await page.waitForTimeout(200);
  await page.click('#runBtn'); await page.waitForTimeout(400);
  check('button shows progress', /Stop · 1\/3/.test(await page.textContent('#runBtn')), await page.textContent('#runBtn'));
  await page.waitForTimeout(2600);
  check('repeat: still on the first line after it played once', await page.evaluate(() => window.__km.run && window.__km.run.k === 0));
  // clicking another line stops the run
  await page.evaluate(() => document.querySelector('#transcript .cue[data-i="3"]').click()); await page.waitForTimeout(300);
  check('clicking a line stops it', await page.evaluate(() => !window.__km.run));
  await page.evaluate(() => document.getElementById('video').pause());
  // changing the filter stops it
  await page.click('#runBtn'); await page.waitForTimeout(300);
  await page.selectOption('#lineFilter', 'i1'); await page.waitForTimeout(200);
  check('changing the filter stops it', await page.evaluate(() => !window.__km.run));
  // options menu and Settings
  await page.click('#runOpts summary'); await page.waitForTimeout(200);
  check('options menu shows the gap', await page.evaluate(() => +document.getElementById('runGapIn').value === 0.5));
  await page.screenshot({ path: out + 'shot_playrow.png' });
  await page.fill('#runGapIn', '2'); await page.dispatchEvent('#runGapIn', 'change'); await page.waitForTimeout(200);
  check('gap saved', await page.evaluate(() => window.__km.settings.runGap === 2));
  await page.mouse.click(400, 300); await page.waitForTimeout(100);
  check('menu closes on outside click', await page.evaluate(() => !document.getElementById('runOpts').open));
  await page.click('#btnSettings'); await page.waitForTimeout(200);
  check('same options in Settings', await page.evaluate(() => +document.querySelector('[name=runGap]').value === 2 && !!document.querySelector('[name=runRepeat]') && !!document.querySelector('[name=runLoop]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
