// 0.20.2: every dialog has ✕, closes on outside click / Esc, no lone Close/Done buttons; typed dialogs ask before discarding.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-dl-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const all = await page.$$eval('dialog', ds => ds.map(d => d.id));
  const res = [];
  for (const d of all) {
    // X
    await page.evaluate(d => document.getElementById(d).showModal(), d);
    await page.click(`#${d} > .dlg-x`);
    const afterX = await page.evaluate(d => document.getElementById(d).open, d);
    if (afterX) await page.evaluate(d => document.getElementById(d).close(), d);
    // outside click
    await page.evaluate(d => document.getElementById(d).showModal(), d);
    await page.mouse.click(8, 790);
    const afterOut = await page.evaluate(d => document.getElementById(d).open, d);
    if (afterOut) await page.evaluate(d => document.getElementById(d).close(), d);
    const lone = await page.$$eval(`#${d} button`, bs => bs.filter(b => /^(Close|Done)$/.test(b.textContent.trim())).length);
    res.push(`${d}: X ${afterX ? 'STAYED OPEN' : 'closes'}, outside ${afterOut ? 'STAYED OPEN' : 'closes'}, Close/Done buttons ${lone}`);
  }
  console.log(res.join('\n'));
  // typed dialog asks first
  await page.evaluate(() => document.getElementById('dlgLineEdit').showModal());
  await page.fill('#lineEditText', 'changed text');
  await page.mouse.click(8, 790);
  console.log('line edit after outside click: open =', await page.evaluate(() => document.getElementById('dlgLineEdit').open), 'bar =', await page.$eval('#dlgLineEdit .dlg-dirty', e => e.innerText.replace(/\s+/g, ' ')).catch(() => null));
  await page.screenshot({ path: out + 'shot_dialogs_dirty.png' });
  await page.click('#dlgLineEdit .dlg-dirty [data-d=discard]');
  console.log('after Discard open =', await page.evaluate(() => document.getElementById('dlgLineEdit').open));
  await page.click('#btnSubs').catch(() => {}); await page.click('[data-act=subSearch]').catch(() => {});
  await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'shot_dialogs_x.png' });
  console.log('errors', errors);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
