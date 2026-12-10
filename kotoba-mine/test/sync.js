const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const EXT = require('path').join(__dirname, '../extension'), out = __dirname + '/';
const ts = s => { const ms = Math.round(s * 1000); return `00:00:${String(Math.floor(ms / 1000)).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-sy-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 420 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const mock = fs.readFileSync(out + 'migaku_mock.html', 'utf8');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  const lines = [];
  for (let k = 0; k < 40; k++) lines.push(`${k + 1}\n${ts(k * 0.3)} --> ${ts(k * 0.3 + 0.25)}\n今日は天気がいい${k}。\n`);
  fs.writeFileSync('/tmp/many.srt', lines.join('\n'));
  await page.setInputFiles('#pickSubs', '/tmp/many.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  const pos = () => page.evaluate(() => { const box = document.getElementById('transcript'), a = box.querySelector('.cue.active'); if (!a) return 'none'; const r = a.getBoundingClientRect(), b = box.getBoundingClientRect(); return { i: a.dataset.i, offsetFromTop: Math.round(r.top - b.top), sync: document.getElementById('syncBtn').textContent }; });
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 6.05; }); await page.waitForTimeout(1500);
  console.log('synced:', await pos());
  await page.mouse.move(1100, 250); await page.mouse.wheel(0, 300); await page.waitForTimeout(300);
  console.log('after wheel:', await pos());
  await page.evaluate(() => { document.getElementById('video').currentTime = 9.05; }); await page.waitForTimeout(1200);
  console.log('moved video while unsynced:', await pos());
  await page.click('#syncBtn'); await page.waitForTimeout(1200);
  console.log('after Sync:', await pos());
  await page.click('#transcript .cue[data-i="31"] time').catch(e => console.log(e.message.slice(0, 60))); await page.waitForTimeout(300);
  console.log('click line 31:', await page.evaluate(() => [...document.querySelectorAll('#transcript .picked')].map(e => e.dataset.i)), await pos());
  await page.screenshot({ path: out + 'shot_sync.png' });
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 }).catch(() => {});
  await page.click('.tab[data-tab=mine]'); await page.waitForTimeout(800);
  await page.click('#mfClear').catch(() => {}); await page.waitForTimeout(500);
  const rows = await page.$$('.mine-row');
  if (rows.length) { await (await rows[rows.length - 1].$('.mr-line')).click(); await page.waitForTimeout(200); console.log('mine rows', rows.length, 'picked:', await page.$$eval('#mineList .picked', e => e.length)); }
  console.log('errors', errors);
  await ctx.close();
})();
