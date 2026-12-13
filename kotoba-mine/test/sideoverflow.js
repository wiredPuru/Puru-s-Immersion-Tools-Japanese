// 0.33.1: nothing in the side panel (tab bar, filter row, every tab's buttons) spills out or gets cut off, at any panel width
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-so-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1400, height: 860 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', lineFilter: 'known' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await v(() => { Migaku.has = () => true; Migaku.status = k => ['学校', '行く', '猫', '明日', 'は', 'に'].includes(k) ? 'KNOWN' : null; });
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt', out + 'enmix.en.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length > 2);
  await v(() => { const ws = wordsFor(1); window.__km.queue = [{ key: ws[0].base, cue: 1, idx: 0 }]; renderQueue(); document.getElementById('queueCount').textContent = '(1)'; });
  // everything visible in the side panel: is any of it cut off, or past the panel's edge?
  const audit = () => v(() => {
    const side = document.getElementById('side').getBoundingClientRect(), bad = [];
    const name = el => el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') + ' "' + (el.textContent || el.placeholder || '').trim().slice(0, 18) + '"';
    for (const el of document.querySelectorAll('#side button, #side select, #side input:not([type=checkbox]):not([type=range]):not([hidden]), #side label, #side summary, #side .tab, #side .badge')) {
      if (!el.offsetParent || el.closest('[hidden],.run-menu,details:not([open]) > :not(summary)')) continue;
      const inScroller = !!el.closest('#transcriptHead .tabs');
      const r = el.getBoundingClientRect(); if (!r.width) continue;
      if (!inScroller && (r.right > side.right + 1 || r.left < side.left - 1)) bad.push(name(el) + ' sticks out');
      else if (el.tagName !== 'INPUT' && el.tagName !== 'SELECT' && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible') bad.push(name(el) + ' text cut');
      else if (el.tagName === 'SELECT' && el.scrollWidth > el.clientWidth + 2) bad.push(name(el) + ' text cut');
      else if (el.matches('button, .tab, summary') && r.height > 40 && !el.closest('.q-row,.mr-row')) bad.push(name(el) + ' wraps onto 2 lines');
    }
    return bad;
  });
  const tabs = await v(() => [...document.querySelectorAll('#side .tab')].map(t => t.dataset.tab));
  let total = 0;
  for (const w of [300, 360, 420, 560]) {
    await v(w => { window.__km.settings.sideWidth = w; applySettings(); }, w); await page.waitForTimeout(150);
    for (const t of tabs) {
      await v(t => showTab(t), t); await page.waitForTimeout(t === 'level' || t === 'stats' ? 900 : 250);
      const bad = await audit(); total += bad.length;
      if (bad.length) console.log(`  ${w}px ${t}: ${bad.slice(0, 8).join(' · ')}`);
    }
    if (w === 300) await page.screenshot({ path: out + 'shot_side300.png', clip: { x: 1400 - 310, y: 40, width: 310, height: 200 } });
  }
  const row = await v(() => { const t = document.querySelector('#transcriptHead .tabs').getBoundingClientRect(), s = document.getElementById('side').getBoundingClientRect(); return t.right <= s.right + 1; });
  check('tab row stays inside the panel (scrolls when needed)', row);
  check('no cut-off or spilling controls in any tab at 300–560 px', total === 0, total + ' problems');
  // the same audit for the top bar (narrow windows) and every Settings tab
  const auditIn = sel => v(sel => {
    const box = document.querySelector(sel).getBoundingClientRect(), bad = [];
    for (const el of document.querySelectorAll(sel + ' button, ' + sel + ' select, ' + sel + ' label, ' + sel + ' .tab, ' + sel + ' .set-tab')) {
      if (!el.offsetParent || el.closest('[hidden]')) continue;
      const r = el.getBoundingClientRect(); if (!r.width) continue;
      if (r.right > box.right + 1) bad.push((el.id || el.textContent.trim().slice(0, 20)) + ' sticks out');
      else if (el.tagName === 'SELECT' ? el.scrollWidth > el.clientWidth + 2 : (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible')) bad.push((el.id || el.textContent.trim().slice(0, 20)) + ' text cut');
    }
    return bad;
  }, sel);
  let barBad = [];
  for (const W of [820, 1000, 1200]) { await page.setViewportSize({ width: W, height: 860 }); await page.waitForTimeout(400); const b = await auditIn('#bar'); if (b.length) barBad.push(W + 'px: ' + b.join(', ')); }
  check('top bar: nothing cut off at 820–1200 px windows', !barBad.length, barBad.join(' | '));
  await page.setViewportSize({ width: 1000, height: 760 });
  await page.click('#btnSettings'); await page.waitForTimeout(300);
  const setBad = [];
  for (const t of await v(() => [...document.querySelectorAll('#setTabs .set-tab')].map(b => b.textContent))) {
    await page.click(`#setTabs .set-tab >> text="${t}"`); await page.waitForTimeout(150);
    const b = await auditIn('#dlgSettings'); if (b.length) setBad.push(t + ': ' + b.slice(0, 5).join(', '));
  }
  check('Settings: nothing cut off on any tab', !setBad.length, setBad.join(' | '));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
