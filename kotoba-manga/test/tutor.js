// Kotoba Tutor + Kotoba Manga (tutor.js): the tutor page runs in a sandboxed frame (like on claude.ai) with a stub
// Claude; hover a word of its Japanese → Kotoba Mine dictionary card; ＋ Anki → a Kotoba Mine card (mock AnkiConnect)
// with the tutor's sentence, English and breakdown. Run: node kotoba-manga/test/tutor.js
const fs = require('fs'), path = require('path'), http = require('http');
const { KM, KMG, T, KMG_ID, REPO, launch, sleep } = require('./env');
let fails = 0;
const ok = (cond, name, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };

const anki = { notes: [], actions: [] };
const ankiSrv = http.createServer((req, res) => {
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'application/json');
    if (req.method !== 'POST') { res.end('{}'); return; }
    const j = JSON.parse(b), p = j.params || {}; anki.actions.push(j.action);
    let result = null;
    if (j.action === 'modelNames') result = []; else if (j.action === 'deckNames') result = ['Default', 'Kotoba Mine'];
    else if (j.action === 'findNotes') { const m = /Word:([^"\s)]+)/.exec(p.query || ''); result = anki.notes.map((n, i) => m && n.fields.Word === m[1] ? 1001 + i : -1).filter(i => i > 0); }
    else if (j.action === 'storeMediaFile') result = p.filename;
    else if (j.action === 'addNote') { anki.notes.push(p.note); result = 1000 + anki.notes.length; }
    res.end(JSON.stringify({ result, error: null }));
  });
});

const ANSWER = {
  scene: 'Valorant match', intent: "There's a guy behind you!",
  best: { parts: [{ t: '後', r: 'うし' }, { t: 'ろに' }, { t: '敵', r: 'てき' }, { t: 'がいる！' }], en: "There's an enemy behind you!", register: 'casual' },
  why: 'Short callout.', literal: 'Behind, enemy is!', nuance: 'Urgent.',
  chunks: [{ jp: '後ろに', meaning: 'behind (you)', note: '' }, { jp: '敵が', meaning: 'an enemy', note: 'が marks who' }, { jp: 'いる！', meaning: 'is there!', note: '' }],
  alts: [{ parts: [{ t: '後', r: 'うし' }, { t: 'ろ！' }], en: 'Behind!', when: 'shortest' }],
};
const STUB = `<script>(() => { const sample = async () => ({ text: '' }); sample.json = async () => (${JSON.stringify(ANSWER)});
  window.claude = { use: async n => (n === 'sample' ? sample : null) }; })();</script>`;
const tutorHtml = fs.readFileSync(path.join(REPO, 'kotoba-tutor/index.html'), 'utf8').replace('<head>', '<head>' + STUB);
const pageSrv = http.createServer((q, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  if (q.url.startsWith('/tutor')) return res.end(tutorHtml);
  res.end(`<!doctype html><meta charset="utf-8"><title>claude.ai stand-in</title><body style="margin:0;background:#333">
    <iframe id="f" sandbox="allow-scripts allow-forms" src="/tutor" style="border:0;width:520px;height:880px;background:#fff"></iframe>`);
});

