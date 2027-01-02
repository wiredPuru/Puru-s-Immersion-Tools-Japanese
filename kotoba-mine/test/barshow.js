// 0.68.1 (his report): the progress bar must not pop up while the mouse is still, or for a tiny twitch; option "only at the bottom"
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-bs-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a), wait = ms => page.waitForTimeout(ms);
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await v(() => chrome.storage.local.set({ settings: { aiMode: 'off', setupDismissed: true, pauseOnHover: false, popupDelay: 60 } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await v(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => video.readyState >= 2 && S.cues.length);
  // count every time the bar comes up
  await v(() => { video.muted = true; video.pause(); window.ups = 0; let on = false; new MutationObserver(() => { const s = document.getElementById('vctl').classList.contains('show'); if (s && !on) window.ups++; on = s; }).observe(document.getElementById('vctl'), { attributes: true }); });
  const shown = () => v(() => document.getElementById('vctl').classList.contains('show'));
  const gone = () => page.waitForFunction(() => !document.getElementById('vctl').classList.contains('show'), null, { timeout: 6000 }).then(() => wait(700));
  await page.mouse.move(400, 300, { steps: 5 }); check('a real move shows it', await shown()); await gone();
  await v(() => { window.ups = 0; });
  for (const d of [1, 0, -1, 0, 2, 0]) { await page.mouse.move(400 + d, 300); await wait(60); }
  check('a twitch of 1 or 2 px: nothing', await v(() => window.ups) === 0);
  for (let k = 1; k <= 8; k++) { await page.mouse.move(400 + k, 300); await wait(620); }
  check('1 px now and then, 8 px in all: nothing', await v(() => window.ups) === 0);
  // a still mouse while lines come and go under it
  await v(() => { S.settings.subBottom = 30; video.currentTime = S.cues[0].start + 0.3; return saveSettings(); }); await page.waitForFunction(() => document.getElementById('subLine').textContent.trim()); // off the bar: resting on the bar itself keeps it up
  const b = await (await page.$('#subLine')).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 }); await v(() => { video.currentTime = 0; }); await gone(); await v(() => { window.ups = 0; return video.play(); });
  await wait(7500); check('still mouse, subtitles changing under it: nothing', await v(() => window.ups) === 0); await v(() => video.pause());
  await page.mouse.move(400, 250); await page.mouse.move(430, 250); check('a slow real move after that still shows it', await shown()); await gone();
  // only at the bottom
  await v(() => { S.settings.barShow = 'bottom'; });
  await page.mouse.move(300, 200, { steps: 5 }); await wait(100); check('"only at the bottom": moving in the middle, nothing', !(await shown()));
  const r = await (await page.$('#stage')).boundingBox();
  await page.mouse.move(r.x + 300, r.y + r.height - 40, { steps: 5 }); await wait(100); check('"only at the bottom": at the bottom it shows', await shown());
  await page.mouse.move(r.x + 300, 200, { steps: 5 }); await gone(); check('and goes away again', !(await shown()));
  await page.click('#btnSettings'); await wait(200);
  check('in Settings › Player', await v(() => document.querySelector('[name=barShow]').value === 'bottom'));
  await v(() => document.querySelector('[name=barShow]').scrollIntoView({ block: 'center' })); await page.screenshot({ path: out + 'shot_barshow.png' });
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
