// 0.66.0 (his ask): V over a word or any part of a line shows only its English, no breakdown
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-qt-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.evaluate(() => localStorage.removeItem('km-test-tiers'));
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a), wait = ms => page.waitForTimeout(ms);
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await v(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', popupDelay: 0.3 } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await v(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  const at = i => v(i => { const x = document.getElementById('video'); x.muted = true; x.pause(); x.currentTime = window.__km.cues[i].start + 0.1; }, i);
  const q = () => v(() => { const b = document.querySelector('.km-qtr'); if (b.hidden) return null; const r = b.getBoundingClientRect(), l = document.getElementById('subLine').getBoundingClientRect(); return { t: b.innerText, top: r.top, bottom: r.bottom, left: r.left, right: r.right, line: { top: l.top, bottom: l.bottom } }; });
  const got = async re => { for (let i = 0; i < 60; i++) { const r = await q(); if (r && re.test(r.t)) return r; await wait(100); } return q(); };
  const paused = () => v(() => document.getElementById('video').paused);
  const text = i => v(i => window.__km.cues[i].text, i);
  const word = async (sel, n = 0) => { const b = await (await page.$$(sel))[n].boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const asked = async () => JSON.parse(await comp.evaluate(() => localStorage.getItem('km-test-tiers')) || '[]').filter(([, p]) => !/^Reply with/.test(p));

  // hover a word while the video plays (the hover pauses it), its pop-up opens, V
  await at(0); await page.waitForSelector('#subLine .w'); await v(() => document.getElementById('video').play()); await wait(150);
  await page.mouse.move(640, 300); await page.mouse.move(640, 310); await wait(500); // the video controls are up: the line may sit higher now
  const w = await word('#subLine .w'); await page.mouse.move(w.x, w.y - 60); await page.mouse.move(w.x, w.y, { steps: 3 });
  await page.waitForSelector('#popup:not([hidden])', { timeout: 5000 }).catch(() => {});
  check('the pop-up has a Translate button with its key', /Translate \(V\)/.test(await v(() => document.getElementById('ppTr')?.textContent || '')));
  await page.screenshot({ path: out + 'shot_qt_popup.png' });
  await page.keyboard.press('v');
  let r = await got(/QUICK/);
  check('V: only the English of the line', r && r.t.trim() === 'QUICK ' + await text(0), r && r.t);
  check('the pop-up made way, no breakdown opened', await v(() => document.getElementById('popup').hidden && document.getElementById('breakdown').hidden));
  const a1 = await asked();
  check('one question, to the quick model, no breakdown asked', a1.length === 1 && a1[0][0] === 'quick' && /^Translate/.test(a1[0][1]), JSON.stringify(a1).slice(0, 200));
  check('beside the line, never on it, fully on screen', r && (r.bottom <= r.line.top || r.top >= r.line.bottom) && r.left >= 0 && r.right <= 1280 && r.top >= 0 && r.bottom <= 720, JSON.stringify(r));
  await page.screenshot({ path: out + 'shot_qt_line.png' });
  await page.mouse.move(w.x + 2, w.y + 1); await wait(700);
  check('a small move on the word keeps it (no pop-up over it)', !!(await q()) && await v(() => document.getElementById('popup').hidden));
  check('the video waits', await paused());
  await page.mouse.move(w.x, 120, { steps: 4 }); await wait(300);
  check('moving away closes it and the video goes on', !(await q()) && !(await paused()));

  // again, same line: from memory; V closes it
  await at(0); await wait(200); await page.mouse.move(w.x, w.y, { steps: 3 }); await page.keyboard.press('v');
  r = await got(/QUICK/); check('asked once per line', !!r && (await asked()).length === 1);
  await page.keyboard.press('v'); check('V again closes it', !(await q())); check('it was paused before: it stays paused', await paused());
  // another word of the line: the dictionary takes over
  await page.keyboard.press('v'); await got(/QUICK/);
  const n2 = await v(() => [...document.querySelectorAll('#subLine .w')].findIndex((e, i) => i > 0 && wordAt(e) && wordAt(e).w.isContent));
  const w2 = await word('#subLine .w', n2); await page.mouse.move(w2.x, w2.y, { steps: 3 }); await page.waitForSelector('#popup:not([hidden])', { timeout: 5000 }).catch(() => {});
  check('another word: its pop-up replaces the translation', await v(() => !document.getElementById('popup').hidden) && !(await q()));
  await page.keyboard.press('Escape'); await page.mouse.move(640, 150);

  // no hover, video playing: the line playing; it stops at the line's end; a click on the video closes it and plays on
  await at(1); await v(() => document.getElementById('video').play()); await wait(200); await page.keyboard.press('v');
  r = await got(/QUICK/); check('mouse elsewhere: the line that is playing', r && r.t.includes(await text(1)), r && r.t);
  for (let i = 0; i < 80 && !(await paused()); i++) await wait(100);
  check('the line ends first, then it waits', await paused() && await v(() => activeCue()) === 1);
  await page.mouse.click(640, 200); await wait(300);
  check('a click on the video closes it and plays on', !(await q()) && !(await paused()));

  // a transcript row, between its words
  await at(0); await wait(200);
  const row = await (await page.$('#transcript .cue[data-i="2"]')).boundingBox();
  await page.mouse.move(row.x + row.width - 12, row.y + row.height / 2, { steps: 3 }); await page.keyboard.press('v');
  r = await got(/QUICK/); check('transcript: the row under the mouse', r && r.t.includes(await text(2)), r && r.t);
  check('beside the row, on screen', r && (r.bottom <= row.y || r.top >= row.y + row.height) && r.right <= 1280, JSON.stringify([r, row]));
  await page.screenshot({ path: out + 'shot_qt_transcript.png' });
  await page.keyboard.press('Escape'); check('Esc closes it', !(await q()));

  // a long answer in a small window; AI off
  await v(() => { S.aiCache.set(S.cues[3].text, { translation: 'If you had told me that the last train was already gone, I would have asked my brother to come and pick us up instead of standing out here in the rain for an hour, you know.', chunks: [] }); });
  await page.setViewportSize({ width: 1024, height: 600 }); await at(3); await wait(300); await page.mouse.move(400, 100);
  const n3 = (await asked()).length; await page.keyboard.press('v'); r = await got(/last train/);
  check('a line already broken down: its translation at once, nothing asked', r && /last train/.test(r.t) && (await asked()).length === n3);
  check('long answer in a small window: fits, not on the line', r && r.left >= 0 && r.right <= 1024 && r.top >= 0 && (r.bottom <= r.line.top || r.top >= r.line.bottom), JSON.stringify(r));
  await page.screenshot({ path: out + 'shot_qt_long.png' }); await page.keyboard.press('v');
  await page.setViewportSize({ width: 1280, height: 720 }); await at(4); await wait(300);
  await v(() => { S.settings.aiMode = 'off'; AI.configure(S.settings); }); await page.keyboard.press('v');
  r = await got(/turned off/); check('AI off: it says so', r && /turned off/.test(r.t), r && r.t); await page.keyboard.press('v');

  // the key is in the list, and a V you already use stays yours
  check('in the hotkey list', await v(() => { renderKeys(); return /Quick translation/.test(document.getElementById('keysList').textContent); }));
  await v(() => chrome.storage.local.set({ settings: { ...S.settings, hotkeys: { english: 'v' } } })); await page.reload(); await page.waitForFunction(() => window.__km && window.__km.settings);
  check('V already taken by your own key: that one keeps it', await v(() => window.__km.settings.hotkeys.quickTr === '' && window.__km.settings.hotkeys.english === 'v'));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
