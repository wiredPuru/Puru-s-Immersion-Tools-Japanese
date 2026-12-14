// 0.38.0: immersion tracker. Kotoba Mine counts time (active / passive / freeform), words read, look-ups and cards,
// takes counts from Kotoba Everywhere / Kotoba Manga, logs time by hand, and sends it all to the companion page,
// whose Tracker view (phone too) saves it per person and lets you log, fix and delete time and set goals.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/', shots = '/tmp/kmtrack/';
require('fs').mkdirSync(shots, { recursive: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-track-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const comp = await ctx.newPage(); const cerr = []; comp.on('pageerror', e => cerr.push(e.message));
  await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(600);
  check('companion opens on the tracker', await comp.evaluate(() => !document.getElementById('viewTrack').hidden && document.getElementById('viewComp').hidden));
  await comp.waitForFunction(() => window.Track && window.Track.mode === 'db');
  check('tracker uses the private database', /Only you can see them/.test(await comp.textContent('#storeNote')));
  check('Connect banner on the tracker tab until connected', await comp.isVisible('#connBanner'));
  await comp.screenshot({ path: shots + 'comp_banner.png', clip: { x: 300, y: 0, width: 700, height: 300 } });
  await comp.click('#connect');
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  check('banner gone once connected', !(await comp.isVisible('#connBanner')));

  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const v = (js, a) => page.evaluate(js, a);
  const today = () => v(async () => { await Tracker.flush(); return ((await chrome.storage.local.get('track')).track || {})[Tracker.day()] || {}; });
  check('day ends at 4 AM', await v(() => Tracker.day(new Date('2026-12-15T03:30:00').getTime()) === '2026-12-14' && Tracker.day(new Date('2026-12-15T04:30:00').getTime()) === '2026-12-15'));

  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  // active: play ~5 s
  await v(() => { const x = document.getElementById('video'); x.muted = true; x.currentTime = 0; x.play(); });
  await page.waitForTimeout(5200);
  await v(() => { document.getElementById('video').pause(); trackSave(true); });
  let t = await today();
  check('watching counts as active time', t.km && t.km.activeSec >= 3 && !t.km.passiveSec, JSON.stringify(t.km));
  check('words of the lines that played are counted', t.km && t.km.words > 0, 'words ' + (t.km && t.km.words));
  // passive via the chip menu
  await page.click('#trackChip'); await page.waitForSelector('#trackPanel:not([hidden])');
  await page.screenshot({ path: shots + 'km_panel.png', clip: { x: 760, y: 0, width: 540, height: 400 } });
  await page.click('#trackPanel [data-tk=passive]');
  check('mode switch saved', await v(() => window.__km.settings.trackMode) === 'passive');
  await v(() => { const x = document.getElementById('video'); x.play(); }); await page.waitForTimeout(4200);
  await v(() => { document.getElementById('video').pause(); trackSave(true); });
  t = await today();
  check('background listening counts as passive', t.km.passiveSec >= 3, JSON.stringify(t.km));
  // freeform stopwatch: video not counted twice
  await page.click('#trackChip'); if (await v(() => document.getElementById('trackPanel').hidden)) await page.click('#trackChip');
  await page.click('#trackPanel [data-tk=free]');
  const pas0 = t.km.passiveSec;
  await v(() => document.getElementById('video').play()); await page.waitForTimeout(4500);
  check('chip shows the running stopwatch', await v(() => !!document.querySelector('#trackChip .tk-rec') && /0:00:0\d/.test(document.getElementById('trackChip').textContent)), await page.textContent('#trackChip'));
  await page.click('#trackPanel [data-tk=free]'); await v(() => document.getElementById('video').pause());
  t = await today();
  check('freeform time counted', t.km.freeSec >= 3, JSON.stringify(t.km));
  check('video not counted twice while freeform runs', t.km.passiveSec - pas0 <= 2, `${pas0} → ${t.km.passiveSec}`);
  // look-ups once per word, cards
  await v(() => { trackLookup('食べる'); trackLookup('食べる'); trackLookup('猫'); logStat('cards', 2); });
  t = await today();
  check('look-ups count each word once', t.km.lookups === 2, t.km.lookups);
  check('cards counted', t.km.cards === 2, t.km.cards);
  // other extensions
  await sw.evaluate(async () => { await KMExt.handle({ type: 'km-track', add: { 'ke.shown': 40, 'ke.hovered': 3, 'manga.lines': 7, 'km.cards': 999, 'ke.evil': 5 } }); await Tracker.flush(); });
  t = await today();
  check('Kotoba Everywhere / Manga counts accepted', t.ke && t.ke.shown === 40 && t.ke.hovered === 3 && t.manga.lines === 7, JSON.stringify([t.ke, t.manga]));
  check('other extensions can\'t change Kotoba Mine numbers', t.km.cards === 2 && !(t.ke || {}).evil);
  // log time by hand
  await page.fill('#tkMin', '30'); await page.selectOption('#tkType', 'reading'); await page.fill('#tkNote', 'NHK Easy');
  await page.click('#trackPanel [data-tk=log]');
  await page.waitForTimeout(300);
  // push to the companion
  const r = await v(() => new Promise(res => chrome.runtime.sendMessage({ type: 'km-track-push' }, res)));
  check('sent to the companion', r && r.ok, JSON.stringify(r));
  const db = await comp.evaluate(() => JSON.parse(localStorage.getItem('fake-db') || '{}'));
  const dk = Object.keys(db).find(k => /\/d\d{4}-/.test(k)), doc = db[dk] || {};
  check('saved under the person\'s private path', /^data\/users\/u-test\/d\d{4}-\d\d-\d\d$/.test(dk || ''), dk);
  check('day saved with counts + Anki', doc.auto && doc.auto.km.words > 0 && doc.auto.anki && doc.auto.anki.reviews === 42 && doc.auto.anki.newCards === 4, JSON.stringify(doc.auto && doc.auto.anki));
  check('logged time arrived', (doc.logs || []).some(l => l.min === 30 && l.type === 'reading' && l.note === 'NHK Easy'));
  check('sent logs removed from Kotoba Mine', !(await v(async () => (await chrome.storage.local.get('trackLogs')).trackLogs || [])).length);
  const rem = await v(async () => (await chrome.storage.local.get('trackRemote')).trackRemote);
  check('companion answers today\'s logged time + goal', rem && rem.logMin === 30 && rem.goalMin === 120, JSON.stringify(rem));
  await v(() => renderTrackChip()); await page.waitForTimeout(200);
  check('chip counts the logged time', /3\dm|3\dm/.test(await page.textContent('#trackChip')), await page.textContent('#trackChip'));
  const writes = await comp.evaluate(() => window.__dbWrites);
  await v(() => new Promise(res => chrome.runtime.sendMessage({ type: 'km-track-push' }, res)));
  check('no write when nothing changed', await comp.evaluate(() => window.__dbWrites) === writes);
  await comp.waitForTimeout(300);
  check('tracker page shows today', /3\dm/.test(await comp.textContent('#tTime')) && /reading/.test(await comp.textContent('#tSplit')), await comp.textContent('#tTime') + ' / ' + await comp.textContent('#tSplit'));
  check('tiles: words read, Anki, pages', await comp.evaluate(() => { const t = document.getElementById('tiles').textContent; return /Words read/.test(t) && /Anki reviews/.test(t) && /42/.test(t) && /Words on pages/.test(t); }));
  await comp.screenshot({ path: shots + 'comp_desktop.png', fullPage: true });

  // phone: log, edit, delete, timer, goals; add some past days for the charts
  await comp.evaluate(() => { const o = JSON.parse(localStorage.getItem('fake-db')); const day = n => { const x = new Date(Date.now() - 4 * 3600e3); x.setDate(x.getDate() - n); return x.toLocaleDateString('en-CA'); };
    for (let n = 1; n < 60; n++) if (n % 5) o['data/users/u-test/d' + day(n)] = { auto: { km: { activeSec: (n * 997 % 7000), passiveSec: (n * 613 % 3000), words: n * 37 % 900 }, migakuKnown: 2400 - n * 3 }, logs: n % 3 ? [] : [{ id: 'x' + n, min: 25, type: 'listening', at: 1 }] };
    localStorage.setItem('fake-db', JSON.stringify(o)); });
  const phone = await ctx.newPage(); const perr = []; phone.on('pageerror', e => perr.push(e.message));
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto('http://127.0.0.1:8766/companion.html'); await phone.waitForFunction(() => window.Track && window.Track.mode === 'db'); await phone.waitForTimeout(300);
  await phone.selectOption('#lType', 'listening'); await phone.click('[data-q="15"]'); await phone.waitForTimeout(200);
  const logsTxt = () => phone.textContent('#logs');
  check('phone: +15m logs listening', /Listening/.test(await logsTxt()) && /15m/.test(await logsTxt()), await logsTxt());
  const first = phone.locator('#logs li', { hasText: '15m' }).first();
  await first.locator('button', { hasText: 'Edit' }).click(); await phone.fill('#logs input.min', '20'); await phone.click('#logs button:has-text("Save")'); await phone.waitForTimeout(200);
  check('phone: fix an entry', /20m/.test(await logsTxt()) && !/15m/.test(await logsTxt()), await logsTxt());
  await phone.click('#tmBtn'); await phone.waitForTimeout(2300);
  check('phone: timer runs', /0:00:0[1-9]/.test(await phone.textContent('#tmClock')) && /Stop/.test(await phone.textContent('#tmBtn')));
  await phone.evaluate(() => { const o = JSON.parse(localStorage.getItem('fake-db')); o['data/users/u-test/settings'].timer.start -= 12 * 60000; localStorage.setItem('fake-db', JSON.stringify(o)); });
  await phone.reload(); await phone.waitForFunction(() => window.Track && window.Track.mode === 'db'); await phone.waitForTimeout(300);
  await phone.click('#tmBtn'); await phone.waitForTimeout(300);
  check('phone: stopping the timer logs it (survives a reload)', /Timer/.test(await logsTxt()) && /12m/.test(await logsTxt()), await logsTxt());
  await phone.fill('#gMin', '90'); await phone.click('#gSave'); await phone.waitForTimeout(200);
  check('goals saved', /of 1h 30m/.test(await phone.textContent('#tTime')), await phone.textContent('#tTime'));
  check('streak + total hours shown', +(await phone.textContent('#tStreak')) >= 0 && +(await phone.textContent('#tTotal')).replace(/,/g, '') > 10, await phone.textContent('#tStreak') + ' / ' + await phone.textContent('#tTotal'));
  check('heatmap has 18 weeks', await phone.evaluate(() => document.querySelectorAll('#heat i').length) >= 120);
  check('week chart has 7 days', await phone.evaluate(() => document.querySelectorAll('#week rect.hit').length) === 7);
  check('page fits the phone (no sideways scroll)', await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await phone.screenshot({ path: shots + 'comp_phone.png', fullPage: true });
  await phone.emulateMedia({ colorScheme: 'light' }); await phone.screenshot({ path: shots + 'comp_phone_light.png', fullPage: true });
  // tap a heat cell → that day opens
  await phone.locator('#heat i').nth(100).click(); await phone.waitForTimeout(200);
  check('tapping a day opens it', !/Today/.test(await phone.textContent('#dTitle')), await phone.textContent('#dTitle'));
  await phone.click('#dTitle'); await phone.waitForTimeout(200);
  check('tapping the day title goes back to today', /Today/.test(await phone.textContent('#dTitle')));
  const before = await phone.evaluate(() => document.querySelectorAll('#logs li').length);
  await phone.locator('#logs li', { hasText: 'Timer' }).locator('button[aria-label=Delete]').click(); await phone.waitForTimeout(200);
  check('phone: delete an entry', await phone.evaluate(() => document.querySelectorAll('#logs li').length) === before - 1);
  // no database (signed out / view-only): keeps numbers in the browser
  const ro = await ctx.newPage(); await ro.goto('http://127.0.0.1:8766/companion.html#x'); await ro.evaluate(() => localStorage.setItem('km-test-nodb', '1')); await ro.reload();
  await ro.waitForFunction(() => window.Track && window.Track.mode === 'local'); await ro.click('[data-q="30"]'); await ro.waitForTimeout(200);
  check('no database: saves in this browser and says so', /this browser only/.test(await ro.textContent('#storeNote')) && /30m/.test(await ro.textContent('#logs')));
  await ro.evaluate(() => localStorage.removeItem('km-test-nodb'));
  check('no page errors', !errors.length && !cerr.length && !perr.length, [...errors, ...cerr, ...perr].join('\n').slice(0, 600));
  await ctx.close();
})();
