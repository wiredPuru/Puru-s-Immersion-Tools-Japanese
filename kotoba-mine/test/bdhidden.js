// 0.60.1 (his report): with the transcript panel hidden, opening the breakdown window (B) also showed the panel, under the
// video. The window must leave the hidden panel hidden; "breakdown in the side panel" still opens the panel for it.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-bh-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 800 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', setupDismissed: true, resume: false, showTranscript: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 }); await page.bringToFront();
  let fails = 0;
  const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : '')); if (!ok) fails++; };
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'xn.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 8);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); video.pause(); video.currentTime = 1; });
  await page.waitForTimeout(300);
  const box = () => v(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { side: document.getElementById('side').offsetHeight, bd: document.getElementById('breakdown').offsetHeight, stage: [r.width, r.height].map(Math.round).join('x') }; });
  for (const [w, h] of [[1300, 800], [800, 700]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(250);
    const a = await box();
    await page.keyboard.press('b'); await page.waitForTimeout(250);
    const b = await box();
    check(`${w} px, panel hidden: B opens the window only, the video keeps its size`, a.side === 0 && b.bd > 0 && b.side === 0 && a.stage === b.stage, JSON.stringify([a, b]));
    await page.screenshot({ path: out + `shot_bdhidden_${w}.png` });
    await page.keyboard.press('b'); await page.waitForTimeout(250);
    check(`${w} px: B again closes it`, (await box()).bd === 0 && (await box()).side === 0);
    await v(() => toggleTranscript()); await page.waitForTimeout(150); await page.keyboard.press('b'); await page.waitForTimeout(250);
    check(`${w} px, panel shown: it stays while the window is open`, (await box()).side > 0 && (await box()).bd > 0);
    await page.keyboard.press('b'); await v(() => toggleTranscript()); await page.waitForTimeout(150);
  }
  await page.setViewportSize({ width: 1300, height: 800 });
  await v(async () => { S.settings.bdDisplay = 'side'; await saveSettings(); placeBreakdown(); });
  await page.keyboard.press('b'); await page.waitForTimeout(250);
  const s = await v(() => { const a = document.getElementById('side').getBoundingClientRect(), b = document.getElementById('stage').getBoundingClientRect(); return { h: a.height, beside: a.left >= b.right - 1 }; });
  check('breakdown set to the side panel: the panel opens beside the video for it', s.h > 0 && s.beside, JSON.stringify(s));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
