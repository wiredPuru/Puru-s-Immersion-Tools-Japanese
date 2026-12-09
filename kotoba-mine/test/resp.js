const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const EXT = require('path').join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-resp-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const mock = fs.readFileSync(out + 'migaku_mock.html', 'utf8');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  const errors = [];
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  await page.evaluate(() => { document.getElementById('names').textContent = '[MTBB] K-ON! - 13 (BD 1080p) [0F0757EA].mkv · [anime4life.] K-ON! 13 (BD1080p) long name.ja.srt'; });
  for (const w of [1700, 1300, 1100, 950, 800, 640]) {
    await page.setViewportSize({ width: w, height: 760 });
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => { const b = document.getElementById('bar'); return { over: b.scrollWidth - b.clientWidth, cls: b.className, menu: [...document.getElementById('moreMenu').children].map(e => e.id) }; });
    console.log(w, JSON.stringify(r));
    await page.screenshot({ path: out + `shot_resp_${w}.png`, clip: { x: 0, y: 0, width: w, height: 140 } });
  }
  // full screen
  await page.keyboard.press('f'); await page.waitForTimeout(500);
  console.log('fs:', await page.evaluate(() => [!!document.fullscreenElement, document.body.classList.contains('fs'), getComputedStyle(document.getElementById('bar')).display]));
  await page.keyboard.press('Escape'); await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await page.waitForTimeout(400);
  console.log('fs after:', await page.evaluate(() => document.body.classList.contains('fs')));
  await page.click('#btnMore'); await page.waitForTimeout(200);
  await page.screenshot({ path: out + 'shot_resp_menu.png' });
  await page.click('#btnSettings'); await page.waitForTimeout(300);
  console.log('settings open:', await page.$eval('#dlgSettings', d => d.open));
  console.log('errors:', errors);
  await ctx.close();
})();
