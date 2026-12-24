// 0.60.2 (his ask): banners (card made, errors) show at the top middle of the video, not in the bottom right corner;
// they stay inside the video and never sit on the skip silence box or the listening mode badge.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-to-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', setupDismissed: true, resume: false, skipSilence: true, listenMode: 'prime' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 }); await page.bringToFront();
  let fails = 0;
  const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : '')); if (!ok) fails++; };
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'xn.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 8);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); video.pause(); video.currentTime = 1; });
  for (const [w, h, panel] of [[1280, 720, true], [1920, 1080, true], [1400, 800, true], [1280, 720, false], [800, 700, true]]) {
    await page.setViewportSize({ width: w, height: h });
    await v(async p => { S.settings.showTranscript = p; await saveSettings(); document.getElementById('toasts').innerHTML = ''; S.skipSaid = null;
      toast('Card added: 並べる → Kotoba Mine::Sentence Cloze, Kotoba Mine::Listening Cloze', 'ok', 0, [['Open in Anki', () => {}], ['Undo', () => {}]]); toast('Anki is not answering. Is it open?', 'err', 0); }, panel);
    await page.waitForTimeout(500);
    const r = await v(() => { const R = e => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      const s = R(document.getElementById('stage')), ts = [...document.querySelectorAll('.toast')].map(R), info = document.getElementById('skipInfo');
      const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      return { info: !info.hidden, inside: ts.every(t => t.l >= s.l && t.r <= s.r && t.t >= s.t && t.b <= s.b), mid: ts.every(t => Math.abs((t.l + t.r) / 2 - (s.l + s.r) / 2) < 2), top: ts[0].t - s.t, clear: ts.every(t => !hit(t, R(info)) && !hit(t, R(document.getElementById('modeBadge')))) }; });
    check(`${w}×${h}${panel ? '' : ', panel hidden'}: top middle of the video, clear of the skip silence box`, r.info && r.inside && r.mid && r.top < 120 && r.clear, JSON.stringify(r));
    await page.screenshot({ path: out + `shot_toasts_${w}${panel ? '' : '_nopanel'}.png` });
  }
  await v(() => document.querySelector('.toast .tx').click());
  check('× closes a banner', await v(() => document.querySelectorAll('.toast').length === 1));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
