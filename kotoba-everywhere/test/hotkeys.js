// 1.4.0: next / previous word keys (reading order, card opens, page scrolls), Shift+K mark known, the popup hotkey editor.
// node kotoba-everywhere/test/hotkeys.js  → PASS/FAIL lines + shot_keys_*.png and sheet_keys.png
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '../..');
const KM = process.env.KM || path.join(ROOT, 'kotoba-mine/extension'), KE = path.join(ROOT, 'kotoba-everywhere/extension'), OUT = __dirname + '/';
const filler = n => `<p style="color:#888">${'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(n)}</p>`;
const PAGE = `<!doctype html><html><body style="font:18px/2 Georgia, serif;max-width:760px;margin:30px auto">
<p id="p1">My cat was sleeping on the chair by the window.</p>
<div style="display:flex;gap:20px"><p id="left">I read a book.</p><p id="right">My dog ate fish.</p></div>
<p style="display:none">The hidden cat.</p>
${filler(40)}
<p id="p3">The teacher has a car and a watch.</p>
${filler(50)}
<p id="p4">The bank by the river.</p>
<input id="inp" value="type here">
</body></html>`;
const results = [];
const check = (ok, what) => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + what); };
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/kekeys-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1000, height: 600 },
    args: [`--disable-extensions-except=${KM},${KE}`, `--load-extension=${KM},${KE}`] });
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await new Promise(r => setTimeout(r, 250)); sws = ctx.serviceWorkers(); }
  const keSW = sws.find(s => s.url().includes('fkmgenhfagaepfodeafnomflnelmamjk')), kmSW = sws.find(s => s !== keSW);
  const known = '猫:ねこ 椅子:いす 窓:まど 寝る:ねる 読む:よむ 本:ほん 犬:いぬ 食べる:たべる 魚:さかな 先生:せんせい 車:くるま 銀行:ぎんこう 川:かわ'.split(' ').map(x => x.split(':'));
  await kmSW.evaluate(k => chrome.storage.local.set({ migakuWords: k.map(([f, r]) => [f, 'KNOWN', r, 0]), migakuMeta: { at: Date.now(), counts: {} } }), known);
  const pop = await ctx.newPage();
  await pop.setViewportSize({ width: 340, height: 900 });
  await pop.goto('chrome-extension://fkmgenhfagaepfodeafnomflnelmamjk/popup.html');
  await pop.click('#refresh');
  await pop.waitForFunction(() => /Connected|Not connected/.test(document.getElementById('statusText').textContent), null, { timeout: 60000 });
  await ctx.route('https://example.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('https://example.test/');
  await page.waitForSelector('.ke-w', { timeout: 15000 });
  await page.waitForTimeout(800);
  const order = await page.$$eval('.ke-w', ws => ws.filter(w => w.getClientRects().length).map(w => w.dataset.en));
  console.log('words in reading order:', order.join(' '));
  const cur = () => page.evaluate(() => { const w = document.querySelector('.ke-cur'); return w ? w.dataset.en : null; });
  const cardOpen = () => page.evaluate(() => { const h = document.getElementById('ke-host'); return !!h && h.getBoundingClientRect && true; });
  const inView = () => page.evaluate(() => { const w = document.querySelector('.ke-cur'); if (!w) return false; const r = w.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });

  await page.mouse.click(5, 5); // focus the page, as a person would have
  await page.keyboard.press('Shift+C');
  await page.waitForTimeout(700);
  check(await cur() === order[0], 'Shift+C with no card opens the first word on screen (' + await cur() + ')');
  await page.screenshot({ path: OUT + 'shot_keys_first.png' });
  const seen = [await cur()];
  for (let i = 1; i < order.length; i++) { await page.keyboard.press(i % 2 ? 'Shift+C' : 'Shift+ArrowRight'); await page.waitForTimeout(150); seen.push(await cur()); }
  check(seen.join(' ') === order.join(' '), 'Shift+C / Shift+→ walk every word in reading order, left column before right, hidden word skipped: ' + seen.join(' '));
  check(await inView(), 'the page scrolled to the last word');
  check(await page.evaluate(() => scrollY) > 200, 'page scrolled down (' + await page.evaluate(() => scrollY) + 'px)');
  await page.waitForTimeout(600);
  await page.screenshot({ path: OUT + 'shot_keys_scrolled.png' });
  await page.keyboard.press('Shift+C'); await page.waitForTimeout(150);
  check(await cur() === order[order.length - 1], 'next on the last word stays on it');
  const back = [];
  for (let i = 0; i < 4; i++) { await page.keyboard.press(i % 2 ? 'Shift+Z' : 'Shift+ArrowLeft'); await page.waitForTimeout(150); back.push(await cur()); }
  check(back.join(' ') === order.slice(-5, -1).reverse().join(' '), 'Shift+Z / Shift+← go back: ' + back.join(' '));
  check(await inView(), 'the page scrolled back up to the word');
  await page.waitForTimeout(600);
  await page.screenshot({ path: OUT + 'shot_keys_back.png' });

  // Shift+K marks the open word known in Kotoba Mine (toggles its mark)
  const before = await kmSW.evaluate(async () => (await chrome.storage.local.get('wordMarks')).wordMarks || {});
  await page.keyboard.press('Shift+K'); await page.waitForTimeout(1200);
  const after = await kmSW.evaluate(async () => (await chrome.storage.local.get('wordMarks')).wordMarks || {});
  check(JSON.stringify(before) !== JSON.stringify(after), 'Shift+K changed the word\'s mark in Kotoba Mine: ' + JSON.stringify(after));

  // Esc closes; typing in a box never moves
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check(await cur() === null, 'Esc closes the card');
  await page.click('#inp'); await page.keyboard.press('Shift+C'); await page.waitForTimeout(200);
  check(await cur() === null && (await page.$eval('#inp', e => e.value)).includes('C'), 'Shift+C in a text box types C, no card');

  // popup: change Next to Shift+N, it works on the page; reset brings Shift+C back
  await pop.bringToFront();
  await pop.reload();
  await pop.waitForSelector('#keys button', { state: 'attached' });
  await pop.click('#hotkeys summary');
  await pop.screenshot({ path: OUT + 'shot_keys_popup.png', fullPage: true });
  await pop.click('#keys button >> nth=0');
  await pop.keyboard.press('Shift+N');
  await pop.waitForFunction(() => document.querySelector('#keys button').textContent === 'Shift+N');
  await pop.click('#keys button >> nth=2'); // Previous' first key → Shift+N clashes
  await pop.keyboard.press('Shift+N');
  await pop.waitForSelector('.kerr');
  check(/already “Next word”/.test(await pop.textContent('.kerr')), 'popup refuses a key that is already used: ' + await pop.textContent('.kerr'));
  await pop.screenshot({ path: OUT + 'shot_keys_popup_clash.png', fullPage: true });
  await page.bringToFront();
  await page.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); });
  await page.waitForTimeout(300);
  await page.keyboard.press('Shift+C'); await page.waitForTimeout(200);
  const afterC = await cur();
  await page.keyboard.press('Shift+N'); await page.waitForTimeout(300);
  check(afterC === null && await cur() === order[0], 'after the change Shift+N moves, Shift+C does not');
  await pop.bringToFront(); await pop.click('#resetKeys'); await pop.waitForFunction(() => document.querySelector('#keys button').textContent === 'Shift+C');
  check(true, 'Reset keys puts Shift+C back');

  // the mouse resting on a word doesn't pull the card back while you use the keys (even when the page scrolls under it)
  await page.bringToFront();
  await page.keyboard.press('Escape'); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
  const bb = await (await page.$$('.ke-w'))[5].boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 3 }); await page.waitForTimeout(800);
  const hovered = await cur();
  const walk = [];
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Shift+C'); await page.waitForTimeout(400); walk.push(await cur()); }
  check(hovered === order[5] && walk.join(' ') === order.slice(6, 12).join(' '), 'hover then keys: card follows the keys, not the resting mouse: ' + hovered + ' → ' + walk.join(' '));
  await page.mouse.move(5, 5, { steps: 3 }); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(200);
  check(await cur() === null, 'a click outside closes the card');
  // narrow window: the card stays on screen next to the word
  await page.bringToFront();
  await page.setViewportSize({ width: 520, height: 600 });
  await page.keyboard.press('Escape'); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+C'); await page.waitForTimeout(120); }
  await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + 'shot_keys_narrow.png' });
  check(errors.length === 0, 'no page errors ' + errors.join(' | '));
  await ctx.close();
  try {
    execFileSync('node', [path.join(ROOT, 'kotoba-manga/test/sheet.js'), OUT + 'sheet_keys.png', ...['first', 'scrolled', 'back', 'narrow', 'popup', 'popup_clash'].map(n => OUT + 'shot_keys_' + n + '.png')], { stdio: 'inherit' });
  } catch (e) { console.log('sheet failed:', e.message); }
  const ok = results.every(Boolean);
  console.log(ok ? 'ALL PASS' : 'SOME FAILED');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
