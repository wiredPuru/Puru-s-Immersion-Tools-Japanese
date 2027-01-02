// 0.67.0: the word pop-up closes by itself once the mouse has been off the word and the pop-up for popupAway s
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-pa-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', popupDelay: 0.2 } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x !== '' ? ' | ' + x : ''));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  await page.evaluate(() => { const v = document.getElementById('video'); v.muted = true; v.pause(); v.currentTime = 1.5; }); await page.waitForTimeout(500);
  const open = () => page.evaluate(() => !document.getElementById('popup').hidden);
  const paused = () => page.evaluate(() => document.getElementById('video').paused);
  const set = o => page.evaluate(x => Object.assign(window.__km.settings, x), o);
  const word = '#subLine .w >> nth=0';
  const show = async () => { await page.hover(word); await page.waitForFunction(() => !document.getElementById('popup').hidden, null, { timeout: 5000 }); };
  // ms from now until it closes, measured in the page (mouse moves here can lag)
  const closesIn = max => page.evaluate(m => new Promise(r => { const t = performance.now(), i = setInterval(() => { const d = performance.now() - t; if (document.getElementById('popup').hidden) { clearInterval(i); r(d); } else if (d > m) { clearInterval(i); r(-1); } }, 20); }), max);

  check('defaults: by itself, 1.5 s', await page.evaluate(() => { const s = window.__km.settings; return s.popupClose === 'away' && s.popupAway === 1.5; }));
  await show();
  check('stays while on the word', await closesIn(2200) === -1);
  await page.hover('#popup .pp-word'); await page.waitForTimeout(100);
  check('crossing the gap keeps it open', await open());
  check('stays while on the pop-up', await closesIn(2200) === -1);
  await page.mouse.move(5, 300); let ms = await closesIn(4000);
  check('closes about 1.5 s after leaving', ms > 900 && ms < 1900, Math.round(ms));
  // leaving for a moment and coming back starts the wait again
  // (mouse moves lag up to ~1 s headless, so a longer time here)
  await set({ popupAway: 4 });
  await show(); await page.mouse.move(5, 300); await page.waitForTimeout(700); await page.hover('#popup .pp-word');
  check('coming back in time keeps it', await closesIn(4500) === -1);
  await set({ popupAway: 1.5 });
  // the video hovering paused plays on
  await page.keyboard.press('Escape'); await page.mouse.move(5, 300);
  await page.evaluate(() => { const v = document.getElementById('video'); v.currentTime = 1.2; v.playbackRate = 0.1; return v.play(); });
  await show(); check('hover pauses the video', await paused());
  await page.mouse.move(5, 300); await closesIn(4000); await page.waitForTimeout(150);
  check('the video plays on after it closes', !(await open()) && !(await paused()));
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.playbackRate = 1; v.currentTime = 1.5; }); await page.waitForTimeout(400);
  // a dialog on top: it waits
  await show(); await page.click('#ppChoose'); await page.mouse.move(5, 300);
  check('stays while a dialog is open', await closesIn(2200) === -1);
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  check('then closes', (await closesIn(4000)) > 0);
  // opened by itself (prime + i+1): only after the mouse has been on it
  await page.evaluate(() => { const el = document.querySelector('#subLine .w'), c = +el.dataset.c; window.__km.mine = { ...window.__km.mine, lines: { [c]: { unk: new Map([['x', +el.dataset.w]]) } } }; primePopup(c); });
  await page.waitForFunction(() => !document.getElementById('popup').hidden);
  check('opened by prime: waits for you', await closesIn(2200) === -1);
  await page.hover('#popup .pp-word'); await page.waitForTimeout(250); await page.mouse.move(5, 300);
  check('opened by prime: closes after you leave it', (await closesIn(4000)) > 0);
  // the old way
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 1.5; }); await page.waitForTimeout(400); // closing let it play on
  await set({ popupClose: 'click' }); await show(); await page.mouse.move(5, 300);
  check('"only when you click": stays', await closesIn(2500) === -1);
  await page.mouse.click(300, 300); await page.waitForTimeout(150);
  check('"only when you click": a click closes it', !(await open()));
  // Settings › Player
  await page.evaluate(() => document.getElementById('video').pause());
  await page.click('#btnSettings'); await page.waitForTimeout(200);
  check('both settings are in Settings', await page.evaluate(() => document.querySelector('[name=popupClose]').value === 'click' && +document.querySelector('[name=popupAway]').value === 1.5));
  for (const [w, h] of [[1300, 820], [1024, 600]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => { const t = [...document.querySelectorAll('#dlgSettings button')].find(b => b.textContent.trim() === 'Player'); if (t) t.click(); document.querySelector('[name=popupClose]').scrollIntoView({ block: 'center' }); });
    await page.waitForTimeout(400); await page.screenshot({ path: `${out}shot_popaway_${w}.png` });
  }
  await page.selectOption('[name=popupClose]', 'away');
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
