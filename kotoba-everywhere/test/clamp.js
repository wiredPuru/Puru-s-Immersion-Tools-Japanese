// YouTube-style titles (2-line clamp, overflow hidden): furigana must not push the 2nd line out of view.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const KM = process.env.KM || path.join(ROOT, 'kotoba-mine/extension'), KE = path.join(ROOT, 'kotoba-everywhere/extension'), OUT = __dirname + '/';
const T = 'font:500 16px/22px Roboto,Arial,sans-serif;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;max-height:44px;width:300px';
const PAGE = `<!doctype html><html><body style="background:#0f0f0f;color:#f1f1f1;font-family:Arial;padding:30px;display:flex;gap:24px">
<div><h3 id="t1" style="${T}">Unemployed at 27, No Career, No future plans... But I'm happy living my life in Japan</h3><div id="m1">Mika's life in Japan · 83K views</div></div>
<div><h3 id="t2" style="${T}">French billionaire slapped as he came for corruption trial in Paris</h3></div>
<div style="width:240px;flex:none"><div id="thumb" style="position:relative;padding-top:56.25%;overflow:hidden;border-radius:8px;background:#345"><img style="position:absolute;left:0;top:0;width:100%;height:105%"><div style="position:absolute;right:6px;bottom:6px;font:12px Roboto"><div>11 videos</div></div></div></div>
<div><p id="p" style="font:16px/1.6 Arial;width:300px">Normal text: I ate a book with my cat in Japan.</p></div></body></html>`;
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/kec-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1100, height: 260 },
    args: [`--disable-extensions-except=${KM},${KE}`, `--load-extension=${KM},${KE}`] });
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await new Promise(r => setTimeout(r, 250)); sws = ctx.serviceWorkers(); }
  const keSW = sws.find(s => s.url().includes('fkmgenhfagaepfodeafnomflnelmamjk')), kmSW = sws.find(s => s !== keSW);
  const known = '来る:くる 試験:しけん 予定:よてい 命:いのち 日本:にっぽん 嬉しい:うれしい 今:いま 将来:しょうらい 生活:せいかつ 裁判:さいばん 食べる:たべる 本:ほん 猫:ねこ 幸せ:しあわせ 人生:じんせい 動画:どうが'.split(' ').map(x => x.split(':'));
  await kmSW.evaluate(k => chrome.storage.local.set({ migakuWords: k.map(([f, r]) => [f, 'KNOWN', r, 0]), migakuMeta: { at: Date.now(), counts: {} } }), known);
  const pop = await ctx.newPage();
  await pop.goto('chrome-extension://fkmgenhfagaepfodeafnomflnelmamjk/popup.html');
  await pop.click('#refresh');
  await pop.waitForFunction(() => /Connected|Not connected/.test(document.getElementById('statusText').textContent), null, { timeout: 60000 });
  await ctx.route('https://example.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: PAGE }));
  const page = await ctx.newPage();
  await page.goto('https://example.test/');
  await page.waitForSelector('.ke-w', { timeout: 15000 });
  await page.waitForTimeout(800);
  for (const id of ['t1', 't2', 'p']) {
    const r = await page.$eval('#' + id, el => {
      const box = el.getBoundingClientRect();
      const lines = new Set([...el.querySelectorAll('.ke-w, .ke-sp')].map(s => Math.round(s.getBoundingClientRect().top)));
      return { h: Math.round(box.height), scrollH: el.scrollHeight, clientH: el.clientHeight, tight: el.querySelectorAll('.ke-tight').length, ruby: el.querySelectorAll('ruby, rt').length, words: [...el.querySelectorAll('.ke-w')].map(w => w.dataset.en).join(','), lines: lines.size };
    });
    console.log(id, JSON.stringify(r));
  }
  // YouTube playlist thumbnail: keeps its shape with padding-top 56.25%; a swapped badge ("11 videos") must not squash it
  const th = await page.$eval('#thumb', el => ({ pt: getComputedStyle(el).paddingTop, cls: [...el.querySelectorAll('*')].map(e => e.className).join(','), h: Math.round(el.getBoundingClientRect().height), swapped: !!el.querySelector('.ke-w'), box: el.classList.contains('ke-tightbox') }));
  console.log('thumb', JSON.stringify(th), th.h === 135 && th.swapped && !th.box ? 'PASS' : 'FAIL');
  await page.screenshot({ path: OUT + 'shot_clamp.png' });
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
