const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
try { fs.unlinkSync(out + 'out_notes.jsonl'); } catch {}
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-w-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const jp = fs.readFileSync(out + 'jpod.mp3');
  await ctx.route('https://assets.languagepod101.com/**', r => /kanji=%E7%89%B9%E5%BE%B4/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'audio/mpeg', body: jp }) : r.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.alloc(52288) }));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', ct_cloze: false, ct_listenCloze: false, ct_wordListen: true } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => { window.__plays = 0; const o = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!this.id) window.__plays++; return o.apply(this, arguments); }; });
  await page.setInputFiles('#pickDict', out + 'en.zip'); await page.waitForFunction(() => document.getElementById('dictProgress').textContent.includes('Installed'), null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'mine.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 4.6; }); await page.waitForTimeout(600);
  for (const w of ['特徴', '顔']) {
    await page.mouse.move(5, 5); await page.waitForTimeout(300);
    await page.locator('#subLine .w', { hasText: w }).first().hover();
    await page.waitForSelector('#popup:not([hidden]) #ppSay'); await page.waitForTimeout(2500);
    console.log(w, 'say btn title:', await page.getAttribute('#ppSay', 'title'), '| plays so far:', await page.evaluate(() => window.__plays));
  }
  await page.screenshot({ path: out + 'shot_wordaudio.png' });
  await page.keyboard.press('r'); await page.waitForTimeout(300);
  await page.locator('#subLine .w', { hasText: '特徴' }).first().hover(); await page.waitForTimeout(800);
  await page.keyboard.press('q');
  for (let i = 0; i < 60 && !fs.existsSync(out + 'out_notes.jsonl'); i++) await page.waitForTimeout(500);
  await page.waitForTimeout(500);
  const n = fs.readFileSync(out + 'out_notes.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  console.log('notes:', n.map(x => [x.modelName, x.deckName, x.fields.WordSound]));
  console.log('model file:', fs.existsSync(out + 'out_model_Kotoba_Mine_Word_Listening.json'));
  console.log('toasts:', (await page.textContent('#toasts')).slice(-200));
  console.log('ERR', errors); await ctx.close();
})();
