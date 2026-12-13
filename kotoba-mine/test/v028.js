// 0.28.0: picked line follows you across tabs; Library: import subtitles (matched by number, AI for the rest),
// saved shows with search; study calculator in the Level tab; Settings → Subtitles scrolls in preview mode.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
const SUBS = '/tmp/km28subs'; // sub_ep01_jp.srt, sub_ep02_jp.srt, mystery.srt
fs.mkdirSync(SUBS, { recursive: true });
fs.copyFileSync(out + 'clips.srt', SUBS + '/sub_ep01_jp.srt');
fs.writeFileSync(SUBS + '/sub_ep02_jp.srt', ['猫が好きです。', '犬も好きです。', '魚を食べた。'].map((t, i) => `${i + 1}\n00:00:0${1 + 3 * i},000 --> 00:00:0${3 + 3 * i},000\n${t}\n`).join('\n'));
fs.writeFileSync(SUBS + '/mystery.srt', '1\n00:00:01,000 --> 00:00:03,000\n本を読みたい。\n');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-28-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  await ctx.route('https://raw.githubusercontent.com/**', r => r.fulfill({ body: fs.readFileSync(out + 'jpdb_freq.zip'), headers: { 'content-type': 'application/zip' } }));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  // a frequency list (the Level tab needs one)
  await v(() => { renderDicts(); document.getElementById('dlgDicts').showModal(); });
  await page.click('[data-dl=jpdb]');
  await page.waitForFunction(() => /Installed/.test(document.getElementById('jobs').textContent), null, { timeout: 120000 });
  await v(() => renderDicts()); await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'shot_dicts_layout.png' });
  await v(() => document.getElementById('dlgDicts').close());
  // pretend Migaku knows 今日 天気 行く 学校 先生 (everything else new)
  await v(() => { Migaku.has = () => true; Migaku.status = (k, s) => /今日|天気|行く|学校|先生|いい|来る/.test(k + s) ? 'KNOWN' : /宿題/.test(k) ? 'LEARNING' : 'UNKNOWN'; });

  // a folder with 3 episodes, no subtitles (OPFS stands in for the folder picker)
  const webm = fs.readFileSync(out + 'clips.webm').toString('base64');
  await v(async b64 => {
    const root = await navigator.storage.getDirectory(), d = await root.getDirectoryHandle('Show', { create: true });
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    for (const n of ['Show - 01.webm', 'Show - 02.webm', 'Show - 03.webm']) { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(bytes); await w.close(); }
    window.showDirectoryPicker = async () => d;
  }, webm);
  await page.click('#btnFolder'); await page.waitForSelector('.fd-table tr[data-k="2"]');
  check('no "Add subtitle folder" any more', !(await page.$('#fdSub')));
  // AI places the odd one
  await v(() => { AI.ask = async p => { window.__aiPrompt = p; return { pairs: [{ video: 3, subtitle: 1 }] }; }; });
  await page.setInputFiles('#fdSubIn', SUBS);
  await page.waitForFunction(() => /imported/.test(document.getElementById('jobs').textContent), null, { timeout: 15000 });
  await page.waitForTimeout(800);
  console.log('  job:', (await page.textContent('#jobs')).replace(/\s+/g, ' ').slice(0, 200));
  const mem = await v(async () => (await chrome.storage.local.get('subMemory')).subMemory);
  check('ep 1 and 2 matched by number', mem['Show - 01.webm']?.jp === 'sub_ep01_jp.srt' && mem['Show - 02.webm']?.jp === 'sub_ep02_jp.srt', JSON.stringify(mem));
  check('ep 3 matched by AI (names only sent)', mem['Show - 03.webm']?.jp === 'mystery.srt' && /mystery\.srt/.test(await v(() => window.__aiPrompt)) && !/本を読み/.test(await v(() => window.__aiPrompt)));
  check('table shows the imported subtitles', await v(() => [...document.querySelectorAll('.fd-table select[data-lang=ja]')].map(s => s.selectedOptions[0].textContent).join(',')) === 'sub ep01,sub ep02,mystery');
  // change ep 3 by hand to ep 2's file
  await page.selectOption('.fd-table tr[data-k="2"] select[data-lang=ja]', 'l:sub_ep02_jp.srt'); await page.waitForTimeout(400);
  check('fix one by hand', (await v(async () => (await chrome.storage.local.get('subMemory')).subMemory['Show - 03.webm'].jp)) === 'sub_ep02_jp.srt');
  await page.click('.fd-table tr[data-k="0"] [data-open]');
  await page.waitForFunction(() => window.__km.subName === 'sub_ep01_jp.srt' && window.__km.cues.length === 12, null, { timeout: 10000 });
  check('opening ep 1 loads its imported subtitles', true);

  // saved shows
  await page.click('#fdSave'); await page.waitForTimeout(300);
  check('★ Saved', /Saved/.test(await page.textContent('#fdSave')));
  await page.click('#fdClear'); await page.waitForTimeout(400);
  await v(() => { document.getElementById('fdShows').open = true; }); // 0.32.6: saved shows are a collapsible section
  await page.fill('#fdFind', 'sho'); await page.waitForTimeout(200);
  check('search finds the saved show', await v(() => document.querySelectorAll('#fdShowList [data-show]').length === 1));
  await page.click('#fdShowList [data-show] b'); await page.waitForSelector('.fd-table tr[data-k="2"]');
  check('opening it brings back the episodes and subtitles', await v(() => document.querySelector('.fd-table select[data-lang=ja]').selectedOptions[0].textContent === 'sub ep01'));

  // picked line follows across tabs
  await v(() => { window.__km.level = null; });
  await page.click('.tab[data-tab=level]'); await page.waitForSelector('#lvWords .lw-row', { timeout: 20000 }).catch(() => {});
  const lw = await v(() => { const r = document.querySelectorAll('#lvWords .lw-row')[2]; return r ? { cue: +r.dataset.cue, word: r.querySelector('.lw-word').textContent } : null; });
  if (lw) {
    await page.click(`#lvWords .lw-row:nth-of-type(${1}) .lw-rank`).catch(() => {});
    await page.click('#lvWords .lw-row >> nth=2', { position: { x: 4, y: 6 } });
    await page.waitForTimeout(300);
    await page.click('.tab[data-tab=transcript]'); await page.waitForTimeout(600);
    const tp = await v(() => { const p = document.querySelector('#transcript .cue.picked'); if (!p) return null; const r = p.getBoundingClientRect(), b = document.getElementById('transcript').getBoundingClientRect(); return { i: +p.dataset.i, inView: r.top >= b.top && r.bottom <= b.bottom }; });
    check('Level word → Transcript shows its line picked', tp && tp.i === lw.cue && tp.inView, JSON.stringify({ lw, tp }));
    await page.click('.tab[data-tab=level]'); await page.waitForTimeout(800);
    check('back on Level the word is still picked', await v(w => { const p = document.querySelector('#lvWords .lw-row.picked'); return !!p && p.querySelector('.lw-word').textContent === w; }, lw.word));
    await page.click('.tab[data-tab=transcript]'); await page.waitForTimeout(300);
    await page.click('#transcript .cue[data-i="7"] time'); await page.waitForTimeout(300);
    await page.click('.tab[data-tab=level]'); await page.waitForTimeout(800);
    const lvP = await v(() => [...document.querySelectorAll('#level .picked')].map(r => r.dataset.cue));
    check('Transcript line → Level picks the word(s) whose line it is (or nothing)', lvP.every(c => c === '7'), JSON.stringify(lvP));
  } else check('level words listed', false);

  // study calculator
  await page.waitForSelector('#lvCalc .calc-table', { timeout: 20000 });
  const c1 = await v(() => ({ big: document.querySelector('#calcOut .calc-big')?.textContent, rows: [...document.querySelectorAll('.calc-table tr')].map(r => r.textContent.replace(/\s+/g, ' ').trim()) }));
  console.log('  calc:', c1.big, '\n   ', c1.rows.join('\n    '));
  check('calculator shows the goal and a table', !!c1.big && c1.rows.length >= 5);
  const now1 = await v(() => [...document.querySelectorAll('.calc-now > div')].map(d => d.textContent.replace(/\s+/g, ' ').trim()));
  console.log('  now:', now1.join(' | '));
  check('calculator shows words known, % said and lines known', now1.length === 3 && /different words known \(\d+%\)/.test(now1[0]) && /lines where you know every word \(\d+%\)/.test(now1[2]));
  await page.fill('#lvCalc [data-c=perDay]', '1'); await page.dispatchEvent('#lvCalc [data-c=perDay]', 'change'); await page.waitForTimeout(500);
  const all1 = await v(() => [...document.querySelectorAll('.calc-table tr')].find(r => /^100%/.test(r.textContent.trim()))?.textContent.replace(/\s+/g, ' '));
  check('1 a day: last new card = today + words', /^100%18[A-Z]/.test((all1 || '').replace(/\s/g, '')), all1);
  await page.selectOption('#lvCalc [data-c=mode]', 'sentences'); await page.waitForTimeout(500);
  const s1 = await v(() => document.querySelector('#calcOut .calc-big')?.textContent);
  check('sentences mode works', /sentence card/.test(s1 || ''), s1);
  await page.selectOption('#lvCalc [data-c=scope]', 'show'); await page.waitForTimeout(1500);
  check('whole show uses all 3 episodes', /in 3 episodes/.test(await page.textContent('#calcOut')), (await page.textContent('#calcOut')).slice(0, 120));
  await page.screenshot({ path: out + 'shot_calc.png' });

  // Settings → Subtitles: the whole list scrolls (live preview makes the window smaller)
  await page.click('#btnSettings'); await page.waitForTimeout(300);
  await page.click('.set-tab:has-text("Subtitles")'); await page.waitForTimeout(300);
  const sc = await v(() => { const d = document.getElementById('dlgSettings'), f = d.querySelector('form'); f.scrollTop = 1e6; const last = [...f.querySelectorAll('fieldset:not([hidden]) label')].pop(); const lr = last.getBoundingClientRect(), dr = d.getBoundingClientRect(); return { pv: d.classList.contains('preview'), formBottom: Math.round(f.getBoundingClientRect().bottom), dlgBottom: Math.round(dr.bottom), lastBottom: Math.round(lr.bottom) }; });
  check('Settings → Subtitles scrolls to the last option', sc.formBottom <= sc.dlgBottom + 1 && sc.lastBottom <= sc.dlgBottom + 1, JSON.stringify(sc));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
