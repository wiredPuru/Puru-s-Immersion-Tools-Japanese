// End-to-end: Kotoba Mine (with the new link) + Kotoba Everywhere in Chromium, on a mock English page.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const KM = process.env.KM || path.join(ROOT, 'kotoba-mine/extension'), KE = path.join(ROOT, 'kotoba-everywhere/extension'), OUT = __dirname + '/';
const PAGE = `<!doctype html><html><head><title>My Cat Ate The Book</title></head><body style="font:18px/2 Georgia, serif;max-width:760px;margin:30px auto">
<h1>A day with my cat</h1>
<p id="p1">Yesterday I ate breakfast and read a book. My cat was sleeping on the chair by the window.</p>
<p id="p2">I don't eat fish, but my dog eats everything. We are eating dinner together. He didn't write the letter.</p>
<p id="p3">The quiet room has a big desk. She studies Japanese every day at school with her teacher.</p>
<p id="p4">I watch movies. My watch is broken. The bank by the river is pretty. Apple makes phones.</p>
<p id="p5">The book was written by a famous teacher. They have eaten the cake. I will buy a new car soon.</p>
<input id="inp" value="I eat a book"><textarea>my cat</textarea><code>cat dog</code>
</body></html>`;
const plain = el => { const c = el.cloneNode(true); for (const w of [...c.querySelectorAll('.ke-w, .ke-k')]) w.replaceWith(w.dataset.ja || ''); return c.textContent; };
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/ke-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1100, height: 800 },
    args: [`--disable-extensions-except=${KM},${KE}`, `--load-extension=${KM},${KE}`]
  });
  const errors = [];
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await new Promise(r => setTimeout(r, 250)); sws = ctx.serviceWorkers(); }
  const keSW = sws.find(s => s.url().includes('fkmgenhfagaepfodeafnomflnelmamjk'));
  const kmSW = sws.find(s => s !== keSW);
  console.log('KE fixed id ok:', !!keSW, 'KM:', !!kmSW);
  const known = '食べる:たべる 本:ほん 猫:ねこ 椅子:いす 窓:まど 寝る:ねる 読む:よむ 犬:いぬ 魚:さかな 書く:かく 手紙:てがみ 勉強:べんきょう 先生:せんせい 学校:がっこう 静か:しずか 部屋:へや 大きい:おおきい 机:つくえ 一緒:いっしょ 見る:みる 時計:とけい 銀行:ぎんこう 川:かわ 映画:えいが 買う:かう 車:くるま 新しい:あたらしい 有名:ゆうめい 朝ご飯:あさごはん 日本語:にほんご'.split(' ').map(x => x.split(':'));
  await kmSW.evaluate(async (known) => {
    await chrome.storage.local.set({ migakuWords: known.map(([f, r], i) => [f, f === '机' ? 'LEARNING' : 'KNOWN', r, 0]), migakuMeta: { at: Date.now(), counts: {} } });
  }, known);
  const page0 = await ctx.newPage();
  await page0.goto(`chrome-extension://${kmSW.url().split('/')[2]}/player.html`);
  await page0.waitForFunction(() => typeof DictDB !== 'undefined');
  for (const z of ['en', 'ja']) {
    const b64 = fs.readFileSync(path.join(ROOT, `kotoba-mine/test/${z}.zip`)).toString('base64');
    await page0.evaluate(async ([b64, z]) => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await DictDB.importZip(new Blob([bin]), null, z); }, [b64, z]);
  }
  await page0.close();
  const t0 = Date.now();
  const pop = await ctx.newPage();
  await pop.setViewportSize({ width: 340, height: 700 });
  await pop.goto('chrome-extension://fkmgenhfagaepfodeafnomflnelmamjk/popup.html');
  await pop.click('#refresh');
  await pop.waitForFunction(() => /Connected|Not connected/.test(document.getElementById('statusText').textContent), null, { timeout: 30000 });
  console.log('popup status:', await pop.textContent('#statusText'), (Date.now() - t0) + 'ms');
  await pop.screenshot({ path: OUT + 'shot_popup.png', fullPage: true });
  await ctx.route('https://example.test/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: PAGE }));
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || /DBG/.test(m.text())) errors.push(m.text()); });
  await page.goto('https://example.test/');
  await page.waitForSelector('.ke-w', { timeout: 15000 });
  await page.waitForTimeout(800);
  for (const id of ['p1', 'p2', 'p3', 'p4', 'p5']) console.log(id, await page.$eval('#' + id, plain));
  console.log('title:', await page.title());
  console.log('untouched:', await page.$eval('#inp', e => e.value), '|', await page.$eval('textarea', e => e.value), '|', await page.$eval('code', e => e.textContent));
  await page.screenshot({ path: OUT + 'shot_page.png' });
  const target = await page.$$('#p2 .ke-w');
  const box = await target[0].boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: OUT + 'shot_card.png' });
  await keSW.evaluate(() => chrome.storage.sync.set({ disabledSites: ['example.test'] }));
  await page.waitForTimeout(800);
  console.log('after block:', await page.$$eval('.ke-w', e => e.length), await page.textContent('#p1'));
  await keSW.evaluate(() => chrome.storage.sync.set({ disabledSites: [], katakana: true, types: { n: true, v: false, a: true, d: true } }));
  await page.waitForTimeout(1500);
  console.log('all spans:', await page.$$eval('.ke-w', es => es.map(e => e.dataset.ja + '@' + Math.round(e.getBoundingClientRect().x) + ',' + Math.round(e.getBoundingClientRect().y) + ' in ' + e.parentElement.tagName).join(' ')));
  console.log('kata + no verbs p2:', await page.$eval('#p2', plain));
  await page.screenshot({ path: OUT + 'shot_kata.png' });
  // Kotoba Mine marks 机 as known → pages update by themselves
  await kmSW.evaluate(() => chrome.storage.local.set({ wordMarks: { '机': 'KNOWN' } }));
  await page.waitForTimeout(4500);
  console.log('after marking 机 known p3:', await page.$eval('#p3', plain));
  await ctx.route('https://assets.languagepod101.com/**', r => r.fulfill({ status: 200, contentType: 'audio/mpeg', body: fs.readFileSync(path.join(ROOT, 'kotoba-mine/test/jpod.mp3')) }));
  const aud = await pop.evaluate(() => new Promise(r => chrome.runtime.sendMessage({ type: 'ke-audio', form: '食べる', reading: 'たべる', accent: 2 }, r)));
  console.log('audio:', JSON.stringify(aud));
  // 1.3.0: words shown / hovered reach Kotoba Mine's immersion tracker (batched; sent when the page is left)
  await page.evaluate(() => dispatchEvent(new Event('pagehide'))); await page.waitForTimeout(2500);
  const tr = await kmSW.evaluate(async () => { await Tracker.flush(); return ((await chrome.storage.local.get('track')).track || {})[Tracker.day()] || {}; });
  console.log((tr.ke && tr.ke.shown > 5 && tr.ke.hovered >= 1 ? 'PASS' : 'FAIL') + ' tracker got words shown/hovered:', JSON.stringify(tr.ke));
  console.log('errors:', errors);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
