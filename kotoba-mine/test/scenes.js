// Scene mode: [ ] marks, drag, loop, scene-only transcript, hide subs, Anki per line, pack export
const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-sc-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 800 }, acceptDownloads: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push('console: ' + m.text()));
  const downloads = []; page.on('download', async d => { const p = out + 'out_dl_' + d.suggestedFilename(); await d.saveAs(p); downloads.push([d.suggestedFilename(), fs.statSync(p).size]); });
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickVideo', [out + 'test.webm', out + 'mine.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  const v = (js) => page.evaluate(js);
  // word audio: no sound on hover
  console.log('wordAudioHover setting:', await v(() => window.__km.settings.wordAudioHover), 'checkbox present:', await v(() => !!document.querySelector('[name=wordAudioHover]')));
  // [ at line 1, ] at line 3
  await v(() => { const x = document.getElementById('video'); x.pause(); x.currentTime = 4.5; }); await page.waitForTimeout(300);
  await page.mouse.move(5, 5);
  await page.keyboard.press('['); await page.waitForTimeout(200);
  await v(() => { document.getElementById('video').currentTime = 7.5; }); await page.waitForTimeout(300);
  await page.keyboard.press(']'); await page.waitForTimeout(300);
  console.log('dialog open:', await v(() => document.getElementById('dlgScene').open), '|', await page.textContent('#sceneInfo'), '|', await page.inputValue('#sceneName'));
  await page.fill('#sceneName', 'Ep 5 bakery scene'); await page.click('#sceneSave'); await page.waitForTimeout(500);
  console.log('scene:', JSON.stringify(await v(() => { const s = window.__km.scene; return s && { a: s.a, b: s.b, name: s.name }; })));
  console.log('visible transcript lines:', await v(() => [...document.querySelectorAll('#transcript .cue')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.dataset.i).join(',')));
  console.log('bar:', (await page.textContent('#sceneBar')).replace(/\s+/g, ' ').slice(0, 160));
  // loop: play near the end, should jump back to start
  await v(() => { const x = document.getElementById('video'); x.currentTime = 9.6; x.play(); }); await page.waitForTimeout(1200);
  console.log('after scene end, t =', await v(() => document.getElementById('video').currentTime.toFixed(2)), 'rounds', await v(() => window.__km.scene.rounds));
  await v(() => document.getElementById('video').pause());
  // hide subs
  await page.click('#scHide'); console.log('subs hidden:', await v(() => getComputedStyle(document.getElementById('subLine')).opacity));
  await page.click('#scHide');
  // pack (with a real-time video clip)
  await page.click('#scPack'); await page.waitForTimeout(200);
  console.log('ffmpeg:', await page.inputValue('#packCmd'));
  await page.check('#packVideo');
  await page.click('#packGo');
  await page.waitForFunction(() => /Saved|failed/.test(document.getElementById('packMsg').textContent), null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  console.log('pack msg:', await page.textContent('#packMsg'));
  console.log('downloads:', JSON.stringify(downloads));
  console.log('srt:\n' + fs.readFileSync(out + 'out_dl_Ep 5 bakery scene.ja.srt', 'utf8'));
  await page.keyboard.press('Escape');
  // library lists it; drag in transcript makes another scene
  await page.click('#scExit');
  await page.click('.tab[data-tab=library]'); await page.waitForTimeout(800);
  console.log('library scenes:', (await page.textContent('#libScenes')).replace(/\s+/g, ' '));
  await page.click('.tab[data-tab=transcript]'); await page.waitForTimeout(300);
  const c0 = await page.locator('#transcript .cue[data-i="3"]').boundingBox(), c1 = await page.locator('#transcript .cue[data-i="5"]').boundingBox();
  await page.mouse.move(c0.x + 20, c0.y + 8); await page.mouse.down(); await page.mouse.move(c1.x + 20, c1.y + 8, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(300);
  console.log('drag dialog:', await v(() => document.getElementById('dlgScene').open), await page.textContent('#sceneInfo'));
  await page.screenshot({ path: out + 'shot_scene_drag.png' });
  await page.click('#sceneSave'); await page.waitForTimeout(400);
  await page.screenshot({ path: out + 'shot_scene.png' });
  // a normal click still plays a line
  await page.click('#scExit');
  await page.click('#transcript .cue[data-i="2"] time'); await page.waitForTimeout(300);
  console.log('click plays line 3: t =', await v(() => document.getElementById('video').currentTime.toFixed(1)), 'dialog', await v(() => document.getElementById('dlgScene').open));
  console.log('ERR', errors); await ctx.close();
})();
