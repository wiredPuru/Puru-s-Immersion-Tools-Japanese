// 0.32.5: Settings keeps the same size and place on every tab, and a dragged dialog's title bar never leaves the window
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-sf-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.click('#btnSettings'); await page.waitForTimeout(300);
  const rect = () => v(() => { const r = document.getElementById('dlgSettings').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); });
  const tabs = await v(() => [...document.querySelectorAll('#setTabs .set-tab')].map(b => b.textContent));
  const seen = new Set();
  for (let k = 0; k < tabs.length; k++) { await page.click(`#setTabs .set-tab >> nth=${k}`); await page.waitForTimeout(120); seen.add(await rect()); }
  check(`same size and place on all ${tabs.length} tabs`, seen.size === 1 && tabs.length > 3, [...seen].join(' | '));
  const h = await v(() => { const r = document.querySelector('#dlgSettings h2').getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; });
  await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(-600, 300, { steps: 8 }); await page.mouse.up();
  const hr = () => v(() => { const r = document.querySelector('#dlgSettings h2').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
  let r = await hr();
  check('dragged far left: title bar still fully in the window', r.l >= 0 && r.r <= 1300, JSON.stringify(r));
  await page.mouse.move(r.l + 10, (r.t + r.b) / 2); await page.mouse.down(); await page.mouse.move(r.l + 410, 200, { steps: 8 }); await page.mouse.up();
  r = await hr();
  check('and can be dragged back', r.l > 300, JSON.stringify(r));
  await page.mouse.move(r.l + 10, (r.t + r.b) / 2); await page.mouse.down(); await page.mouse.move(2000, -500, { steps: 8 }); await page.mouse.up();
  r = await hr();
  check('dragged up-right: title bar stays inside', r.t >= 0 && r.r <= 1300, JSON.stringify(r));
  await page.setViewportSize({ width: 700, height: 600 }); await page.waitForTimeout(300);
  r = await hr();
  check('window shrinks: title bar pulled back inside', r.t >= 0 && r.r <= 700 && r.l >= 0, JSON.stringify(r));
  await page.setViewportSize({ width: 1300, height: 820 });
  await v(() => document.querySelector('#dlgSettings h2').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  await page.click('#setTabs .set-tab >> text=Subtitles'); await page.waitForTimeout(200);
  const a = await rect();
  await page.click('#setTabs .set-tab >> nth=0'); await page.waitForTimeout(200);
  check('Subtitles tab no longer moves or shrinks the window', a === await rect(), a + ' vs ' + await rect());
  // 0.49.5: scrolled down, then the window resizes / Settings reopens: it used to slide to the bottom with the title hidden
  await v(() => document.querySelector('#dlgSettings h2').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  const t0 = (await v(() => document.getElementById('dlgSettings').getBoundingClientRect().top));
  for (let i = 0; i < 3; i++) {
    await v(() => document.getElementById('settingsForm').scrollTop = 500); await page.waitForTimeout(80);
    await page.setViewportSize({ width: 1300, height: 820 - i * 7 }); await page.waitForTimeout(200);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    await page.click('#btnSettings'); await page.waitForTimeout(300);
  }
  const t1 = await v(() => document.getElementById('dlgSettings').getBoundingClientRect().top);
  check('scrolled + resized + reopened 3 times: Settings stays where it was', Math.abs(t1 - t0) < 12, t0 + ' → ' + t1);
  await v(() => document.getElementById('settingsForm').scrollTop = 500); await page.waitForTimeout(100);
  const vis = await v(() => { const h = document.querySelector('#dlgSettings h2').getBoundingClientRect(), f = document.getElementById('settingsForm').getBoundingClientRect(); return { ok: h.top >= f.top - 1 && h.bottom <= f.bottom, top: h.top, ftop: f.top, hit: document.elementFromPoint(h.left + 10, (h.top + h.bottom) / 2) === document.querySelector('#dlgSettings h2') }; });
  check('scrolled down: the title is still showing and can be grabbed', vis.ok && vis.hit, JSON.stringify(vis));
  await page.screenshot({ path: out + 'shot_settings_scrolled.png' });
  r = await hr();
  await page.mouse.move(r.l + 10, (r.t + r.b) / 2); await page.mouse.down(); await page.mouse.move(r.l + 10, 2000, { steps: 8 }); await page.mouse.up();
  const whole = await v(() => { const r = document.getElementById('dlgSettings').getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, H: innerHeight }; });
  check('dragged far down: the whole Settings window stays on screen', whole.b <= whole.H && whole.t >= 0, JSON.stringify(whole));
  await page.screenshot({ path: out + 'shot_settings_dragdown.png' });
  r = await hr();
  await page.mouse.move(r.l + 10, (r.t + r.b) / 2); await page.mouse.down(); await page.mouse.move(r.l + 10, 40, { steps: 8 }); await page.mouse.up();
  r = await hr();
  check('and drags back up', r.t < 200, JSON.stringify(r));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
