// 0.58.0 pause on Mine filters (his ask): Shift+M stops at the end of each line the Mine tab's filters keep, other lines
// play through; hidden / blurred Japanese shows while it's stopped and hides again on play; filters and level apply live.
const { chromium } = require('./pw');
const fs = require('fs'), path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-mp-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const mock = fs.readFileSync(out + 'migaku_mock.html', 'utf8');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  await ctx.route('https://raw.githubusercontent.com/**', r => r.fulfill({ body: fs.readFileSync(out + 'jpdb_freq.zip'), headers: { 'content-type': 'application/zip' } }));
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', setupDismissed: true, resume: false, skipNoise: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  let fails = 0;
  const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x !== '' ? ' | ' + x : '')); if (!ok) fails++; };
  const v = (js, a) => page.evaluate(js, a);
  const closeDlgs = () => v(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await closeDlgs();
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'xn.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 8);
  await page.bringToFront(); await closeDlgs(); await v(() => document.getElementById('video').pause());
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  await v(() => renderDicts());
  if (await page.$('[data-dl=jpdb]')) { await v(() => document.querySelector('[data-dl=jpdb]').click()); await page.waitForFunction(() => /Installed/.test(document.getElementById('jobs').textContent), null, { timeout: 60000 }); }
  await page.waitForTimeout(500); await closeDlgs();
  await page.click('.tab[data-tab=mine]'); await page.waitForSelector('#mfPause');

  const info = () => v(() => ({ t: +video.currentTime.toFixed(2), paused: video.paused, vis: getComputedStyle(document.getElementById('subLine')).visibility, filter: getComputedStyle(document.getElementById('subLine')).filter, text: document.getElementById('subLine').textContent, hold: S.heldLine }));
  // play from t; list the lines it stopped at, pressing play after each, until time e
  const stops = async (t, e) => {
    const got = []; await v(t => { video.currentTime = t; return video.play(); }, t);
    for (let n = 0; n < 250; n++) {
      const s = await info(); if (s.t >= e) break;
      if (s.paused) { got.push(await v(() => S.lastActive)); await v(() => video.play()); }
      await page.waitForTimeout(80);
    }
    await v(() => video.pause()); return got;
  };
  const filters = f => v(async f => { S.settings.mineFilters = { ...MF_DEFAULT, rec: false, newN: [], ...f }; await saveSettings(); renderMine(); await new Promise(r => setTimeout(r, 400)); return { want: [...new Set((S.mineShown || []).flatMap(x => [...x.ent.cues]))].sort((a, b) => a - b), stop: S.mineStop && [...S.mineStop].sort((a, b) => a - b), shown: S.mineShown.map(x => x.i) }; }, f);

  check('off: no line stops', (await stops(0, 3)).length === 0);
  await page.mouse.move(400, 300); await page.keyboard.press('Shift+M'); await page.waitForTimeout(600);
  check('Shift+M → on, saved, no dot, tick in the Mine tab', await v(async () => S.settings.minePause && (await chrome.storage.local.get('settings')).settings.minePause && !document.getElementById('mineDot') && document.getElementById('mfPause').checked));

  // one filter: verbs only
  const f1 = await filters({ pos: ['verb'] }); console.log('  verbs:', JSON.stringify(f1));
  check('the stop lines = every line of the listed words', f1.stop.length > 0 && f1.stop.length < 8 && JSON.stringify(f1.stop) === JSON.stringify(f1.want));
  const g1 = await stops(0, 16.6);
  check('stops at exactly those lines, once each', JSON.stringify(g1) === JSON.stringify(f1.stop), g1.join(',') + ' of ' + f1.stop.join(','));

  // recommended + N5/N4/N3
  const f2 = await filters({ rec: true, lv: ['N5', 'N4', 'N3'] }); console.log('  rec + N5–N3:', JSON.stringify(f2));
  check('recommended + N5 N4 N3: each listed line is a stop, all of them recommended', f2.stop.length > 0 && f2.shown.every(i => f2.stop.includes(i)) && await v(() => [...S.mineStop].every(i => recLine(i))));
  check('level filter is used (N1 only gives other lines)', JSON.stringify((await filters({ rec: true, lv: ['N1'] })).stop) !== JSON.stringify(f2.stop));

  // hidden / blurred Japanese
  const f3 = await filters({ pos: ['verb'] }), L = f3.stop[0], cue = await v(i => S.cues[i], L);
  const playTo = async () => { await v(() => { S.mineSeen = null; }); await v(t => { video.currentTime = t; return video.play(); }, cue.start + 0.05); await page.waitForTimeout(500); const mid = await info(); await page.waitForFunction(() => video.paused, null, { timeout: 5000 }); await page.waitForTimeout(600); return { mid, end: await info() }; };
  for (const [mode, hid] of [['hide', s => s.vis === 'hidden'], ['blur', s => /blur/.test(s.filter)]]) {
    await v(m => { S.settings.subJa = m; return saveSettings(); }, mode);
    const { mid, end } = await playTo();
    check(`${mode}: hidden while it plays, shown when it stops`, hid(mid) && !hid(end) && end.text.length > 2, JSON.stringify({ mid, end }));
    if (mode === 'hide') { await page.mouse.move(400, 200); await page.screenshot({ path: out + 'shot_minepause.png' }); }
    await v(() => video.play()); await page.waitForTimeout(200);
    check(`${mode}: play hides it again and goes on`, hid(await info()) && !(await info()).paused);
    await v(() => video.pause());
  }
  // 0.67.1 (his report): play pressed too early, then back to the line: it shows, playing or paused, until it's over
  for (const [mode, hid] of [['hide', s => s.vis === 'hidden'], ['blur', s => /blur\([1-9]/.test(s.filter)]]) {
    await v(m => { S.settings.subJa = m; return saveSettings(); }, mode);
    await playTo(); await v(() => video.play()); await page.waitForTimeout(350);
    check(`${mode}, play pressed too early: hidden again`, hid(await info()));
    await v(i => seekCue(i), L); await page.waitForTimeout(700);
    const b = await info(); check(`${mode}: back to the line shows it while it plays`, !b.paused && !hid(b) && b.text.length > 2, JSON.stringify(b));
    if (mode === 'hide') await page.screenshot({ path: out + 'shot_mineback.png' });
    await page.waitForFunction(() => video.paused, null, { timeout: 5000 }); await page.waitForTimeout(300);
    check(`${mode}: it stops at the end again, still shown`, !hid(await info()));
    await v(() => video.play()); await page.waitForTimeout(350);
    check(`${mode}: then hidden again`, hid(await info()) && !(await info()).paused);
    await v(t => { video.pause(); video.currentTime = t; }, cue.start + 0.3); await page.waitForTimeout(500);
    check(`${mode}: back while paused shows it too`, !hid(await info()));
    await v(() => { video.currentTime = 0.1; }); await page.waitForTimeout(400);
    check(`${mode}: a jump elsewhere hides it`, hid(await info()));
  }
  await v(() => { S.settings.listenMode = 'normal'; S.settings.subJa = 'hide'; return saveSettings(); });
  await playTo(); await v(() => { video.currentTime = 0.1; }); await page.waitForTimeout(250);
  check('jumping to another line hides it too', (await info()).vis === 'hidden');
  await v(() => { S.settings.subJa = 'show'; return saveSettings(); });

  // jumping forward out of an armed line must not pull back
  await v(t => { video.currentTime = t; return video.play(); }, cue.start + 0.1); await page.waitForTimeout(200);
  await v(t => { video.currentTime = t; }, cue.end + 3); await page.waitForTimeout(300);
  check('D / scrubbing forward is not pulled back', (await info()).t > cue.end + 2.9, (await info()).t);
  await v(() => video.pause());

  // the other switches
  await page.click('#mfPause'); await page.waitForTimeout(400);
  check('tick off in the Mine tab → off', await v(() => !S.settings.minePause));
  check('off again: nothing stops', (await stops(cue.start, cue.end + 0.3)).length === 0);
  await v(() => { S.stopMode = true; S.settings.skipSilence = true; openSubMenu(200, 60); document.querySelector('#subMenu [data-set=minePause][data-val=true]').click(); });
  await page.waitForTimeout(500);
  check('right-click menu turns it on', await v(() => S.settings.minePause && document.querySelector('#subMenu [data-set=minePause][data-val=true]').classList.contains('on')));
  await v(() => { document.querySelector('#subMenu [data-set=minePause]').scrollIntoView({ block: 'center' }); });
  await page.screenshot({ path: out + 'shot_minepause_menu.png' });
  await v(() => { document.getElementById('subMenu').hidden = true; S.stopMode = false; });
  // 0.60.3 prime + i+1: the line it stops on shows even when hidden, and your setting is back on play
  await v(async () => { S.settings.minePause = false; S.settings.skipSilence = false; await saveSettings(); closePopup(false); });
  const P = await v(() => [...S.mine.i1][0]), pc = await v(i => S.cues[i], P);
  for (const [mode, hid] of [['hide', s => s.vis === 'hidden'], ['blur', s => /blur/.test(s.filter)], ['show', null]]) {
    await v(m => { S.settings.subJa = m; S.settings.primeHideJa = m === 'hide'; setListenMode('primePlus'); }, mode);
    await v(t => { video.currentTime = t; return video.play(); }, Math.max(0, pc.start - 0.3));
    await page.waitForFunction(() => S.prime && S.prime.plus, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500);
    const s = await info(), pop = await v(() => !document.getElementById('popup').hidden && getComputedStyle(document.getElementById('subLine')).opacity === '1');
    check(`prime + i+1, Japanese ${mode}: stops with the line and the pop-up showing`, s.paused && s.vis === 'visible' && !/blur\([1-9]/.test(s.filter) && s.text.length > 2 && pop, JSON.stringify(s));
    if (mode === 'hide') await page.screenshot({ path: out + 'shot_primeplus_hidden.png' });
    await page.mouse.click(300, 200); await page.waitForTimeout(400);
    const a = await info();
    check(`…play: back to ${mode}`, !a.paused && (hid ? hid(a) : a.vis === 'visible' && a.filter === 'none') && await v(m => S.settings.subJa === m, mode), JSON.stringify(a));
    await v(() => { video.pause(); setListenMode('normal'); });
  }
  check('Settings has the switch', !!await page.$('#dlgSettings [name=minePause], [name=minePause]'));
  check('no page errors', !errors.length, errors.join('\n'));
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
