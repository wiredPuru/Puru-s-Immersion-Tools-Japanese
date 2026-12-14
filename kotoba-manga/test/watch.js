// Game window (visual novels): share a "game" (a canvas stream standing in for the window), draw a box
// over its text box, check lines + characters are found, the invisible layer sits over the text, a new
// line is read when the text changes, hover → dictionary, breakdown, Add to Anki (mock AnkiConnect),
// and the floating window. Run: node kotoba-manga/test/watch.js
const fs = require('fs'), path = require('path'), http = require('http');
const { KM, KMG, T, KMG_ID, REPO, hub, launch, sleep } = require('./env');
let fails = 0;
const ok = (cond, name, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };

// mock AnkiConnect
const anki = { notes: [], media: [], actions: [] };
function ankiServer() {
  return new Promise(r => {
    const srv = http.createServer((req, res) => {
      let b = ''; req.on('data', c => b += c); req.on('end', () => {
        res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.end('{}'); return; }
        const j = JSON.parse(b), p = j.params || {}; anki.actions.push(j.action);
        let result = null;
        if (j.action === 'modelNames') result = []; else if (j.action === 'deckNames') result = [];
        else if (j.action === 'findNotes') result = anki.notes.filter(n => (p.query || '').includes('Word:' + n.fields.Word)).map((n, i) => 100 + i);
        else if (j.action === 'storeMediaFile') { anki.media.push([p.filename, p.data.length]); result = p.filename; }
        else if (j.action === 'addNote') { anki.notes.push(p.note); result = 1000 + anki.notes.length; }
        res.end(JSON.stringify({ result, error: null }));
      });
    }).listen(8765, '127.0.0.1', () => r(srv));
  });
}

