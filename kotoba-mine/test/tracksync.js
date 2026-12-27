// 0.55.0: the immersion tracker without the companion tab (his ask: he asks Claude through Claude Code on the Mac now).
// The background opens the tracker page for a moment in a background tab (never pinned, 0.63.1), sends the days, waits for the
// widget summary, and closes it. At most hourly on its own; at once from the player's Update tracker.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), URL0 = 'http://127.0.0.1:8766/companion.html';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-tsync-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(u => chrome.storage.local.set({ settings: { companionUrl: u, autoBreakdownAI: false, aiMode: 'off', trackAutoSync: false } }), URL0); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const v = (js, a) => page.evaluate(js, a);
  const tabs = () => sw.evaluate(u => chrome.tabs.query({ url: u + '*' }).then(t => t.map(x => ({ pinned: x.pinned, active: x.active }))), URL0);
  await page.waitForTimeout(4000); // the background's first send (3 s after start) finds auto sync off
  check('auto sync off: no tracker tab opened', !(await tabs()).length);
  await v(async () => { const s = (await chrome.storage.local.get('settings')).settings; s.trackAutoSync = true; await chrome.storage.local.set({ settings: s }); });
  // a day 5 days ago that never reached the page (the 3-days-only push lost those) + today
  await sw.evaluate(async () => {
    const st = (await chrome.storage.local.get('track')).track || {};
    const d = new Date(Tracker.day() + 'T12:00:00'); d.setDate(d.getDate() - 5); st[d.toLocaleDateString('en-CA')] = { km: { activeSec: 1200, words: 300 } };
    await chrome.storage.local.set({ track: st, trackSync: { okDay: d.toLocaleDateString('en-CA'), ok: true, at: 1 } });
    Tracker.add('km.activeSec', 1800); Tracker.add('km.words', 400); await Tracker.flush();
  });
  // watch the tab while the background sends
  let seen = null;
  const watch = (async () => { for (let i = 0; i < 60 && !seen; i++) { const t = await tabs(); if (t.length) seen = t[0]; await new Promise(r => setTimeout(r, 250)); } })();
  const t0 = Date.now();
  const r = await sw.evaluate(() => Tracker.push(false, 'auto'));
  await watch;
  check('sent with no tracker tab open', r && r.ok && r.viaTab, JSON.stringify(r) + ' ' + Math.round((Date.now() - t0) / 1000) + ' s');
  check('tab opened in the background, not pinned', seen && !seen.pinned && !seen.active, JSON.stringify(seen));
  check('tab closed again', !(await tabs()).length);
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/blank-for-db'); // same origin as the stub's fake db
  const db = await comp.evaluate(() => JSON.parse(localStorage.getItem('fake-db') || '{}'));
  const dks = Object.keys(db).filter(k => /\/d\d{4}-/.test(k)).sort();
  check('days since the last confirmed one were sent (not only the last 3)', dks.length >= 2 && db[dks[0]].auto.km.words === 300, dks.join(', '));
  const today = await sw.evaluate(() => Tracker.day());
  check('today saved with Anki numbers', db['data/users/u-test/d' + today] && db['data/users/u-test/d' + today].auto.anki && db['data/users/u-test/d' + today].auto.km.words === 400, JSON.stringify((db['data/users/u-test/d' + today] || {}).auto || {}).slice(0, 160));
  const sm = db['data/users/u-test/summary'];
  check('widget summary written before the tab closed', sm && sm.day === today && sm.todayMin >= 30, JSON.stringify(sm || {}).slice(0, 120));
  await comp.close();
  const sync = await sw.evaluate(async () => (await chrome.storage.local.get('trackSync')).trackSync);
  check('sync remembered', sync.ok && sync.okDay === today && sync.opened > 0, JSON.stringify(sync));
  // nothing new → no tab
  const r2 = await sw.evaluate(() => Tracker.push(false, 'auto'));
  check('nothing new: no tab opened', r2.same && !(await tabs()).length, JSON.stringify(r2));
  // something new, but within the hour → waits
  await sw.evaluate(async () => { Tracker.add('km.words', 5); await Tracker.flush(); });
  const r3 = await sw.evaluate(() => Tracker.push(false, 'auto'));
  check('new numbers within the hour wait', !r3.ok && r3.later && !(await tabs()).length, JSON.stringify(r3));
  // the player's Update tracker: at once
  await page.bringToFront(); await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await page.click('#trackChip'); await page.waitForSelector('#trackPanel:not([hidden])');
  await page.click('#trackPanel [data-tk=update]');
  await page.waitForFunction(() => /✓|Not sent/.test(document.getElementById('tkSt').textContent), null, { timeout: 90000 });
  check('Update tracker sends at once', /✓ Tracker updated from Anki/.test(await page.textContent('#tkSt')), await page.textContent('#tkSt'));
  check('tab closed after Update', !(await tabs()).length);
  await page.screenshot({ path: '/tmp/kmtsync_panel.png', clip: { x: 760, y: 0, width: 540, height: 420 } });
  // closing and reopening the panel says when it last sent
  await page.mouse.click(100, 600); await page.click('#trackChip'); await page.waitForTimeout(800);
  check('panel says when it last sent', /Sent to the tracker|✓ Sent/.test(await page.textContent('#tkSt')), await page.textContent('#tkSt'));
  // an open tracker tab is used as before, and left open
  const open = await ctx.newPage(); await open.goto(URL0); await open.waitForFunction(() => window.Track && window.Track.mode === 'db');
  await sw.evaluate(async () => { Tracker.add('km.words', 1); await Tracker.flush(); });
  const r4 = await sw.evaluate(() => Tracker.push(false, 'auto'));
  check('open tracker tab: sent there, tab stays', r4.ok && !r4.viaTab && (await tabs()).length === 1, JSON.stringify(r4));
  // 0.55.1 (his screenshot: "Kotoba Mine couldn't send: companion did not answer"): a dead tracker tab first in the list,
  // and a slow save (each changed day takes 3 s) no longer fail
  await open.close();
  const dead = await ctx.newPage(); await dead.goto(URL0 + '?dead'); await dead.evaluate(() => { document.querySelector('meta[name="kotoba-mine-companion"]').remove(); });
  const good = await ctx.newPage(); await good.goto(URL0); await good.waitForFunction(() => window.Track && window.Track.mode === 'db');
  await good.evaluate(() => localStorage.setItem('km-test-slowdb', '3000'));
  await sw.evaluate(async () => { const st = (await chrome.storage.local.get('track')).track; const ks = Object.keys(st).sort(); for (const k of ks) { st[k].km = { ...(st[k].km || {}), lookups: 7 }; } await chrome.storage.local.set({ track: st, trackSync: {} }); });
  await good.bringToFront(); await good.waitForTimeout(500);
  await good.click('#pullBtn');
  await good.waitForFunction(() => /✓|couldn|took too long|different tab|isn/.test(document.getElementById('pullSt').textContent), null, { timeout: 130000 });
  check('Get from Anki with a dead tab first and a slow save', /✓ Updated from Anki/.test(await good.textContent('#pullSt')), await good.textContent('#pullSt'));
  await good.evaluate(() => localStorage.removeItem('km-test-slowdb'));
  await sw.evaluate(async () => { Tracker.add('km.words', 2); await Tracker.flush(); });
  const r5 = await sw.evaluate(() => Tracker.push(false, 'auto'));
  check('background send skips the dead tab', r5.ok && !r5.viaTab, JSON.stringify(r5));
  await ctx.close();
  process.exit(0);
})().catch(e => { console.log('FAIL crashed | ' + e.message); process.exit(1); });
