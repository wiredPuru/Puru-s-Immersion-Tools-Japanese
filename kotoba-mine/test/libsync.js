// 0.32.6: a subtitle picked in the Library table applies to the open episode at once (and Subs ▾ picks show in the table);
// saved shows: chips inside the Episode folder fold (0.52.0)
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
const SUBS = '/tmp/kmlibsync'; fs.mkdirSync(SUBS, { recursive: true });
fs.copyFileSync(out + 'clips.srt', SUBS + '/Show - 01.ja.srt');
fs.writeFileSync(SUBS + '/other.ja.srt', '1\n00:00:01,000 --> 00:00:03,000\n本を読みたい。\n\n2\n00:00:04,000 --> 00:00:06,000\n猫が好きです。\n');
fs.writeFileSync(SUBS + '/Show - 01.en.srt', '1\n00:00:01,000 --> 00:00:03,000\nI want to read a book.\n');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ls-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  const webm = fs.readFileSync(out + 'clips.webm').toString('base64');
  const files = Object.fromEntries(fs.readdirSync(SUBS).map(n => [n, fs.readFileSync(SUBS + '/' + n, 'utf8')]));
  await v(async ([b64, files]) => {
    const root = await navigator.storage.getDirectory(), d = await root.getDirectoryHandle('Show', { create: true });
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    for (const n of ['Show - 01.webm', 'Show - 02.webm']) { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(bytes); await w.close(); }
    for (const [n, t] of Object.entries(files)) { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(t); await w.close(); }
    window.showDirectoryPicker = async () => d;
  }, [webm, files]);
  await page.click('#btnFolder'); await page.waitForSelector('.fd-table tr[data-k="1"]');
  await page.click('.fd-table tr[data-k="0"] [data-open]');
  await page.waitForFunction(() => window.__km.cues.length > 2, null, { timeout: 15000 });
  const first = await v(() => window.__km.cues[0].text);
  // pick another Japanese file in the table → the open episode switches now
  const other = await v(() => [...document.querySelectorAll('.fd-table tr[data-k="0"] select[data-lang=ja] option')].find(o => /other/.test(o.textContent)).value);
  await page.selectOption('.fd-table tr[data-k="0"] select[data-lang=ja]', other);
  await page.waitForFunction(() => window.__km.cues.length === 2, null, { timeout: 8000 }).catch(() => {});
  check('Library pick applies to the open episode at once', await v(() => window.__km.cues[0].text === '本を読みたい。'), await v(() => window.__km.cues[0]?.text));
  check('Subs ▾ shows the same file', await v(() => /other/.test(window.__km.subName)), await v(() => window.__km.subName));
  // turn English off in the table
  await page.selectOption('.fd-table tr[data-k="0"] select[data-lang=en]', '');
  await page.waitForTimeout(500);
  check('English "none" in the table turns it off now', await v(() => !window.__km.enCues), await v(() => window.__km.enName));
  // a pick in another (not open) episode leaves the open one alone
  await page.selectOption('.fd-table tr[data-k="1"] select[data-lang=ja]', other); await page.waitForTimeout(400);
  check('other episode picks do not touch the open one', await v(() => window.__km.cues[0].text === '本を読みたい。'));
  // Subs ▾ / Open subtitles by hand → the table follows
  await page.setInputFiles('#pickSubs', SUBS + '/Show - 01.ja.srt').catch(async () => v(t => loadCues(Subs.parse(t, 'x.srt'), 'Show - 01.ja.srt'), files['Show - 01.ja.srt']));
  await page.waitForTimeout(900);
  const lab = await v(() => document.querySelector('.fd-table tr[data-k="0"] select[data-lang=ja]').selectedOptions[0].textContent);
  check('picking subtitles at the top updates the Library table', /Show - 01/.test(lab) && !/other/.test(lab), lab + ' / first=' + first);
  // saved shows: one collapsible section, searchable, scrolls
  await v(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('Show'); const list = Array.from({ length: 50 }, (_, i) => ({ name: 'Show number ' + (i + 1), handle: d, at: Date.now() - i, opened: Date.now() - i, eps: 12 })); await Folders.saveSaved(list); renderLibrary(); });
  await page.waitForSelector('#fdShows');
  // 0.52.0: saved shows are chips right inside the Episode folder fold (no fold of their own), search box when there are many
  check('saved shows are not a fold of their own', await v(() => document.getElementById('fdShows').tagName === 'DIV' && !!document.querySelector('details.lib-fd #fdShows')));
  const sh = await v(() => { const l = document.getElementById('fdShowList'); return { rows: l.querySelectorAll('[data-show]').length, h: l.clientHeight, sh: l.scrollHeight }; });
  check('all 50 listed as chips in a scrolling box', sh.rows === 50 && sh.h <= 130 && sh.sh > sh.h, JSON.stringify(sh));
  check('chips show the short show name', await v(() => document.querySelector('#fdShowList [data-show] b').textContent === 'Show number 1'));
  await page.fill('#fdFind', 'number 4'); await page.waitForTimeout(150);
  check('search narrows the list', await v(() => document.querySelectorAll('#fdShowList [data-show]').length) === 11);
  await page.click('details.lib-fd > summary'); await page.waitForTimeout(200);
  check('Episode folder folds, remembered', await v(async () => !document.querySelector('details.lib-fd').open && (await chrome.storage.local.get('settings')).settings.libFold.folder === false));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
