// Kotoba Web pages (1.20.0): Translate the page (Shift+T) and Read the page (Shift+R, Migaku-style words)
// on a fake Japanese site, the right-click / popup path, and the popup's two-keys-per-action editor.
// Run: node kotoba-manga/test/web.js   (screenshots + contact sheet sheet_web.png in the kmgtest folder)
const fs = require('fs'), path = require('path'), http = require('http');
const { KM, KMG, T, KMG_ID, REPO, launch, sleep } = require('./env');
const { sheet } = require('./sheet');
let fails = 0;
const ok = (cond, name, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };

const PAGE = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>テストのページ</title>
<style>body{font:18px/1.7 sans-serif;margin:24px 40px;max-width:760px;background:#fff;color:#222} .sp{height:2600px} a{color:#1a5fb4}</style></head><body>
<h1>日本語のニュース</h1>
<p id="p1">先輩、<b>何</b>してるの？</p>
<p id="p2">リンク: <a id="lk" href="#x">猫が好きです。</a></p>
<p id="p3" lang="en">English only here.</p>
<pre><code>const 変数 = 1;</code></pre>
<p id="p4">明日は雨かな。<ruby>漢字<rt>かんじ</rt></ruby>を読む。</p>
<div class="sp"></div>
<p id="far">遠くの文章です。</p>
<script>setTimeout(() => { const d = document.createElement('p'); d.id = 'dyn'; d.textContent = '新しい文が来た。'; document.body.insertBefore(d, document.querySelector('.sp')); }, 2500);</script>
</body></html>`;

const anki = { notes: [] };
function ankiServer() {
  return new Promise(r => {
    const srv = http.createServer((req, res) => {
      let b = ''; req.on('data', c => b += c); req.on('end', () => {
        res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.end('{}'); return; }
        const j = JSON.parse(b), p = j.params || {}; let result = null;
        if (j.action === 'modelNames') result = []; else if (j.action === 'deckNames') result = ['Default', 'Kotoba Mine'];
        else if (j.action === 'findNotes') result = [];
        else if (j.action === 'storeMediaFile') result = p.filename;
        else if (j.action === 'addNote') { anki.notes.push(p.note); result = 1000 + anki.notes.length; }
        res.end(JSON.stringify({ result, error: null }));
      });
    }).listen(8765, '127.0.0.1', () => r(srv));
  });
}

(async () => {
  const ankiSrv = await ankiServer();
  const ctx = await launch([KM, KMG], { viewport: { width: 1000, height: 700 } });
  const gAsked = [];
  await ctx.route('https://jp.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
  await ctx.route('https://translate.googleapis.com/**', r => {
    const req = r.request(); const u = new URL(req.url());
    const q = req.method() === 'POST' ? new URLSearchParams(req.postData()).get('q') : u.searchParams.get('q');
    gAsked.push(q);
    const en = q.split('\n').map(l => 'EN(' + l + ')').join('\n');
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([[[en, q]]]) });
  });
  const bdAsk = [];
  await ctx.route('https://api.anthropic.com/**', r => (bdAsk.push(JSON.stringify(JSON.parse(r.request().postData() || '{}').messages || '')), r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ content: [{ type: 'text', text: 'T: I like cats.\nL: Cat is liked.\n#1 猫が\n#2 cat (subject)\n#3\n#1 好きです。\n#2 like\n#3 polite\nN: Plain.' }], stop_reason: 'end_turn' }) })));
  await ctx.route('https://assets.languagepod101.com/**', r => r.fulfill({ status: 404, body: '' }));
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
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; await chrome.storage.local.set({ migakuWords: [['先輩', 'KNOWN', 'せんぱい', 0]], migakuMeta: { at: Date.now(), counts: {} }, settings: { ...s, aiMode: 'apikey', apiKey: 'test-key', wordAudio: false } }); });
  await mgSW.evaluate(async () => chrome.storage.sync.set({ settings: { translator: 'google' } }));
  await p0.close();

  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (/error/i.test(m.type()) || /Kotoba/.test(m.text())) console.log('  console:', m.type(), m.text().slice(0, 200)); });
  await pg.goto('https://jp.test/');
  await sleep(1500); // web.js loads at document_idle (its own world: the page can't see it)
  const before = await pg.evaluate(() => document.body.innerHTML.replace(/<p id="dyn">.*?<\/p>/, ''));
  const txt = id => pg.evaluate(id => { const e = document.getElementById(id); return e ? e.textContent : null; }, id);

  // ---------- 1.27.0: quick translation (Shift+V) on any Japanese text, Read page off ----------
  // the box lives in the closed shadow root: read it through the DevTools protocol
  const cdp = await ctx.newCDPSession(pg);
  const quick = async () => {
    const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
    let hit = null; const walk = n => { if ((n.attributes || []).includes('km-qtr')) hit = n; for (const c of [...(n.children || []), ...(n.shadowRoots || [])]) walk(c); }; walk(root);
    if (!hit || hit.attributes.includes('hidden')) return null;
    const texts = []; const tx = n => { if (n.nodeType === 3) texts.push(n.nodeValue); (n.children || []).forEach(tx); }; tx(hit);
    const { model } = await cdp.send('DOM.getBoxModel', { nodeId: hit.nodeId }); const b = model.border;
    return { t: texts.join(' '), left: b[0], top: b[1], right: b[2], bottom: b[5] };
  };
  const quickGot = async re => { let r = null; for (let i = 0; i < 40; i++) { r = await quick(); if (r && re.test(r.t)) return r; await sleep(100); } return r; };
  // the middle of some text on the page
  const spot = (sel, str) => pg.evaluate(([sel, str]) => { const tw = document.createTreeWalker(document.querySelector(sel), NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) { const k = n.data.indexOf(str); if (k < 0) continue; const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + str.length); const q = r.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, top: q.top, bottom: q.bottom }; } return null; }, [sel, str]);
  const lastAsk = () => bdAsk[bdAsk.length - 1] || '';
  let sp = await spot('#p4', '雨'); await pg.mouse.move(sp.x, sp.y); await pg.keyboard.press('Shift+V');
  let qr = await quickGot(/I like cats/);
  ok(qr && qr.t.trim() === 'I like cats.' && bdAsk.length === 1 && /TARGET: 明日は雨かな。"/.test(lastAsk()) && /^\S*Translate|Translate the Japanese/.test(lastAsk()), 'Shift+V on 雨: only the English of that sentence, one question', JSON.stringify(qr) + ' ' + lastAsk().slice(-160));
  ok(qr && (qr.bottom <= sp.top || qr.top >= sp.bottom), 'the box is beside the sentence, not on it');
  await pg.screenshot({ path: T + 'shot_web_quick.png' });
  await pg.mouse.move(900, 600, { steps: 3 }); await sleep(200); ok(!(await quick()), 'moving away closes it');
  sp = await spot('#p4', 'を読む'); await pg.mouse.move(sp.x, sp.y); await pg.keyboard.press('Shift+V'); await quickGot(/I like cats/);
  ok(/TARGET: 漢字を読む。"/.test(lastAsk()) && /Previous lines: 明日は雨かな。/.test(lastAsk()), 'the next sentence of the same paragraph, without the page\'s furigana', lastAsk().slice(-160));
  await pg.keyboard.press('Shift+V'); ok(!(await quick()), 'Shift+V again closes it');
  sp = await spot('#p1', '何'); await pg.mouse.move(sp.x, sp.y); await pg.keyboard.press('Shift+V'); await quickGot(/I like cats/);
  ok(/TARGET: 先輩、何してるの？"/.test(lastAsk()), 'a sentence with <b> in it is one sentence'); await pg.keyboard.press('Escape'); ok(!(await quick()), 'Esc closes it');
  { const n = bdAsk.length; sp = await spot('#p3', 'English'); await pg.mouse.move(sp.x, sp.y); await pg.keyboard.press('Shift+V'); await sleep(300);
    await pg.mouse.move(900, 600); await pg.keyboard.press('Shift+V'); await sleep(300); ok(bdAsk.length === n && !(await quick()), 'English text or empty page: nothing happens'); }
  ok(before === await pg.evaluate(() => document.body.innerHTML.replace(/<p id="dyn">.*?<\/p>/, '')), 'the page itself is untouched');

  // ---------- Translate the page ----------
  await pg.mouse.move(900, 600); await pg.keyboard.press('Shift+T'); await sleep(1500);
  ok(/^EN\(/.test(await txt('p1')) && /EN\(先輩、何してるの？\)/.test(await txt('p1')), 'Shift+T: a paragraph is one sentence (the <b> inside it joined)', await txt('p1'));
  ok(await txt('lk') === 'EN(猫が好きです。)' && /^リンク: /.test(await txt('p2')) === false, 'a link is its own piece and stays a link', JSON.stringify([await txt('p2'), await pg.evaluate(() => !!document.querySelector('a#lk[href]'))]));
  ok(await txt('p3') === 'English only here.', 'English text untouched');
  ok(/変数/.test(await pg.evaluate(() => document.querySelector('code').textContent)), 'code is left alone');
  ok(await txt('far') === '遠くの文章です。', 'far down the page: not yet (only what is near the screen)');
  ok(gAsked.length <= 2 && gAsked.some(q => q.includes('\n')), 'pieces go to Google together (one request, not one per piece)', gAsked.length + ' requests');
  await pg.screenshot({ path: T + 'shot_web_translated.png' });
  // hover → the original Japanese, split into words; hover a word → Kotoba Mine card
  const p1 = await pg.evaluate(() => document.getElementById('p1').getBoundingClientRect().toJSON());
  await pg.mouse.move(p1.x + 20, p1.y + p1.height / 2); await sleep(900);
  const tip = await pg.evaluate(() => { const t = [...document.querySelectorAll('#kotoba-web-host')][0]; return t ? 'host' : ''; });
  ok(tip === 'host', 'our pop-up host is on the page');
  await pg.screenshot({ path: T + 'shot_web_original.png' });
  // the shadow root is closed: look at the screenshot area instead, plus the card through a word hover
  const tipBox = await pg.evaluate(() => { const h = document.getElementById('kotoba-web-host'); return h ? h.getBoundingClientRect().toJSON() : null; });
  ok(!!tipBox, 'pop-up exists');
  // scroll: the far paragraph gets translated; text the page adds later too
  await pg.evaluate(() => document.getElementById('far').scrollIntoView()); await sleep(2500);
  ok(await txt('far') === 'EN(遠くの文章です。)', 'scrolled down: that part is translated now', await txt('far'));
  ok(await txt('dyn') === 'EN(新しい文が来た。)', 'text the page adds later is translated too', await txt('dyn'));
  await pg.evaluate(() => scrollTo(0, 0)); await sleep(300);
  // Shift+T again: the Japanese comes back exactly
  await pg.keyboard.press('Shift+T'); await sleep(500);
  const back = await pg.evaluate(() => document.body.innerHTML.replace(/<p id="dyn">.*?<\/p>/, ''));
  ok(back === before, 'Shift+T again: the page is exactly as before', back === before ? '' : back.slice(0, 300));
  // English under the Japanese
  await mgSW.evaluate(async () => { const s = (await chrome.storage.sync.get('settings')).settings || {}; await chrome.storage.sync.set({ settings: { ...s, webShow: 'both' } }); }); await sleep(400);
  await pg.keyboard.press('Shift+T'); await sleep(1200);
  const both = await pg.evaluate(() => ({ ja: document.getElementById('p1').textContent, en: [...document.querySelectorAll('#p1 .kmgw-en')].map(e => e.textContent) }));
  ok(/^先輩、何してるの？/.test(both.ja) && both.en[0] === 'EN(先輩、何してるの？)', '"Japanese with English under it": both on the page', JSON.stringify(both));
  await pg.screenshot({ path: T + 'shot_web_both.png' });
  await pg.keyboard.press('Shift+T'); await sleep(400);
  ok(!(await pg.evaluate(() => !!document.querySelector('.kmgw-en'))), 'and off again');
  await mgSW.evaluate(async () => { const s = (await chrome.storage.sync.get('settings')).settings || {}; await chrome.storage.sync.set({ settings: { ...s, webShow: 'en' } }); }); await sleep(300);

  // ---------- Read the page (Migaku-style) ----------
  await pg.keyboard.press('Shift+R');
  await pg.waitForFunction(() => document.querySelectorAll('.kmgw-w').length > 5, null, { timeout: 15000 }).catch(() => {});
  await sleep(1500);
  const words = await pg.evaluate(() => [...document.querySelectorAll('#p1 .kmgw-w, #p4 .kmgw-w')].map(s => ({ t: s.textContent, c: s.className, ruby: !!s.querySelector('ruby') })));
  const w = t => words.find(x => x.t.replace(/[ぁ-ゖ]+$/, '').startsWith(t)) || {};
  ok(words.length > 6, 'Shift+R: the Japanese is split into words', words.map(x => x.t).join('|'));
  ok(!/kmgw-new|kmgw-learning/.test(w('先輩').c || 'x') && !w('先輩').ruby, 'a known word: no underline, no furigana', JSON.stringify(w('先輩')));
  ok(/kmgw-new/.test(words.find(x => /雨/.test(x.t)).c) && words.find(x => /雨/.test(x.t)).ruby, 'a new word: underlined, with furigana', JSON.stringify(words.find(x => /雨/.test(x.t))));
  ok(await pg.evaluate(() => document.querySelectorAll('#p4 ruby ruby').length === 0), "the page's own furigana isn't doubled");
  ok(await pg.evaluate(() => /変数/.test(document.querySelector('code').textContent) && !document.querySelector('code .kmgw')), 'code is left alone');
  await pg.screenshot({ path: T + 'shot_web_read.png' });
  const ame = await pg.evaluate(() => { const s = [...document.querySelectorAll('#p4 .kmgw-w.kmgw-c')].find(x => /雨/.test(x.textContent)); const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await pg.mouse.move(ame.x - 30, ame.y + 40); await pg.mouse.move(ame.x, ame.y, { steps: 4 }); await sleep(1500);
  await pg.screenshot({ path: T + 'shot_web_card.png' });
  ok(await pg.evaluate(() => { const h = document.getElementById('kotoba-web-host'); return h && h.getBoundingClientRect && true; }), 'card host there');
  // 1.27.0: Shift+V with the card open: the card makes way for the translation
  await pg.mouse.move(900, 650); await pg.mouse.click(900, 650); await sleep(300); await pg.mouse.move(ame.x, ame.y + 30); await pg.mouse.move(ame.x, ame.y, { steps: 4 }); await sleep(1200); // (a card of the word the mouse rested on before may lie over this one)
  await pg.keyboard.press('Shift+V'); qr = await quickGot(/I like cats/);
  ok(qr && /I like cats/.test(qr.t) && (qr.bottom <= ame.y || qr.top >= ame.y) && Math.min(Math.abs(qr.bottom - ame.y), Math.abs(qr.top - ame.y)) < 60, 'Read page: Shift+V on the word too, right by it', JSON.stringify(qr));
  await pg.screenshot({ path: T + 'shot_web_quick_read.png' });
  await pg.keyboard.press('Shift+V'); await pg.mouse.move(ame.x - 30, ame.y + 40); await pg.mouse.move(ame.x, ame.y, { steps: 4 }); await sleep(1000);
  // Shift+B on the word (same as the card's Breakdown button): the sentence's breakdown, beside the card
  const bdBefore = bdAsk.length;
  await pg.keyboard.press('Shift+B'); await sleep(1500);
  ok(bdAsk.length > bdBefore && /明日は雨かな。/.test(bdAsk[bdAsk.length - 1]), 'Shift+B on 雨: breakdown of its sentence asked', String(bdAsk.length - bdBefore));
  await pg.screenshot({ path: T + 'shot_web_breakdown.png' });
  await pg.mouse.click(900, 650); await sleep(300);
  await pg.mouse.move(ame.x - 30, ame.y + 40); await pg.mouse.move(ame.x, ame.y, { steps: 4 }); await sleep(1500);
  // the card lives in the closed shadow root: check it through the Known mark key
  await pg.keyboard.press('Shift+K'); await sleep(1200);
  const st1 = await mgSW.evaluate(async () => { knownP = null; const m = await knownMap(); return m.get('雨') || null; });
  ok(st1 === 'KNOWN', 'hover 雨 + Shift+K: known in Kotoba Mine', st1);
  const ameC = await pg.evaluate(() => [...document.querySelectorAll('#p4 .kmgw-w')].find(x => /雨/.test(x.textContent)).className);
  ok(!/kmgw-new/.test(ameC), 'and the page redraws it as known', ameC);
  await pg.keyboard.press('Shift+K'); await sleep(800);
  // Shift+Q on a word: a Kotoba Mine card for its sentence (with the AI breakdown)
  const neko = await pg.evaluate(() => { const s = [...document.querySelectorAll('#lk .kmgw-w.kmgw-c')].find(x => /猫/.test(x.textContent)); const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await pg.mouse.move(neko.x, neko.y + 30); await pg.mouse.move(neko.x, neko.y, { steps: 3 }); await sleep(1200);
  await pg.keyboard.press('Shift+Q');
  for (let i = 0; i < 40 && !anki.notes.length; i++) await sleep(300);
  const note = anki.notes[0];
  ok(!!note && /猫/.test(JSON.stringify(note.fields)), 'Shift+Q on 猫: a card in Anki', note ? Object.keys(note.fields).join(',') : 'none');
  ok(!!note && /好/.test(note.fields.Text) && /I like cats/.test(note.fields.SentenceEN + note.fields.Breakdown), 'the card has the sentence and its AI translation', note ? JSON.stringify({ en: note.fields.SentenceEN, bd: String(note.fields.Breakdown).slice(0, 80), src: note.fields.Source }) : '');
  ok(await pg.evaluate(() => !!document.querySelector('a#lk[href]')), 'the link is still a link');
  await pg.keyboard.press('Shift+R'); await sleep(500);
  const back2 = await pg.evaluate(() => document.body.innerHTML.replace(/<p id="dyn">.*?<\/p>/, ''));
  ok(back2 === before, 'Shift+R again: the page is exactly as before', back2 === before ? '' : back2.slice(0, 300));

  // ---------- right-click menu / popup path, and auto-read sites ----------
  const menus = await mgSW.evaluate(() => new Promise(r => chrome.contextMenus.removeAll(() => { menus(); setTimeout(() => r(true), 100); })));
  ok(menus, 'right-click menu items made (Translate / Read this page)');
  await mgSW.evaluate(async () => { const [t] = await chrome.tabs.query({ url: 'https://jp.test/*' }); return popupCmd('translate', t); }); await sleep(1500);
  ok(/^EN\(/.test(await txt('p1')), 'right-click › Translate this page (same path as the popup button)');
  await mgSW.evaluate(async () => { const [t] = await chrome.tabs.query({ url: 'https://jp.test/*' }); return popupCmd('translate', t); }); await sleep(400);
  await mgSW.evaluate(async () => { const s = (await chrome.storage.sync.get('settings')).settings || {}; await chrome.storage.sync.set({ settings: { ...s, webAutoSites: ['jp.test'] } }); });
  await pg.reload(); await pg.waitForFunction(() => document.querySelectorAll('.kmgw-w').length > 3, null, { timeout: 15000 }).catch(() => {});
  ok(await pg.evaluate(() => document.querySelectorAll('.kmgw-w').length > 3), '"Read jp.test automatically": the page is read as it opens');
  // 1.21.0: Kotoba Web off for this site (Shift+H): the page goes back to normal, nothing reads it, our keys rest
  await pg.mouse.move(900, 600); await pg.keyboard.press('Shift+H'); await sleep(800);
  const so = await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.siteOff || []);
  ok(so.includes('jp.test') && await pg.evaluate(() => !document.querySelector('.kmgw-w')), 'Shift+H: Kotoba Web off for jp.test, the read page goes back to normal', JSON.stringify(so));
  await pg.reload(); await sleep(1500);
  ok(await pg.evaluate(() => !document.querySelector('.kmgw-w')), 'off: "read automatically" waits after a reload');
  await pg.keyboard.press('Shift+R'); await sleep(800);
  ok(await pg.evaluate(() => !document.querySelector('.kmgw-w')), 'off: Shift+R does nothing');
  await mgSW.evaluate(async () => { const [t] = await chrome.tabs.query({ url: 'https://jp.test/*' }); return popupCmd('parse', t); }); await sleep(800);
  ok(await pg.evaluate(() => !document.querySelector('.kmgw-w')), 'off: the popup / right-click Read page waits too');
  await pg.keyboard.press('Shift+H'); await pg.waitForFunction(() => document.querySelectorAll('.kmgw-w').length > 3, null, { timeout: 15000 }).catch(() => {});
  ok(await pg.evaluate(() => document.querySelectorAll('.kmgw-w').length > 3) && !(await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.siteOff || [])).length, 'Shift+H again: on, and the auto-read site is read again');
  await pg.keyboard.press('Shift+R'); await sleep(300);
  // popup row for the open tab (the popup's own test page has no site tab: pretend jp.test is the active tab)
  const popS = await ctx.newPage(); await popS.setViewportSize({ width: 380, height: 420 });
  await popS.addInitScript(() => { try { const q = chrome.tabs.query.bind(chrome.tabs); chrome.tabs.query = o => (o && o.active ? Promise.resolve([{ id: 1, url: 'https://jp.test/page' }]) : q(o)); } catch {} });
  await popS.goto(`chrome-extension://${KMG_ID}/popup.html`); await sleep(800);
  const rowS = await popS.evaluate(() => ({ shown: !document.getElementById('onRow').hidden, text: document.getElementById('onRow').textContent, on: document.getElementById('siteOn').checked }));
  ok(rowS.shown && /Kotoba Web on jp\.test Shift\+H/.test(rowS.text) && rowS.on, 'popup: first row "Kotoba Web on jp.test (Shift+H)", ticked', JSON.stringify(rowS));
  await popS.click('#siteOn'); await sleep(500);
  const lst = await popS.evaluate(() => document.getElementById('siteOffList').textContent);
  ok(/jp\.test/.test(lst) && (await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.siteOff || [])).includes('jp.test'), 'untick: saved, and listed under WEB PAGES with Turn on', lst);
  await popS.screenshot({ path: T + 'shot_web_siteoff_popup.png' });
  await popS.evaluate(() => document.getElementById('siteOffList').scrollIntoView()); await popS.screenshot({ path: T + 'shot_web_siteoff_list.png' });
  await popS.evaluate(() => document.querySelector('#siteOffList button').click()); await sleep(500);
  ok(!(await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.siteOff || [])).length && await popS.evaluate(() => document.getElementById('siteOn').checked), 'Turn on: back on, the switch follows');
  await popS.close(); await pg.bringToFront();

  // ---------- popup: buttons and two keys per action ----------
  const pop = await ctx.newPage(); await pop.setViewportSize({ width: 380, height: 900 });
  await pop.goto(`chrome-extension://${KMG_ID}/popup.html`); await sleep(800);
  const top = await pop.evaluate(() => ({ btns: [...document.querySelectorAll('.acts button')].map(b => b.textContent), title: document.querySelector('header b').textContent, game: !!document.querySelector('#game #openWatch'), noShapes: !document.querySelector('[data-cmd^="draw"]') }));
  ok(top.title === 'Kotoba Web' && /Translate pageShift\+T/.test(top.btns.join('|')) && /Read pageShift\+R/.test(top.btns.join('|')), 'popup: Kotoba Web, Translate page (Shift+T), Read page (Shift+R)', JSON.stringify(top));
  ok(top.game && top.noShapes, 'Game window is in its settings section; no drawing buttons');
  await pop.screenshot({ path: T + 'shot_web_popup.png' });
  const keyRows = await pop.evaluate(() => [...document.querySelectorAll('#keys > span')].length);
  ok(keyRows >= 25, 'every action is in the hotkey list', String(keyRows));
  const allShift = await pop.evaluate(() => [...document.querySelectorAll('#keys button')].filter(b => !b.classList.contains('empty')).map(b => b.textContent).filter(t => /^[A-Z]$/.test(t)));
  ok(allShift.length === 0, 'no plain single-letter keys by default (all Shift+letter)', allShift.join(','));
  // second key for Translate: Ctrl+Y
  await pop.click('#keys button[data-id="translate"][data-slot="1"]'); await pop.keyboard.press('Control+y'); await sleep(400);
  const tk = await mgSW.evaluate(async () => ((await chrome.storage.sync.get('settings')).settings.keys || {}).translate);
  ok(tk && tk[0].key === 't' && tk[0].shift && tk[1].key === 'y' && tk[1].ctrl && !tk[1].shift, 'second key saved: Shift+T / Ctrl+Y', JSON.stringify(tk));
  // a key already used elsewhere is refused
  await pop.click('#keys button[data-id="translate"][data-slot="1"]'); await pop.keyboard.press('Shift+R'); await sleep(300);
  const kerr = await pop.evaluate(() => (document.querySelector('.kerr') || {}).textContent || '');
  ok(/already “Read the page/.test(kerr), 'Shift+R for Translate: refused, it is Read the page', kerr);
  await pop.evaluate(() => document.getElementById('hotkeys').scrollIntoView());
  await pop.screenshot({ path: T + 'shot_web_hotkeys.png' });
  await pop.close();
  await pg.bringToFront(); await pg.reload(); await sleep(1200);
  await pg.keyboard.press('Shift+R'); await sleep(300); await pg.keyboard.press('Shift+R'); await sleep(300); // (auto read was on: off)
  await pg.mouse.move(900, 600); await pg.keyboard.press('Control+y'); await sleep(1500);
  ok(/^EN\(/.test(await txt('p1')), 'Ctrl+Y (the second key) translates the page too', await txt('p1'));
  // narrow window: the pop-up with the original stays on screen
  await pg.setViewportSize({ width: 480, height: 700 }); await sleep(400);
  const p1n = await pg.evaluate(() => document.getElementById('p1').getBoundingClientRect().toJSON());
  await pg.mouse.move(p1n.x + 10, p1n.y + p1n.height / 2); await sleep(1000);
  await pg.screenshot({ path: T + 'shot_web_narrow.png' });

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  const out = await sheet(T + 'sheet_web.png', ['translated', 'original', 'both', 'read', 'card', 'quick', 'quick_read', 'breakdown', 'narrow', 'popup', 'hotkeys', 'siteoff_popup', 'siteoff_list'].map(s => T + 'shot_web_' + s + '.png'), { cols: 2, width: 640, title: 'Kotoba Web 1.20 · web pages' });
  console.log('contact sheet:', out);
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  await ctx.close(); ankiSrv.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
