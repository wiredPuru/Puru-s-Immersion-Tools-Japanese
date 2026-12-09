const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const EXT = require('path').join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-bc-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.evaluate(() => { document.getElementById('names').textContent = '[MTBB] K-ON! - 13 (BD 1080p) [0F0757EA].mkv · [anime4life.] K-ON! 13 (BD1080p) long name.ja.srt'; });
  for (const w of [1290, 760, 560, 1290]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(500);
    const r0 = await page.evaluate(() => window.__km.fitRuns); await page.waitForTimeout(1000);
    const r1 = await page.evaluate(() => window.__km.fitRuns);
    const order = await page.$$eval('#bar > *', es => es.filter(e => !e.hidden).map(e => e.id || e.className));
    console.log(w, await page.evaluate(() => { const b = document.getElementById('bar'); return [b.className, b.scrollWidth, b.clientWidth, window.__km.fitRuns]; }), 'fitRuns idle 1s:', r1 - r0, 'order:', order.join(','), 'menu:', await page.$$eval('#moreMenu > *', es => es.map(e => e.id)).then(a => a.join(',')));
    // slow human-like click on Settings (in bar or menu)
    const inMenu = await page.$eval('#btnSettings', e => e.parentNode.id === 'moreMenu');
    if (inMenu) { await page.click('#btnMore'); await page.waitForTimeout(200); }
    const b = await page.$('#btnSettings'); const box = await b.boundingBox();
    await page.mouse.move(box.x + 10, box.y + 10); await page.waitForTimeout(150); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up();
    await page.waitForTimeout(300);
    console.log('  settings opened:', await page.$eval('#dlgSettings', d => d.open));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  }
  console.log('errors', errors);
  await ctx.close();
})();
