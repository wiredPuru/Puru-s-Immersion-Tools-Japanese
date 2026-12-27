// 0.27.1: shadowing plays back ALL of your recording, on repeat until Space (manual advance); auto plays it once in full.
// Also: cards straight in the parent deck move to their type's subdeck (sentence cloze → <deck>::Sentence Cloze).
// Run a FRESH `node test/servers.js` first (mock AnkiConnect :8765).
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
for (const f of ['out_find.log', 'out_change.log']) fs.rmSync(out + f, { force: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-shl-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', shadowRecord: true } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const v = (js, a) => page.evaluate(js, a);

  // parent deck clean-up ran when Anki connected (mock answers findCards with [1,2] for the cloze query)
  await page.waitForTimeout(1500);
  const fc = fs.readFileSync(out + 'out_find.log', 'utf8').split('\n').filter(Boolean).map(l => l.replace(/^cards: /, ''));
  const cd = fs.existsSync(out + 'out_change.log') ? fs.readFileSync(out + 'out_change.log', 'utf8').trim().split('\n').map(JSON.parse) : [];
  check('looks for cards sitting straight in the parent deck', fc.some(q => /^deck:"Kotoba Mine" -deck:"Kotoba Mine::\*" \(note:"Kotoba Mine" OR/.test(q)), fc[0]);
  check('moves sentence cloze cards to Kotoba Mine::Sentence Cloze', cd.some(p => p.deck === 'Kotoba Mine::Sentence Cloze' && p.cards.length), JSON.stringify(cd));
  check('new sentence cloze cards go to their own deck', await v(() => Anki.TYPES.cloze.deck === 'Sentence Cloze'));

  await page.setInputFiles('#pickVideo', out + 'clips.webm');
  await page.setInputFiles('#pickSubs', out + 'clips.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await v(() => { const x = document.getElementById('video'); x.pause(); x.currentTime = 0.5; });
  await page.mouse.move(5, 300);
  await page.keyboard.press('h'); await page.waitForTimeout(200);
  await v(() => document.getElementById('video').play());
  await page.waitForFunction(() => window.__km.shadowWait, null, { timeout: 15000 });
  await page.keyboard.press(' '); // start
  await page.waitForFunction(() => document.getElementById('shadowBadge').classList.contains('rec'), null, { timeout: 5000 });
  await page.waitForTimeout(4000); // you talk for 4 s (longer than the 2.2 s line)
  await page.keyboard.press(' ');
  await page.waitForFunction(() => window.__km.shadowAudio, null, { timeout: 5000 });
  const a0 = await v(() => ({ loop: window.__km.shadowAudio.loop, paused: window.__km.shadowAudio.paused }));
  check('your recording plays back on repeat', a0.loop && !a0.paused, JSON.stringify(a0));
  await page.waitForTimeout(9000); // well past the old cut-off (line × 1.3 + 1.4 s) and past one full play
  const a1 = await v(() => ({ on: !!window.__km.shadowAudio, t: window.__km.shadowAudio && window.__km.shadowAudio.currentTime, vid: document.getElementById('video').paused }));
  check('still playing you after 9 s, video waits', a1.on && a1.vid, JSON.stringify(a1));
  await page.keyboard.press(' '); await page.waitForTimeout(600);
  const a2 = await v(() => ({ on: !!window.__km.shadowAudio, playing: !document.getElementById('video').paused }));
  check('Space stops it and the video goes on', !a2.on && a2.playing, JSON.stringify(a2));

  // auto: plays the whole recording once, then goes on
  await v(() => { const x = document.getElementById('video'); x.pause(); window.__km.settings.shadowAdvance = 'auto'; window.__km.settings.shadowStart = 'now'; x.currentTime = 3.6; x.play(); });
  await page.waitForFunction(() => window.__km.shadowAudio, null, { timeout: 20000 });
  check('auto: plays once (no repeat)', await v(() => window.__km.shadowAudio.loop === false));
  await page.waitForFunction(() => !window.__km.shadowAudio, null, { timeout: 15000 });
  check('auto: then the video goes on', await v(() => !document.getElementById('video').paused));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
