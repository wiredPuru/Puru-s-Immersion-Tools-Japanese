// 0.26.0: Open folder in the top bar, episode switcher, Library list + comprehension = the folder,
// subtitles you attached are remembered per video, and an open clips window follows the video you switch to.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
const srt = ls => ls.map((t, i) => `${i + 1}\n00:00:${String(1 + 3 * i).padStart(2, '0')},000 --> 00:00:${String(3 + 3 * i).padStart(2, '0')},000\n${t}\n`).join('\n');
const EP2 = srt(['猫が好きです。', '犬も好きです。', '魚を食べた。', '駅まで歩こう。', '電車が遅れた。', '明日は雨かな。']);
const ALT = srt(['本を読みたい。', '映画を見に行こう。', '海で泳いだ。', '山に登った。']);
fs.writeFileSync('/tmp/km_alt.srt', ALT); fs.writeFileSync('/tmp/km_alt2.srt', ALT);
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-fl-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const state = () => v(() => ({ video: window.__km.videoName, ja: window.__km.subName, lines: window.__km.cues.length }));

  // a folder with two episodes and their Japanese subtitles (OPFS stands in for the folder picker)
  const webm = fs.readFileSync(out + 'clips.webm').toString('base64'), ep1 = fs.readFileSync(out + 'clips.srt', 'utf8');
  await v(async ([b64, s1, s2]) => {
    const root = await navigator.storage.getDirectory(), d = await root.getDirectoryHandle('Show', { create: true });
    const put = async (n, data) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    await put('Show - 01.webm', bytes); await put('Show - 02.webm', bytes);
    await put('Show - 01.ja.srt', s1); await put('Show - 02.ja.srt', s2);
    window.showDirectoryPicker = async () => d;
  }, [webm, ep1, EP2]);

  check('Open folder button in the top bar', await v(() => { const b = document.getElementById('btnFolder'); return !!b && b.closest('#bar') && !b.hidden; }));
  await page.click('#btnFolder');
  await page.waitForSelector('.fd-table tr[data-k="1"]', { timeout: 10000 });
  check('Open folder shows the Library tab with the episodes', await v(() => window.__km.tab === 'library' && document.querySelectorAll('.fd-table tr[data-k]').length === 2));
  check('episode switcher appears in the top bar', await v(() => !document.getElementById('epPick').hidden && document.querySelectorAll('#epPick option').length === 3),
    await v(() => [...document.querySelectorAll('#epPick option')].map(o => o.textContent).join(' | ')));
  check('subtitle-file history folds away while a folder is open', await v(() => { const d = document.querySelector('.lib-hist'); return !!d && !d.open; }));

  // pick episode 1 from the switcher
  await page.selectOption('#epPick', '0');
  await page.waitForFunction(() => window.__km.videoName === 'Show - 01.webm' && window.__km.cues.length, null, { timeout: 10000 });
  let s = await state(); check('episode 1 opens with its subtitles', s.ja === 'Show - 01.ja.srt', JSON.stringify(s));
  check('switcher shows episode 1', await v(() => document.getElementById('epPick').value === '0' && document.querySelectorAll('#epPick option').length === 2));

  // attach other Japanese subtitles to episode 1
  await page.setInputFiles('#pickSubs', '/tmp/km_alt.srt');
  await page.waitForFunction(() => window.__km.subName === 'km_alt.srt');
  await page.waitForTimeout(300);

  // the clips window is open on episode 1…
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.click('.tab[data-tab=library]'); await page.waitForSelector('#libClips');
  // a name saved before 0.26 (no video) from another show is not reused
  await v(() => Library.update('km_alt.srt', { clips: { name: 'Welcome to the N H K -', n: 10, made: {} } }));
  await page.click('#libClips'); await page.waitForTimeout(500);
  const c1 = await v(() => ({ name: document.getElementById('clipName').value, src: document.getElementById('clipSrc').textContent, n: window.__km.clips.reduce((a, c) => a + c.lines.length, 0) }));
  check('clips window on episode 1', /01/.test(c1.name) && /Show - 01/.test(c1.src) && c1.n === 4, JSON.stringify(c1));

  // …switch to episode 2 from the switcher: the window follows
  await page.selectOption('#epPick', '1');
  await page.waitForFunction(() => window.__km.videoName === 'Show - 02.webm' && window.__km.subName === 'Show - 02.ja.srt', null, { timeout: 10000 });
  await page.waitForTimeout(900);
  const c2 = await v(() => ({ open: document.getElementById('dlgClips').open, name: document.getElementById('clipName').value, src: document.getElementById('clipSrc').textContent, n: window.__km.clips.reduce((a, c) => a + c.lines.length, 0), first: document.querySelector('#clipList .clip-row[data-key]')?.textContent.slice(0, 40) }));
  check('clips window follows to episode 2 (name, source, lines)', c2.open && /02/.test(c2.name) && /Show - 02/.test(c2.src) && c2.n === 6, JSON.stringify(c2));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));

  // back to episode 1: the subtitles you attached come back, not the folder's match
  await page.selectOption('#epPick', '0');
  await page.waitForFunction(() => window.__km.videoName === 'Show - 01.webm', null, { timeout: 10000 });
  await page.waitForTimeout(800);
  s = await state(); check('episode 1 remembers the subtitles you attached', s.ja === 'km_alt.srt' && s.lines === 4, JSON.stringify(s));

  // Check comprehension = every episode of the folder (Migaku pretends to know 好き and 本)
  await v(() => { Migaku.has = () => true; const st = Migaku.status; Migaku.status = (k, surf) => /好き|本/.test(k + surf) ? 'KNOWN' : 'UNKNOWN'; showTab('library'); });
  await page.waitForSelector('#fdComp');
  await page.click('#fdComp');
  await page.waitForFunction(() => /checked/.test(document.getElementById('fdMsg')?.textContent || ''), null, { timeout: 20000 });
  const comp = await v(() => [...document.querySelectorAll('.fd-table tr[data-k]')].map(r => [...r.cells].slice(2, 5).map(c => c.textContent.trim()).join('/')));
  check('Check comprehension fills the folder table', comp.every(x => !x.startsWith('–')), JSON.stringify(comp) + ' ' + await page.textContent('#fdMsg'));
  check('folder table shows the subtitles you attached to episode 1', await v(() => document.querySelector('.fd-table tr[data-k="0"] select[data-lang=ja]').selectedOptions[0].textContent === 'km alt'),
    await v(() => document.querySelector('.fd-table tr[data-k="0"] select[data-lang=ja]').selectedOptions[0].textContent));
  // picking from the table, then attaching by hand: the hand-attached one wins next time
  await page.selectOption('.fd-table tr[data-k="0"] select[data-lang=ja]', { label: 'Show - 02' }); await page.waitForTimeout(500);
  // 0.32.6: the open episode loads the pick at once, which saves it as the episode's attached subtitles
  check('table pick is saved and loaded now', await v(async () => ((await chrome.storage.local.get('folderOver')).folderOver['Show - 01.webm'] || {}).ja === 'f:Show - 02.ja.srt' || /Show - 02/.test(((await chrome.storage.local.get('subMemory')).subMemory['Show - 01.webm'] || {}).jp || '') && /Show - 02/.test(window.__km.subName)));
  await page.setInputFiles('#pickSubs', '/tmp/km_alt2.srt'); await page.waitForTimeout(500);
  check('attaching by hand clears the table pick', await v(async () => !('ja' in (((await chrome.storage.local.get('folderOver')).folderOver || {})['Show - 01.webm'] || {}))));
  await page.screenshot({ path: out + 'shot_folderlib.png' });

  // a video from outside the folder whose subtitles aren't known: the old Japanese lines are cleared
  fs.copyFileSync(out + 'clips.webm', '/tmp/Unrelated Movie.webm');
  await page.setInputFiles('#pickVideo', '/tmp/Unrelated Movie.webm');
  await page.waitForFunction(() => window.__km.videoName === 'Unrelated Movie.webm');
  await page.waitForTimeout(1200);
  s = await state(); check('old subtitles cleared for an unrelated video', !s.ja && !s.lines, JSON.stringify(s));
  check('switcher shows the folder again (not an episode)', await v(() => document.getElementById('epPick').value === '-1'));

  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
