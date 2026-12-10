// 0.30.0: pitch quiz: hear a word from the episode, pick its pitch pattern; misses come back; stats per pattern
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-pq-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 860 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await ctx.route('https://assets.languagepod101.com/**', r => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', voicevoxUrl: 'http://127.0.0.1:9' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'xn.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 8);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  const pool = await v(() => pitchPool().map(e => `${e.base}:${e.pattern}`));
  console.log('  pool:', pool.join(' '));
  check('episode words with a pitch pattern', pool.length >= 5 && pool.some(p => /学校:heiban/.test(p)));
  check('no names or interjections', !pool.some(p => /^(えっと|うん):/.test(p)));
  await page.keyboard.press('g');
  await page.waitForFunction(() => document.getElementById('dlgPitch').open && document.querySelectorAll('#pqBtns [data-p]').length, null, { timeout: 8000 });
  const cur = () => v(() => ({ key: window.__km.pq.cur.key, pat: window.__km.pq.cur.pattern, va: window.__km.pq.cur.va, word: document.getElementById('pqWord').textContent }));
  let c = await cur(); console.log('  first:', JSON.stringify(c), '| sound:', await page.textContent('#pqSrc'));
  check('word shown, answers fit its kind', c.word && (await page.$$eval('#pqBtns [data-p]', b => b.length)) === (c.va ? 2 : 4));
  check('sound plays (melody without VOICEVOX)', await v(() => !!window.__km.pqAudioEl), await page.textContent('#pqSrc'));
  // answer right with the keyboard
  const opts = c.va ? ['heiban', 'kifuku'] : ['heiban', 'atamadaka', 'nakadaka', 'odaka'];
  await page.keyboard.press(String(opts.indexOf(c.pat) + 1)); await page.waitForTimeout(200);
  check('right answer marked', /✓ Right/.test(await page.textContent('#pqResult')));
  check('pitch graph shown after answering', await v(() => !!document.querySelector('#pqResult .pq-graph')));
  await page.screenshot({ path: out + 'shot_pitchquiz.png' });
  await page.keyboard.press(' '); await page.waitForTimeout(300);
  c = await cur();
  const wrong = (c.va ? ['heiban', 'kifuku'] : ['heiban', 'atamadaka', 'nakadaka', 'odaka']).find(p => p !== c.pat);
  await page.click(`#pqBtns [data-p=${wrong}]`); await page.waitForTimeout(200);
  check('wrong answer shows the right pattern', /✗ It’s/.test(await page.textContent('#pqResult')));
  const missed = c.key;
  let back = -1;
  for (let k = 1; k <= 5; k++) {
    await page.keyboard.press(' '); await page.waitForTimeout(250);
    const x = await cur(); if (x.key === missed) { back = k; break; }
    const o = x.va ? ['heiban', 'kifuku'] : ['heiban', 'atamadaka', 'nakadaka', 'odaka'];
    await page.keyboard.press(String(o.indexOf(x.pat) + 1)); await page.waitForTimeout(150);
  }
  check('a missed word comes back a few words later', back >= 2 && back <= 5, back);
  check('round score', /This round: \d+ \/ \d+/.test(await page.textContent('#pqScore')));
  const st = await v(async () => (await chrome.storage.local.get('pitchQuiz')).pitchQuiz);
  check('stats saved per pattern and word', st && Object.keys(st.pat).length && st.words[missed] && st.words[missed].miss >= 1, JSON.stringify(st.pat));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  check('Esc closes', await v(() => !document.getElementById('dlgPitch').open));
  await page.click('.tab[data-tab=level]'); await page.waitForSelector('#lvPitchGo', { timeout: 10000 });
  check('Level tab: stats + start button', /%/.test(await page.textContent('#lvPitch')));
  await page.click('#lvPitchGo'); await page.waitForTimeout(400);
  check('starts from the Level tab', await v(() => document.getElementById('dlgPitch').open));
  await v(() => { document.getElementById('pqAudio').value = 'line'; document.getElementById('pqAudio').dispatchEvent(new Event('change')); });
  await page.waitForTimeout(500);
  check('line mode: the line, word underlined, video plays it', await v(() => !!document.querySelector('#pqLine u') && !document.getElementById('video').paused));
  check('options also in Settings', await v(() => ['pqAudio', 'pqWords', 'pqPos'].every(n => document.querySelector(`[name=${n}]`))));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
