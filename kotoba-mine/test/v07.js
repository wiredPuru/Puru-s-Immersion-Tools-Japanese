const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
for (const f of ['out_notes.jsonl', 'out_deleted.log', 'out_updated.log', 'out_find.log']) try { fs.unlinkSync(out + f); } catch {}
const toasts = p => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).join(' || '));
const nNotes = () => fs.existsSync(out + 'out_notes.jsonl') ? fs.readFileSync(out + 'out_notes.jsonl', 'utf8').trim().split('\n').length : 0;
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-7-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 820 }, acceptDownloads: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  await ctx.route('https://study.migaku.com/**', r => r.request().resourceType() === 'document' ? r.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(out + 'migaku_mock.html', 'utf8') }) : r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await ctx.route('https://assets.languagepod101.com/**', r => r.fulfill({ status: 200, contentType: 'audio/mpeg', body: fs.readFileSync(out + 'jpod.mp3') }));
  const errors = [];
  const comp = await ctx.newPage();
  await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800); await comp.click('#connect');
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = ctx.pages().find(p => p.url().includes('player.html')) || await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`chrome-extension://${id}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', pitchAudio: 'off', wordAudio: false, ankiWordFields: 'Word' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  for (const z of ['en.zip', 'jpdb_freq.zip']) { await page.setInputFiles('#pickDict', out + z); await page.waitForFunction(z => document.getElementById('dictProgress').textContent.includes('Installed') && !document.getElementById('dictProgress').textContent.includes(z === 'en.zip' ? 'JPDB' : 'Test JMdict'), z, { timeout: 160000 }); }
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + 'mine.srt');
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  // 1. Sync (Migaku + Anki)
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  console.log('1 sync btn:', await page.textContent('#btnSync'), '| title:', await page.getAttribute('#btnSync', 'title'));
  console.log('  toasts:', await toasts(page));
  // 2. gap highlight
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 3.8; });
  await page.waitForTimeout(600);
  console.log('2 gap highlight:', await page.evaluate(() => { const a = document.querySelector('#transcript .cue.active'); return a ? [a.dataset.i, a.className] : null; }));
  // 3. card, duplicate, undo
  await page.evaluate(() => { const v = document.getElementById('video'); v.currentTime = 4.6; });
  await page.waitForTimeout(600);
  const hov = async txt => { await page.mouse.move(5, 5); await page.locator('#subLine .w', { hasText: txt }).first().hover(); await page.waitForSelector('#popup:not([hidden]) .pp-word'); await page.waitForTimeout(400); };
  await hov('完璧');
  console.log('3 popup status:', await page.evaluate(() => (document.querySelector('#popup .pp-status') || {}).textContent));
  const before = nNotes();
  await page.keyboard.press('q');
  for (let i = 0; i < 40 && nNotes() === before; i++) await page.waitForTimeout(500);
  await page.waitForTimeout(800);
  console.log('  notes after q:', nNotes() - before, '| toasts:', (await toasts(page)).slice(0, 200));
  await hov('完璧'); await page.keyboard.press('q'); await page.waitForTimeout(2500);
  console.log('  dup toast:', (await toasts(page)).slice(-250));
  const addEx = page.locator('#toasts a', { hasText: 'Add this sentence' });
  if (await addEx.count()) { await addEx.first().click(); await page.waitForTimeout(4000); console.log('  updated log:', fs.existsSync(out + 'out_updated.log') ? fs.readFileSync(out + 'out_updated.log', 'utf8').slice(0, 200) : 'none'); }
  await page.mouse.move(5, 5);
  await page.keyboard.press('u'); await page.waitForTimeout(1500);
  console.log('  undo deleted:', fs.existsSync(out + 'out_deleted.log') ? fs.readFileSync(out + 'out_deleted.log', 'utf8').trim() : 'none', '|', (await toasts(page)).slice(-120));
  // 4. mark known
  await hov('顔'); await page.keyboard.press('k'); await page.waitForTimeout(600);
  console.log('4 mark:', await page.evaluate(async () => { const s = await chrome.storage.local.get(['wordMarks', 'migakuPending']); return JSON.stringify(s); }));
  // 5. Mine tab -> queue all i+1 -> run
  await page.mouse.move(5, 5);
  await page.click('.tab[data-tab=mine]'); await page.waitForTimeout(500);
  console.log('5 mine head:', (await page.textContent('#mineHead')).slice(0, 200));
  console.log('  picker badges:', await page.evaluate(() => [...document.querySelectorAll('#mineList .mine-row')].slice(0, 3).map(r => r.textContent.slice(0, 80))));
  const qa = page.locator('#mineHead button', { hasText: 'i+1' });
  if (await qa.count()) await qa.first().click(); else console.log('  no queue i+1 button');
  await page.waitForTimeout(400);
  console.log('  queue count:', await page.textContent('#queueCount'));
  await page.click('.tab[data-tab=queue]'); await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'shot_queue.png' });
  const nb = nNotes();
  const run = page.locator('#queueHead button', { hasText: /Make|Run|Mine/ });
  console.log('  queue buttons:', await page.evaluate(() => [...document.querySelectorAll('#queueHead button')].map(b => b.textContent)));
  if (await run.count()) { await run.first().click(); for (let i = 0; i < 90; i++) { await page.waitForTimeout(1000); if (await page.evaluate(() => !document.querySelector('#queueList .q-row.busy'))) { if (i > 3) break; } } }
  console.log('  batch notes:', nNotes() - nb, '| queue rows:', await page.evaluate(() => [...document.querySelectorAll('#queueList .q-row')].map(r => r.className + ':' + r.textContent.slice(0, 40))));
  // 6. Library
  await page.click('.tab[data-tab=library]'); await page.waitForTimeout(800);
  await page.setInputFiles('#libAdd', [out + 'test.srt']); await page.waitForTimeout(1500);
  console.log('6 library:', (await page.textContent('#library')).slice(0, 500));
  const comp2 = page.locator('#libComp'); if (await comp2.count()) { await comp2.click(); await page.waitForTimeout(3000); }
  console.log('  table:', await page.evaluate(() => [...document.querySelectorAll('.lib-table tr')].map(r => r.textContent).join(' / ')));
  await page.fill('#libQ', '特徴'); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  console.log('  search:', (await page.textContent('#libResults')).slice(0, 300));
  await page.screenshot({ path: out + 'shot_library.png' });
  const dl = page.waitForEvent('download', { timeout: 60000 }).catch(e => null);
  if (await page.locator('#libCondensed').count()) { await page.click('#libCondensed'); const d = await dl; console.log('  condensed:', d ? d.suggestedFilename() : 'no download', '|', await page.textContent('#libMsg')); if (d) { const p = out + 'out_condensed.mp3'; await d.saveAs(p); console.log('  size', fs.statSync(p).size); } }
  // 7. shadowing
  await page.click('.tab[data-tab=transcript]');
  await page.keyboard.press('h'); await page.waitForTimeout(200);
  await page.evaluate(() => { const v = document.getElementById('video'); v.currentTime = 9.0; v.play(); });
  await page.waitForTimeout(1600);
  console.log('7 shadow badge:', await page.textContent('#shadowBadge'), '| paused:', await page.evaluate(() => document.getElementById('video').paused));
  await page.waitForTimeout(6000);
  console.log('  after turn:', await page.textContent('#shadowBadge'), '| t:', await page.evaluate(() => document.getElementById('video').currentTime.toFixed(1)));
  await page.keyboard.press('h');
  // 8. teach
  await page.evaluate(() => document.getElementById('video').pause());
  await page.evaluate(() => window.teachMigaku ? 0 : 0);
  await page.evaluate(() => { chrome.permissions.request = async () => true; });
  await page.click('#btnSettings'); await page.click('#btnTeach');
  await page.waitForFunction(() => !document.getElementById('teachGo').disabled, null, { timeout: 40000 }).catch(() => {});
  console.log('8 teach msg:', (await page.textContent('#teachMsg')).slice(0, 80));
  await mig.evaluate(() => fetch('/api/words/status', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer SECRET123' }, body: JSON.stringify({ word: '特徴', status: 'KNOWN' }) }));
  await page.bringToFront();
  const dl2 = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
  await page.click('#teachGo'); const d2 = await dl2;
  if (d2) { const p = out + 'out_capture.json'; await d2.saveAs(p); const c = fs.readFileSync(p, 'utf8'); console.log('  capture has secret?', c.includes('SECRET123'), '| reqs:', [...JSON.parse(c).network, ...JSON.parse(c).pageRequests].map(r => r.method + ' ' + r.url)); }
  console.log('  teach msg:', (await page.textContent('#teachMsg')).slice(0, 160));
  console.log('ERRORS', errors);
  await ctx.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
