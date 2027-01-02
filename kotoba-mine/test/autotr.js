// 0.68.0 (his asks): Shift+V = the line's English by itself on hover; Shift+M opens the word it stopped for by itself
const { chromium } = require('./pw');
const fs = require('fs'), path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-at-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const mock = fs.readFileSync(out + 'migaku_mock.html', 'utf8');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.evaluate(() => localStorage.removeItem('km-test-tiers'));
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x !== '' ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a), wait = ms => page.waitForTimeout(ms);
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await v(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', popupDelay: 0.2, setupDismissed: true, resume: false, skipNoise: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  const closeDlgs = () => v(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await closeDlgs();
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'xn.srt']);
  await page.waitForFunction(() => video.readyState >= 2 && S.cues.length === 8); await page.bringToFront(); await closeDlgs();
  await v(() => { video.muted = true; video.pause(); });
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 }); await closeDlgs();
  const st = () => v(() => { const l = document.getElementById('ppLine'), q = document.querySelector('.km-qtr'); return { open: popupOpen(), line: l && !l.hidden ? l.innerText.trim() : '', word: S.popupWord ? S.popupWord.idx : -1, cue: S.popupWord ? S.popupWord.cue : -1, box: q.hidden ? '' : q.innerText.trim(), paused: video.paused, t: video.currentTime }; });
  const until = async (f, ms = 6000) => { let s; for (const t = Date.now(); Date.now() - t < ms;) { s = await st(); if (f(s)) return s; await wait(80); } return s; };
  const asked = async () => JSON.parse(await comp.evaluate(() => localStorage.getItem('km-test-tiers')) || '[]').filter(([, p]) => /^Translate/.test(p)).length;
  const at = i => v(i => { video.pause(); video.currentTime = S.cues[i].start + 0.3; }, i);
  const text = i => v(i => S.cues[i].text, i);
  const idx = (i, content) => v(([i, c]) => wordsFor(i).findIndex(w => !!w.isContent === c), [i, content]);
  const hover = async (i, k) => { const b = await page.locator(`#subLine .w[data-c="${i}"][data-w="${k}"]`).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 2 }); };
  const away = () => page.mouse.move(300, 250, { steps: 2 });

  // ---- Shift+V ----
  await at(0); await wait(300); const c0 = await idx(0, true);
  await hover(0, c0); let s = await until(s => s.open); await wait(600);
  check('off: the pop-up has no English line, nothing asked', s.open && !(await st()).line && await asked() === 0);
  await page.keyboard.press('Shift+V'); s = await until(s => /QUICK/.test(s.line));
  check('Shift+V with the pop-up open: the English comes up in it', s.line === 'QUICK ' + await text(0), s.line);
  check('saved, Translate button gone', await v(async () => (await chrome.storage.local.get('settings')).settings.autoTr === true && document.getElementById('ppTr').hidden));
  await page.screenshot({ path: out + 'shot_autotr_popup.png' });
  await page.keyboard.press('Escape'); await away(); await wait(200);
  await hover(0, c0); s = await until(s => s.line);
  check('same line again: there at once, asked once', /QUICK/.test(s.line) && await asked() === 1, await asked());
  await page.keyboard.press('Escape'); await away();
  const pl = await v(() => S.cues.findIndex((c, i) => wordsFor(i).some(w => !w.isContent))), p0 = await idx(pl, false);
  await at(pl); await wait(300); await hover(pl, p0); s = await until(s => /QUICK/.test(s.box));
  check('a word with no pop-up: the small box', !s.open && s.box === 'QUICK ' + await text(pl), JSON.stringify(s));
  await page.screenshot({ path: out + 'shot_autotr_box.png' });
  await away(); await until(s => !s.box); await page.keyboard.press('Shift+V'); await wait(200);
  await at(0); await wait(300); await hover(0, c0); await until(s => s.open); await wait(500);
  check('off again: no English', !(await st()).line && await v(() => !S.settings.autoTr)); await page.keyboard.press('Escape'); await away();

  // ---- Shift+M ----
  await v(async () => { S.settings.mineFilters = { ...MF_DEFAULT, rec: false, newN: [], pos: ['verb'] }; await saveSettings(); await setMinePause(true); await mineStopRefresh(); });
  const L = await v(() => [...S.mineStop].sort((a, b) => a - b)[0]);
  const want = await v(i => { const ws = wordsFor(i), keys = S.mineStopWords.get(i); return ws.findIndex((w, k) => keys.has(ws.keys[k])); }, L);
  const play = async i => { await v(i => { video.currentTime = S.cues[i].start + 0.05; return video.play(); }, i); return until(s => s.paused && s.open, 7000); };
  await v(() => { S.settings.subJa = 'hide'; return saveSettings(); }); await away();
  s = await play(L); await wait(300);
  check('it stops and opens the verb by itself', s.open && s.cue === L && s.word === want && await v(k => posGroup(wordsFor(S.popupWord.cue)[k].w || wordsFor(S.popupWord.cue)[k]) === 'verb', want), JSON.stringify([s, want]));
  check('hidden Japanese shows, no English with Shift+V off', !s.line && await v(() => getComputedStyle(document.getElementById('subLine')).visibility === 'visible'));
  await wait(2200); check('it stays until you do something', (await st()).open);
  await page.keyboard.press('Space'); await wait(250); s = await st();
  check('play closes it and goes on', !s.open && !s.paused);
  // with Shift+V
  const n = await asked(); await v(() => setAutoTr(true)); s = await play(L); s = await until(s => /QUICK/.test(s.line));
  check('with Shift+V on, the English is in it', s.line === 'QUICK ' + await text(L) && await asked() - n <= 1, s.line);
  await wait(300); await page.screenshot({ path: out + 'shot_autotr_shiftm.png' });
  const b = await page.locator('#popup').boundingBox(); await page.mouse.move(b.x + 60, b.y + 30, { steps: 2 }); await wait(300); await away();
  s = await until(s => !s.open, 5000); await wait(400); s = await st();
  check('mouse on it and away: closes, the video stays paused', !s.open && s.paused);
  await play(L); await page.mouse.click(300, 250); await wait(300); s = await st();
  check('a click on the video closes it and plays on', !s.open && !s.paused);
  await play(L); await v(() => { video.currentTime = 0.05; }); await wait(300);
  check('a jump elsewhere closes it', !(await st()).open);
  await v(() => video.pause());
  // V from that pop-up doesn't start the video either
  await play(L); await page.keyboard.press('v'); await until(s => /QUICK/.test(s.box)); await page.keyboard.press('v'); await wait(300); s = await st();
  check('V on and off at a stop: still paused', !s.box && s.paused);

  // settings
  check('in Settings, the menu and the hotkey list', await v(() => { renderKeys(); openSubMenu(200, 60); const ok = !!document.querySelector('[name=autoTr]') && document.querySelector('#subMenu [data-set=autoTr][data-val=true]').classList.contains('on') && /Auto translation/.test(document.getElementById('keysList').textContent); return ok; }));
  await v(() => document.querySelector('#subMenu [data-set=autoTr]').scrollIntoView({ block: 'center' })); await page.screenshot({ path: out + 'shot_autotr_menu.png' });
  await v(() => document.querySelector('#subMenu [data-set=autoTr][data-val=false]').click()); check('the menu switches it off', await v(() => S.settings.autoTr === false));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
