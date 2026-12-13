// 0.33.0: English subtitles with the Japanese words you know swapped in (only words in the matching Japanese line)
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-em-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  // Migaku: 学校 行く 猫 known, 明日 learning; a tiny English dictionary
  await v(() => {
    Migaku.has = () => true;
    Migaku.status = k => ['学校', '行く', '猫'].includes(k) ? 'KNOWN' : k === '明日' ? 'LEARNING' : null;
    const D = { 学校: 'school', 行く: ['to go', 'to move (towards)'], 猫: 'cat', 明日: 'tomorrow', 好き: 'liked; fond' };
    DictDB.lookup = async keys => keys.filter(k => D[k]).map(k => ({ kind: 'en', e: k, r: '', g: [].concat(D[k]) }));
  });
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'enmix.srt', out + 'enmix.en.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 2 && window.__km.enCues && window.__km.enCues.length === 2);
  const show = async t => { await v(t => { const x = document.getElementById('video'); x.pause(); x.currentTime = t; }, t); await page.waitForTimeout(500); await v(() => { window.__km.lastEn = -2; renderEnglish(true); }); await page.waitForTimeout(600); return v(() => ({ text: document.getElementById('subEn').innerText.replace(/\s+/g, ' ').trim(), ja: [...document.querySelectorAll('#subEn .en-ja')].map(e => e.title + '=' + (e.querySelector('rb') ? e.textContent : e.textContent)) })); };
  let r = await show(2);
  check('off by default: plain English', r.text === 'I will go to school tomorrow.' && !r.ja.length, JSON.stringify(r));
  await v(() => { window.__km.settings.enMix = 'known'; saveSettings(); });
  r = await show(2);
  check('known: go → 行く, school → 学校, tomorrow stays (learning)', r.ja.length === 2 && r.ja.some(x => /^go=/.test(x) && /行/.test(x)) && r.ja.some(x => /^school=/.test(x) && /学校/.test(x)) && /tomorrow/.test(r.text), JSON.stringify(r));
  await page.screenshot({ path: out + 'shot_enmix.png', clip: { x: 0, y: 480, width: 920, height: 300 } });
  check('furigana on: ruby shown', await v(() => !!document.querySelector('#subEn .en-ja ruby rt') && !document.querySelector('#subEn .en-ja.furi-hover')));
  r = await show(5);
  check('plural matched (cats → 猫), stop words untouched', r.ja.length === 1 && /^cats=猫/.test(r.ja[0]) && /^I like/.test(r.text) && !r.ja.some(x => /^I=/.test(x)), JSON.stringify(r));
  await v(() => { window.__km.settings.enMix = 'learning'; saveSettings(); });
  r = await show(2);
  check('known + learning: tomorrow → 明日 too', r.ja.length === 3 && r.ja.some(x => /^tomorrow=/.test(x)), JSON.stringify(r));
  await v(() => { window.__km.settings.enMixFuri = 'off'; saveSettings(); });
  r = await show(2);
  check('furigana off: no ruby', await v(() => !document.querySelector('#subEn .en-ja ruby')), JSON.stringify(r));
  await v(() => { window.__km.settings.enMixFuri = 'hover'; saveSettings(); });
  await show(2);
  check('furigana hover: ruby hidden until hover', await v(() => { const e = document.querySelector('#subEn .en-ja.furi-hover rt'); return !!e && getComputedStyle(e).visibility === 'hidden'; }));
  // the options live in Subs ▾ and Settings → Subtitles
  await page.click('#btnSubs'); await page.waitForTimeout(200);
  check('Subs ▾ has the option', await v(() => !!document.querySelector('#subMenu [data-set=enMix]') && !!document.querySelector('#subMenu [data-set=enMixFuri]')));
  await page.keyboard.press('Escape'); await v(() => { document.getElementById('subMenu').hidden = true; });
  await page.click('#btnSettings'); await page.waitForTimeout(200);
  check('Settings → Subtitles has the option', await v(() => !!document.querySelector('#dlgSettings [name=enMix]') && !!document.querySelector('#dlgSettings [name=enMixFuri]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
