// 0.38.0: immersion tracker. Kotoba Mine counts time (active / passive / freeform), words read, look-ups and cards,
// takes counts from Kotoba Everywhere / Kotoba Manga, logs time by hand, and sends it all to the companion page,
// whose Tracker view (phone too) saves it per person and lets you log, fix and delete time and set goals.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/', shots = '/tmp/kmtrack/';
require('fs').mkdirSync(shots, { recursive: true });
// nothing may sit on top of anything else (text measured line by line, and controls)
const overlaps = pg => pg.evaluate(() => {
  const atoms = [], bad = [];
  const vis = el => { for (let a = el; a; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.display === 'none' || cs.visibility === 'hidden' || a.hidden) return false; } return true; };
  for (const el of document.querySelectorAll('body *')) {
    if (el.matches('script, style, option, svg *') || !el.getClientRects().length || !vis(el) || el.id === 'tip') continue;
    if (el.matches('button, input, select, textarea')) { atoms.push({ el, r: el.getBoundingClientRect() }); continue; }
    if (el.closest('button, select')) continue;
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); for (const r of rg.getClientRects()) atoms.push({ el, r }); }
  }
  for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) {
    const a = atoms[i], b = atoms[j]; if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 2) bad.push(`"${a.el.textContent.trim().slice(0, 20)}" × "${b.el.textContent.trim().slice(0, 20)}"`);
  }
  return bad.slice(0, 5);
});
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-track-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const comp = await ctx.newPage(); const cerr = []; comp.on('pageerror', e => cerr.push(e.message));
  await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(600);
  check('companion opens on the tracker', await comp.evaluate(() => !document.getElementById('viewTrack').hidden && document.getElementById('viewComp').hidden));
  await comp.waitForFunction(() => window.Track && window.Track.mode === 'db');
  check('tracker uses the private database', /Only you can see them/.test(await comp.textContent('#storeNote')));
  // 0.53.0: the page connects by itself, so no Connect banner unless Claude refuses
  await comp.screenshot({ path: shots + 'comp_banner.png', clip: { x: 300, y: 0, width: 700, height: 300 } });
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
  check('tiles: words read, Anki reviews (cards that were not new), new words, pages', await comp.evaluate(() => { const t = document.getElementById('tiles').textContent; return /Words read/.test(t) && /2Anki reviews/.test(t) && /2New words4 new cards/.test(t) && /Words on pages/.test(t); }));
  // YouTube with Kotoba Manga's subtitles (0.40.0): 10 minutes watched, 50 words, a card → watching time on the tracker page
  await sw.evaluate(async () => { await KMExt.handle({ type: 'km-track', add: { 'yt.activeSec': 600, 'yt.words': 50, 'yt.lookups': 2, 'yt.cards': 9 } }); await Tracker.flush(); });
  t = await today();
  check('YouTube counts accepted (cards only through km-add-card)', t.yt && t.yt.activeSec === 600 && t.yt.words === 50 && t.yt.lookups === 2 && !t.yt.cards, JSON.stringify(t.yt));
  await v(() => renderTrackChip()); await page.waitForTimeout(200);
  check('chip adds the YouTube time', /4\dm/.test(await page.textContent('#trackChip')), await page.textContent('#trackChip'));
  const r2 = await v(() => new Promise(res => chrome.runtime.sendMessage({ type: 'km-track-push' }, res))); await comp.waitForTimeout(1500);
  check('YouTube day sent', r2 && r2.ok, JSON.stringify(r2));
  check('tracker page: YouTube time counts as watching', /4\dm/.test(await comp.textContent('#tTime')) && /10m watching/.test(await comp.textContent('#tSplit')), await comp.textContent('#tTime') + ' / ' + await comp.textContent('#tSplit'));
  check('tracker page: an On YouTube tile, its words in Words read', await comp.evaluate(() => { const t = document.getElementById('tiles').textContent; return /10mOn YouTube/.test(t) && /50 on YouTube/.test(t); }), await comp.textContent('#tiles'));
  await comp.waitForTimeout(3500);
  const sm = await comp.evaluate(() => JSON.parse(localStorage.getItem('fake-db'))['data/users/u-test/summary']);
  check('summary for the iPhone widget', sm && sm.todayMin >= 30 && sm.goalMin === 120 && sm.week.length === 7 && sm.weeks18.length === 126 && sm.reviews === 2 && sm.newWords === 2 && sm.newCards === 4, JSON.stringify(sm).slice(0, 200));
  const dayAnki = await sw.evaluate(async () => (await Tracker.all())[Tracker.day()].anki);
  check('Anki per deck: new cards (first answered today) and reviews', dayAnki.decks.Mining && dayAnki.decks.Mining.nw === 1 && dayAnki.decks.Mining.rv === 2 && dayAnki.decks['Clips::K-On Ep 01'].nw === 1 && dayAnki.newWords === 2 && dayAnki.types && dayAnki.types.X && dayAnki.types.X.nw === 2, JSON.stringify(dayAnki));
  const akTxt = await comp.textContent('#deckCard');
  check('Anki today: new words, new cards, reviews, and per deck New / Reviews / Time with a total', !(await comp.evaluate(() => document.getElementById('deckCard').hidden)) && /Anki today/.test(akTxt) && /new words/.test(akTxt) && /reviews/.test(akTxt) && /DeckNewReviewsTime/.test(akTxt) && /K-On Ep 01/.test(akTxt) && /All/.test(akTxt), akTxt);
  { // his ask: hover "New words" → new cards and reviews by deck; "By deck ↓" jumps to the Anki card
    const tile = comp.locator('#tiles .tile[data-pop]').filter({ hasText: 'New words' });
    await tile.locator('span').first().hover(); await comp.waitForTimeout(200);
    const pop = await comp.evaluate(() => { const p = document.getElementById('deckPop'); return p.hidden ? '' : p.textContent; });
    check('hover New words: pop-up with new cards and reviews per deck + total', /by deck/.test(pop) && /DeckNewReviews/.test(pop) && /K-On Ep 01/.test(pop) && /All/.test(pop), pop);
    await comp.screenshot({ path: shots + 'comp_deckpop.png' });
    await comp.mouse.move(5, 5); await comp.waitForTimeout(150);
    check('pop-up hides when the mouse leaves', await comp.evaluate(() => document.getElementById('deckPop').hidden));
    await tile.locator('.tlink').click(); await comp.waitForTimeout(900);
    { const m = await comp.evaluate(() => { const r = document.getElementById('deckCard').getBoundingClientRect(); return [r.top, innerHeight, scrollY, document.documentElement.scrollHeight]; }); check('By deck ↓ scrolls to the Anki card', m[0] >= -2 && m[0] < m[1] / 2, JSON.stringify(m)); }
    await comp.evaluate(() => scrollTo(0, 0));
  }
  { // his ask: a button to update the page now: on the page (↻ Get from Anki) and in Kotoba Mine's tracker panel
    await comp.click('#pullBtn');
    await comp.waitForFunction(() => /Updated from Anki|didn't|couldn't|isn't|took/.test(document.getElementById('pullSt').textContent), null, { timeout: 30000 }).catch(() => {});
    const st = await comp.textContent('#pullSt');
    check('page ↻ Get from Anki: Kotoba Mine fetches from Anki and the page says so', /✓ Updated from Anki at/.test(st), st);
    await comp.screenshot({ path: shots + 'comp_pull.png', clip: await comp.evaluate(() => { const r = document.querySelector('.pullRow').getBoundingClientRect(); return { x: 0, y: Math.max(0, r.top + scrollY - 20), width: innerWidth, height: 420 }; }) });
    if (await page.evaluate(() => $('#trackPanel').hidden)) await page.click('#trackChip');
    await page.click('#trackPanel [data-tk=update]');
    await page.waitForFunction(() => /✓|Not sent|Open the tracker/.test(($('#tkSt') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {});
    const kst = await page.evaluate(() => $('#tkSt').textContent);
    check('Kotoba Mine ↻ Update tracker: updated from Anki', /✓ Tracker updated from Anki/.test(kst), kst);
    await page.screenshot({ path: shots + 'km_update.png' });
    const bare = await require('playwright').chromium.launch({ executablePath: require('./pw').executablePath }); const bp = await bare.newPage();
    await bp.goto('http://127.0.0.1:8766/companion.html'); await bp.waitForTimeout(400); await bp.click('#pullBtn'); await bp.waitForTimeout(1900);
    const bst = await bp.textContent('#pullSt');
    check('page without Kotoba Mine (Claude app): says to open it in Helium', /Open this page in Helium/.test(bst), bst);
    check('button usable again after that', !(await bp.evaluate(() => document.getElementById('pullBtn').disabled)));
    await bare.close();
  }
  check('Anki time shown apart from the immersion goal', /in Anki/.test(await comp.textContent('#tSplit')), await comp.textContent('#tSplit'));
  check('summary has the Anki time', sm.ankiMin >= 0 && Array.isArray(sm.decks) && sm.decks.length === 2, JSON.stringify(sm.decks));
  let ov = await overlaps(comp); check('desktop tracker: nothing overlaps', !ov.length, ov.join(' · '));
  await comp.screenshot({ path: shots + 'comp_desktop.png', fullPage: true });

  // phone: log, edit, delete, timer, goals; add some past days for the charts
  await comp.evaluate(() => { const o = JSON.parse(localStorage.getItem('fake-db')); const day = n => { const x = new Date(Date.now() - 4 * 3600e3); x.setDate(x.getDate() - n); return x.toLocaleDateString('en-CA'); };
    for (let n = 1; n < 60; n++) if (n % 5) o['data/users/u-test/d' + day(n)] = { auto: { km: { activeSec: (n * 997 % 7000), passiveSec: (n * 613 % 3000), words: n * 37 % 900 }, migakuKnown: 2400 - n * 3, migakuLearning: 600 - n * 2, anki: { newCards: 10 } }, logs: n % 3 ? [] : [{ id: 'x' + n, min: 25, type: 'listening', at: 1 }] };
    localStorage.setItem('fake-db', JSON.stringify(o)); });
  // today like his Anki: sentence cloze + word audio of the same words (12 words, 24 cards), reviews in 3 decks
  await comp.evaluate(() => { const o = JSON.parse(localStorage.getItem('fake-db')); const k = Object.keys(o).filter(x => /\/d\d{4}-/.test(x)).sort().pop();
    o[k].auto.anki = { reviews: 131, newCards: 24, newWords: 12, sec: 2460,
      decks: { 'Kotoba Mine::Sentence Cloze': { n: 70, sec: 1300, nw: 12, rv: 48 }, 'Kotoba Mine::Word Audio': { n: 58, sec: 860, nw: 12, rv: 37 }, 'Core 2k': { n: 3, sec: 300, nw: 0, rv: 3 } },
      types: { 'Sentence cloze': { n: 70, sec: 1300, nw: 12, rv: 48 }, 'Word audio': { n: 58, sec: 860, nw: 12, rv: 37 }, 'Basic': { n: 3, sec: 300, nw: 0, rv: 3 } } };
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
  const hb = await phone.evaluate(() => { const h = document.getElementById('heat'), r = h.getBoundingClientRect(), last = [...h.children].map(c => c.getBoundingClientRect()); return { over: h.scrollWidth > h.clientWidth + 1 || h.scrollHeight > h.clientHeight + 1, out: last.filter(c => c.right > r.right + 0.5 || c.bottom > r.bottom + 0.5).length, months: document.getElementById('heatMon').textContent }; });
  check('18 weeks: every day fits (no scrolling, nothing cut off), months on top', !hb.over && !hb.out && hb.months.length >= 6, JSON.stringify(hb));
  const ak = await phone.textContent('#deckCard');
  check('phone: Anki today counts a word once (12 new words, 24 new cards), by card type and deck', /12new words/.test(ak) && /24new cards/.test(ak) && /88reviews/.test(ak) && /Card typeNewReviewsTime/.test(ak) && /Sentence cloze/.test(ak) && /Word audio/.test(ak) && /same word/.test(ak), ak);
  const ot = await phone.textContent('#onTrack');
  check('goals: on track or behind, for time, new words and total hours', /Immersion, 1h 30m a day/.test(ot) && /(On track|Close|Behind)/.test(ot) && /New words, 20 a day/.test(ot) && /Today 12, 8 to go/.test(ot) && /1,000 hours/.test(ot) && /At your pace/.test(ot), ot);
  await phone.locator('#deckCard').screenshot({ path: shots + 'comp_anki.png' });
  await phone.locator('#onTrack').evaluate(e => e.closest('.card').scrollIntoView()); await phone.locator('#onTrack').screenshot({ path: shots + 'comp_ontrack.png' });
  await phone.locator('.card:has(#heat)').screenshot({ path: shots + 'comp_heat.png' });
  check('week chart has 7 days', await phone.evaluate(() => document.querySelectorAll('#week rect.hit').length) === 7);
  check('page fits the phone (no sideways scroll)', await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  check('forecast: days to 1,000 h at your pace', /1,000 hours/.test(await phone.textContent('#fcPace')) && /days ·/.test(await phone.textContent('#fcPace')), await phone.textContent('#fcPace'));
  await phone.fill('#wMin', '180'); await phone.waitForTimeout(100);
  const w1 = await phone.textContent('#fcWhat');
  check('what-if: totals by the date, and when 1,000 h is reached', /In 30 days/.test(w1) && /Total immersion/.test(w1) && /New cards/.test(w1) && /Known \(mature\) words/.test(w1), w1);
  const kNum = re => +((w1.match(re) || [])[1] || '0').replace(/,/g, '');
  const kAt = kNum(/Known \(mature\) wordsabout ([\d,]+)/), lAt = kNum(/Still learningabout ([\d,]+)/), allAt = kNum(/All words metabout ([\d,]+)/);
  // in 30 days today's 598 learning words have matured (2,397 + 598), and the next 30 days of new words are still learning
  check('what-if: mature vs still learning, from the current counts', kAt === 2995 && lAt > 0 && allAt === kAt + lAt && /Still learning/.test(await phone.textContent('#fcPace')), `${kAt} / ${lAt} / ${allAt}`);
  await phone.fill('#wDate', await phone.evaluate(() => { const x = new Date(Date.now() - 4 * 3600e3); x.setDate(x.getDate() + 10); return x.toLocaleDateString('en-CA'); })); await phone.waitForTimeout(100);
  const w2 = await phone.textContent('#fcWhat');
  check('what-if: after 10 days most learning words are still learning', +((w2.match(/Known \(mature\) wordsabout ([\d,]+)/) || [])[1] || '0').replace(/,/g, '') < 2700, w2);
  await phone.fill('#wDate', await phone.evaluate(() => { const x = new Date(Date.now() - 4 * 3600e3); x.setDate(x.getDate() + 30); return x.toLocaleDateString('en-CA'); })); await phone.waitForTimeout(100);
  await phone.locator('#fcWhat').evaluate(e => e.closest('section,.card') && e.closest('section,.card').scrollIntoView()); await phone.locator('#fcWhat').screenshot({ path: shots + 'comp_whatif.png' });
  ov = await overlaps(phone); check('phone tracker: nothing overlaps', !ov.length, ov.join(' · '));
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
