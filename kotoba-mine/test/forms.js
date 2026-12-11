// 0.32.0: a breakdown note that names a form (non-past, te-form, passive...) gets a closed toggle explaining that form, in the panel and on cards
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-forms-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'fixline.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 3);
  const bd = { translation: 'Yeah, I went too.', literal: '', nuance: '', readings: [], chunks: [
    { chunk: 'うんうん', meaning: 'yeah yeah', explanation: '' },
    { chunk: 'あたしも', meaning: 'me too', explanation: 'casual feminine I' },
    { chunk: '行った', meaning: 'went', explanation: 'past form of 行く' }] };
  await v(bd => { window.__km.aiCache.set(window.__km.cues[0].text, bd); openBreakdown(0); }, bd);
  await page.waitForTimeout(500);
  const forms = await v(() => [...document.querySelectorAll('#bdBody .bd-chunk')].map(r => [...r.querySelectorAll('details.bd-form summary')].map(s => s.textContent).join('+')));
  check('only the note naming a form gets a toggle', forms.join('|') === '||Past', forms.join('|'));
  check('toggle starts closed', await v(() => !document.querySelector('#bdBody details.bd-form').open));
  await page.click('#bdBody details.bd-form summary'); await page.waitForTimeout(200);
  const txt = await v(() => document.querySelector('#bdBody details.bd-form').innerText);
  check('opens with meaning, how it is made and an example', /What it means/.test(txt) && /How it's made/.test(txt) && /見た/.test(txt), txt.replace(/\s+/g, ' ').slice(0, 120));
  await page.screenshot({ path: out + 'shot_forms.png' });
  // matching rules
  const m = await v(() => ['non-past form', 'negative non-past', 'causative-passive of 食べる', 'te-form, linking', 'contraction of ている', 'just a meaning', 'polite masu form'].map(n => Forms.find(n).map(f => f.name).join('+')));
  check('non-past is not mistaken for past', m[0] === 'Non-past', m[0]);
  check('two forms in one note → two toggles', m[1] === 'Negative+Non-past', m[1]);
  check('causative-passive shown once (not also passive/causative)', m[2] === 'Causative-passive', m[2]);
  check('te-form', m[3] === 'Te-form', m[3]);
  check('てる contraction → ongoing + contraction', /Progressive/.test(m[4]) && /Contraction/.test(m[4]), m[4]);
  check('plain notes get nothing', m[5] === '', m[5]);
  check('masu', /Polite/.test(m[6]), m[6]);
  // card field
  const card = await v(bd => breakdownHTML(bd), bd);
  check('card Breakdown has the same toggle (closed)', /<details class="km-form"><summary>Past<\/summary>/.test(card) && !/ open/.test(card));
  check('card style has the toggle look', await v(async () => /\.km-form summary/.test(await (await fetch('js/anki.js')).text())));
  check('breakdown prompt asks for common form names', await v(() => /common English name \(non-past, past, te-form/.test(AI.breakdownPrompt('x', [], []))));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
