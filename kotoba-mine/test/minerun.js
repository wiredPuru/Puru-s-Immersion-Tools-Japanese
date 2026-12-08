const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-mine-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const mock = fs.readFileSync(out + 'migaku_mock.html', 'utf8');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  const errors = [];
  const mig = await ctx.newPage();
  await mig.goto('https://study.migaku.com/');
  await mig.waitForFunction(() => document.title === 'ready');
  const page = ctx.pages().find(p => p.url().includes('player.html')) || await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('player: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickDict', out + 'en.zip');
  await page.waitForFunction(() => document.getElementById('dictProgress').textContent.includes('Installed'));
  let t0 = Date.now();
  await page.setInputFiles('#pickDict', out + 'jpdb_freq.zip');
  await page.waitForFunction(() => /Installed JPDB/.test(document.getElementById('dictProgress').textContent), null, { timeout: 160000 });
  console.log('freq import', (Date.now() - t0) / 1000, 's:', await page.textContent('#dictProgress'));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.click('#btnSync');
  await page.waitForFunction(() => /Migaku ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 })
    .catch(async e => { console.log('toasts:', await page.textContent('#toasts'), errors); throw e; });
  console.log('sync button:', await page.textContent('#btnSync'), '|', await page.getAttribute('#btnSync', 'title'));
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 4.6; });
  await page.waitForTimeout(600);
  console.log('new in line:', await page.$$eval('#subLine .w.st-new', els => els.map(e => e.textContent)));
  console.log('learning in line:', await page.$$eval('#subLine .w.st-learning', els => els.map(e => e.textContent)));
  await page.click('.tab[data-tab=mine]');
  await page.waitForTimeout(800);
  console.log('mine head:', (await page.textContent('#mineHead')).replace(/\s+/g, ' '));
  console.log('rows:', await page.$$eval('.mine-row', els => els.map(e => e.querySelector('.mr-top').textContent.replace(/\s+/g, ' ') + ' :: ' + e.querySelector('.mr-line').textContent)));
  console.log('i1 transcript rows:', await page.$$eval('#transcript .cue.i1', els => els.map(e => e.dataset.i)));
  await page.screenshot({ path: out + 'shot_mine.png' });
  // hover popup pill
  await page.hover('#subLine .w.st-new >> nth=0');
  await page.waitForSelector('#popup:not([hidden]) .st-pill', { timeout: 5000 }).catch(() => {});
  await page.waitForSelector('#ppFreq .fq', { timeout: 5000 }).catch(() => {});
  console.log('popup freq:', await page.textContent('#ppFreq').catch(() => 'none'));
  console.log('pill:', await page.textContent('#popup .st-pill').catch(() => 'none'));
  await page.mouse.move(5, 400);
  // mined word → learning
  await page.evaluate(() => Migaku.markMined('特徴').then(() => refreshStatus()));
  await page.waitForTimeout(300);
  console.log('after mined, rows:', await page.$$eval('.mine-row .mr-word', els => els.map(e => e.textContent)));
  t0 = Date.now();
  await page.click('.tab[data-tab=level]');
  await page.waitForSelector('#level .lv-big', { timeout: 60000 });
  console.log('level computed in', (Date.now() - t0) / 1000, 's');
  console.log('level:', (await page.textContent('#level .lv-sec')).replace(/\s+/g, ' '));
  await page.waitForTimeout(1500);
  console.log('words:', (await page.$$eval('.lw-row', els => els.slice(0, 8).map(e => e.textContent))).join(' | '));
  console.log('grammar:', (await page.$$eval('.gr-row .gr-top', els => els.slice(0, 8).map(e => e.textContent))).join(' | '));
  await page.click('.lv-recon summary');
  console.log('recon:', (await page.textContent('.lv-recon')).replace(/\s+/g, ' '));
  console.log('sections:', await page.$$eval('#level h4', els => els.map(e => e.textContent)));
  const exBtn = page.locator('#level [data-gex]').first();
  console.log('ex button:', await exBtn.textContent());
  await exBtn.click();
  console.log('ex lines:', await page.$$eval('#level .gr-ex:not([hidden]) .gr-exl', els => els.map(e => e.innerHTML)));
  await page.locator('#level .gr-ex:not([hidden]) .gr-exl').last().click();
  await page.waitForTimeout(300);
  console.log('seeked to', await page.evaluate(() => document.getElementById('video').currentTime.toFixed(2)));
  await page.screenshot({ path: out + 'shot_level.png' });
  console.log('errors:', errors);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
