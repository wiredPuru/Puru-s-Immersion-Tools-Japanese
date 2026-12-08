const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-vc-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  console.log('dicts btn visible with none installed:', await page.$eval('#btnDicts', e => !e.hidden));
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickDict', out + 'en.zip');
  await page.waitForFunction(() => document.getElementById('dictProgress').textContent.includes('Installed'));
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.waitForTimeout(300);
  console.log('dicts btn hidden after install:', await page.$eval('#btnDicts', e => e.hidden), '| breakdown hidden:', await page.$eval('#btnBreakdown', e => e.hidden));
  await page.click('#btnSettings'); await page.click('.set-tab[data-tab="Dictionaries"]'); await page.click('#setDicts'); await page.waitForTimeout(300);
  console.log('dicts dialog from settings:', await page.$eval('#dlgDicts', d => d.open));
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  // video only, no subs
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.waitForFunction(() => isFinite(document.getElementById('video').duration) && document.getElementById('video').duration > 0);
  await page.evaluate(() => document.getElementById('video').pause());
  await page.mouse.move(400, 400); await page.mouse.move(420, 420); await page.waitForTimeout(300);
  console.log('ctl visible:', await page.$eval('#vctl', e => getComputedStyle(e).opacity), await page.textContent('#vTime'));
  const sb = await (await page.$('#vSeek')).boundingBox();
  await page.mouse.move(sb.x + 2, sb.y + sb.height / 2); await page.mouse.down(); await page.mouse.move(sb.x + sb.width * 0.6, sb.y + sb.height / 2, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(300);
  console.log('after scrub to 60%:', await page.evaluate(() => [document.getElementById('video').currentTime.toFixed(1), document.getElementById('video').duration.toFixed(1)]), await page.textContent('#vTime'));
  await page.click('#vBack'); await page.waitForTimeout(200);
  console.log('after -5:', await page.evaluate(() => document.getElementById('video').currentTime.toFixed(1)));
  await page.click('#vPlay'); await page.waitForTimeout(500);
  console.log('playing:', await page.evaluate(() => !document.getElementById('video').paused), await page.textContent('#vPlay'));
  await page.selectOption('#vRate', '0.75'); console.log('rate:', await page.evaluate(() => document.getElementById('video').playbackRate));
  await page.keyboard.press(' '); await page.waitForTimeout(200);
  console.log('space pauses after using controls:', await page.evaluate(() => document.getElementById('video').paused));
  await page.screenshot({ path: out + 'shot_vctl.png' });
  console.log('errors', errors);
  await ctx.close();
})();
