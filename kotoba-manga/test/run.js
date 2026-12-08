// End-to-end: Kotoba Mine + Kotoba Manga in Chromium on a fake manga reader (inner scroll box).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const KM = '/root/kmx', KMG = process.env.KMG || '/root/japanese-tools/kotoba-manga/extension', T = '/root/kmgtest/', FAKE = '/root/build/fake/';
const KMG_ID = 'eihbpodnkeancllbedoncgcjlmdckkop';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/kmg-' + Date.now(), {
    executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1100, height: 800 },
    args: [`--disable-extensions-except=${KM},${KMG}`, `--load-extension=${KM},${KMG}`],
  });
  const log = [];
  let hf = 0, gt = 0, anth = 0;
  await ctx.route('https://huggingface.co/**', r => {
    hf++;
    const u = r.request().url();
    const f = /vocab\.txt$/.test(u) ? 'vocab.txt' : /encoder/.test(u) ? 'encoder.onnx' : 'decoder.onnx';
    r.fulfill({ status: 200, body: fs.readFileSync(FAKE + f), headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' } });
  });
  await ctx.route('https://translate.googleapis.com/**', r => {
    gt++; const q = new URL(r.request().url()).searchParams.get('q');
    const en = { '先輩、何してるの？': 'Senpai, what are you doing?', 'これは暗い。': 'This is dark.' }[q] || 'EN(' + q + ')';
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([[[en, q]]]) });
  });
  await ctx.route('https://api.anthropic.com/**', r => {
    anth++;
    const body = JSON.parse(r.request().postData());
    const p = body.messages[0].content;
    const text = /TARGET:/.test(p) ? 'T: Senpai, what are you up to?\nL: Senior, what doing?\n#1 先輩、\n#2 senpai (older student)\n#3\n#1 何してるの？\n#2 what are you doing?\n#3 casual question\nN: Friendly, curious tone.\nR: none' : 'x';
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text }], stop_reason: 'end_turn' }) });
  });
  await ctx.route('https://manga.test/**', r => {
    const u = new URL(r.request().url()).pathname;
    const f = u === '/' ? 'page.html' : u.slice(1);
    r.fulfill({ status: 200, contentType: f.endsWith('png') ? 'image/png' : 'text/html', body: fs.readFileSync(T + f) });
  });
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await sleep(250); sws = ctx.serviceWorkers(); }
  const mgSW = sws.find(s => s.url().includes(KMG_ID));
  const kmSW = sws.find(s => s !== mgSW);
  console.log('fixed id ok:', !!mgSW, 'KM:', !!kmSW);
  // Kotoba Mine: dictionaries + known words + API key AI
  await kmSW.evaluate(async () => {
    await chrome.storage.local.set({ migakuWords: [['先輩', 'KNOWN', 'せんぱい', 0], ['暗い', 'LEARNING', 'くらい', 0]], migakuMeta: { at: Date.now(), counts: {} },
      settings: { aiMode: 'apikey', apiKey: 'test-key' } });
  });
  const page0 = await ctx.newPage();
  await page0.goto(`chrome-extension://${kmSW.url().split('/')[2]}/player.html`);
  await page0.waitForFunction(() => typeof DictDB !== 'undefined');
  for (const z of ['en', 'ja']) {
    const b64 = fs.readFileSync(`/mnt/project-files/kotoba-mine/test/${z}.zip`).toString('base64');
    await page0.evaluate(async ([b64, z]) => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await DictDB.importZip(new Blob([bin]), null, z); }, [b64, z]);
  }
  // keep the player open: its settings save would otherwise overwrite ours later
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; await chrome.storage.local.set({ settings: { ...s, aiMode: 'apikey', apiKey: 'test-key' } }); });
  await mgSW.evaluate(async () => chrome.storage.sync.set({ settings: { translator: 'auto', hub: 'http://127.0.0.1:8899' } }));

  const page = await ctx.newPage();
  page.on('pageerror', e => log.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') log.push('console: ' + m.text()); });
  await page.goto('https://manga.test/');
  await page.waitForTimeout(1200);
  const r1 = await page.$eval('#p1', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top }; });
  // bubble centres in page1 coords: (520,200) (180,260)
  const at = (x, y) => [r1.x + x, r1.y + y];
  await page.mouse.move(500, 400);
  await page.keyboard.press('s');
  await page.waitForTimeout(200);
  const drag = async (a, b, steps = 8) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps }); await page.mouse.up(); await page.waitForTimeout(150); };
  await drag(at(445, 80), at(595, 320));          // rect around bubble 1
  await page.keyboard.press('c');
  await drag(at(105, 140), at(255, 380));         // circle around bubble 2
  await page.keyboard.press('r');
  await drag(at(250, 430), at(620, 455));         // wide, thin strip
  await page.screenshot({ path: T + 'shot_draw.png' });
  // freehand on the dark page (scroll the inner reader so it shows)
  await page.mouse.move(550, 400); await page.mouse.wheel(0, 700); await page.waitForTimeout(400);
  const r2 = await page.$eval('#p2', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await page.keyboard.press('f');
  await page.mouse.move(r2.x + 220, r2.y + 190); await page.mouse.down();
  for (const [x, y] of [[400, 190], [400, 280], [220, 280], [220, 195]]) await page.mouse.move(r2.x + x, r2.y + y, { steps: 6 });
  await page.mouse.up(); await page.waitForTimeout(150);
  await page.$eval('#reader', e => { e.scrollTop = 0; });
  await page.waitForTimeout(300);
  const t0 = Date.now();
  await page.keyboard.press('Shift+S');
  let saved = null;
  for (let i = 0; i < 80; i++) {
    await sleep(500);
    saved = await mgSW.evaluate(async () => (await chrome.storage.local.get('p:https://manga.test/'))['p:https://manga.test/']);
    if (saved && saved.shapes.length === 4 && saved.shapes.every(s => s.res && (s.res.en || s.res.error || s.res.enError))) break;
  }
  console.log('run took', Date.now() - t0, 'ms; HF requests', hf, 'google', gt);
  for (const s of saved.shapes) console.log(' ', s.kind, s.anchor.type, JSON.stringify({ text: s.res.text, en: s.res.en, err: s.res.error || s.res.enError, statuses: s.res.statuses, words: (s.res.words || []).map(w => w.surface + (w.content ? '*' : '')).join(' ') }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: T + 'shot_result.png' });
  await page.mouse.move(...at(520, 200), { steps: 3 }); await page.waitForTimeout(500);
  await page.screenshot({ path: T + 'shot_modal.png' });
  await page.mouse.move(560, 420, { steps: 4 }); await page.mouse.move(527, 408, { steps: 2 }); await page.waitForTimeout(1500);
  await page.screenshot({ path: T + 'shot_modal_dict.png' });
  await page.mouse.move(653, 373, { steps: 3 }); await page.mouse.click(653, 373); await page.waitForTimeout(1500);
  await page.screenshot({ path: T + 'shot_modal_bd.png' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // Japanese-only mode: plain page text
  await page.mouse.move(1050, 60); await page.waitForTimeout(400);
  await page.keyboard.press('k'); await page.waitForTimeout(600);
  console.log('jp-only page text:', JSON.stringify(await page.$$eval('#kotoba-manga-text > div', ds => ds.map(d => d.innerText))));
  await page.screenshot({ path: T + 'shot_jponly.png' });
  await page.mouse.move(...at(520, 200)); await page.waitForTimeout(600);
  await page.screenshot({ path: T + 'shot_jponly_hover.png' });
  await page.mouse.move(1050, 60); await page.keyboard.press('k'); await page.waitForTimeout(600);
  console.log('after toggle back:', await page.$$eval('#kotoba-manga-text > div', ds => ds.length));
  // resize + move the first rectangle
  await page.mouse.move(1050, 60); await page.waitForTimeout(500);
  await page.keyboard.press('s'); await page.waitForTimeout(200);
  await page.mouse.click(...at(520, 200)); await page.waitForTimeout(200);
  await page.screenshot({ path: T + 'shot_select.png' });
  await drag(at(595, 320), at(640, 360));
  await drag(at(540, 220), at(520, 200));
  await page.screenshot({ path: T + 'shot_resized.png' });
  let sv = await mgSW.evaluate(async () => (await chrome.storage.local.get('p:https://manga.test/'))['p:https://manga.test/']);
  console.log('after edit:', JSON.stringify(sv.shapes[0].g), 'stale', sv.shapes[0].res.stale);
  await page.keyboard.press('Shift+S'); await sleep(3000);
  sv = await mgSW.evaluate(async () => (await chrome.storage.local.get('p:https://manga.test/'))['p:https://manga.test/']);
  console.log('after rerun stale:', sv.shapes[0].res.stale, sv.shapes[0].res.en);
  await page.mouse.move(1050, 60, { steps: 3 }); await page.waitForTimeout(700);
  // Japanese view + hover dictionary
  await page.keyboard.press('j');
  await page.waitForTimeout(400);
  await page.screenshot({ path: T + 'shot_ja.png' });
  const w0 = at(520, 140);
  await page.mouse.move(...w0, { steps: 3 }); await page.waitForTimeout(1800);
  await page.screenshot({ path: T + 'shot_card.png' });
  // breakdown mode (Kotoba Mine AI via API key)
  await page.keyboard.press('Escape');
  await page.mouse.move(...at(520, 200)); await page.waitForTimeout(300);
  await mgSW.evaluate(async () => { const { settings } = await chrome.storage.sync.get('settings'); await chrome.storage.sync.set({ settings: { ...settings, mode: 'breakdown' } }); });
  await page.waitForTimeout(300);
  // re-run shape 1 via a fresh shape
  await page.keyboard.press('s'); await page.keyboard.press('r');
  await drag(at(445, 610), at(595, 870));
  await page.keyboard.press('Shift+S');
  for (let i = 0; i < 40; i++) { await sleep(500); saved = await mgSW.evaluate(async () => (await chrome.storage.local.get('p:https://manga.test/'))['p:https://manga.test/']); if (saved.shapes.length === 5 && saved.shapes[4].res && (saved.shapes[4].res.en || saved.shapes[4].res.enError)) break; }
  const s4 = saved.shapes[4];
  console.log('breakdown shape:', JSON.stringify({ text: s4.res.text, en: s4.res.en, chunks: s4.res.breakdown && s4.res.breakdown.chunks.length, err: s4.res.error }), 'anthropic calls', anth);
  await page.mouse.move(...at(520, 740)); await page.waitForTimeout(300);
  await page.screenshot({ path: T + 'shot_bd_tools.png' });
  // reload: shapes and overlays come back
  await page.reload(); await page.waitForTimeout(2000);
  await page.screenshot({ path: T + 'shot_reload.png' });
  // popup
  const pop = await ctx.newPage(); await pop.setViewportSize({ width: 360, height: 900 });
  await pop.goto(`chrome-extension://${KMG_ID}/popup.html`); await pop.waitForTimeout(2500);
  await pop.screenshot({ path: T + 'shot_popup.png', fullPage: true });
  console.log('popup status:', await pop.$eval('#status', e => e.innerText));
  // breakdown fallbacks
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; await chrome.storage.local.set({ settings: { ...s, aiMode: 'off' } }); });
  const bd = await pop.evaluate(() => new Promise(r => chrome.runtime.sendMessage({ type: 'mm-breakdown', sentence: '先輩、何してるの？' }, r)));
  console.log('fallback google:', JSON.stringify(bd).slice(0, 400));
  await ctx.route('http://llm.test/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { content: 'T: Senpai, whatcha doing?\n#1 先輩、\n#2 senpai\n#3\nN: casual' } }] }) }));
  await mgSW.evaluate(async () => { const { settings } = await chrome.storage.sync.get('settings'); await chrome.storage.sync.set({ settings: { ...settings, bdBy: 'openai', bdOpenaiBase: 'http://llm.test/v1', bdOpenaiModel: 'local' } }); });
  const bd2 = await pop.evaluate(() => new Promise(r => chrome.runtime.sendMessage({ type: 'mm-breakdown', sentence: '先輩、何してるの？' }, r)));
  console.log('openai:', JSON.stringify(bd2).slice(0, 300));
  await pop.reload(); await pop.waitForTimeout(1500); await pop.screenshot({ path: T + 'shot_popup.png', fullPage: true });
  console.log('errors:', log.length ? log.join('\n') : 'none');
  await ctx.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
