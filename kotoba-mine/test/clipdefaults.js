// 0.33.6: changes in the Episode → clips window are the defaults next time; "Hard-coded subs" label.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-clipdef-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  const url = `chrome-extension://${sw.url().split('/')[2]}/player.html`;
  await page.goto(url);
  await page.evaluate(() => chrome.storage.local.set({ settings: { autoBreakdownAI: false } }));
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const open = async () => {
    await page.goto(url); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
    await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
    await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
    await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); });
    await v(() => openClips()); await page.waitForSelector('#dlgClips[open]');
  };
  await open();
  check('label says Hard-coded subs', /Hard-coded subs/.test(await page.textContent('#clipVOpts')));
  await page.uncheck('#clipCards'); await page.check('#clipVideo'); await page.check('#clipSoft'); await page.uncheck('#clipAudio');
  await page.selectOption('#clipBurn', 'none'); await page.selectOption('#clipSize', '720'); await page.selectOption('#clipHow', 'browser');
  await page.fill('#clipN', '6'); await page.dispatchEvent('#clipN', 'change');
  await page.fill('#clipDeckRoot', 'Mining::My Clips'); await page.dispatchEvent('#clipDeckRoot', 'change');
  await page.waitForTimeout(300);
  await open(); // page reloaded, window opened again
  const got = await v(() => ({ cards: clipCards.checked, video: clipVideo.checked, soft: clipSoft.checked, audio: clipAudio.checked, burn: clipBurn.value, size: clipSize.value, how: clipHow.value, deck: clipDeckRoot.value, n: S.settings.clipLines }));
  check('choices come back after reload', !got.cards && got.video && got.soft && !got.audio && got.burn === 'none' && got.size === '720' && got.how === 'browser' && got.deck === 'Mining::My Clips' && got.n === 6, JSON.stringify(got));
  check('no page errors', !errors.length, errors.join('\n').slice(0, 400));
  await ctx.close();
})();
