const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const EXT = require('path').join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-pp-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 700 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required']
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const mock = fs.readFileSync(out + 'migaku_mock.html', 'utf8');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickDict', out + 'en.zip');
  await page.waitForFunction(() => document.getElementById('dictProgress').textContent.includes('Installed'));
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  const i1 = await page.evaluate(() => [...window.__km.mine.i1]);
  console.log('i1 lines', i1);
  await page.evaluate(() => setListenMode('primePlus'));
  const st = () => page.evaluate(() => ({ paused: document.getElementById('video').paused, t: document.getElementById('video').currentTime.toFixed(2), prime: !!window.__km.prime, popup: !document.getElementById('popup').hidden, word: window.__km.popupWord && window.__km.popupWord.w.surface, modeBadge: getComputedStyle(document.getElementById('modeBadge')).opacity, ctl: getComputedStyle(document.getElementById('vctl')).opacity, toggle: getComputedStyle(document.getElementById('vctlToggle')).display }));
  const c = await page.evaluate(i => window.__km.cues[i].start, i1[0]);
  await page.evaluate(t => { const v = document.getElementById('video'); v.currentTime = t; v.play(); }, c - 0.8);
  await page.waitForTimeout(300);
  console.log('playing:', await st());
  await page.waitForFunction(() => window.__km.prime, null, { timeout: 8000 }).catch(() => console.log('no prime'));
  await page.waitForTimeout(600);
  console.log('primed:', await st());
  await page.screenshot({ path: out + 'shot_primepop.png' });
  await page.mouse.click(200, 200); await page.waitForTimeout(500);
  console.log('after clicking video:', await st());
  await page.evaluate(() => document.getElementById('video').pause()); await page.waitForTimeout(200);
  await page.click('#vctlToggle'); await page.waitForTimeout(200);
  await page.mouse.move(300, 300); await page.mouse.move(320, 320); await page.waitForTimeout(200);
  console.log('controls hidden:', await st(), await page.textContent('#vctlToggle'));
  console.log('errors', errors);
  await ctx.close();
})();
