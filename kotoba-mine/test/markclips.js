// 0.27.0: ranges marked with [ and ] become clips: Make clips… on the scene bar opens the Episode → clips dialog
// with the range first (★, only it ticked), own deck "<root>::<episode>::My clips::<name>", per-line cards, audio, ffmpeg commands.
// Run a FRESH `node test/servers.js` first (mock AnkiConnect :8765 + stub companion :8766).
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
for (const f of fs.readdirSync(out)) if (/^out_/.test(f)) fs.rmSync(out + f, { force: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-mark-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 }, acceptDownloads: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  const downloads = []; page.on('download', async d => { const p = out + 'out_dl_' + d.suggestedFilename(); await d.saveAs(p); downloads.push(d.suggestedFilename()); });
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  await page.mouse.move(5, 5);

  // mark lines 3–5 with the keys
  await v(() => { document.getElementById('video').currentTime = 7.5; }); await page.waitForTimeout(400);
  await page.keyboard.press('[');
  await v(() => { document.getElementById('video').currentTime = 13.5; }); await page.waitForTimeout(400);
  await page.keyboard.press(']');
  await page.waitForSelector('#dlgScene[open]');
  await page.fill('#sceneName', 'Teacher scene');
  await page.click('#sceneSave'); await page.waitForSelector('#sceneBar:not([hidden])');
  check('scene bar has Make clips…', await page.isVisible('#scClips'));

  await page.click('#scClips'); await page.waitForTimeout(600);
  const rows = await v(() => [...document.querySelectorAll('#clipList .clip-row')].map(r => ({ key: r.dataset.key, text: r.querySelector('b').textContent, on: r.querySelector('input').checked, lines: r.lastElementChild.textContent.trim() })));
  console.log('  rows:', JSON.stringify(rows.slice(0, 3)));
  check('dialog open with the range first (★), only it ticked', await v(() => document.getElementById('dlgClips').open) && rows[0].text === '★ Teacher scene' && rows[0].on && rows.slice(1).every(r => !r.on), rows.length + ' rows');
  check('range has 3 lines', /3 lines/.test(rows[0].lines), rows[0].lines);
  check('summary counts 1 picked / 3 lines', /1 picked · 3 lines/.test(await page.textContent('#clipCount')), await page.textContent('#clipCount'));
  check('deck example uses My clips', /::My clips::Teacher scene/.test(await page.textContent('#clipDeckEx')), await page.textContent('#clipDeckEx'));

  // ffmpeg commands: own file names, labelled
  await page.selectOption('#clipHow', 'ffmpeg'); await page.uncheck('#clipCards'); await page.check('#clipAudio'); await page.check('#clipSrt');
  await page.click('#clipGo'); await page.waitForTimeout(500);
  const cmd = await page.inputValue('#clipCmd');
  check('ffmpeg: audio named after the range', cmd.includes("'clips Teacher scene.mp3'") && cmd.includes("'Teacher scene audio'") && cmd.includes("clips Teacher scene.ja.srt"), cmd.split('\n').filter(l => /Teacher/.test(l)).length + ' lines');
  check('ffmpeg: cuts the range (cue 3 start − pad … cue 5 end + pad)', /-ss 6\.\d+ -to 15\.\d+/.test(cmd), (cmd.match(/-ss [\d.]+ -to [\d.]+/) || [''])[0]);
  // the "Application provided duration" line of newer ffmpeg builds is filtered out of the video step
  await page.check('#clipVideo'); await page.selectOption('#clipBurn', 'none'); await page.check('#clipSoft'); await page.click('#clipGo'); await page.waitForTimeout(400);
  check('video step hides only the duration warning', /2>&1 \| \{ grep -v 'Application provided duration' \|\| true; \}/.test(await page.inputValue('#clipCmd')));

  // cards + audio in the browser
  await page.uncheck('#clipVideo'); await page.check('#clipCards'); await page.selectOption('#clipHow', 'browser');
  await v(async () => { window.__km.clipOut = null; });
  await page.click('#clipGo');
  await page.waitForFunction(() => !window.__km.clipRun, null, { timeout: 120000 });
  console.log('  msg:', await page.textContent('#clipMsg'));
  const notes = fs.readFileSync(out + 'out_notes.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  check('3 cards, one per line', notes.length === 3, notes.length + '');
  check('own deck …::My clips::Teacher scene', notes.every(n => /::Clips::clips::My clips::Teacher scene$/.test(n.deckName)), [...new Set(notes.map(n => n.deckName))].join(' , '));
  check('source says the range name', /Teacher scene · line 1\/3/.test(notes[0].fields.Source), notes[0].fields.Source);
  check('whole-range audio button on the back', /Whole clip/.test(notes[0].fields.ClipAudio) || /Teacher scene/.test(notes[0].fields.ClipAudio), notes[0].fields.ClipAudio.slice(0, 80));
  check('clip context has the 3 lines', (notes[0].fields.ClipContext.match(/<div/g) || []).length === 3);
  check('audio file downloaded with the range name', downloads.some(f => f === 'clips Teacher scene.mp3'), downloads.join(' , '));
  check('marked ✓ made, remembered per scene', await v(async () => { const m = (await Library.get(window.__km.subName)).clips.made; return Object.keys(m).some(k => /^s-/.test(k)); }));

  // reopen from the Library: made range unticked, auto clips ticked
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.click('.tab[data-tab=library]'); await page.waitForSelector('#libClips'); await page.click('#libClips'); await page.waitForTimeout(500);
  const r2 = await v(() => [...document.querySelectorAll('#clipList .clip-row')].map(r => [r.querySelector('b').textContent, r.querySelector('input').checked, !!r.querySelector('.clip-made')]));
  check('Library → Episode → clips lists the range too (made, unticked)', r2[0][0] === '★ Teacher scene' && !r2[0][1] && r2[0][2] && r2.slice(1).some(r => r[1]), JSON.stringify(r2.slice(0, 2)));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
