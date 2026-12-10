// 0.13: reading fixes (manual, AI names, breakdown R:), line edit, prime robustness
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const EXT = require('path').join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-13-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', pauseOnHover: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  const closeD = () => page.evaluate(() => document.getElementById('dlgDicts').open && document.getElementById('dlgDicts').close());
  await closeD();
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'kon.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2); await closeD();
  const v = js => page.evaluate(js);
  await v(() => { const x = document.getElementById('video'); x.pause(); x.currentTime = 1.5; }); await page.waitForTimeout(300);
  const rubyOf = () => v(() => { const r = document.querySelector('#subLine .w ruby'); return r ? r.textContent : document.querySelector('#subLine .w').textContent; });
  console.log('show key:', await v(() => showKey()), '| first word before:', await rubyOf());
  // breakdown flags it
  await page.mouse.move(5, 5); await page.keyboard.press('ArrowUp');
  await page.waitForSelector('.bd-fixbar', { timeout: 20000 }).catch(() => {});
  console.log('fix bar:', (await page.textContent('#bdAI .bd-fixbar').catch(() => 'NONE')).replace(/\s+/g, ' '));
  await page.screenshot({ path: out + 'shot_fixbar.png' });
  await page.click('.bd-fixbar [data-fx="0"][data-sc=show]'); await page.waitForTimeout(500);
  console.log('after fix, bar gone:', await v(() => !document.querySelector('.bd-fixbar')), '| first word:', await rubyOf(), '| breakdown chunk:', await v(() => document.querySelector('.bd-cjp ruby') && document.querySelector('.bd-cjp ruby').textContent));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // popup shows the fix
  await page.locator('#subLine .w').first().hover(); await page.waitForSelector('#popup:not([hidden]) .pp-fix');
  console.log('popup fix:', await page.textContent('.pp-fix'));
  await page.click('#ppFix'); await page.waitForTimeout(300);
  console.log('fix dialog:', await page.inputValue('#fixWord'), await page.inputValue('#fixReading'), '| list:', (await page.textContent('#fixList')).replace(/\s+/g, ' '));
  await page.click('#fixFind'); await page.waitForSelector('#fixAddFound', { timeout: 20000 });
  console.log('AI found:', (await page.textContent('.fx-found')).replace(/\s+/g, ' '));
  await page.click('#fixAddFound'); await page.waitForTimeout(400);
  console.log('list now:', (await page.textContent('#fixList')).replace(/\s+/g, ' '));
  await page.keyboard.press('Escape');
  await v(() => { document.getElementById('video').currentTime = 4.5; }); await page.waitForTimeout(300);
  console.log('line 2 first word:', await rubyOf());
  // edit line
  await page.mouse.move(5, 5); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(500);
  await page.click('#bdEdit'); await page.fill('#lineEditText', '澪ちゃん、ちょっと待って！'); await page.click('#lineEditSave'); await page.waitForTimeout(400);
  console.log('edited line:', await v(() => window.__km.cues[1].text), '| saved in library:', await v(async () => (await Library.get(window.__km.subName)).cues[1][2]));
  await page.keyboard.press('Escape');
  // prime with a busy page right at line start
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'mine.srt', out + 'test_en.srt']);
  await page.waitForFunction(() => window.__km.enCues && window.__km.subName === 'mine.srt'); await closeD();
  await v(() => { setListenMode('prime'); const x = document.getElementById('video'); x.currentTime = 3.2; x.play(); });
  await page.waitForFunction(() => document.getElementById('video').currentTime > 3.85);
  await v(() => { const t0 = performance.now(); while (performance.now() - t0 < 700) {} }); // freeze ~0.7 s across the line start
  await page.waitForTimeout(400);
  console.log('prime after a freeze:', await v(() => JSON.stringify({ prime: window.__km.prime && window.__km.prime.i, t: +document.getElementById('video').currentTime.toFixed(2), en: document.getElementById('subEn').textContent })));
  await page.waitForTimeout(4000);
  // replay the same line with ↓ primes again
  await page.mouse.move(5, 5); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500);
  console.log('↓ replay primes again:', await v(() => JSON.stringify(window.__km.prime)));
  console.log('ERR', errors); await ctx.close();
})();
