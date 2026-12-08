// 0.12: breakdown window, settings tabs/search/preview, status chip, toasts, setup checklist
const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-12-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.getElementById('dlgDicts').open && document.getElementById('dlgDicts').close());
  const v = js => page.evaluate(js);
  console.log('chip:', await page.textContent('#statusChip'), '|', await v(() => [...document.querySelectorAll('#statusChip .sd')].map(d => d.className).join(' ')));
  console.log('setup visible:', await v(() => !document.getElementById('setup').hidden), '|', (await page.textContent('#setupList')).replace(/\s+/g, ' '));
  await page.screenshot({ path: out + 'shot_setup.png' });
  await page.click('#statusChip'); await page.waitForTimeout(500);
  console.log('panel:', (await page.textContent('#statusPanel')).replace(/\s+/g, ' '));
  await page.screenshot({ path: out + 'shot_status.png' });
  await page.mouse.click(600, 400);
  // toasts
  await v(() => { for (let i = 0; i < 5; i++) toast('hello ' + i); toast('same'); toast('same'); toast('same', 'ok'); });
  console.log('toasts shown:', await v(() => [...document.querySelectorAll('#toasts .toast')].map(t => t.dataset.msg).join(',')));
  // settings tabs/search/preview
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'mine.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  await v(() => { const x = document.getElementById('video'); x.pause(); x.currentTime = 4.6; }); await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById('dlgDicts').open && document.getElementById('dlgDicts').close());
  await page.click('#btnSettings'); await page.waitForTimeout(300);
  console.log('tabs:', await v(() => [...document.querySelectorAll('.set-tab')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' ')), 'visible fieldsets:', await v(() => [...document.querySelectorAll('#settingsForm > fieldset')].filter(f => !f.hidden).map(f => f.querySelector('legend').textContent).join(',')));
  await page.fill('#setSearch', 'furigana'); await page.waitForTimeout(200);
  console.log('search furigana:', await v(() => [...document.querySelectorAll('#settingsForm > fieldset')].filter(f => !f.hidden).map(f => f.querySelector('legend').textContent + ':' + [...f.querySelectorAll('label')].filter(l => getComputedStyle(l).display !== 'none' && !l.closest('.set-hide')).length).join(' ')));
  await page.fill('#setSearch', ''); await page.click('.set-tab[data-tab=Subtitles]');
  const sh0 = await v(() => getComputedStyle(document.documentElement).getPropertyValue('--sub-shadow').slice(0, 25));
  await page.fill('input[name=subShadow]', '10'); await page.fill('input[name=subBox]', '70'); await page.waitForTimeout(200);
  console.log('preview:', sh0, '→', await v(() => getComputedStyle(document.documentElement).getPropertyValue('--sub-shadow').slice(0, 25)), await v(() => getComputedStyle(document.documentElement).getPropertyValue('--sub-box')), 'dialog preview class', await v(() => document.getElementById('dlgSettings').classList.contains('preview')));
  await page.screenshot({ path: out + 'shot_setpreview.png' });
  await page.click('#dlgSettings button[value=cancel]'); await page.waitForTimeout(300);
  if (await v(() => !document.getElementById('settingsDirty').hidden)) { await page.click('#settingsDirty [data-d=discard]'); await page.waitForTimeout(300); }
  console.log('after cancel:', await v(() => getComputedStyle(document.documentElement).getPropertyValue('--sub-box')), await v(() => window.__km.settings.subShadow));
  // breakdown modal
  await page.mouse.move(5, 5); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(400);
  const r = await page.locator('#breakdown').boundingBox();
  console.log('modal:', JSON.stringify({ visible: await v(() => !document.getElementById('breakdown').hidden), parent: await v(() => document.getElementById('breakdown').parentElement.tagName), cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2), w: Math.round(r.width) }));
  await page.screenshot({ path: out + 'shot_bdmodal.png' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); console.log('Esc closes:', await v(() => document.getElementById('breakdown').hidden));
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(300); await page.mouse.click(30, 400); await page.waitForTimeout(200);
  console.log('backdrop click closes:', await v(() => document.getElementById('breakdown').hidden));
  await v(() => { window.__km.settings.bdDisplay = 'side'; return saveSettings(); });
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(300);
  console.log('side mode parent:', await v(() => document.getElementById('breakdown').parentElement.id));
  console.log('ERR', errors); await ctx.close();
})();
