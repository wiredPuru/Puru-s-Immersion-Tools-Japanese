// 0.33.2: line end padding (stopPad ms, default 0) lets the audio run on when it stops at the end; line start padding (startPad), never into the next line;
// the subtitle stays up and the video steps back onto the line after the pause
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-sp-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'fixline.srt']); // lines 1.0–3.2, 4.0–6.2, 7.0–9.2
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 3);
  check('default 0 (start and end)', await v(() => window.__km.settings.stopPad === 0 && window.__km.settings.startPad === 0));
  // watch it play past the end, then stop
  const run = async (i, pad) => v(async ([i, pad]) => {
    window.__km.settings.stopPad = pad; const x = document.getElementById('video');
    let maxT = 0, subGone = false;
    playLineOnce(i);
    const c = window.__km.cues[i];
    const t0 = performance.now();
    while (performance.now() - t0 < 6000) {
      await new Promise(r => setTimeout(r, 20));
      if (!x.paused) { maxT = Math.max(maxT, x.currentTime); if (x.currentTime > c.end && activeCue() !== i) subGone = true; }
      else if (performance.now() - t0 > 300) break;
    }
    return { maxT, subGone, after: x.currentTime, end: c.end, paused: x.paused, sub: document.getElementById('subLine').textContent };
  }, [i, pad]);
  let r = await run(0, 300);
  check('runs on past the end (about 0.3 s)', r.maxT > r.end + 0.15 && r.maxT < r.end + 0.45, JSON.stringify(r));
  check('subtitle stays up during the run-on', !r.subGone);
  check('after the pause it sits back on the line, subtitle visible', r.paused && r.after <= r.end && r.after > r.end - 0.1 && /あたしも/.test(r.sub), JSON.stringify(r));
  r = await run(0, 0);
  check('0 = stops right at the end', r.maxT <= r.end + 0.08, JSON.stringify(r));
  r = await run(0, 1500);
  check('never runs into the next line (capped before 4.0 s)', r.maxT < 4.0 && r.maxT > r.end + 0.4, JSON.stringify(r));
  // S mode uses it too
  await v(() => { window.__km.settings.stopPad = 300; stopAtLineEnd(); const x = document.getElementById('video'); x.currentTime = 4.2; x.play(); });
  await page.waitForFunction(() => document.getElementById('video').paused, null, { timeout: 6000 }).catch(() => {});
  const s = await v(() => ({ t: document.getElementById('video').currentTime, sub: document.getElementById('subLine').textContent }));
  check('S (stop at every line end) uses the same run-on and ends on the line', s.t > 6.0 && s.t <= 6.2 && /京都/.test(s.sub), JSON.stringify(s));
  // start padding: a line starts a little earlier, but not inside the previous line
  const st = await v(async () => { window.__km.settings.startPad = 500; seekCue(1, false); await new Promise(r => setTimeout(r, 100)); const a = document.getElementById('video').currentTime; window.__km.settings.startPad = 2000; seekCue(1, false); await new Promise(r => setTimeout(r, 100)); return [a, document.getElementById('video').currentTime]; });
  check('start padding: line 2 starts 0.5 s early', Math.abs(st[0] - 3.5) < 0.03, JSON.stringify(st));
  check('start padding never reaches back into the line before', st[1] >= 3.2 && st[1] < 3.3, JSON.stringify(st));
  await v(() => { window.__km.settings.startPad = 0; });
  await page.click('#btnSettings'); await page.waitForTimeout(200);
  check('both settings in Settings → Player', await v(() => !!document.querySelector('#dlgSettings [name=stopPad]') && !!document.querySelector('#dlgSettings [name=startPad]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
