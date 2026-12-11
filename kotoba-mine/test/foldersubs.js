// 0.31.7: subtitles for a whole folder from Jimaku: Library "Auto-fill subtitles" (AI picks the show) + "Get for all episodes" in Find subtitles online. FRESH node test/servers.js first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs'), path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
const JA = n => `1\n00:00:01,000 --> 00:00:03,000\n猫が好きです。第${n}話\n\n2\n00:00:04,000 --> 00:00:06,000\n犬も好きです。\n`;
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-fs-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const seen = [];
  await ctx.route('https://jimaku.cc/**', r => {
    const u = decodeURIComponent(r.request().url()); seen.push(u.replace('https://jimaku.cc', ''));
    if (u.includes('/api/entries/search')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 8, name: 'Ore no Imouto 2', english_name: 'OreImo 2', japanese_name: '俺の妹 2' }, { id: 7, name: 'Ore no Imouto ga Konna ni Kawaii Wake ga Nai', english_name: 'OreImo', japanese_name: '俺の妹がこんなに可愛いわけがない' }]) });
    if (u.includes('/api/entries/7/files')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(['俺の妹 S01E02 Netflix ja[cc].srt', '俺の妹 S01E02.ass', 'oreimo_03.srt', 'OreImo Kirino Special.srt', 'oreimo_09.srt'].map(n => ({ name: n, url: 'https://jimaku.cc/entry/7/download/' + encodeURIComponent(n), size: 100 }))) });
    if (u.includes('/download/')) { const n = u.split('/download/')[1]; return r.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: JA(n) }); }
    r.fulfill({ status: 404, body: '' });
  });
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ jimakuKey: 'k', settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  const webm = fs.readFileSync(out + 'clips.webm').toString('base64');
  await v(async ([b64, ja1]) => {
    const root = await navigator.storage.getDirectory(), d = await root.getDirectoryHandle('Ore no Imouto', { create: true });
    const put = async (n, data) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    for (const n of ['01', '02', '03']) await put(`Ore no Imouto - ${n}.webm`, bin);
    await put('Ore no Imouto - 04 Kirino Special.webm', bin);
    await put('Ore no Imouto - 01.ja.srt', ja1);
    window.showDirectoryPicker = async () => d;
  }, [webm, JA('01')]);
  await page.click('#btnFolder');
  await page.waitForSelector('#fdAutoSubs', { timeout: 10000 });
  check('Library folder has Find subtitles online + Auto-fill', !!(await page.$('#fdFindSubs')) && !!(await page.$('#fdAutoSubs')));
  await page.click('#fdAutoSubs');
  await page.waitForFunction(async () => { const m = (await chrome.storage.local.get('subMemory')).subMemory || {}; return Object.keys(m).length >= 3; }, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
  const mem = await v(async () => (await chrome.storage.local.get('subMemory')).subMemory || {});
  console.log('  ', JSON.stringify(mem));
  check('AI picked the right show (entry 7, not the sequel)', seen.some(u => u.includes('/entries/7/files')) && !seen.some(u => u.includes('/entries/8/files')));
  check('episode 2 got a file by number (.srt first)', (mem['Ore no Imouto - 02.webm'] || {}).jp === '俺の妹 S01E02 Netflix ja[cc].srt');
  check('episode 3 got its file', (mem['Ore no Imouto - 03.webm'] || {}).jp === 'oreimo_03.srt');
  check('special matched by AI on the names', (mem['Ore no Imouto - 04 Kirino Special.webm'] || {}).jp === 'OreImo Kirino Special.srt');
  check('episode 1 (has the folder file) left alone', !mem['Ore no Imouto - 01.webm'] && !seen.some(u => /download\/.*(- 01|_01|E01)/.test(u)));
  check('only needed files downloaded (not ep 9)', !seen.some(u => u.includes('oreimo_09')));
  await page.waitForTimeout(500);
  const labels = await v(() => [...document.querySelectorAll('.fd-table select[data-lang=ja]')].map(s => s.options[0].textContent));
  check('folder table shows them', labels.filter(l => l !== 'none').length === 4, JSON.stringify(labels));
  // Find subtitles online from the Library: whole-folder button in the file list
  await page.click('#fdFindSubs'); await page.waitForSelector('#ssList [data-entry]', { timeout: 10000 });
  check('search starts with the show name', /Ore no Imouto|OreImo/i.test(await v(() => document.getElementById('ssQ').value)), await v(() => document.getElementById('ssQ').value));
  await page.click('#ssList [data-entry="1"]'); await page.waitForSelector('[data-ssall]', { timeout: 10000 });
  await page.click('[data-ssall]'); await page.waitForTimeout(1500);
  check('Get for all episodes: nothing left to fill', /already has Japanese subtitles/.test(await page.textContent('#toasts')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
