// 0.29.7: prime listening times its pause by English (or Japanese) reading speed, and leaves out words heard in the
// last 40 words, names already said, うん / えっと and さん. A line with nothing left to count just plays.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-pw-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'primewait.srt', out + 'primewait.en.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 5 && window.__km.enCues && window.__km.enCues.length === 5);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  const counts = await v(() => window.__km.cues.map((c, i) => { const r = primeWords(i); return r.count.map(w => w.base).join('+') || '-'; }));
  console.log('  counted:', counts.join(' | '));
  const waits = await v(() => window.__km.cues.map((c, i) => primeWait(i, enTextFor(i))));
  console.log('  waits (ms):', waits.join(' | '));
  check('first line counts its words', waits[0] > 0 && /田中/.test(counts[0]));
  check('name just said + さん: 0, no pause', waits[1] === 0, counts[1]);
  check('うん: 0, no pause', waits[2] === 0, counts[2]);
  check('new line counts 明日/学校/行く', /明日/.test(counts[3]) && /学校/.test(counts[3]) && /行く/.test(counts[3]) && waits[3] > 1000);
  check('repeat of 学校に行く + えっと: 0', waits[4] === 0, counts[4]);
  check('English speed: 5 words at 200 wpm + 1 s = 2.5 s', Math.abs(waits[3] - (1000 + 5 / 200 * 60000)) < 50, waits[3]);
  await v(() => { window.__km.settings.primeBy = 'ja'; window.__km.settings.primeJaWpm = 60; });
  const ja = await v(() => primeWait(3, enTextFor(3)));
  check('Japanese speed: 3 new words at 60 wpm + 1 s = 4 s', ja === 4000, ja);
  await v(() => { window.__km.settings.primeRecent = 0; window.__km.settings.primeBy = 'en'; });
  check('recent window 0: the repeated line counts again', await v(() => primeWait(4, enTextFor(4))) > 0);
  await v(() => { window.__km.settings.primeRecent = 40; });
  // playing: line 2 (name only) plays through, line 4 primes
  await v(() => setListenMode('prime'));
  await v(() => { const x = document.getElementById('video'); x.currentTime = 1.9; x.play(); });
  let primed = [];
  for (let k = 0; k < 45; k++) { const p = await v(() => window.__km.prime && window.__km.prime.i); if (p != null && !primed.includes(p)) primed.push(p); if (p === 3) break; await page.waitForTimeout(100); }
  check('plays through the name-only and うん lines, primes the new one', !primed.includes(1) && !primed.includes(2) && primed.includes(3), JSON.stringify(primed));
  // 0.32.1: going back to a line = full prime (nothing skipped, normal reading time)
  check('full prime counts every word of the repeat line', await v(() => primeWait(4, enTextFor(4), true)) > 0);
  check('full prime of the name-only line still pauses', await v(() => primeWait(1, enTextFor(1), true)) >= 1000);
  await v(() => { endPrime(false); const x = document.getElementById('video'); x.pause(); x.currentTime = window.__km.cues[1].start + 0.05; });
  await page.waitForTimeout(300);
  await v(() => document.getElementById('video').play());
  let back = []; // headless rAF can stall here, so the loop below also ticks prime by hand
  for (let k = 0; k < 40; k++) { const p = await v(() => { primeTick(); return window.__km.prime && window.__km.prime.i; }); if (p != null && !back.includes(p)) { back.push(p); await v(() => endPrime(true)); } if (back.includes(2)) break; await page.waitForTimeout(100); }
  check('gone back: the name-only and うん lines now prime too', back.includes(1) && back.includes(2), JSON.stringify(back));
  check('past the furthest line reached, the skip rules apply again', await v(() => { window.__km.primeBack = null; return primeWait(4, enTextFor(4)); }) === 0);
  check('settings in Settings → Player', await v(() => ['primeBy', 'primeEnWpm', 'primeJaWpm', 'primeRecent'].every(n => document.querySelector(`[name=${n}]`))));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
