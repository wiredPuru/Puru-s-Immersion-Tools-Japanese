const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
const vt = p => p.evaluate(() => { const v = document.getElementById('video'); return { t: +v.currentTime.toFixed(2), paused: v.paused, sub: document.getElementById('subLine').textContent.slice(0, 12), en: document.getElementById('subEn').textContent }; });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-f-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(out + 'migaku_mock.html', 'utf8') }));
  await ctx.route('https://assets.languagepod101.com/**', r => r.fulfill({ status: 200, contentType: 'audio/mpeg', body: fs.readFileSync(out + 'jpod.mp3') }));
  const errors = [];
  const comp = await ctx.newPage();
  await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800); await comp.click('#connect');
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = ctx.pages().find(p => p.url().includes('player.html')) || await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`chrome-extension://${id}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', pitchAudio: 'off', wordAudio: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  for (const z of ['en.zip', 'jpdb_freq.zip']) { await page.setInputFiles('#pickDict', out + z); await page.waitForFunction(z => document.getElementById('dictProgress').textContent.includes('Installed') && !document.getElementById('dictProgress').textContent.includes(z === 'en.zip' ? 'JPDB' : 'Test JMdict'), z, { timeout: 160000 }); }
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.setInputFiles('#pickSubsEn', out + 'test_en.srt');
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  // 1. resize side panel
  const g = await page.locator('#sideGrip').boundingBox();
  await page.mouse.move(g.x + 4, g.y + 200); await page.mouse.down(); await page.mouse.move(800, g.y + 200, { steps: 5 }); await page.mouse.up();
  console.log('side width', await page.evaluate(() => [document.getElementById('side').getBoundingClientRect().width, window.__km.settings.sideWidth]));
  await page.mouse.move(g.x - 2000 > 0 ? 0 : 5, 300);
  const g2 = await page.locator('#sideGrip').boundingBox();
  await page.mouse.move(g2.x + 4, 300); await page.mouse.down(); await page.mouse.move(1350, 300, { steps: 5 }); await page.mouse.up();
  console.log('side min clamp', await page.evaluate(() => document.getElementById('side').getBoundingClientRect().width));
  await page.dblclick('#sideGrip');
  // 2. dual subs
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 4.6; });
  await page.waitForTimeout(500);
  console.log('dual', await vt(page));
  // drag subtitles up
  const gr = await page.locator('#subGrip').boundingBox();
  await page.mouse.move(gr.x + 5, gr.y + 5); await page.mouse.down(); await page.mouse.move(gr.x + 5, gr.y - 200, { steps: 5 }); await page.mouse.up();
  console.log('subBottom', await page.evaluate(() => window.__km.settings.subBottom));
  // right-click menu
  await page.click('#subEn', { button: 'right' }); await page.waitForTimeout(400);
  console.log('menu open', await page.isVisible('#subMenu'));
  await page.click('#subMenu [data-step="subSize"][data-d="2"]');
  await page.click('#subMenu [data-set="subEn"][data-val="blur"]');
  await page.click('#subMenu [data-set="subEnPos"][data-val="above"]');
  console.log('after menu', await page.evaluate(() => [window.__km.settings.subSize, window.__km.settings.subEn, document.getElementById('subLayer').className]));
  await page.screenshot({ path: out + 'shot_dual.png' });
  await page.keyboard.press('Escape');
  // 3. play once from Mine and transcript
  await page.click('.tab[data-tab=mine]'); await page.waitForTimeout(300);
  await page.click('.mine-row >> nth=0'); await page.waitForTimeout(2500);
  console.log('mine click', await vt(page));
  await page.click('.tab[data-tab=transcript]');
  await page.click('#transcript .cue[data-i="3"] time'); await page.waitForTimeout(2200);
  console.log('transcript click', await vt(page));
  // 4. breakdown ahead
  await page.evaluate(() => { const v = document.getElementById('video'); v.currentTime = 1.5; });
  await page.waitForTimeout(300);
  await page.keyboard.press('b');
  await page.waitForSelector('#bdAheadGo');
  await page.selectOption('#bdAheadN', 'all');
  await page.click('#bdAheadGo');
  await page.waitForFunction(() => /Done/.test(document.getElementById('bdAheadMsg').textContent), null, { timeout: 60000 });
  console.log('ahead:', await page.textContent('#bdAheadMsg'), 'cache', await page.evaluate(() => window.__km.aiCache.size));
  await page.waitForTimeout(1200); console.log('saved cache', await page.evaluate(async () => ((await chrome.storage.local.get('bdCache')).bdCache || []).length));
  console.log('has-bd rows', await page.$$eval('#transcript .cue.has-bd', e => e.length));
  await page.keyboard.press('b');
  // 5. popup status before/after card
  await page.evaluate(() => { const v = document.getElementById('video'); v.currentTime = 12.5; });
  await page.waitForTimeout(500);
  await page.mouse.move(5, 300); await page.waitForTimeout(400);
  await page.hover('#subLine .w:has-text("特")');
  await page.waitForFunction(() => !document.getElementById('popup').hidden && /特徴/.test(document.querySelector('.pp-word').textContent) && /Anki/.test(document.querySelector('#ppStatus').textContent), null, { timeout: 8000 });
  console.log('status before:', await page.textContent('#ppStatus'), await page.evaluate(() => { const h = window.__km.hover; return h && [h.cue, h.idx, h.w.base, cueStatus(h.cue)]; }));
  await page.keyboard.press('q');
  await page.waitForFunction(() => /added|already have/i.test(document.getElementById('toasts').textContent), null, { timeout: 60000 }).catch(() => {}); console.log('card toast:', (await page.textContent('#toasts')).slice(-200));
  await page.mouse.move(5, 300); await page.waitForTimeout(300);
  await page.mouse.move(5, 300); await page.waitForTimeout(600);
  await page.hover('#subLine .w:has-text("特")');
  await page.waitForFunction(() => /特徴/.test((document.querySelector('.pp-word') || {}).textContent || '') && /Kotoba Mine card/.test((document.querySelector('#ppStatus') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
  console.log('after direct:', await page.evaluate(() => { const h = window.__km.hover; return h && [h.w.base, wordStatus(h.cue, h.idx), Migaku.exact('特徴')]; }));
  console.log('status after:', await page.textContent('#ppStatus'));
  await page.mouse.move(5, 300);
  // 6. level episode only
  await page.click('.tab[data-tab=level]');
  await page.waitForSelector('#level .lv-big', { timeout: 60000 }); await page.waitForTimeout(800);
  console.log('level words:', (await page.$$eval('.lw-row', els => els.map(e => e.textContent.replace(/\s+/g, ' ')))).join(' | '));
  console.log('level sections:', await page.$$eval('#level h4', els => els.map(e => e.textContent)));
  await page.screenshot({ path: out + 'shot_level.png' });
  console.log('errors:', errors);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
