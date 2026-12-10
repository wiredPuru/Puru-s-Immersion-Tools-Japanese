// 0.29.1: S lets the playing line finish, then pauses on it (S again = keep playing)
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-se-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  await page.mouse.move(5, 5);
  // line 2 is 4.0–6.2 s; start in the middle and press S
  await v(() => { const vd = document.getElementById('video'); vd.muted = true; vd.currentTime = 4.5; vd.play(); }); await page.waitForTimeout(300);
  await page.keyboard.press('s');
  await page.waitForTimeout(3000);
  const st = await v(() => ({ p: document.getElementById('video').paused, t: document.getElementById('video').currentTime }));
  check('paused at the end of the line', st.p && st.t > 6.0 && st.t <= 6.2, st.t.toFixed(2));
  check('subtitle still showing', /学校/.test(await page.textContent('#subLine')));
  // S twice = keep playing
  await v(() => { const vd = document.getElementById('video'); vd.currentTime = 7.3; vd.play(); }); await page.waitForTimeout(300);
  await page.keyboard.press('s'); await page.waitForTimeout(200); await page.keyboard.press('s');
  await page.waitForTimeout(2600);
  const st2 = await v(() => ({ p: document.getElementById('video').paused, t: document.getElementById('video').currentTime }));
  check('S again keeps playing past the line', !st2.p && st2.t > 9.3, st2.t.toFixed(2));
  // between lines: pauses right away
  await v(() => { const vd = document.getElementById('video'); vd.currentTime = 9.5; }); await page.waitForTimeout(200);
  await page.keyboard.press('s'); await page.waitForTimeout(200);
  check('between lines it pauses now', await v(() => document.getElementById('video').paused));
  // listed in the hotkey editor
  await page.keyboard.press('?'); await page.waitForTimeout(300);
  check('in the hotkey list', /Stop at the end of this line/.test(await v(() => document.body.innerText)));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
