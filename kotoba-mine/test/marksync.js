// 0.30.2: pop-up status buttons, sync reminder every N cards, Migaku-known words made mature in Anki. FRESH node test/servers.js first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs'), path = require('path'); fs.rmSync(__dirname + '/out_due.log', { force: true });
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-xn-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const mock = fs.readFileSync(out + 'migaku_mock.html', 'utf8');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'xn.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 8);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  await page.click('.tab[data-tab=mine]'); await page.waitForTimeout(800);
  // pop-up: status buttons
  await page.click('.tab[data-tab=transcript]').catch(() => {});
  await v(() => { const x = document.getElementById('video'); x.currentTime = 10.8; }); await page.waitForTimeout(300); await v(() => { window.__km.lastActive = -2; renderSubtitle(true); });
  await page.waitForTimeout(400);
  const w = await page.$('#subLine .w.content'); await w.hover(); await page.waitForSelector('#popup:not([hidden]) .pp-mks', { timeout: 5000 });
  const word = await v(() => wordKey(window.__km.popupWord.w));
  check('pop-up has Unknown / Learning / Known / Ignore', (await page.$$eval('#popup [data-mk]', b => b.map(x => x.dataset.mk).join())) === 'UNKNOWN,LEARNING,KNOWN,IGNORED');
  await page.click('#popup [data-mk=LEARNING]'); await page.waitForTimeout(500);
  check('marked learning', await v(k => Migaku.mark(k) === 'LEARNING', word), word);
  check('button shows it', await v(() => document.querySelector('#popup [data-mk=LEARNING]').classList.contains('on')));
  await page.screenshot({ path: out + 'shot_marks.png' });
  await page.click('#popup [data-mk=KNOWN]'); await page.waitForTimeout(500);
  check('then known', await v(k => Migaku.mark(k) === 'KNOWN', word));
  await page.click('#popup [data-mk=KNOWN]'); await page.waitForTimeout(500);
  check('again removes the mark', await v(k => !Migaku.mark(k), word));
  check('queued for Migaku', await v(async k => !((await chrome.storage.local.get('migakuPending')).migakuPending || {})[k], word));
  await page.keyboard.press('Escape');
  // sync reminder
  await v(() => { window.__km.settings.syncEvery = 3; return chrome.storage.local.set({ cardsSinceSync: 0 }); });
  await v(() => logStat('cards', 2)); await page.waitForTimeout(200);
  check('no reminder before 3', !/since your last sync/.test(await page.textContent('#toasts')));
  await v(() => logStat('cards', 1)); await page.waitForTimeout(300);
  check('reminder at 3 cards, with Sync now', /3 new cards since your last sync/.test(await page.textContent('#toasts')) && /Sync now/.test(await page.textContent('#toasts')));
  // Migaku knows 完璧 and 顔 (young cards in the mock Anki): offer to make them mature
  await v(() => { const real = Migaku.migakuStatus; Migaku.migakuStatus = f => ['完璧', '顔'].includes(f) ? 'KNOWN' : real(f); });
  const n = await v(() => ankiMatureFromMigaku());
  const tt = await page.textContent('#toasts'); console.log('  toast:', tt.replace(/\s+/g, ' ').slice(-220));
  check('offers to make the young cards mature', n === 2 && /Make mature/.test(tt) && /完璧/.test(tt));
  check('nothing changed before you say yes', !fs.existsSync(out + 'out_due.log'));
  await page.click('#toasts a:has-text("Make mature")'); await page.waitForTimeout(600);
  const due = fs.existsSync(out + 'out_due.log') ? fs.readFileSync(out + 'out_due.log', 'utf8') : '';
  check('sets them to a 21-day interval in Anki', /"cards":\[5002,5003\]/.test(due) && /"days":"21!"/.test(due), due.trim());
  check('settings for both', await v(() => !!document.querySelector('[name=syncEvery]') && !!document.querySelector('[name=ankiMatureFromMigaku]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
