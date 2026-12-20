// 0.50.1 (his report: "my AI companion keeps disconnecting"). Kotoba Mine itself was reloading a WORKING companion
// tab: its 5-second test question waited behind his real questions (Claude answers a page's questions one after
// another) or behind a slow first answer, missed its 5 s, and the tab was reloaded, which killed every question in
// flight. These cases must leave the tab alone; a really stuck tab is still reloaded (aiheal.js).
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-aidrop-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.settings && window.__km.settings.companionUrl);
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const compPage = () => ctx.pages().find(p => /8766/.test(p.url()));
  const loads = async () => +(await compPage().evaluate(() => localStorage.getItem('km-test-loads')));
  const ask = (p, o) => v(async ([p, o]) => { try { return await AI.ask(p, o || {}); } catch (e) { return 'ERR ' + e.message; } }, [p, o]);

  // 1. Claude busy with one long answer (16 s), questions answered one at a time: a breakdown + its quick translation
  await compPage().evaluate(() => localStorage.setItem('km-test-serial', '8000'));
  let l0 = await loads(), t0 = Date.now();
  const [bd, qk] = await Promise.all([ask('TARGET: 雨だ', { tier: 'default' }), v(async () => { try { return await AI.quick('雨だ', [], []); } catch (e) { return 'ERR ' + e.message; } })]);
  check('busy Claude (answers one at a time): breakdown answered, tab NOT reloaded', !/^ERR/.test(bd) && await loads() === l0, `${String(bd).slice(0, 40)} · reloads ${await loads() - l0} · ${Date.now() - t0} ms`);

  // 2. several card questions at once (4 × 6 s in a row = 24 s for the last one)
  await compPage().evaluate(() => localStorage.setItem('km-test-serial', '6000'));
  l0 = await loads(); t0 = Date.now();
  const many = await Promise.all([1, 2, 3, 4].map(i => ask('flashcard ' + i, { json: true })));
  check('4 card questions at once: all answered, tab NOT reloaded', many.every(x => x && typeof x === 'object') && await loads() === l0, `${many.map(x => typeof x === 'object' ? 'ok' : String(x).slice(0, 30)).join(', ')} · reloads ${await loads() - l0} · ${Date.now() - t0} ms`);
  await compPage().evaluate(() => localStorage.removeItem('km-test-serial'));

  // 3. the 10-minute keep-warm check after a quiet spell: Claude's first answer takes 8 s (cold) → no reload, stays green
  await compPage().evaluate(() => { localStorage.setItem('km-test-cold', '8000'); });
  await compPage().reload(); await compPage().waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  l0 = await loads();
  await v(() => AI.__test.quiet()); // pretend the last answer was 11 min ago
  let st = await v(async () => { await checkAI(); return STATUS.ai; });
  await page.waitForTimeout(2000); st = await v(async () => { await checkAI(); return STATUS.ai; });
  check('slow first answer after a quiet spell: tab NOT reloaded, status not red', await loads() === l0 && st.s !== 'bad', `reloads ${await loads() - l0} · ${JSON.stringify(st)}`);
  await compPage().evaluate(() => localStorage.removeItem('km-test-cold'));

  // 4. one slow test question isn't "disconnected": a check while a long breakdown runs keeps the status green
  await compPage().evaluate(() => localStorage.setItem('km-test-serial', '12000'));
  l0 = await loads();
  const long = ask('TARGET: 雨だ', { tier: 'default' });
  await page.waitForTimeout(1500);
  await v(() => AI.__test.quiet());
  for (let i = 0; i < 4; i++) { await v(() => checkAI()); await page.waitForTimeout(1000); }
  st = await v(() => STATUS.ai);
  const longR = await long;
  check('status checks during a long answer: stay green, no reload', st.s === 'ok' && !/^ERR/.test(longR) && await loads() === l0, `${JSON.stringify(st)} · reloads ${await loads() - l0}`);
  await compPage().evaluate(() => localStorage.removeItem('km-test-serial'));

  // 5. a really stuck page is still found and reloaded, but only once, not again and again
  await v(() => { S.settings.aiWatchMs = 1500; S.settings.aiStuckMs = 5000; AI.configure(S.settings); });
  await compPage().evaluate(() => { window.__hang = true; });
  l0 = await loads(); t0 = Date.now();
  const a5 = await ask('Reply with the single word OK.');
  check('really stuck: reloaded once and answered', a5 === 'OK' && await loads() - l0 === 1, `${a5} · reloads ${await loads() - l0} · ${Date.now() - t0} ms`);
  await compPage().evaluate(() => localStorage.setItem('km-test-hang', '1'));
  l0 = await loads();
  const a6 = await ask('Reply with the single word OK.');
  for (let i = 0; i < 6; i++) { await v(() => checkAI()); await page.waitForTimeout(500); }
  const a7 = await ask('Reply with the single word OK.');
  check('stays stuck: at most 2 reloads for 2 questions + 6 status checks (no reload loop)', /^ERR/.test(a6) && /^ERR/.test(a7) && await loads() - l0 <= 2, `reloads ${await loads() - l0} · ${a7.slice(0, 80)}`);
  await compPage().evaluate(() => localStorage.removeItem('km-test-hang'));
  check('no page errors', !errors.length, errors.join('\n').slice(0, 500));
  await ctx.close();
})();
