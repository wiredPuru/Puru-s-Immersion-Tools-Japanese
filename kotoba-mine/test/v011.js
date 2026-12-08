// 0.11: shadow slider, X bar toggle, separate JP/EN timing, prime listening (+ i+1), episode folders
const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-11-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', pauseOnHover: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  const v = js => page.evaluate(js);
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'mine.srt', out + 'test_en.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.enCues);
  await v(() => document.getElementById('video').pause());
  await page.mouse.move(5, 5);
  // shadow slider
  await page.click('#btnSubs'); await page.waitForTimeout(200);
  const before = await v(() => getComputedStyle(document.documentElement).getPropertyValue('--sub-shadow').slice(0, 40));
  await page.locator('[data-range=subShadow]').fill('10'); await page.locator('[data-range=subBox]').fill('60');
  console.log('shadow var:', before, '→', await v(() => getComputedStyle(document.documentElement).getPropertyValue('--sub-shadow').slice(0, 40)), '| stroke', await v(() => getComputedStyle(document.documentElement).getPropertyValue('--sub-stroke')), '| box', await v(() => getComputedStyle(document.documentElement).getPropertyValue('--sub-box')));
  await v(() => { const x = document.getElementById('video'); x.currentTime = 5; });
  await page.waitForTimeout(300); await page.keyboard.press('Escape');
  await page.screenshot({ path: out + 'shot_shadow.png' });
  // X toggles the bar
  await page.keyboard.press('x'); await page.waitForTimeout(200); console.log('bar hidden after X:', await v(() => getComputedStyle(document.getElementById('bar')).display === 'none'));
  await page.keyboard.press('x'); await page.waitForTimeout(200); console.log('bar back after X:', await v(() => getComputedStyle(document.getElementById('bar')).display !== 'none'));
  // timing: JP nudge does not move English
  await v(() => { document.getElementById('video').currentTime = 3.7; }); await page.waitForTimeout(300);
  const en0 = await page.textContent('#subEn'), jp0 = await page.textContent('#subLine');
  for (let k = 0; k < 4; k++) await page.keyboard.press('.'); await page.waitForTimeout(300);
  console.log('JP +0.4: JP', JSON.stringify(jp0.slice(0, 6)), '→', JSON.stringify((await page.textContent('#subLine')).slice(0, 6)), '| EN', JSON.stringify(en0), '→', JSON.stringify(await page.textContent('#subEn')));
  await page.click('#btnSubs'); await page.waitForTimeout(200);
  console.log('menu timing rows:', await v(() => [...document.querySelectorAll('#subMenu .mi')].filter(m => /timing/.test(m.textContent)).map(m => m.textContent.replace(/\s+/g, ' ')).join(' | ')));
  await page.click('[data-step=enOff][data-d="0.1"]'); await page.waitForTimeout(200);
  console.log('after EN +0.1:', await v(() => [...document.querySelectorAll('#subMenu .mi')].filter(m => /timing/.test(m.textContent)).map(m => m.textContent.replace(/\s+/g, ' ')).join(' | ')), 'JP offset', await v(() => window.__km.offset));
  await page.keyboard.press('Escape');
  for (let k = 0; k < 4; k++) await page.evaluate(() => nudge(-0.1));
  await v(() => window.setEnShift(0));
  // prime
  await page.keyboard.press('n'); await page.waitForTimeout(200);
  console.log('mode:', await v(() => window.__km.settings.listenMode), await page.textContent('#modeBadge'));
  await v(() => { const x = document.getElementById('video'); x.currentTime = 0.5; x.play(); });
  await page.waitForFunction(() => window.__km.prime, null, { timeout: 5000 });
  const st = () => v(() => ({ t: +document.getElementById('video').currentTime.toFixed(2), paused: document.getElementById('video').paused, cls: document.body.className.split(' ').filter(c => /prime/.test(c)).join(','), en: document.getElementById('subEn').textContent, jpVis: getComputedStyle(document.getElementById('subLine')).visibility, badge: document.getElementById('primeBadge').hidden ? '' : document.getElementById('primeBadge').textContent }));
  console.log('prime start:', JSON.stringify(await st()));
  await page.waitForTimeout(3500);
  console.log('prime +3.5s:', JSON.stringify(await st()));
  // prime + i+1: make line 2 (index 1) an i+1 line
  await v(() => { document.getElementById('video').pause(); window.setListenMode('primePlus'); window.__km.mine = window.__km.mine || {}; window.__km.mine.i1 = new Set([1]); });
  await v(() => { const x = document.getElementById('video'); x.currentTime = 3.6; x.play(); });
  await page.waitForFunction(() => window.__km.prime, null, { timeout: 5000 });
  console.log('i+1 start:', JSON.stringify(await st()), 'jp:', (await page.textContent('#subLine')).slice(0, 8));
  await page.waitForTimeout(3000);
  console.log('i+1 +3s (still waiting):', JSON.stringify(await st()));
  await page.keyboard.press(' '); await page.waitForTimeout(800);
  console.log('after Space:', JSON.stringify(await st()));
  await v(() => { document.getElementById('video').pause(); window.setListenMode('normal'); });
  // folders (fallback inputs)
  await page.click('.tab[data-tab=library]'); await page.waitForTimeout(800);
  await page.setInputFiles('#folderVidIn', '/tmp/kmf/vids'); await page.waitForTimeout(800);
  await page.setInputFiles('#folderSubIn', '/tmp/kmf/subs'); await page.waitForTimeout(1500);
  console.log('folder table:', await v(() => [...document.querySelectorAll('.fd-table tr[data-k]')].map(r => [...r.cells].slice(0, 4).map(c => (c.querySelector('select') ? c.querySelector('select').selectedOptions[0].textContent : c.textContent).trim()).join(' | ')).join(' ## ')));
  await page.click('#fdNext'); // Start
  await page.waitForFunction(() => window.__km.videoName && /01/.test(window.__km.videoName) && window.__km.enCues, null, { timeout: 10000 });
  await page.waitForTimeout(800);
  console.log('opened:', await v(() => [window.__km.videoName, window.__km.subName, window.__km.enName].join(' / ')));
  await page.click('#fdNext'); await page.waitForTimeout(2500);
  console.log('next:', await v(() => [window.__km.videoName, window.__km.subName, window.__km.enName].join(' / ')), 'cur row', await v(() => document.querySelector('.fd-table tr.cur') && document.querySelector('.fd-table tr.cur').dataset.k));
  await page.screenshot({ path: out + 'shot_folder.png' });
  console.log('ERR', errors); await ctx.close();
})();
