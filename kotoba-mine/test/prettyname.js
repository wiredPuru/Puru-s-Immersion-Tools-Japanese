// 0.31.4: Library shows "OreImo · S1 E04" (AI short title + season/episode) instead of the whole file name. FRESH node test/servers.js first.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs'), path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
const LONG = '[SubsPlease] Ore no Imouto ga Konna ni Kawaii Wake ga Nai - 04 (1080p) [A1B2C3D4]';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-pn-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack)); page.on('console', m => /title/i.test(m.text()) && console.log('  console:', m.text().slice(0, 300)));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  const webm = fs.readFileSync(out + 'clips.webm').toString('base64');
  await v(async ([b64, long]) => {
    const root = await navigator.storage.getDirectory(), d = await root.getDirectoryHandle('Ore no Imouto (2010) [BD 1080p]', { create: true });
    const put = async (n, data) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    await put(long + '.webm', bin); await put(long.replace('- 04', '- 05') + '.webm', bin);
    await put(long + '.ja.srt', '1\n00:00:01,000 --> 00:00:02,000\n猫だ\n');
    window.showDirectoryPicker = async () => d;
  }, [webm, LONG]);
  await page.click('#btnFolder');
  await page.waitForSelector('.fd-table tr[data-k="1"]', { timeout: 10000 });
  await page.waitForFunction(() => /OreImo/.test(document.querySelector('.fd-table .fd-name').textContent), null, { timeout: 10000 }).catch(() => {});
  const names = await v(() => [...document.querySelectorAll('.fd-table .fd-name')].map(x => x.textContent));
  console.log('  ', JSON.stringify(names));
  check('episode names short: OreImo · S1 E04', names[0] === 'OreImo · S1 E04' && names[1] === 'OreImo · S1 E05');
  check('full name still on hover', await v(() => /SubsPlease/.test(document.querySelector('.fd-table .fd-name').title)));
  check('show title in the header', /OreImo/.test(await page.textContent('.fd-nav b')));
  check('episode switcher uses short names', await v(() => [...document.querySelectorAll('#epPick option')].some(o => o.textContent === 'OreImo · S1 E04')));
  const sub = await v(() => document.querySelector('.fd-table select[data-lang=ja]').options[0].textContent);
  check('subtitle file name tidied', !/SubsPlease|1080p|A1B2C3D4/.test(sub) && /Imouto/.test(sub), sub);
  const so = await v(() => { const d = document.createElement('select'); d.innerHTML = subOptions({ ep: 5, season: null }, [{ path: 'a/x - 09.ja.srt', name: 'x - 09.ja.srt' }],
      [{ name: '俺の妹 S01E10 「…」 Netflix ja[cc].srt' }, { name: 'Ore no Imouto - 07 [JPN].srt' }, { name: '俺の妹 S01E05 「…」 Netflix ja[cc].srt' }, { name: 'Ore no Imouto - 05 [JPN].srt' }, { name: 'Ore no Imouto - 02 [JPN].srt' }]);
    return [...d.querySelectorAll('optgroup')].map(g => g.label + ': ' + [...g.children].map(o => o.textContent).join(' / ')); });
  console.log('  ', JSON.stringify(so));
  check('this episode\'s subtitles on top', /^Episode 5: /.test(so[0]) && (so[0].match(/05/g) || []).length === 2 && !/07|10/.test(so[0]));
  check('the rest in episode order', /^Imported: Ore no Imouto - 02 \/ Ore no Imouto - 07 \/ 俺の妹 S01E10/.test(so[2]) && /^Folder: x - 09/.test(so[1]));
  check('[JPN] / Netflix ja[cc] tidied away', !/JPN|Netflix|\[cc\]/.test(so.join()));
  check('clip files say which clip', await v(() => { S.showTitles['oreimo ep 01 clip 01'] = 'OreImo'; S.showTitles[showKey('Oreimo Ep 01 Clip 02.ja.srt')] = 'OreImo'; return prettyName('Oreimo Ep 01 Clip 02.ja.srt'); }) === 'OreImo · S1 E01 · Clip 2', await v(() => prettyName('Oreimo Ep 01 Clip 02.ja.srt')));
  check('title saved (asked once)', await v(async () => Object.values((await chrome.storage.local.get('showTitles')).showTitles || {}).includes('OreImo')));
  // AI off: just tidied, no AI title
  await v(() => { window.__km.settings.aiMode = 'off'; });
  check('AI off: tidied file name', await v(() => prettyName('[SubsPlease] Ore no Imouto - 04 (1080p) [A1B2C3D4].mkv')) === 'Ore no Imouto - 04', await v(() => prettyName('[SubsPlease] Ore no Imouto - 04 (1080p) [A1B2C3D4].mkv')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
