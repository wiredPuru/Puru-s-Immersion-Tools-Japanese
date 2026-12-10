const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const EXT = require('path').join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-sh-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required']
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'test.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.evaluate(() => { window.__km.settings.shadowRecord = false; const v = document.getElementById('video'); v.pause(); v.currentTime = 0; });
  await page.mouse.move(5, 300);
  await page.keyboard.press('h'); await page.waitForTimeout(200);
  await page.evaluate(() => document.getElementById('video').play());
  await page.waitForTimeout(2000); console.log('dbg', await page.evaluate(() => [document.getElementById('video').currentTime, document.getElementById('video').paused, window.__km.shadow, window.__km.shadowBusy, window.__km.shadowDone]));
  await page.waitForFunction(() => window.__km.shadowBusy, null, { timeout: 15000 });
  await page.waitForTimeout(3500);
  const st = () => page.evaluate(() => ({ t: document.getElementById('video').currentTime.toFixed(2), paused: document.getElementById('video').paused, sub: document.getElementById('subLine').textContent, badge: document.getElementById('shadowBadge').textContent, cue: window.__km.shadowDone }));
  console.log('waiting 3.5s later:', await st());
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
  console.log('replay:', await st());
  await page.waitForFunction(() => document.getElementById('video').paused, null, { timeout: 10000 }); await page.waitForTimeout(300);
  console.log('after replay:', await st());
  await page.keyboard.press(' '); await page.waitForTimeout(400);
  console.log('after space:', await st());
  await page.waitForFunction(c => window.__km.shadowBusy && window.__km.shadowDone !== c, (await st()).cue, { timeout: 15000 }).catch(() => console.log('no 2nd turn'));
  console.log('2nd turn:', await st());
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400);
  console.log('→ during wait:', await st(), 'busy', await page.evaluate(() => window.__km.shadowBusy));
  await page.waitForFunction(() => window.__km.shadowBusy && window.__km.shadowDone === 2, null, { timeout: 15000 }).catch(() => console.log('no 3rd turn'));
  console.log('3rd turn:', await st());
  // H while waiting: cancels, stays paused, badge gone
  await page.keyboard.press('h'); await page.waitForTimeout(400);
  console.log('H during wait:', await page.evaluate(() => ({ paused: document.getElementById('video').paused, busy: window.__km.shadowBusy, shadow: window.__km.shadow, badgeHidden: document.getElementById('shadowBadge').hidden })));
  // turn on again, and ✕ on the badge
  await page.keyboard.press('h'); await page.evaluate(() => document.getElementById('video').play());
  await page.waitForFunction(() => window.__km.shadowBusy, null, { timeout: 15000 }).catch(() => console.log('no turn'));
  await page.click('#shadowBadge .sh-x'); await page.waitForTimeout(400);
  console.log('✕:', await page.evaluate(() => ({ paused: document.getElementById('video').paused, busy: window.__km.shadowBusy, shadow: window.__km.shadow })));
  // fake a recording playback and skip it with Space
  await page.evaluate(() => { window.__km.settings.shadowRecord = true; });
  console.log('errors', errors);
  await ctx.close();
})();