(async () => {
  await new Promise(r => ankiSrv.listen(8765, '127.0.0.1', r));
  await new Promise(r => pageSrv.listen(8897, '127.0.0.1', r));
  const ctx = await launch([KM, KMG], { viewport: { width: 1000, height: 900 } });
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await sleep(250); sws = ctx.serviceWorkers(); }
  const mgSW = sws.find(s => s.url().includes(KMG_ID)), kmSW = sws.find(s => s !== mgSW);
  ok(!!mgSW && !!kmSW, 'both extensions loaded');
  const kmId = kmSW.url().split('/')[2];
  const p0 = await ctx.newPage();
  await p0.goto(`chrome-extension://${kmId}/player.html`);
  await p0.waitForFunction(() => typeof DictDB !== 'undefined');
  for (const z of ['en', 'ja']) {
    const b64 = fs.readFileSync(path.join(REPO, `kotoba-mine/test/${z}.zip`)).toString('base64');
    await p0.evaluate(async ([b64, z]) => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await DictDB.importZip(new Blob([bin]), null, z); }, [b64, z]);
  }
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; await chrome.storage.local.set({ settings: { ...s, wordAudio: false } }); });
  await p0.close();

  const page = await ctx.newPage();
  await page.goto('http://127.0.0.1:8897/');
  const fr = await (await page.waitForSelector('#f')).contentFrame();
  await fr.waitForFunction(() => /Ready/.test(document.querySelector('#status').textContent));
  ok(await fr.evaluate(() => origin) === 'null', 'tutor runs in an opaque-origin sandboxed frame (like claude.ai)');
  await fr.waitForFunction(() => document.documentElement.dataset.kotobaManga === 'tutor', null, { timeout: 15000 }).catch(() => {});
  ok(await fr.evaluate(() => document.documentElement.dataset.kotobaManga) === 'tutor', 'Kotoba Manga is on inside the tutor frame');
  ok(await page.evaluate(() => !document.getElementById('kotoba-manga-tutor')), 'and does nothing in the outer page');

  await fr.fill('#say', "there's a guy behind you"); await fr.click('#send');
  await fr.waitForSelector('#bestJp ruby');
  // hover 敵 in the big sentence
  const at = async (sel, ch) => { const r = await fr.evaluate(([sel, ch]) => { const root = document.querySelector(sel); const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) { if (n.parentElement.closest('rt')) continue; const k = n.data.indexOf(ch); if (k >= 0) { const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + 1); const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; } } return null; }, [sel, ch]);
    const fb = await (await page.$('#f')).boundingBox(); return { x: fb.x + r.x, y: fb.y + r.y }; };
  const card = () => fr.evaluate(() => { const c = document.getElementById('kotoba-manga-tutor')?.shadowRoot?.querySelector('.card'); return c && !c.hidden ? c.textContent : null; });
  let p = await at('#bestJp', '敵');
  await page.mouse.move(p.x - 30, p.y); await page.mouse.move(p.x, p.y, { steps: 4 });
  for (let i = 0; i < 100 && !(await card()); i++) await sleep(150);
  const txt = await card();
  ok(!!txt && /敵/.test(txt), 'hovering 敵 opens the Kotoba Mine card', (txt || '').slice(0, 80));
  ok(/＋ Anki/.test(txt || ''), 'card has ＋ Anki');
  await page.screenshot({ path: T + 'shot_tutor_card.png' });

  // hover moves to a chunk in the breakdown
  p = await at('.ch .jp:nth-of-type(1)', '後');
  const chunkY = p.y;
  await page.mouse.move(p.x, p.y, { steps: 3 });
  await sleep(700);
  ok(/^後/.test((await card()) || '') && /うしろ/.test((await card()) || ''), 'hovering 後ろ in the breakdown switches the card', ((await card()) || '').slice(0, 40));

  // ＋ Anki
  p = await at('#bestJp', '敵'); await page.mouse.move(p.x, p.y, { steps: 3 }); await sleep(800);
  const btn = await fr.evaluateHandle(() => document.getElementById('kotoba-manga-tutor').shadowRoot.querySelector('.card .btn.anki'));
  const bb = await btn.asElement().boundingBox();
  await page.mouse.move(p.x, p.y + 20, { steps: 3 }); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 6 });
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  for (let i = 0; i < 60 && !anki.notes.length; i++) await sleep(250);
  const n = anki.notes[0];
  ok(!!n, 'Add to Anki made a note', n ? n.modelName + ' → ' + n.deckName : anki.actions.slice(-6).join(','));
  if (n) {
    const all = JSON.stringify(n.fields);
    ok(/敵/.test(n.fields.Word || all), 'card word is 敵', n.fields.Word);
    ok(/enemy behind you/.test(all), 'card has the tutor English');
    ok(/an enemy/.test(all), 'card has the tutor breakdown');
    ok(/Kotoba Tutor/.test(all + JSON.stringify(n.tags || [])), 'source says Kotoba Tutor');
  }
  await page.screenshot({ path: T + 'shot_tutor_added.png' });
  const cr = await fr.evaluate(() => document.getElementById('kotoba-manga-tutor').shadowRoot.querySelector('.card').getBoundingClientRect().top);
  const sr = await fr.evaluate(() => document.querySelector('#bestJp').getBoundingClientRect().bottom);
  ok(cr >= sr, 'card stays under the sentence after ＋ Anki', cr + ' vs ' + sr);
  // scrolling the tutor closes the card
  await fr.evaluate(() => window.scrollBy(0, 200)); await sleep(300);
  ok(!(await card()), 'scrolling closes the card');
  await ctx.close(); ankiSrv.close(); pageSrv.close();
  console.log(fails ? `${fails} FAILED` : 'all passed', '· shots in', T);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
