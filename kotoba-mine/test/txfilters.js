// 0.40.2: transcript filters "Learning words" / "Words in Anki"; Sync jumps at once and a line is always highlighted
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-txf-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' },
    migakuWords: [['学校', 'LEARNING', 'がっこう', 0]], migakuMeta: { at: Date.now(), counts: {} },
    ankiWords: [['宿題', 'KNOWN', 40, 0]], ankiMeta: { at: Date.now(), counts: { KNOWN: 1, LEARNING: 0, NEW: 0, DUE: 0 }, query: '' } }));
  await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 }).catch(async e => { console.log('ERR', errors.join(' | '), await page.evaluate(() => Object.keys(window.__km || {}).length)); throw e; });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length && window.__km.mine && window.__km.mine.learnLines, null, { timeout: 30000 });
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 0.2; v.muted = true; });
  const shown = () => page.evaluate(() => ({ i: [...document.querySelectorAll('#transcript .cue')].filter(c => c.offsetParent).map(c => +c.dataset.i), note: (document.getElementById('lineFilterNote') || {}).textContent || document.querySelector('#transcriptHead')?.innerText || '' }));
  await page.selectOption('#lineFilter', 'learning'); await page.waitForTimeout(300);
  let s = await shown();
  check('Learning words: only the line with 学校', s.i.join() === '1', JSON.stringify(s));
  await page.selectOption('#lineFilter', 'anki'); await page.waitForTimeout(300);
  s = await shown();
  check('Words in Anki: only the line with 宿題', s.i.join() === '3', JSON.stringify(s));
  await page.screenshot({ path: out + 'shot_txfilters.png' });
  await page.selectOption('#lineFilter', 'all'); await page.waitForTimeout(300);
  const HL = () => page.evaluate(() => { const box = document.getElementById('transcript'), c = [...box.querySelectorAll('.cue.active')];
    return { cur: c.map(x => +x.dataset.i), gap: c.map(x => x.classList.contains('gap')), top: Math.round(box.scrollTop) }; });
  await page.waitForTimeout(500);
  let h = await HL();
  check('before the first line: line 1 highlighted', h.cur.join() === '0' && h.gap[0], JSON.stringify(h));
  await page.evaluate(() => { document.getElementById('video').currentTime = 6.6; }); await page.waitForTimeout(600); h = await HL();
  check('between lines: the line just said', h.cur.join() === '1' && h.gap[0], JSON.stringify(h));
  // 0.62.1 (his ask): as strong between lines as during one, and never gone because a filter or search hides the line
  const BG = () => page.evaluate(() => { const c = document.querySelector('#transcript .cue.active'), s = getComputedStyle(c); return [s.backgroundColor, s.borderLeftColor, !!c.offsetParent].join(); });
  const quiet = await BG();
  await page.evaluate(() => { document.getElementById('video').currentTime = 5; }); await page.waitForTimeout(600);
  const said = await BG(); h = await HL();
  check('between lines the highlight is as strong as during a line', quiet === said && !h.gap[0], quiet + ' / ' + said);
  // headless frames can stall for a moment: wait for the wanted line, up to 3 s
  const at = async (t, want) => { let r; await page.evaluate(t => { document.getElementById('video').currentTime = t; }, t);
    for (let k = 0; k < 15; k++) { await page.waitForTimeout(200); await page.evaluate(() => new Promise(r => requestAnimationFrame(r))); r = (await HL()).cur.join() + (await BG()).slice(-5); if (r === want) break; } return r; };
  await page.selectOption('#lineFilter', 'learning'); await page.waitForTimeout(400);
  const far = await at(14, '1,true'), mid = await at(6.6, '1,true'), first = await at(1.5, '1,true');
  check('filter hides the line playing: the nearest shown line is highlighted', far === '1,true' && mid === '1,true' && first === '1,true', [far, mid, first].join(' | '));
  await page.selectOption('#lineFilter', 'all'); await page.fill('#txSearch', '宿題'); await page.waitForTimeout(500);
  const sr = await at(20, '3,true');
  check('search: same', sr === '3,true', sr);
  await page.screenshot({ path: out + 'shot_txhere.png' });
  await page.fill('#txSearch', ''); await page.waitForTimeout(400);
  check('search cleared: back on the line playing', await at(20, '6,true') === '6,true');
  await page.evaluate(() => { document.getElementById('video').currentTime = 22.5; }); await page.waitForTimeout(600);
  await page.evaluate(() => { const b = document.getElementById('transcript'); b.style.maxHeight = '120px'; b.style.flex = 'none'; });
  await page.click('#syncBtn'); // off
  await page.evaluate(() => { document.getElementById('transcript').scrollTop = 0; }); await page.waitForTimeout(200);
  await page.click('#syncBtn'); // on: jumps at once
  h = await HL();
  const want = await page.evaluate(() => { const box = document.getElementById('transcript'), el = box.querySelector('.cue.active'); let t = el.previousElementSibling; while (t && !t.classList.contains('cue')) t = t.previousElementSibling; t = t || el;
    return Math.round(Math.min(box.scrollHeight - box.clientHeight, Math.max(0, box.scrollTop + t.getBoundingClientRect().top - box.getBoundingClientRect().top - 4))); });
  check('Sync jumps to the current line at once', h.cur.join() === '7' && want > 0 && Math.abs(h.top - want) < 6, JSON.stringify({ h, want }));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
