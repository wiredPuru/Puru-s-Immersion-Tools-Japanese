// 0.31.1: the folder table shows the subtitle tracks inside MKV episodes (not "embedded / none"),
// comprehension reads them, and Japanese + English memory saved together is not lost. FRESH node test/servers.js first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-fm-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const b64 = f => fs.readFileSync(out + f).toString('base64');
  await v(async ([webm, mkv, srt]) => {
    const root = await navigator.storage.getDirectory(), d = await root.getDirectoryHandle('Show', { create: true });
    const put = async (n, data) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const bin = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    await put('Show - 01.webm', bin(webm)); await put('Show - 01.ja.srt', srt);
    await put('Show - 05.mkv', bin(mkv)); await put('Show - 06.mkv', bin(mkv));
    window.showDirectoryPicker = async () => d;
  }, [b64('clips.webm'), b64('test_dualsubs.mkv'), fs.readFileSync(out + 'clips.srt', 'utf8')]);
  await page.click('#btnFolder');
  await page.waitForSelector('.fd-table tr[data-k="2"]', { timeout: 10000 });
  await page.waitForFunction(() => /embedded/.test(document.querySelector('.fd-table tr[data-k="1"]').textContent), null, { timeout: 10000 }).catch(() => {});
  const cell = k => v(k => [...document.querySelectorAll(`.fd-table tr[data-k="${k}"] select`)].map(s => s.options[0].textContent), k);
  const r1 = await cell(0), r5 = await cell(1), r6 = await cell(2);
  console.log('  rows:', JSON.stringify([r1, r5, r6]));
  check('subtitle file episode still shows its file', r1[0] === 'Show - 01.ja');
  check('MKV episode shows its Japanese track', /^embedded · Japanese/.test(r5[0]) && /^embedded · Japanese/.test(r6[0]));
  check('MKV episode shows its English track', /^embedded · English/.test(r5[1]));
  check('not greyed out', await v(() => !document.querySelector('.fd-table tr[data-k="1"] select').classList.contains('fd-none')));
  // comprehension reads the tracks inside the video
  await v(() => folderComprehension(document.getElementById('libFolder')));
  await page.waitForTimeout(800);
  const comp = await v(async () => (await chrome.storage.local.get('epComp')).epComp || {});
  check('comprehension done for MKV episodes', !!comp['Show - 05.mkv'] && !!comp['Show - 06.mkv'], Object.keys(comp).join(', '));
  const mem = await v(async () => (await chrome.storage.local.get('subMemory')).subMemory || {});
  check('the track is remembered for opening', /Show - 05\.mkv \[jpn/.test((mem['Show - 05.mkv'] || {}).jp || ''), JSON.stringify(mem['Show - 05.mkv']));
  check('table now names the remembered track', /^embedded · Japanese/.test((await cell(1))[0]), (await cell(1))[0]);
  // Japanese and English saved at the same moment: both kept
  await v(async () => { window.__km.videoName = 'Race.mkv'; await Promise.all([subMemSet({ jp: 'a.srt' }), subMemSet({ en: 'b.srt' })]); });
  const race = await v(async () => (await chrome.storage.local.get('subMemory')).subMemory['Race.mkv']);
  check('Japanese + English memory saved together both stay', race && race.jp === 'a.srt' && race.en === 'b.srt', JSON.stringify(race));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
