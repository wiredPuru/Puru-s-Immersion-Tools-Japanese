// 0.28.1: pop-up delay is covered by popdelay.js. Here: Level sections fold (remembered), Queue line list stays open while you play lines.
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
const SRT = '/tmp/km281.srt';
fs.writeFileSync(SRT, ['猫が好きです。', '黒い猫を見た。', '犬と猫が遊ぶ。', '猫はどこ？', '今日は晴れ。'].map((t, i) => `${i + 1}\n00:00:0${1 + 2 * i},000 --> 00:00:0${2 + 2 * i},500\n${t}\n`).join('\n'));
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-281-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  await ctx.route('https://raw.githubusercontent.com/**', r => r.fulfill({ body: fs.readFileSync(out + 'jpdb_freq.zip'), headers: { 'content-type': 'application/zip' } }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const v = (js, a) => page.evaluate(js, a);
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  await v(() => { renderDicts(); document.getElementById('dlgDicts').showModal(); });
  await page.click('[data-dl=jpdb]');
  await page.waitForFunction(() => /Installed/.test(document.getElementById('jobs').textContent), null, { timeout: 120000 });
  await v(() => document.getElementById('dlgDicts').close());
  await v(() => { Migaku.has = () => true; Migaku.status = (k, s) => /今日|晴れ|好き|見る|黒い|遊ぶ|犬|どこ/.test(k + s) ? 'KNOWN' : 'UNKNOWN'; });
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', SRT]);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 5);
  await v(() => { document.getElementById('video').pause(); analyzeEpisode(); window.__km.level = null; });

  // Level: sections fold, and stay folded after a re-render
  await page.click('.tab[data-tab=level]'); await page.waitForSelector('details.lv-fold[data-fold=words]', { timeout: 20000 });
  check('words section folds (open by default)', await v(() => document.querySelector('details[data-fold=words]').open));
  await page.click('details[data-fold=words] > summary'); await page.waitForTimeout(300);
  await v(() => renderLevel()); await page.waitForTimeout(800);
  check('stays folded after re-render', await v(() => !document.querySelector('details[data-fold=words]').open && window.__km.settings.levelFold.words === false));
  check('calculator folds too', await v(() => !!document.querySelector('#lvCalc details.lv-fold-in')));
  const grammarFolds = await v(() => [...document.querySelectorAll('details.lv-fold')].map(d => d.dataset.fold));
  console.log('  folding sections:', grammarFolds.join(', '));

  // Queue: 猫 has 4 lines; the list stays open while lines play
  await v(() => { const ws = wordsFor(0); const k = ws.findIndex(w => w.surface === '猫'); queueAdd({ cue: 0, idx: k, w: ws[k] }); });
  await page.click('.tab[data-tab=queue]'); await page.waitForSelector('#queueList [data-alt]');
  await page.click('#queueList [data-alt]'); await page.waitForTimeout(200);
  const n = await v(() => document.querySelectorAll('#queueList .q-alts [data-pick]').length);
  check('Lines list opens with 4 lines', n === 4, n + '');
  await page.click('#queueList .q-alts [data-pick="1"] span'); await page.waitForTimeout(400);
  check('playing a line keeps the list open', await v(() => !document.querySelector('#queueList .q-alts').hidden && !document.getElementById('video').paused));
  await page.click('#queueList .q-alts [data-pick="2"] span'); await page.waitForTimeout(300);
  check('can play another line right away', await v(() => !document.querySelector('#queueList .q-alts').hidden && document.querySelector('.q-alts .playing').dataset.pick === '2'));
  await page.click('#queueList .q-alts [data-pick="3"] [data-use]'); await page.waitForTimeout(300);
  check('Use makes it the card line, list still open', await v(() => window.__km.queue[0].cue === 3 && !document.querySelector('#queueList .q-alts').hidden && !!document.querySelector('.q-alts [data-pick="3"] .q-use-on')));
  await page.click('#queueList [data-alt]'); await page.waitForTimeout(200);
  check('Lines again closes it', await v(() => document.querySelector('#queueList .q-alts').hidden));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
