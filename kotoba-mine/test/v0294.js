// 0.29.4: transcript search; match English/Japanese timings
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-294-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  await page.setInputFiles('#pickSubsEn', out + 'clips_en_late.srt'); await page.waitForTimeout(400);
  const vis = () => v(() => [...document.querySelectorAll('#transcript .cue')].filter(e => getComputedStyle(e).display !== 'none').map(e => +e.dataset.i));
  // search
  await page.fill('#txSearch', '学校'); await page.waitForTimeout(400);
  let r = await vis(); check('search Japanese', r.length >= 1, JSON.stringify(r));
  check('only matching lines shown', (await v(rs => rs.every(i => window.__km.cues[i].text.includes('学校')), r)), JSON.stringify(r));
  await page.fill('#txSearch', 'がっこう'); await page.waitForTimeout(400);
  check('search by kana reading', JSON.stringify(await vis()) === JSON.stringify(r), JSON.stringify(await vis()));
  await page.fill('#txSearch', 'english line 3'); await page.waitForTimeout(400);
  const e3 = await vis(); check('search English', e3.length >= 1, JSON.stringify(e3));
  check('note shows the count', /line/.test(await page.textContent('.filter-note')), await page.textContent('.filter-note'));
  check('Play in a row offered for results', await v(() => !document.getElementById('runWrap').hidden));
  await page.fill('#txSearch', '学校'); await page.waitForTimeout(400);
  await page.press('#txSearch', 'Enter'); await page.waitForTimeout(800);
  check('Enter plays the first match', await v(() => { const S = window.__km, t = document.getElementById('video').currentTime - S.offset, c = S.cues.find(c => c.text.includes('学校')); return t >= c.start - 0.1 && t <= c.end; }));
  check('typing in search fires no hotkeys', await v(() => !window.__km.stopMode));
  await page.press('#txSearch', 'Escape'); await page.waitForTimeout(300);
  check('Esc clears', (await vis()).length === await v(() => window.__km.cues.length));
  await v(() => document.getElementById('video').pause());
  // match timings: English is 1.3 s late
  const shiftBefore = await v(() => enShift());
  await page.click('#btnSubs'); await page.waitForTimeout(300);
  check('Match timings in Subs menu', await v(() => !!document.querySelector('#subMenu [data-act=matchEn]')));
  await page.click('#subMenu [data-act=matchEn]'); await page.waitForTimeout(500);
  const shiftAfter = await v(() => enShift());
  check('English moved −1.3 s', Math.abs(shiftAfter - shiftBefore + 1.3) < 0.06, `${shiftBefore} → ${shiftAfter}`);
  check('Japanese untouched', await v(() => window.__km.offset === 0));
  // reverse: put English back late, then move the Japanese to it
  await v(() => setEnShift(0)); await page.waitForTimeout(100);
  await page.click('#btnSubs'); await page.waitForTimeout(300);
  await page.click('#subMenu [data-act=matchJa]'); await page.waitForTimeout(500);
  const o = await v(() => [window.__km.offset, enShift()]);
  check('Japanese moved +1.3 s, English stays', Math.abs(o[0] - 1.3) < 0.06 && Math.abs(o[1]) < 0.06, JSON.stringify(o));
  // Settings has the same buttons
  await page.keyboard.press('Escape'); await page.click('#btnSettings'); await page.waitForTimeout(300);
  check('Match timings in Settings', await v(() => !document.getElementById('setMatch').hidden));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
