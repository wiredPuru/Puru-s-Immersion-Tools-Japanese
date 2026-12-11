// 0.31.8: nothing in card making waits forever (picture grab, audio, Anki, word audio have time limits). FRESH node test/servers.js first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path'), http = require('http');
const EXT = path.join(__dirname, '../extension');
(async () => {
  const hang = http.createServer(() => {}).listen(8799, '127.0.0.1'); // never answers
  const ctx = await chromium.launchPersistentContext('/tmp/km-st-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.waitForFunction(() => window.__km, null, { timeout: 60000 });
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  let t = Date.now();
  const pic = await v(async () => { window.__km.videoUrl = 'http://127.0.0.1:8799/never.webm'; S.videoUrl = 'http://127.0.0.1:8799/never.webm'; return await frameAt(3); });
  check('picture grab gives up on a video that never loads', pic === null && Date.now() - t < 25000, `${Date.now() - t} ms`);
  t = Date.now();
  const err = await v(async () => { Anki.setUrl('http://127.0.0.1:8799'); try { await Anki.invoke('version'); return 'answered'; } catch (e) { return e.message; } });
  check('Anki call gives up after a minute with a clear message', /didn't answer for a minute/.test(err) && Date.now() - t < 70000, `${Math.round((Date.now() - t) / 1000)} s · ${err.slice(0, 60)}`);
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close(); hang.close();
})();
