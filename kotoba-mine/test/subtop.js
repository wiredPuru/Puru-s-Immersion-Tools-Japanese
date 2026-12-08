// 0.20.1: no "Hide controls" button; subtitles sit above the video controls.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-st-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.evaluate(() => { const v = document.getElementById('video'); v.currentTime = window.__km.cues[0].start + 0.2; });
  await page.waitForTimeout(600);
  // drag the subtitles down onto the controls, then wake the controls
  const g = await page.$('#subGrip'); const gb = await g.boundingBox();
  const st = await page.$('#stage'); const sb = await st.boundingBox();
  await page.mouse.move(gb.x + 5, gb.y + 5); await page.mouse.down(); await page.mouse.move(gb.x + 5, sb.y + sb.height - 30, { steps: 10 }); await page.mouse.up();
  await page.mouse.move(sb.x + 200, sb.y + 200); await page.mouse.move(sb.x + 220, sb.y + 210);
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const line = document.querySelector('#subLine'); const b = line.getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { toggleBtn: !!document.getElementById('vctlToggle'), subZ: getComputedStyle(document.getElementById('subLayer')).zIndex, ctlZ: getComputedStyle(document.getElementById('vctl')).zIndex,
      ctlShown: document.getElementById('vctl').classList.contains('show'), topAtSubtitle: hit && (hit.closest('#subLayer') ? 'subtitle' : hit.closest('#vctl') ? 'controls' : hit.id || hit.tagName) };
  });
  console.log(JSON.stringify(r));
  await page.screenshot({ path: out + 'shot_subtop.png' });
  console.log('errors', errors);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
