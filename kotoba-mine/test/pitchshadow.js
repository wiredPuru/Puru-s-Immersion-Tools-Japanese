// 0.30.0: shadowing shows the native line's pitch curve, then yours laid over it with a match score.
// The fake microphone plays test/pitch_you.wav: the same rise-and-fall as the line, in a higher voice.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-psh-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${out}pitch_you.wav`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', shadowRecord: true } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'pitch.webm', out + 'pitch.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 2);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const x = document.getElementById('video'); x.pause(); x.currentTime = 0.5; });
  await page.mouse.move(5, 300);
  await page.keyboard.press('h'); await page.waitForTimeout(200);
  await v(() => document.getElementById('video').play());
  await page.waitForFunction(() => window.__km.shadowWait, null, { timeout: 15000 });
  await page.waitForFunction(() => !document.getElementById('pitchPanel').hidden, null, { timeout: 8000 }).catch(() => {});
  check('native curve shows while it waits for you', await v(() => !document.getElementById('pitchPanel').hidden), await page.textContent('#pitchScore'));
  await page.waitForTimeout(4200); // you talk
  await page.keyboard.press(' ');
  await page.waitForFunction(() => /match|No voice/.test(document.getElementById('pitchScore').textContent), null, { timeout: 8000 }).catch(() => {});
  const sc = await page.textContent('#pitchScore');
  console.log('  score:', sc);
  check('your curve + a match score', /\d+% match/.test(sc));
  check('same shape in a higher voice scores high', +(sc.match(/(\d+)%/) || [])[1] >= 70, sc);
  check('canvas drawn', await v(() => { const c = document.getElementById('pitchCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k]) n++; return n > 500; }));
  await page.screenshot({ path: out + 'shot_pitchshadow.png' });
  await page.keyboard.press(' '); await page.waitForTimeout(800);
  check('hides when the video plays on', await v(() => document.getElementById('pitchPanel').hidden));
  const diff = await v(() => { const mk = fs => fs.map(f => ({ t: 0, f })); const up = Array.from({ length: 150 }, (_, k) => 150 + k * 0.6), down = up.slice().reverse();
    return Pitch.compare(Pitch.contour(mk(up)), Pitch.contour(mk(down))).score; });
  check('a rise vs a fall scores low', diff < 40, diff);
  check('setting in Settings → Player', await v(() => !!document.querySelector('[name=shadowPitch]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
