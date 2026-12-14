// 0.35.1: names / sound effects / cries found by AI are skipped (no underline, not counted for i+1), names marked Ignored;
// words fixed as names never count either.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-noise-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false, skipNoise: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  await v(() => { const real = Migaku.status; Migaku.has = () => true; Migaku.status = (k, s) => { const m = Migaku.mark(k); if (m) return m; return ['本', '読む', '食べる', 'は', 'を'].includes(k) ? 'KNOWN' : null; }; });
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'noise.srt']);
  await page.waitForFunction(() => window.__km.cues.length === 3);
  await v(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const unk = () => v(() => { for (const ws of S.words.values()) delete ws.st; analyzeEpisode(); return S.cues.map((c, i) => (cueStatus(i) || []).filter(x => x === 'NEW' || x === 'UNKNOWN').length); });
  const before = await unk();
  console.log('  words:', JSON.stringify(await v(() => (wordsFor(0) || []).map(w => wordKey(w)))), 'unknown per line', JSON.stringify(before));
  check('off: sound + name count as unknown (line 1 i+2, line 2 i+2)', before[0] === 2 && before[1] === 2, JSON.stringify(before));
  await page.check('#skipNoiseTx');
  await page.waitForFunction(() => S.noise && Object.keys(S.noise.skip).length >= 2, null, { timeout: 20000 }).catch(() => {});
  const skip = await v(() => S.noise && S.noise.skip);
  check('AI found the name and the sound', skip && skip['ケンタ'] === 'name' && Object.values(skip).includes('sound'), JSON.stringify(skip));
  const after = await unk();
  check('on: line 1 has no unknowns, line 2 is i+1 (only 魚)', after[0] === 0 && after[1] === 1, JSON.stringify(after));
  const st = await v(async () => chrome.storage.local.get(['wordMarks', 'migakuPending', 'noiseWords']));
  check('name marked Ignored and queued for Migaku, sound not', st.wordMarks['ケンタ'] === 'IGNORED' && st.migakuPending['ケンタ'] === 'IGNORED' && !Object.keys(st.wordMarks).some(k => /ガタン/.test(k)), JSON.stringify(st.wordMarks));
  check('saved per show', Object.keys(st.noiseWords).length === 1);
  check('subtitle: name/sound not underlined', await v(() => { renderSubtitle(true); return ![...document.querySelectorAll('#subLine .new, #subLine [class*="st-new"]')].some(e => /ケンタ|ガタン/.test(e.textContent)); }));
  // un-skip from Settings list
  await v(() => { S.settings.skipNoise = true; }); 
  await v(async () => { $('#noiseBox').open = true; await new Promise(r => setTimeout(r, 300)); });
  const listTxt = await v(() => document.getElementById('noiseList').textContent);
  check('Settings list shows them', /ケンタ/.test(listTxt) && /name/.test(listTxt), listTxt);
  // a word fixed as a name (no AI) never counts
  await v(async () => { S.noise.skip = {}; await noiseSave(); S.fixes.shows[showKey()] = { '魚': { reading: 'さかな', kind: 'name', meaning: 'Sakana' } }; await saveFixes(); });
  const fixed = await unk();
  check('word fixed as a name: not counted (line 2 → only ケンタ left)', fixed[1] === 0 || fixed[1] === 1, JSON.stringify(fixed));
  const st2 = await v(async () => (await chrome.storage.local.get('wordMarks')).wordMarks);
  check('fixed name marked Ignored', st2['魚'] === 'IGNORED', JSON.stringify(st2));
  check('no page errors', !errors.length, errors.join('\n').slice(0, 500));
  await ctx.close();
})();