(async () => {
  const hubSrv = await hub(), ankiSrv = await ankiServer();
  const ctx = await launch([KM, KMG], { viewport: { width: 1280, height: 900 } });
  await ctx.route('https://api.anthropic.com/**', r => r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ content: [{ type: 'text', text: 'T: Senpai, what are you doing?\nL: Senior, what doing?\n#1 先輩、\n#2 senpai (older student)\n#3\n#1 何してるの？\n#2 what are you doing?\n#3 casual question\nN: Friendly tone.\nR: none' }], stop_reason: 'end_turn' }) }));
  await ctx.route('https://assets.languagepod101.com/**', r => r.fulfill({ status: 404, body: '' }));
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await sleep(250); sws = ctx.serviceWorkers(); }
  const mgSW = sws.find(s => s.url().includes(KMG_ID)), kmSW = sws.find(s => s !== mgSW);
  ok(!!mgSW && !!kmSW, 'both extensions loaded');
  const kmId = kmSW.url().split('/')[2];
  // Kotoba Mine: dictionaries, known words, AI by API key (mocked)
  const p0 = await ctx.newPage();
  await p0.goto(`chrome-extension://${kmId}/player.html`);
  await p0.waitForFunction(() => typeof DictDB !== 'undefined');
  for (const z of ['en', 'ja']) {
    const b64 = fs.readFileSync(path.join(REPO, `kotoba-mine/test/${z}.zip`)).toString('base64');
    await p0.evaluate(async ([b64, z]) => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await DictDB.importZip(new Blob([bin]), null, z); }, [b64, z]);
  }
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; await chrome.storage.local.set({ migakuWords: [['先輩', 'KNOWN', 'せんぱい', 0]], migakuMeta: { at: Date.now(), counts: {} }, settings: { ...s, aiMode: 'apikey', apiKey: 'test-key', wordAudio: false } }); });
  await mgSW.evaluate(async () => chrome.storage.sync.set({ settings: { hub: 'http://127.0.0.1:8899', bdBy: 'kmai', bdFallback: 'none' } }));

  // the Game window page, opened from the toolbar popup's button
  const pop = await ctx.newPage();
  await pop.goto(`chrome-extension://${KMG_ID}/popup.html?full=1`);
  await pop.click('#openWatch'); await sleep(800);
  const page = ctx.pages().find(p => p.url().endsWith('/watch.html'));
  ok(!!page, 'popup button opens the Game window page');
  const log = [];
  page.on('pageerror', e => log.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') log.push('console: ' + m.text()); });
  await page.bringToFront();
  // the "game": a 1280×720 canvas with a dark text box and white Japanese text, shared as the window
  await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
    const g = c.getContext('2d');
    window.__game = { lines: ['先輩、何してるの？', 'こんな所で一人で。'], draw() {
      const grd = g.createLinearGradient(0, 0, 1280, 720); grd.addColorStop(0, '#5a7bb5'); grd.addColorStop(1, '#c9a0b5');
      g.fillStyle = grd; g.fillRect(0, 0, 1280, 720);
      g.fillStyle = '#e8d2b0'; g.beginPath(); g.arc(640, 300, 140, 0, 7); g.fill(); // a character
      g.fillStyle = 'rgba(10,10,30,.82)'; g.fillRect(80, 500, 1120, 190);
      g.fillStyle = '#fff'; g.font = '40px "WenQuanYi Zen Hei", "Noto Sans CJK JP", sans-serif'; g.textBaseline = 'top';
      this.lines.forEach((t, i) => g.fillText(t, 130, 530 + i * 60));
      if (this.blink && Date.now() % 600 < 300) { g.fillStyle = '#ffd479'; g.font = '26px sans-serif'; g.fillText('▼', 1150, 650); }
    } };
    __game.draw(); setInterval(() => __game.draw(), 100);
    const stream = c.captureStream(10);
    navigator.mediaDevices.getDisplayMedia = async () => stream;
  });
  await page.click('#btnPick'); await sleep(800);
  ok(await page.$eval('#screenWrap', e => e.classList.contains('drawing')), 'after picking, it asks for a box');
  await page.screenshot({ path: T + 'shot_watch_pick.png' });
  // drag a box over the text box (video coords 90,505 → 1190,685)
  const vr = await page.$eval('#screen', v => { const r = v.getBoundingClientRect(); return { x: r.left, y: r.top, k: r.width / v.videoWidth }; });
  const at = (x, y) => [vr.x + x * vr.k, vr.y + y * vr.k];
  await page.mouse.move(...at(90, 505)); await page.mouse.down(); await page.mouse.move(...at(1190, 685), { steps: 8 }); await page.mouse.up();
  let hits = [];
  for (let i = 0; i < 60; i++) { await sleep(500); hits = await page.$$eval('#hits span', s => s.map(x => ({ t: x.textContent, top: x.style.top, left: x.style.left, cls: x.className }))); if (hits.length) break; }
  ok(hits.length > 0, 'text read and the invisible layer is placed', hits.length + ' characters');
  const tops = [...new Set(hits.map(h => h.top))];
  ok(tops.length === 2, 'two lines of text found', tops.join(' '));
  const line1 = await page.$eval('#line', e => e.textContent);
  console.log('  read:', line1);
  ok(await page.$eval('#hits span', s => getComputedStyle(s).color === 'rgba(0, 0, 0, 0)'), 'layer is invisible');
  const saved = await mgSW.evaluate(async () => (await chrome.storage.local.get('vnBoxes')).vnBoxes);
  ok(saved && Object.keys(saved).length === 1, 'box remembered for this game');
  await page.screenshot({ path: T + 'shot_watch_read.png' });

  // the left edge of the first character sits near where the game drew it (x=130 of the 90..1190 box)
  const firstLeft = parseFloat(hits[0].left) / 100 * 1100 + 90;
  ok(Math.abs(firstLeft - 130) < 25, 'first character lines up with the game text', 'x=' + firstLeft.toFixed(0));

  // hover a content word on the layer → dictionary card in the panel
  const w = await page.$('#hits span.w');
  const wb = await w.boundingBox();
  await page.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2); await sleep(1500);
  const card = await page.$eval('#dict', e => e.innerText).catch(() => '');
  ok(/Known|Learning/.test(card), 'hovering a character opens the dictionary card', card.split('\n')[0]);
  ok(await page.$$eval('#hits span.hot', s => s.length) > 0, 'hovered word is highlighted');
  await page.screenshot({ path: T + 'shot_watch_card.png' });

  // Add to Anki
  await page.click('#dict .btn.anki');
  for (let i = 0; i < 40 && !anki.notes.length; i++) await sleep(250);
  await sleep(500);
  const n = anki.notes[0];
  ok(!!n, 'Add to Anki made a note', n ? n.modelName + ' → ' + n.deckName : anki.actions.join(','));
  if (n) {
    ok(/\{\{c1::/.test(n.fields.Text), 'note has the cloze', n.fields.Text.slice(0, 80));
    ok(/<img src="kotobamine_/.test(n.fields.Picture) && anki.media.some(m => /\.jpg$/.test(m[0])), 'picture of the game is on the card');
    ok(n.tags.includes('km-game'), 'tagged km-game');
  }
  ok(/Added/.test(await page.$eval('#dict .btn.anki', b => b.textContent)), 'button says added');
  await page.click('#dict .btn.anki'); await sleep(1500);
  ok(/Already in Anki/.test(await page.$eval('#dict .btn.anki', b => b.textContent)), 'second add warns it is a duplicate');

  // breakdown (B)
  await page.mouse.move(5, 5); await page.keyboard.press('b');
  for (let i = 0; i < 30; i++) { await sleep(300); if (/Senpai/.test(await page.$eval('#bd', e => e.innerText))) break; }
  ok(/Senpai, what are you doing/.test(await page.$eval('#bd', e => e.innerText)), 'breakdown shows');
  await page.screenshot({ path: T + 'shot_watch_bd.png' });

  // the game moves on: new text is read on its own, the old line goes to Earlier lines
  await page.evaluate(() => { __game.lines = ['ここは暗い。']; });
  let hist = 0, tops2 = [];
  for (let i = 0; i < 40; i++) { await sleep(500); hist = await page.$$eval('#hist li', l => l.length); if (hist) break; }
  tops2 = await page.$$eval('#hits span', s => [...new Set(s.map(x => x.style.top))]);
  ok(hist === 1, 'new text is read when the box changes', 'history ' + hist);
  ok(tops2.length === 1, 'one line now', tops2.join(' '));
  ok(await page.$eval('#bd', e => e.innerText.trim() === ''), 'breakdown cleared for the new line');
  // empty box clears the text
  await page.evaluate(() => { __game.lines = []; });
  let cleared = false;
  for (let i = 0; i < 20 && !cleared; i++) { await sleep(400); cleared = await page.$$eval('#hits span', s => s.length === 0); }
  ok(cleared, 'empty text box clears the layer');
  // a blinking ▼ (VN "next" mark) must not keep re-reading the box
  await page.evaluate(() => { __game.lines = ['先輩、何してるの？']; __game.blink = true; });
  await sleep(3000);
  const r0 = await page.evaluate(() => W.reads);
  await sleep(5000);
  const r1 = await page.evaluate(() => W.reads);
  ok(r1 - r0 <= 1, 'blinking next-page mark does not keep re-reading', `${r1 - r0} reads in 5 s`);

  // floating window
  await page.click('#btnFloat'); await sleep(1200);
  const pip = await page.evaluate(() => ({ open: !!W.pip, st: document.querySelector('#status').textContent, inPip: W.pip ? !!W.pip.document.querySelector('#lens') : false }));
  ok(pip.open ? pip.inPip : /floating window/.test(pip.st), 'Float over game opens (or explains why not)', JSON.stringify(pip));
  if (pip.open) {
    let pipPage = null;
    for (const p of ctx.pages()) if (p !== page && await p.evaluate(() => !!document.querySelector('#lens')).catch(() => false)) pipPage = p;
    console.log('  floating window as a page:', !!pipPage);
    if (pipPage) await pipPage.screenshot({ path: T + 'shot_watch_pip.png' });
    await page.evaluate(() => W.pip.close()); await sleep(500);
    ok(await page.evaluate(() => !!document.querySelector('#readView #lensWrap')), 'closing the floating window puts the box back');
  }
  // settings section
  await pop.goto(`chrome-extension://${KMG_ID}/popup.html?full=1#game`); await sleep(800);
  ok(await pop.$eval('#vnSeg', e => e.value === '10'), 'Game window settings in the popup');
  await pop.screenshot({ path: T + 'shot_watch_settings.png', fullPage: true });
  ok(!log.length, 'no page errors', log.join(' | '));
  await ctx.close(); hubSrv.close(); ankiSrv.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
