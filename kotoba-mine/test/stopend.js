// 0.29.4: S toggles stop-at-the-end-of-every-line, with a subtle blinking dot (hideable)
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
  const st = () => v(() => ({ p: document.getElementById('video').paused, t: +document.getElementById('video').currentTime.toFixed(2), dot: !document.getElementById('stopDot').hidden }));
  // line 2 is 4.0–6.2 s, line 3 7.0–9.2 s; start in line 2 and press S
  await v(() => { const vd = document.getElementById('video'); vd.muted = true; vd.currentTime = 4.5; vd.play(); }); await page.waitForTimeout(300);
  await page.keyboard.press('s'); await page.waitForTimeout(300);
  check('dot shows while on', (await st()).dot);
  await page.waitForTimeout(2600);
  let a = await st();
  check('paused at the end of line 2', a.p && a.t > 6.0 && a.t <= 6.2, a.t);
  check('subtitle still showing', /学校/.test(await page.textContent('#subLine')));
  // play again: goes on and stops at the end of line 3 too (it's a toggle)
  await v(() => document.getElementById('video').play()); await page.waitForTimeout(3600);
  a = await st();
  check('still on: stops at the end of the next line', a.p && a.t > 9.0 && a.t <= 9.2, a.t);
  // replaying the same line (↓) stops at its end again
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(2800);
  a = await st();
  check('replay stops at the end again', a.p && a.t > 9.0 && a.t <= 9.2, a.t);
  // S again = off: plays straight through, dot gone
  await page.keyboard.press('s'); await page.waitForTimeout(200);
  check('dot gone when off', !(await st()).dot);
  await v(() => { const vd = document.getElementById('video'); vd.currentTime = 10.2; vd.play(); }); await page.waitForTimeout(2800);
  a = await st();
  check('off: plays past the line end', !a.p && a.t > 12.4, a.t);
  // the dot can be hidden in Settings
  await v(() => { window.__km.settings.stopDot = false; }); await page.keyboard.press('s'); await page.waitForTimeout(200);
  check('dot hidden by the setting, mode still on', !(await st()).dot && await v(() => !!window.__km.stopMode));
  await page.keyboard.press('s'); await v(() => document.getElementById('video').pause());
  // listed in the hotkey editor
  await page.keyboard.press('?'); await page.waitForTimeout(300);
  check('in the hotkey list', /Stop at the end of every line/.test(await v(() => document.body.innerText)));
  await page.keyboard.press('Escape'); await page.click('#btnSettings'); await page.waitForTimeout(200);
  check('dot option in Settings', await v(() => !!document.querySelector('[name=stopDot]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
