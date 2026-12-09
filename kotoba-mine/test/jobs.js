// 0.21.1: background job cards, dialogs you can drag, shift-click ranges in checkbox lists,
// closing a dialog keeps its job running. Run `node test/servers.js` first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-jobs-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 }, acceptDownloads: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await ctx.route('https://raw.githubusercontent.com/**', r => r.fulfill({ body: fs.readFileSync(out + 'jpdb_freq.zip'), headers: { 'content-type': 'application/zip', 'content-length': String(fs.statSync(out + 'jpdb_freq.zip').size) } }));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  const v = js => page.evaluate(js);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));

  await page.click('.tab[data-tab=library]'); await page.waitForSelector('#libClips');
  await page.click('#libClips'); await page.waitForTimeout(300);
  await page.fill('#clipN', '2'); await page.waitForTimeout(500);
  await page.click('#clipNone');
  const rows = page.locator('#clipList .clip-row');
  await rows.nth(1).click(); await rows.nth(4).click({ modifiers: ['Shift'] });
  const picked = await v(() => [...document.querySelectorAll('#clipList input')].map(x => x.checked ? 1 : 0).join(''));
  check('shift-click ticks the range 2–5', picked === '011110', picked + ' · ' + await page.textContent('#clipCount'));
  await rows.nth(2).click(); await rows.nth(3).click({ modifiers: ['Shift'] });
  const picked2 = await v(() => [...document.querySelectorAll('#clipList input')].map(x => x.checked ? 1 : 0).join(''));
  check('shift-click unticks a range', picked2 === '010010', picked2);
  await rows.nth(2).click(); await rows.nth(3).click(); // back to 2–5

  // ▶ previews a clip inside the dialog without ticking it
  const before = await v(() => [...document.querySelectorAll('#clipList input')].map(x => x.checked ? 1 : 0).join(''));
  await page.click('#clipList .clip-row >> nth=0 >> .clip-play');
  await page.waitForTimeout(1500);
  const pv = await v(() => ({ shown: !document.getElementById('clipPvBox').hidden, t: document.getElementById('clipPv').currentTime, paused: document.getElementById('clipPv').paused, line: document.getElementById('clipPvLine').textContent, title: document.getElementById('clipPvTitle').textContent }));
  check('preview plays clip 1 in the dialog', pv.shown && !pv.paused && pv.t > 0.5 && pv.t < 7, JSON.stringify(pv));
  check('preview does not tick the row', before === await v(() => [...document.querySelectorAll('#clipList input')].map(x => x.checked ? 1 : 0).join('')));
  check('main video stays paused', await v(() => document.getElementById('video').paused));
  await page.screenshot({ path: out + 'shot_clip_preview.png' });
  await page.waitForFunction(() => document.getElementById('clipPvBox').hidden, null, { timeout: 12000 }).catch(() => {});
  const end = await v(() => document.getElementById('clipPv').currentTime);
  check('preview stops by itself at the clip end', await v(() => document.getElementById('clipPvBox').hidden) && end > 6 && end < 7.5, end.toFixed(2));
  await page.click('#clipList .clip-row >> nth=2 >> .clip-play'); await page.waitForTimeout(400);
  await page.click('#clipList .clip-row >> nth=2 >> .clip-play');
  check('■ stops it', await v(() => document.getElementById('clipPv').paused && document.getElementById('clipPvBox').hidden));

  // drag the dialog by its title
  const r0 = await page.locator('#dlgClips').boundingBox(), h = await page.locator('#dlgClips h2').boundingBox();
  await page.mouse.move(h.x + 40, h.y + 10); await page.mouse.down(); await page.mouse.move(h.x + 240, h.y + 70, { steps: 8 }); await page.mouse.up();
  const r1 = await page.locator('#dlgClips').boundingBox();
  check('dialog moved by dragging its title', Math.abs(r1.x - r0.x - 200) < 4 && Math.abs(r1.y - r0.y - 60) < 4, `${Math.round(r1.x - r0.x)},${Math.round(r1.y - r0.y)}`);
  check('dialog still open after drag', await v(() => document.getElementById('dlgClips').open));

  // audio only; start, then click outside: the dialog closes, the job keeps going as a card
  await page.uncheck('#clipCards'); await page.selectOption('#clipHow', 'browser'); // ffmpeg (the default since 0.23) runs no job
  await page.click('#clipGo'); await page.waitForTimeout(150);
  check('Cancel hidden while running', await v(() => document.getElementById('clipCancel').hidden));
  await page.mouse.click(6, 810);
  await page.waitForTimeout(200);
  check('outside click closes the dialog', !(await v(() => document.getElementById('dlgClips').open)));
  check('job still running', await v(() => !!window.__km.clipRun));
  check('job card shows', await page.isVisible('#jobs .job'), (await page.textContent('#jobs')).replace(/\s+/g, ' '));
  await page.screenshot({ path: out + 'shot_jobs_running.png' });
  await page.click('#jobs .job-btn:has-text("Show")');
  check('Show reopens the dialog', await v(() => document.getElementById('dlgClips').open));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.__km.clipRun, null, { timeout: 120000 });
  await page.waitForTimeout(300);
  console.log('  done card:', (await page.textContent('#jobs')).replace(/\s+/g, ' '));
  check('finished card says what was made', /4 clips done/.test(await page.textContent('#jobs')));

  // a dictionary download is a job too
  await page.click('#btnSettings'); await page.waitForTimeout(200);
  await v(() => { document.getElementById('dlgSettings').close(); renderDicts(); document.getElementById('dlgDicts').showModal(); });
  await page.click('[data-dl=jpdb]');
  await page.waitForTimeout(300);
  await v(() => document.getElementById('dlgDicts').close());
  check('dictionary job card', /Dictionary/.test(await page.textContent('#jobs')), (await page.textContent('#jobs')).replace(/\s+/g, ' ').slice(0, 160));
  await page.waitForFunction(() => /Installed/.test(document.getElementById('jobs').textContent), null, { timeout: 120000 }).catch(() => {});
  check('dictionary job finishes', /Installed/.test(await page.textContent('#jobs')));
  // fold into a pill
  await page.click('#jobs .job-pill');
  check('folds into a pill', await v(() => document.getElementById('jobs').classList.contains('folded')), await page.textContent('#jobs .job-pill'));
  await page.screenshot({ path: out + 'shot_jobs_folded.png' });
  await page.click('#jobs .job-pill');
  await page.screenshot({ path: out + 'shot_jobs_done.png' });
  console.log('ERR', errors); await ctx.close(); process.exit(0);
})();
