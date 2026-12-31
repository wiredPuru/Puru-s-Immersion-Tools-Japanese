// Verb form drill test: the page with a stub window.claude (db, user, tts, sample) and the real Kotoba Mine beside it.
// node kotoba-drill/test/run.js   (screenshots + contact sheet in $TMPDIR/kdtest/)
const fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.resolve(__dirname, '../..'), pw = require(path.join(REPO, 'kotoba-mine/test/pw.js'));
const { sheet } = require(path.join(REPO, 'kotoba-manga/test/sheet.js'));
const T = path.join(os.tmpdir(), 'kdtest') + '/'; fs.mkdirSync(T, { recursive: true });
const EXT = path.join(REPO, 'kotoba-mine/extension'), URL0 = 'http://127.0.0.1:8799/drill';
const stub = () => {
  if (location.port !== '8799') return;
  const L = window.__log = { spoken: [], asked: 0, writes: 0 }, get = p => JSON.parse(localStorage.getItem('db:' + p) || 'null'), subs = {};
  const merge = (a, b) => { for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k]; return a; };
  const snap = p => { const d = get(p); return { exists: !!d, data: () => d || undefined, metadata: { fromCache: false, hasPendingWrites: false } }; };
  const put = async (p, d) => { L.writes++; localStorage.setItem('db:' + p, JSON.stringify(d)); (subs[p] || []).forEach(f => f(snap(p))); };
  const doc = p => ({ set: d => put(p, d), update: async d => { const c = get(p); if (!c) throw { code: 'invalid_argument' }; return put(p, merge(c, JSON.parse(JSON.stringify(d)))); }, onSnapshot: f => { (subs[p] = subs[p] || []).push(f); setTimeout(() => f(snap(p)), 60); return () => {}; } });
  const sample = Object.assign(async () => ({}), { json: async q => { L.asked++; L.prompt = q; return [{ w: '磨く', k: 'みがく', c: '5', b: 'brush', p: 'brushed', i: 'brushing', o: [{ n: '歯', pt: 'を', en: 'my <b>teeth</b>' }, { n: '宇宙', pt: 'を', en: 'space' }], x: [] }, { w: '降る', skip: true }]; } });
  window.claude = { use: async n => ({ db: { collection: c => ({ doc: d => doc(c + '/' + d) }) }, user: { id: async () => 'u1' }, sample, tts: { speak: async (t, o) => { L.spoken.push([t, o.language]); return {}; }, stop: async () => {}, soundButton: async () => false } })[n] || null };
};
(async () => {
  const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x !== '' ? ' | ' + x : '')); if (!ok) process.exitCode = 1; };
  const ctx = await pw.chromium.launchPersistentContext(T + 'p' + Date.now(), { channel: 'chromium', executablePath: pw.executablePath, headless: true, viewport: { width: 760, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  await ctx.addInitScript(stub);
  await ctx.route(URL0, r => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(REPO, 'kotoba-drill/index.html'), 'utf8') }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  const open = async () => { await p.goto(URL0, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__drill); await p.waitForTimeout(400); };
  const text = s => p.locator(s).innerText();

  // every form of every verb: the breakdown's pieces add up to the answer
  await open();
  const all = await p.evaluate(() => { const d = __drill, bad = []; let n = 0; for (const v of d.BANK) { if (v.c !== 'k' && !d.valid(v)) bad.push(v.w); for (const [f] of d.FORMS) if (!v.x.includes(f)) for (const pol of [0, 1]) { n++; const z = d.steps(v, f, pol).pop(); if (z.b[0] + z.a !== d.conj(v.w, v.c, f, pol) || z.b[1] + z.a !== d.conj(v.k, v.c, f, pol)) bad.push(v.w + f); for (const o of v.o) { const m = d.make(v, o, f, pol); if (/undefined|NaN|\s{2}/.test(m.en + m.html + m.ka + d.breakdown(m.src))) bad.push('text ' + v.w + f); } } } return { n, bad }; });
  check(`${all.n} verb forms: the breakdown builds the answer`, !all.bad.length, all.bad.slice(0, 8).join());
  const C = await p.evaluate(() => { const d = __drill, V = w => d.BANK.find(v => v.w === w); return [['飲む', 'pa', 0], ['行く', 'pr', 0], ['買う', 'ng', 0], ['来る', 'ng', 0], ['する', 'cn', 1], ['帰る', 'np', 0], ['泳ぐ', 'go', 0], ['待つ', 'vo', 0], ['食べる', 'mu', 1], ['話す', 'cc', 0]].map(([w, f, o]) => d.conj(V(w).k, V(w).c, f, o)).join(' '); });
  check('spot checks', C === 'のんだ いってください かわない こない できます かえらなかった およいでいる まとう たべないといけません はなせない', C);
  const kinds = await p.evaluate(() => Object.fromEntries(['食べる', '見る', '飲む', '作る', '帰る', '切る', '着る'].map(w => [w, __drill.kind(__drill.BANK.find(v => v.w === w))])));
  check('says ichidan or godan and why', /え sound.*べる.*ichidan/.test(kinds['食べる']) && /い sound.*みる/.test(kinds['見る']) && /not る, so it is godan/.test(kinds['飲む']) && /くる.*godan/.test(kinds['作る']) && /exception.*帰らない/.test(kinds['帰る']) && /exception/.test(kinds['切る']) && /ichidan: /.test(kinds['着る']));
  check('no words yet: says so', /starter verbs/.test(await text('#note')));
  await p.screenshot({ path: T + '1_question.png' });

  // the drill
  check('no answer or breakdown before you ask', !(await text('#ja')) && await p.locator('#why').isHidden());
  const total = +(await text('#left')).split(' ')[0];
  await p.keyboard.press('Space'); check('space shows the answer', !!(await text('#ja')) && await p.locator('#bd').isHidden());
  const y = await p.locator('#act').boundingBox(); await p.keyboard.press('b');
  check('B opens the breakdown, buttons stay put', await p.locator('#bd').isVisible() && Math.abs((await p.locator('#act').boundingBox()).y - y.y + await p.evaluate(() => scrollY)) < 2);
  await p.screenshot({ path: T + '2_breakdown.png', fullPage: true });
  await p.click('#say'); check('Hear it speaks the kana', await p.evaluate(() => __log.spoken.length === 1 && /^[ぁ-んァ-ヶー。？]+$/.test(__log.spoken[0][0]) && __log.spoken[0][1] === 'ja'));
  const missed = await text('#en'); await p.keyboard.press('1');
  check('breakdown closes on the next card', await p.locator('#bd').isHidden());
  for (let i = 0; i < 2; i++) { await p.keyboard.press('Space'); await p.keyboard.press('Space'); }
  check('a missed card comes back after two', await text('#en') === missed && +(await text('#left')).split(' ')[0] === total - 2);
  await p.waitForTimeout(1900);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('db:data/users/u1/progress')));
  check('answers saved to the account', JSON.stringify(saved).match(/"[012]+"/g).join('').replace(/"/g, '').split('').sort().join('') === '022', JSON.stringify(saved));
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('vfd-')) localStorage.removeItem(k); }); await open();
  check('another device sees them', await p.evaluate(() => Object.keys(__drill.S).length > 0) && /%/.test(await text('#forms')));
  await p.selectOption('#what', 'weak'); await p.keyboard.press('Tab');
  check('missed form comes up more', await p.evaluate(() => { const f = Object.values(__drill.S).flatMap(Object.entries).find(e => e[1] === '0')[0]; return __drill.q.filter(m => m.f === f).length; }) >= 4);

  // your words from Kotoba Mine
  await sw.evaluate(async () => { await chrome.storage.local.set({ migakuMeta: { at: 1, counts: {} }, migakuWords: ['食べる', '飲む', '勉強', '分かる', '磨く', '降る', 'パン', '本', '漢字', '日本語', '歯'].map(w => [w, 'KNOWN', '', 0]).concat([['読む', 'LEARNING', '', 0], ['水', 'UNKNOWN', '', 0]]) }); });
  await open(); await p.waitForFunction(() => __drill.verbs.length < 20, null, { timeout: 8000 });
  check('only known verbs', await p.evaluate(() => __drill.verbs.map(v => v.w).join()) === '食べる,飲む,勉強する,分かる', await p.evaluate(() => __drill.verbs.map(v => v.w).join()));
  await p.evaluate(() => { document.activeElement.blur(); }); await p.selectOption('#what', 'mix'); await p.selectOption('#lvl', '16');
  const ns = await p.evaluate(() => [...new Set(__drill.q.map(m => m.src.o.n))]);
  check('only known nouns (これ when none fits)', ns.every(n => ['パン', 'これ', '漢字', '日本語'].includes(n)), ns.join());
  await p.waitForFunction(() => !document.getElementById('more').hidden); await p.click('#more'); await p.waitForFunction(() => __drill.verbs.length === 5);
  check('Claude adds a verb, odd ones are skipped', /Added 磨く/.test(await text('#save')) && await p.locator('#more').isHidden() && !/宇宙/.test(await p.evaluate(() => JSON.stringify(__drill.verbs[4].o))));
  await p.selectOption('#what', 'v:磨く'); check('text from Claude is text, not markup', /<b>teeth<\/b>/.test(await text('#en')));
  await sw.evaluate(() => chrome.storage.local.set({ migakuWords: [] })); await open();
  check('your list stays when Kotoba Mine is not there (phone)', await p.evaluate(() => __drill.verbs.length) === 5);

  // looks: phone, long answers, dark
  const p2 = p; await p2.evaluate(() => localStorage.clear()); await p2.setViewportSize({ width: 360, height: 740 }); await open();
  await p2.selectOption('#what', 'v:勉強する'); await p2.selectOption('#lvl', '16'); await p2.selectOption('#sty', 'p');
  for (let i = 0; i < 15; i++) { await p2.keyboard.press('Space'); if (i < 14) await p2.keyboard.press('Space'); }
  // selects swallow keys while focused: click through instead if nothing moved
  if (!(await text('#ja'))) for (let i = 0; i < 40 && !/いけません/.test(await text('#ja')); i++) { await p2.locator('#act button').last().click(); }
  const wide = () => p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.card *,#bd *,#act *')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline'));
  check('phone: nothing spills', await wide());
  await p2.screenshot({ path: T + '3_phone_long.png' }); await p2.click('#why'); await p2.waitForTimeout(500); check('phone breakdown: nothing spills', await wide());
  await p2.screenshot({ path: T + '4_phone_breakdown.png', fullPage: true });
  await p2.emulateMedia({ colorScheme: 'dark' }); await p2.setViewportSize({ width: 1280, height: 800 }); await p2.evaluate(() => scrollTo(0, 0)); await p2.waitForTimeout(200);
  await p2.screenshot({ path: T + '5_dark.png' });
  check('no page errors', !errs.length, errs.join(' / '));
  await ctx.close();
  await sheet(T + 'sheet.png', fs.readdirSync(T).filter(f => /^\d_.*png$/.test(f)).sort().map(f => T + f), { cols: 5, width: 480 });
  console.log(T + 'sheet.png');
})().catch(e => { console.log('FAIL crashed | ' + e.message); process.exit(1); });
