// 0.42 (his ask: breakdowns too slow): a quick model gives the translation first, the breakdown fills in after it.
// Settings › AI › Speed picks the model for each step; Kotoba Manga gets the same through km-quick / km-ai-speed.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-qb-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.evaluate(() => { localStorage.setItem('km-test-slowbd', '2500'); localStorage.removeItem('km-test-tiers'); });
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: true, bdDisplay: 'side' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'fixline.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 3);
  check('Speed defaults to balanced', await v(() => window.__km.settings.aiSpeed) === 'balanced');

  const t0 = Date.now();
  await v(() => openBreakdown(1));
  await page.waitForSelector('#bdAI .bd-quick', { timeout: 15000 }).catch(() => {});
  const tQuick = Date.now() - t0, quickTxt = await v(() => document.querySelector('#bdAI')?.innerText || '');
  check('translation shows first, while the breakdown is still coming', /QUICK 先週、京都に行った。/.test(quickTxt) && /Adding the word by word/.test(quickTxt), tQuick + ' ms | ' + quickTxt.replace(/\s+/g, ' '));
  await page.screenshot({ path: out + 'shot_quick_pending.png' });
  await page.waitForSelector('#bdAI .bd-chunk', { timeout: 20000 }).catch(() => {});
  const fullTxt = await v(() => document.querySelector('#bdAI')?.innerText || '');
  check('then the full breakdown replaces it', /WORD BY WORD/.test(fullTxt) && !/Adding the word by word/.test(fullTxt) && !/QUICK/.test(fullTxt), (Date.now() - t0) + ' ms');
  check('quick came well before the full one', tQuick < Date.now() - t0 - 1500);
  await page.screenshot({ path: out + 'shot_quick_done.png' });
  let tiers = JSON.parse(await comp.evaluate(() => localStorage.getItem('km-test-tiers')) || '[]');
  check('balanced: quick model for the translation, default for the breakdown', tiers.some(([t, p]) => t === 'quick' && /^Translate/.test(p)) && tiers.some(([t, p]) => t === 'default' && /language API/.test(p)), JSON.stringify(tiers));

  // Best: default for the translation, complex for the breakdown
  await v(() => { window.__km.settings.aiSpeed = 'best'; }); await comp.evaluate(() => localStorage.removeItem('km-test-tiers')); await comp.evaluate(() => { window.__tiers = []; });
  await v(() => openBreakdown(0));
  await page.waitForSelector('#bdAI .bd-chunk', { timeout: 20000 }).catch(() => {});
  tiers = JSON.parse(await comp.evaluate(() => localStorage.getItem('km-test-tiers')) || '[]');
  check('best: default + complex', tiers.some(([t, p]) => t === 'default' && /^Translate/.test(p)) && tiers.some(([t, p]) => t === 'complex' && /language API/.test(p)), JSON.stringify(tiers));

  // Settings has the Speed choice
  check('Settings › AI has Speed', await v(() => [...document.querySelectorAll('[name=aiSpeed] option')].map(o => o.value).join()) === 'fastest,balanced,best');

  await v(() => { window.__km.settings.aiSpeed = 'fastest'; window.__km.aiCache.clear(); }); await comp.evaluate(() => { window.__tiers = []; localStorage.removeItem('km-test-tiers'); });
  await v(() => openBreakdown(2));
  await page.waitForSelector('#bdAI .bd-chunk', { timeout: 20000 }).catch(() => {});
  check('fastest: breakdown arrives', /WORD BY WORD/.test(await v(() => document.querySelector('#bdAI')?.innerText || '')));
  tiers = JSON.parse(await comp.evaluate(() => localStorage.getItem('km-test-tiers')) || '[]');
  check('fastest: quick model for the breakdown too', tiers.length && tiers.every(([t]) => t === 'quick'), JSON.stringify(tiers));

  // Kotoba Manga's way in: km-quick and km-ai-speed (the background answers external messages; call its handler directly)
  const r = await sw.evaluate(async () => {
    await chrome.storage.local.set({ settings: { ...(await chrome.storage.local.get('settings')).settings, aiSpeed: 'balanced' } });
    const h = KMExt.handle;
    return { q: await h({ type: 'km-quick', fromManga: true, sentence: '先週、京都に行った。' }), sp: await h({ type: 'km-ai-speed', fromManga: true, set: 'best' }) };
  });
  check('km-quick gives the translation', r.q && /QUICK/.test(r.q.translation || ''), JSON.stringify(r));
  check('km-ai-speed changes the shared setting', r.sp && r.sp.speed === 'best', JSON.stringify(r.sp));
  await page.waitForTimeout(300);
  check('the open player follows it', await v(() => window.__km.settings.aiSpeed) === 'best');
  // pictures: the middle-of-screen breakdown (his default) while waiting, and Settings › AI
  await comp.evaluate(() => localStorage.setItem('km-test-slowbd', '4000'));
  await v(() => { window.__km.settings.bdDisplay = 'modal'; window.__km.settings.aiSpeed = 'balanced'; window.__km.aiCache.clear(); applySettings && applySettings(); });
  await v(() => openBreakdown(1)); await page.waitForTimeout(200);
  await v(() => { window.__km.aiCache.clear(); explain(1, true); });
  await page.waitForSelector('#bdAI .bd-quick', { timeout: 15000 }).catch(() => {});
  await page.screenshot({ path: out + 'shot_quick_modal.png' });
  await page.waitForSelector('#bdAI .bd-chunk', { timeout: 20000 }).catch(() => {});
  await page.keyboard.press('Escape');
  await v(() => document.getElementById('btnSettings').click()); await page.waitForTimeout(300);
  await page.click('#setTabs .set-tab >> text="AI"'); await page.waitForTimeout(200);
  await page.screenshot({ path: out + 'shot_settings_ai.png' });
  // 0.43 (his ask): grammar chunks get Parts (#4, #5) and Pattern (#6), as closed toggles in the panel and on cards
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const TXT = ['T: Could you speak (to me)?', 'L: speaking, can I receive?', '#1 話してもらえますか？', '#2 could you speak (to me)?', '#3 polite request: te-form + もらえますか',
    '#4 話して = 話す (to speak), te-form ; もらえ = もらう (to receive a favor), potential form ; ます (polite) ; か (question)', '#5 can I receive the favor of you speaking?',
    '#6 〜てもらえますか | asks someone to do something for you, politely | politer: 〜てもらえませんか？ ; casual: 〜てもらえる？ ; softer than 〜てください | 写真を撮ってもらえますか？ = Could you take a picture for me?',
    'N: Polite.', 'R: none'].join('\n');
  const bd = await v(t => AI.parseBreakdown(t), TXT);
  const c0 = bd.chunks[0] || {};
  check('parser reads #4 parts, #5 literal, #6 pattern', bd.chunks.length === 1 && c0.parts.length === 4 && /もらう \(to receive a favor\)/.test(c0.parts[1]) && /favor of you speaking/.test(c0.lit) && c0.pattern.name === '〜てもらえますか' && c0.pattern.variants.length === 3 && /写真/.test(c0.pattern.example), JSON.stringify(c0).slice(0, 300));
  check('the breakdown rules ask for them', await v(() => /#4 the parts/.test(AI.breakdownPrompt('x', [], [])) && /DO NOT count higher than #6/.test(AI.breakdownPrompt('x', [], []))));
  await v(b => { window.__km.settings.bdDisplay = 'side'; applySettings(); window.__km.aiCache.set(window.__km.cues[1].text, b); openBreakdown(1); }, bd);
  await page.waitForTimeout(300);
  const dd = await v(() => [...document.querySelectorAll('#bdAI .bd-chunk details')].map(d => d.querySelector('summary').textContent + (d.open ? ' open' : ' closed')));
  check('panel: Parts + Pattern toggles, closed', dd.length === 2 && dd[0] === 'Parts closed' && /^Pattern: 〜てもらえますか closed$/.test(dd[1]) , JSON.stringify(dd));
  check('the fixed form list stays out when the AI gave a pattern', await v(() => document.querySelectorAll('#bdAI .bd-chunk details').length === 2));
  await page.screenshot({ path: out + 'shot_grammar_closed.png' });
  await v(() => document.querySelectorAll('#bdAI .bd-chunk details').forEach(d => d.open = true)); await page.waitForTimeout(200);
  await page.screenshot({ path: out + 'shot_grammar_open.png' });
  const card = await v(b => breakdownHTML(b, null), bd);
  check('card Breakdown field has them too', /<summary>Parts<\/summary>/.test(card) && /Pattern: /.test(card) && /Literally: /.test(card));
  check('old breakdowns (no #4–#6) still show the fixed form list', await v(() => /te-form/i.test(Forms.deep({ chunk: 'して', explanation: 'te-form of する' }))));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
