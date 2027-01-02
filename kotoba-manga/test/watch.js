// Game window (visual novels): share a "game" (a canvas stream standing in for the window), draw a box
// over its text box, check lines + characters are found, the invisible layer sits over the text, a new
// line is read when the text changes, hover → dictionary, breakdown, Add to Anki (mock AnkiConnect),
// the line audio (auto / manual), and the text layer on the shared tab itself (vnlayer.js: a page with a <video>
// standing in for a YouTube playthrough). Run: node kotoba-manga/test/watch.js
const fs = require('fs'), path = require('path'), http = require('http');
const { KM, KMG, T, KMG_ID, REPO, hub, launch, sleep } = require('./env');
let fails = 0;
const ok = (cond, name, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };

// mock AnkiConnect
const anki = { notes: [], media: [], actions: [], deleted: [], browsed: [] };
function ankiServer() {
  return new Promise(r => {
    const srv = http.createServer((req, res) => {
      let b = ''; req.on('data', c => b += c); req.on('end', () => {
        res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.end('{}'); return; }
        const j = JSON.parse(b), p = j.params || {}; anki.actions.push(j.action);
        let result = null;
        if (j.action === 'modelNames') result = []; else if (j.action === 'deckNames') result = ['Default', 'Kotoba Mine'];
        else if (j.action === 'findNotes') { const m = /Word:([^"\s)]+)/.exec(p.query || ''); result = anki.notes.map((n, i) => !n.deleted && m && n.fields.Word === m[1] ? 1001 + i : -1).filter(i => i > 0); }
        else if (j.action === 'deleteNotes') { anki.deleted.push(...p.notes); p.notes.forEach(id => { if (anki.notes[id - 1001]) anki.notes[id - 1001].deleted = true; }); }
        else if (j.action === 'guiBrowse') anki.browsed.push(p.query);
        else if (j.action === 'storeMediaFile') { anki.media.push([p.filename, p.data.length]); result = p.filename; }
        else if (j.action === 'addNote') { anki.notes.push(p.note); result = 1000 + anki.notes.length; }
        res.end(JSON.stringify({ result, error: null }));
      });
    }).listen(8765, '127.0.0.1', () => r(srv));
  });
}

// the game picture: same drawing on the Game window's fake capture and in the "YouTube" page's video
const GAME = `(c => { const g = c.getContext('2d');
  window.__game = { lines: ['先輩、何してるの？', 'こんな所で一人で。'], draw() {
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    const grd = g.createLinearGradient(0, 0, 1280, 720); grd.addColorStop(0, '#5a7bb5'); grd.addColorStop(1, '#c9a0b5');
    g.fillStyle = grd; g.fillRect(0, 0, 1280, 720);
    g.fillStyle = '#e8d2b0'; g.beginPath(); g.arc(640, 300, 140, 0, 7); g.fill(); // a character
    g.fillStyle = 'rgba(10,10,30,.82)'; g.fillRect(80, 500, 1120, 190);
    g.fillStyle = '#fff'; g.font = '40px "WenQuanYi Zen Hei", "Noto Sans CJK JP", sans-serif'; g.textBaseline = 'top';
    this.lines.forEach((t, i) => g.fillText(t, 130, 530 + i * 60));
    if (this.blink && Date.now() % 600 < 300) { g.fillStyle = '#ffd479'; g.font = '26px sans-serif'; g.fillText('▼', 1150, 650); }
  } };
  __game.draw(); setInterval(() => __game.draw(), 100); })`;
const VN_PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Playthrough</title><style>body{margin:0;background:#000;height:2000px}video{position:fixed;left:0;top:0;width:1280px;height:720px;object-fit:fill}</style></head>
<body><video id="v" muted autoplay playsinline></video><canvas id="g" width="1280" height="720" hidden></canvas>
<script>${GAME}(document.getElementById('g')); document.getElementById('v').srcObject = document.getElementById('g').captureStream(10);
window.__clicks = 0; document.addEventListener('click', () => window.__clicks++);</script></body></html>`;
function vnServer() { return new Promise(r => { const srv = http.createServer((q, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(VN_PAGE); }).listen(8898, '127.0.0.1', () => r(srv)); }); }

(async () => {
  const hubSrv = await hub(), ankiSrv = await ankiServer(), vnSrv = await vnServer();
  const ctx = await launch([KM, KMG], { viewport: { width: 1280, height: 900 }, args: ['--autoplay-policy=no-user-gesture-required'] });
  let bdR = 'none'; // the breakdown's R: line (reading check)
  const bdAsked = []; // what each breakdown request asked about
  await ctx.route('https://api.anthropic.com/**', r => { try { bdAsked.push(JSON.stringify(JSON.parse(r.request().postData()).messages)); } catch {} return r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ content: [{ type: 'text', text: 'T: Senpai, what are you doing?\nL: Senior, what doing?\n#1 先輩、\n#2 senpai (older student)\n#3\n#1 何してるの？\n#2 what are you doing?\n#3 casual question, te-form + いる\nN: Friendly tone.\nR: ' + bdR }], stop_reason: 'end_turn' }) }); });
  await ctx.route('https://assets.languagepod101.com/**', r => r.fulfill({ status: 404, body: '' }));
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await sleep(250); sws = ctx.serviceWorkers(); }
  const mgSW = sws.find(s => s.url().includes(KMG_ID)), kmSW = sws.find(s => s !== mgSW);
  ok(!!mgSW && !!kmSW, 'both extensions loaded');
  const kmId = kmSW.url().split('/')[2];
  // Kotoba Mine: dictionaries, known words, AI by API key (mocked)
  const p0 = await ctx.newPage();
  await p0.goto(`chrome-extension://${kmId}/player.html`);
  await p0.waitForFunction(() => typeof DictDB !== 'undefined');
  for (const z of ['en', 'ja']) {
    const b64 = fs.readFileSync(path.join(REPO, `kotoba-mine/test/${z}.zip`)).toString('base64');
    await p0.evaluate(async ([b64, z]) => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await DictDB.importZip(new Blob([bin]), null, z); }, [b64, z]);
  }
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; await chrome.storage.local.set({ migakuWords: [['先輩', 'KNOWN', 'せんぱい', 0]], migakuMeta: { at: Date.now(), counts: {} }, settings: { ...s, aiMode: 'apikey', apiKey: 'test-key', wordAudio: false } }); });
  await mgSW.evaluate(async () => chrome.storage.sync.set({ settings: { hub: 'http://127.0.0.1:8899', bdBy: 'kmai', bdFallback: 'none', vnStrip: 'on', vnAutoBd: false } }));

  // the "YouTube" tab with the playthrough
  const vp = await ctx.newPage();
  await vp.goto('http://127.0.0.1:8898/watch?v=test');
  await vp.waitForFunction(() => document.getElementById('v').videoWidth > 0);
  const vpLog = []; vp.on('pageerror', e => vpLog.push(e.message));
  let vnHandle = null;
  for (let i = 0; i < 20 && !vnHandle; i++) { await sleep(250); vnHandle = await mgSW.evaluate(async () => { const [t] = await chrome.tabs.query({ url: 'http://127.0.0.1:8898/*' }); const r = await chrome.tabs.sendMessage(t.id, { type: 'vnl-hello' }).catch(() => null); return r && r.handle; }); }
  ok(/^kmg-/.test(vnHandle || ''), 'the page has a capture handle for the Game window', vnHandle);
  // the Game window page, opened from the toolbar popup's button
  const pop = await ctx.newPage();
  await pop.goto(`chrome-extension://${KMG_ID}/popup.html?full=1`);
  await pop.click('#openWatch'); await sleep(800);
  const page = ctx.pages().find(p => p.url().endsWith('/watch.html'));
  ok(!!page, 'popup button opens the Game window page');
  const log = [];
  page.on('pageerror', e => log.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') log.push('console: ' + m.text()); });
  await page.bringToFront();
  // the "game": a 1280×720 canvas with a dark text box and white Japanese text, shared as the window
  await page.evaluate(([GAME, handle]) => {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 900;
    (0, eval)(GAME)(c);
    // its sound: quiet music-like noise all the time, a "voice" (speech-band tone) when __voice(sec) is called
    const ac = new AudioContext(), dest = ac.createMediaStreamDestination();
    const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const noise = ac.createBufferSource(); noise.buffer = nb; noise.loop = true; const ng = ac.createGain(); ng.gain.value = 0.02; noise.connect(ng); ng.connect(dest); noise.start();
    window.__voice = sec => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = 220; g.gain.value = 0.25; o.connect(g); g.connect(dest); o.start(); o.stop(ac.currentTime + sec); };
    const stream = new MediaStream([...c.captureStream(10).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    MediaStreamTrack.prototype.getCaptureHandle = () => ({ handle }); // a shared tab tells which tab it is
    navigator.mediaDevices.getDisplayMedia = async () => stream;
  }, [GAME, vnHandle]);
  await page.click('#btnPick'); await sleep(800);
  ok(await page.$eval('#screenWrap', e => e.classList.contains('drawing')), 'after picking, it asks for a box');
  await page.screenshot({ path: T + 'shot_watch_pick.png' });
  // drag a box over the text box (video coords 90,505 → 1190,685)
  const vr = await page.$eval('#screen', v => { const r = v.getBoundingClientRect(); return { x: r.left, y: r.top, k: r.width / v.videoWidth }; });
  const at = (x, y) => [vr.x + x * vr.k, vr.y + y * vr.k];
  await page.mouse.move(...at(90, 505)); await page.mouse.down(); await page.mouse.move(...at(1190, 685), { steps: 8 }); await page.mouse.up();
  let hits = [];
  for (let i = 0; i < 60; i++) { await sleep(500); hits = await page.$$eval('#hits span', s => s.map(x => ({ t: x.textContent, top: x.style.top, left: x.style.left, cls: x.className }))); if (hits.length && !/Reading/.test(await page.$eval('#status', e => e.textContent))) break; }
  ok(hits.length > 0, 'text read and the invisible layer is placed', hits.length + ' characters');
  const tops = [...new Set(hits.map(h => h.top))];
  ok(tops.length === 2, 'two lines of text found', tops.join(' '));
  const line1 = await page.$eval('#line', e => e.textContent);
  console.log('  read:', line1);
  ok(await page.$eval('#hits span', s => getComputedStyle(s).color === 'rgba(0, 0, 0, 0)'), 'layer is invisible');
  const saved = await mgSW.evaluate(async () => (await chrome.storage.local.get('vnBoxes')).vnBoxes);
  ok(saved && Object.keys(saved).length === 1, 'box remembered for this game');
  await page.screenshot({ path: T + 'shot_watch_read.png' });

  // the left edge of the first character sits near where the game drew it (x=130 of the 90..1190 box)
  const firstLeft = parseFloat(hits[0].left) / 100 * 1100 + 90;
  ok(Math.abs(firstLeft - 130) < 25, 'first character lines up with the game text', 'x=' + firstLeft.toFixed(0));

  // ---- the same invisible characters on the shared tab, over the video's text ----
  await vp.bringToFront();
  let pg = null;
  for (let i = 0; i < 20; i++) { pg = await vp.evaluate(() => { const b = document.querySelector('#kotoba-manga-vn > div'); const sp = b ? [...b.children] : []; const st = document.querySelector('#kotoba-manga-vn > div:nth-child(2)');
    return { n: sp.length, first: sp[0] && sp[0].getBoundingClientRect().toJSON(), color: sp[0] && getComputedStyle(sp[0]).color, strip: st && getComputedStyle(st).display !== 'none' ? { top: st.getBoundingClientRect().top, h: st.getBoundingClientRect().height, text: st.textContent } : null }; }); if (pg.n) break; await sleep(300); }
  ok(pg.n === hits.length, 'the shared tab gets the invisible characters too', pg.n + ' characters');
  ok(pg.first && Math.abs(pg.first.left - 130) < 25 && Math.abs(pg.first.top - 530) < 25 && pg.color === 'rgba(0, 0, 0, 0)', 'they sit over the text in the video', pg.first && `x=${pg.first.left.toFixed(0)} y=${pg.first.top.toFixed(0)}`);
  ok(await vp.$$eval('#kotoba-manga-vn > div:nth-child(3) > div', d => d.length > 2 && d.every(x => /border/.test(x.style.cssText))), 'faint outlines around the words it read');
  ok(pg.strip && pg.strip.top >= 685 && pg.strip.h <= 22 && pg.strip.text.length > 3, 'thin strip with the line just under the text box', JSON.stringify(pg.strip));
  // hover a character in the video → the card opens beside the box, never over it
  const vsp = await vp.$('#kotoba-manga-vn > div:first-child > span[style*="cursor"]');
  const vb = await vsp.boundingBox();
  await vp.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2); await sleep(1500);
  const vcard = await vp.evaluate(() => { const c = document.querySelector('#kotoba-manga-vn-ui').shadowRoot.querySelector('.card'); return c && !c.hidden ? { r: c.getBoundingClientRect().toJSON(), t: c.innerText.split('\n')[0] } : null; });
  ok(!!vcard && /先輩|何/.test(vcard.t), 'hovering the text in the video opens the dictionary card there', vcard && vcard.t);
  ok(!!vcard && (vcard.r.top >= 707 || vcard.r.bottom <= 505), 'the card does not cover the text box or the strip', vcard && `top=${vcard.r.top.toFixed(0)} bottom=${vcard.r.bottom.toFixed(0)}`);
  await vp.screenshot({ path: T + 'shot_vn_card.png' });
  // clicking a character pins the card and doesn't reach the video player
  await vp.mouse.click(vb.x + vb.width / 2, vb.y + vb.height / 2); await sleep(300);
  ok(await vp.evaluate(() => window.__clicks === 0), 'clicking a character does not reach the player');
  // B: breakdown beside the box
  await vp.keyboard.press('Shift+B');
  let vbd = null;
  for (let i = 0; i < 30; i++) { await sleep(300); vbd = await vp.evaluate(() => { const b = document.querySelector('#kotoba-manga-vn-ui').shadowRoot.querySelector('.bd'); return b && !b.hidden ? { t: b.innerText, r: b.getBoundingClientRect().toJSON() } : null; }); if (vbd && /Senpai/.test(vbd.t)) break; }
  ok(vbd && /Senpai, what are you doing/.test(vbd.t) && (vbd.r.bottom <= 505 || vbd.r.top >= 685), 'B shows the breakdown on the page, beside the box', vbd && vbd.t.slice(0, 40));
  await vp.screenshot({ path: T + 'shot_vn_bd.png' });
  await vp.keyboard.press('Escape'); await sleep(200);
  ok(await vp.evaluate(() => document.querySelector('#kotoba-manga-vn-ui').shadowRoot.querySelector('.bd').hidden), 'Esc closes it');
  // 1.27.0: Shift+V = only the English, on the page and in the Game window
  { const n = bdAsked.length; await vp.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2); await vp.keyboard.press('Shift+V'); let x = null;
    for (let i = 0; i < 40; i++) { await sleep(150); x = await vp.evaluate(() => { const b = document.querySelector('#kotoba-manga-vn-ui').shadowRoot.querySelector('.km-qtr'); return b && !b.hidden ? { t: b.innerText, r: b.getBoundingClientRect().toJSON() } : null; }); if (x && /Senpai/.test(x.t)) break; }
    ok(x && x.t.trim() === 'Senpai, what are you doing?' && (x.r.bottom <= 505 || x.r.top >= 685), 'Shift+V on the page: only the English, beside the box', JSON.stringify(x));
    ok(bdAsked.length === n, 'this sentence was broken down already: nothing asked');
    await vp.screenshot({ path: T + 'shot_vn_quick.png' }); await vp.keyboard.press('Escape'); await sleep(150); }
  await vp.mouse.click(5, 300); await sleep(200);
  await page.bringToFront();
  await page.keyboard.press('Shift+V'); { let t = ''; for (let i = 0; i < 40; i++) { await sleep(150); t = await page.$eval('.km-qtr', b => (b.hidden ? '' : b.innerText)); if (/Senpai/.test(t)) break; }
    ok(t.trim() === 'Senpai, what are you doing?', 'Shift+V in the Game window', t); await page.screenshot({ path: T + 'shot_watch_quick.png' }); await page.keyboard.press('Shift+V'); }

  // hover a content word on the layer → dictionary card in the panel
  const w = await page.$('#hits span.w');
  const wb = await w.boundingBox();
  await page.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2); await sleep(1500);
  const card = await page.$eval('#dict', e => e.innerText).catch(() => '');
  ok(/Known|Learning/.test(card), 'hovering a character opens the dictionary card', card.split('\n')[0]);
  ok(await page.$$eval('#hits span.hot', s => s.length) > 0, 'hovered word is highlighted');
  await page.screenshot({ path: T + 'shot_watch_card.png' });

  // Add to Anki
  await page.click('#dict .btn.anki');
  for (let i = 0; i < 40 && !anki.notes.length; i++) await sleep(250);
  await sleep(500);
  const n = anki.notes[0];
  ok(!!n, 'Add to Anki made a note', n ? n.modelName + ' → ' + n.deckName : anki.actions.join(','));
  ok(anki.notes.length === 1 && !n.fields.Audio, 'line without voice: no audio, no listening card', anki.notes.map(x => x.modelName).join(','));
  ok(/no voice/.test(await page.$eval('#ankiBar', e => e.textContent)), 'card bar says listening was skipped', await page.$eval('#ankiBar', e => e.textContent));
  ok(await page.$eval('#btnAudio', b => !b.hidden && b.disabled && /no voice/.test(b.textContent)), 'audio button: no voice');
  if (n) {
    ok(/\{\{c1::/.test(n.fields.Text), 'note has the cloze', n.fields.Text.slice(0, 80));
    ok(/<img src="kotobamine_/.test(n.fields.Picture) && anki.media.some(m => /\.jpg$/.test(m[0])), 'picture of the game is on the card');
    ok(n.tags.includes('km-game'), 'tagged km-game');
  }
  ok(/Added/.test(await page.$eval('#dict .btn.anki', b => b.textContent)), 'button says added');
  await page.click('#dict .btn.anki'); await sleep(1500);
  ok(/Already in Anki/.test(await page.$eval('#dict .btn.anki', b => b.textContent)), 'second add warns it is a duplicate');

  // breakdown (B)
  await page.mouse.move(5, 5); await page.keyboard.press('Shift+B');
  for (let i = 0; i < 30; i++) { await sleep(300); if (/Senpai/.test(await page.$eval('#bd', e => e.innerText))) break; }
  ok(/Senpai, what are you doing/.test(await page.$eval('#bd', e => e.innerText)), 'breakdown shows');
  ok(await page.$$eval('#bd details.bd-form', d => d.length === 1 && /Te-form/.test(d[0].textContent) && !d[0].open), 'grammar form dropdown (closed) under the note');
  await page.screenshot({ path: T + 'shot_watch_bd.png' });
  // add anyway, now with the breakdown: furigana + pitch colours like Kotoba Mine's own cards
  await page.click('#dict .btn.anki');
  for (let i = 0; i < 40 && anki.notes.length < 2; i++) await sleep(250);
  const n2 = anki.notes[1];
  ok(!!n2, 'add anyway makes a second note');
  if (n2) {
    ok(/<ruby>先輩<rt>せんぱい<\/rt><\/ruby>/.test(n2.fields.Text) && /class="pa-/.test(n2.fields.Text), 'sentence has furigana and pitch colours', n2.fields.Text.slice(0, 120));
    ok(/<ruby>/.test(n2.fields.Breakdown) && /km-bd/.test(n2.fields.Breakdown), 'breakdown on the card has furigana', n2.fields.Breakdown.slice(0, 120));
    ok(/class="km-form"/.test(n2.fields.Breakdown), 'card breakdown has the grammar form dropdown');
  }

  // the game moves on: new text is read on its own, the old line goes to Earlier lines
  await page.evaluate(() => { __game.lines = ['ここは暗い。']; setTimeout(() => __voice(1.5), 400); });
  let hist = 0, tops2 = [];
  for (let i = 0; i < 40; i++) { await sleep(500); hist = await page.$$eval('#hist li', l => l.length); if (hist) break; }
  tops2 = await page.$$eval('#hits span', s => [...new Set(s.map(x => x.style.top))]);
  ok(hist === 1, 'new text is read when the box changes', 'history ' + hist);
  ok(tops2.length === 1, 'one line now', tops2.join(' '));
  ok(await page.$eval('#bd', e => e.innerText.trim() === ''), 'breakdown cleared for the new line');

  // ---- line audio: the voice of this line, cut from the shared tab's sound ----
  await sleep(2500);
  const snd = await page.evaluate(() => ({ btn: $('#btnAudio').textContent, dis: $('#btnAudio').disabled, prev: !!lineSound(W.history[0]),
    all: (() => { S.vnAudio = 'all'; const x = lineSound(W.history[0]); S.vnAudio = 'voice'; return x ? x[0].length / x[1] : 0; })() }));
  const secs = parseFloat((snd.btn.match(/([\d.]+) s/) || [])[1]);
  ok(!snd.dis && secs > 1.6 && secs < 2.6, 'voiced line found, trimmed to the voice', snd.btn);
  ok(!snd.prev, 'the line before (no voice) stays without audio');
  ok(snd.all > 0.5, '"whole stretch" setting keeps that line\'s sound anyway', snd.all.toFixed(1) + ' s');
  // ＋ Line: whole line clozed, with the voice → Listening cloze too, and the line before as context
  let nn = anki.notes.length;
  await page.click('#btnLineCard');
  for (let i = 0; i < 40 && anki.notes.length < nn + 2; i++) await sleep(250);
  await sleep(300);
  const made = anki.notes.slice(nn);
  ok(made.length === 2 && made.some(x => /Listening Cloze/.test(x.modelName)), '＋ Line makes sentence + listening cloze cards', made.map(x => x.modelName).join(', '));
  const lc = made[0];
  if (lc) {
    ok(/^\[sound:kotobamine_\d+\.mp3\]$/.test(lc.fields.Audio) && anki.media.some(m => /\d\.mp3$/.test(m[0])), 'card has the line audio as MP3', lc.fields.Audio);
    ok(/class="km-ctx"/.test(lc.fields.Text) && /<br>\{\{c1::/.test(lc.fields.Text) && /\}\}$/.test(lc.fields.Text), 'line before is on the card, whole line clozed', lc.fields.Text.replace(/<rt>.*?<\/rt>/g, '').replace(/<[^>]+>/g, '').slice(0, 80));
  }
  ok(/2 cards: whole sentence/.test(await page.$eval('#ankiBar', e => e.textContent)), 'card bar says what was made', await page.$eval('#ankiBar', e => e.textContent));
  // Undo + Open in Anki
  await page.click('#ankiBar button:text("Open in Anki")'); await sleep(500);
  ok(anki.browsed.some(q => /^nid:\d+$/.test(q)), 'Open in Anki shows the note', anki.browsed.join());
  await page.click('#ankiBar button:text("Undo")'); await sleep(800);
  ok(anki.deleted.length === 2 && /Removed 2 cards/.test(await page.$eval('#ankiBar', e => e.textContent)), 'Undo deletes the cards it made', anki.deleted.join());
  // breakdown of this line says 先輩 is read differently → fix bar; Fix this line saves it in Kotoba Mine
  bdR = '先輩=せんばい';
  await page.evaluate(() => BDC.clear()); // breakdowns are kept per sentence; ask again
  await page.mouse.move(5, 5); await page.keyboard.press('Shift+B');
  for (let i = 0; i < 30; i++) { await sleep(300); if (await page.$('#bd .fixbar')) break; }
  { const q = (bdAsked[bdAsked.length - 1] || '').replace(/\\n/g, '\n'), tgt = (q.match(/TARGET: ([^"\n]*)/) || [])[1];
    ok(tgt === '先輩、何してるの？' && /Previous lines: 先輩、何してるの？/.test(q), 'breakdown is for the one sentence, the one before as context', tgt); }
  ok(!!await page.$('#bd .fixbar'), 'reading mismatch shows the fix bar', await page.$eval('#bd', e => e.innerText.slice(0, 80)));
  if (await page.$('#bd .fixbar')) {
    await page.click('#bd .fixbar button.main'); await sleep(1000);
    const fx = await kmSW.evaluate(async () => (await chrome.storage.local.get('wordFixes')).wordFixes);
    const lineText = await page.evaluate(() => W.cur.text);
    ok(fx && fx.lines && fx.lines[lineText] && fx.lines[lineText]['先輩'].reading === 'せんばい', 'fix saved to Kotoba Mine for this line');
    ok(/<rt>せんばい<\/rt>/.test(await page.$eval('#line', e => e.innerHTML)) && !await page.$('#bd .fixbar'), 'furigana now shows the fixed reading');
  }
  bdR = 'none';
  // chunk ＋ (second chunk: 何してるの？) → card with the chunk clozed and its meaning as the hint
  nn = anki.notes.length;
  const plus = await page.$$('#bd .mk');
  ok(plus.length === 2, 'each breakdown chunk has a ＋');
  if (plus[1]) await plus[1].click();
  for (let i = 0; i < 40 && anki.notes.length < nn + 1; i++) await sleep(250);
  await sleep(1500);
  const ch = anki.notes[nn];
  ok(ch && ch.fields.Word === '何してるの' && /\{\{c1::何[^？]*::what are you doing\?\}\}？/.test(ch.fields.Text.replace(/<rt>.*?<\/rt>/g, '').replace(/<[^>]+>/g, '')), 'chunk card clozes the chunk with its meaning', ch ? ch.fields.Word + ' | ' + ch.fields.Text.replace(/<[^>]+>/g, '').slice(-60) : '');
  // 🃏 Cards menu: same types/decks as Kotoba Mine
  await page.click('#btnCards');
  for (let i = 0; i < 20 && !(await page.$('#cardsList .ct-row')); i++) await sleep(250);
  const rows = await page.$$eval('#cardsList .ct-row', r => r.map(x => x.textContent.trim()));
  ok(rows.length >= 6 && rows.some(t => /Word recognition/.test(t)), 'Cards menu lists the card types', rows.length + ' types');
  await page.screenshot({ path: T + 'shot_watch_cards.png' });
  await page.$$eval('#cardsList .ct-row', r => { const row = r.find(x => /Word recognition/.test(x.textContent)); row.querySelector('input[type=checkbox]').click(); const d = row.querySelector('.ct-deck'); d.value = 'Games::Words'; d.dispatchEvent(new Event('change')); });
  await sleep(600);
  const kst = await kmSW.evaluate(async () => (await chrome.storage.local.get('settings')).settings);
  ok(kst.ct_word === true && kst.ctDeck_word === 'Games::Words', 'changing a type there saves it in Kotoba Mine', JSON.stringify({ w: kst.ct_word, d: kst.ctDeck_word }));
  await page.keyboard.press('Escape'); await sleep(200);
  ok(await page.$eval('#cardsMenu', m => m.hidden), 'Esc closes the Cards menu');
  // turn Word recognition back off so later cards stay the same
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings; s.ct_word = false; await chrome.storage.local.set({ settings: s }); });
  await page.screenshot({ path: T + 'shot_watch_audio.png' });
  // narrow window (game on the other side): the Cards menu stays on screen and shrinks
  await page.setViewportSize({ width: 520, height: 800 }); await sleep(300);
  await page.click('#btnCards');
  for (let i = 0; i < 20 && !(await page.$('#cardsList .ct-row')); i++) await sleep(250);
  const mr = await page.$eval('#cardsMenu', m => { const r = m.getBoundingClientRect(); const d = [...m.querySelectorAll('.ct-deck')].map(x => x.getBoundingClientRect()); return { l: r.left, r: r.right, deckR: Math.max(...d.map(x => x.right)), deckL: Math.min(...d.map(x => x.left)) }; });
  ok(mr.l >= 0 && mr.r <= 520 && mr.deckR <= mr.r && mr.deckL >= mr.l, 'Cards menu fits a narrow window', JSON.stringify(mr));
  await page.screenshot({ path: T + 'shot_watch_cards_narrow.png' });
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 900 }); await sleep(300);
  // hide the picture (I / button): the line text below is what you hover then
  await page.mouse.move(5, 5); await page.keyboard.press('Shift+I'); await sleep(600);
  const hp = await page.evaluate(() => ({ lens: getComputedStyle($('#lens')).display, btn: $('#btnPic').textContent, words: document.querySelectorAll('#line .w').length }));
  const hs = await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.vnShowPic);
  ok(hp.lens === 'none' && hp.btn === 'Show picture' && hp.words > 0 && hs === false, 'I hides the picture (saved), line words still hoverable', JSON.stringify(hp));
  await page.screenshot({ path: T + 'shot_watch_nopic.png' });
  await page.click('#btnPic'); await sleep(600);
  ok(await page.evaluate(() => getComputedStyle($('#lens')).display !== 'none' && $('#btnPic').textContent === 'Hide picture'), 'the button shows it again');
  // "hold Shift" setting: hovering alone does nothing, Shift over the word opens it
  await mgSW.evaluate(async () => { const { settings = {} } = await chrome.storage.sync.get('settings'); await chrome.storage.sync.set({ settings: { ...settings, vnHover: 'shift' } }); });
  await sleep(600);
  await page.evaluate(() => { unpin(); Card.hide(); $('#dict').textContent = ''; });
  const lw = await (await page.$('#line .w[data-wi]')).boundingBox();
  await page.mouse.move(5, 5); await page.mouse.move(lw.x + lw.width / 2, lw.y + lw.height / 2, { steps: 3 }); await sleep(700);
  const noCard = await page.$eval('#dict', e => e.innerText.trim() === '');
  await page.keyboard.down('Shift'); await sleep(700); await page.keyboard.up('Shift');
  const shCard = await page.$eval('#dict', e => e.innerText.trim().length > 0);
  ok(noCard && shCard, 'hold-Shift setting: hover alone does nothing, Shift opens the card', JSON.stringify({ noCard, shCard }));
  await mgSW.evaluate(async () => { const { settings = {} } = await chrome.storage.sync.get('settings'); await chrome.storage.sync.set({ settings: { ...settings, vnHover: 'hover' } }); });
  await sleep(600);
  // ← / →: older lines come back with their picture, words and breakdown; ↑ = breakdown
  await page.mouse.move(5, 5);
  await page.keyboard.press('ArrowLeft'); await sleep(300);
  const back = await page.evaluate(() => ({ pos: document.querySelector('#pos').textContent, line: document.querySelector('#line').textContent, bd: document.querySelector('#bd').innerText, hits: document.querySelectorAll('#hits span').length,
    px: (() => { const g = document.querySelector('#lensCv').getContext('2d'); const d = g.getImageData(0, 0, 1100, 180).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200) n++; return n; })() }));
  ok(back.pos === '1 back' && /Senpai/.test(back.bd) && back.hits > 9, '← shows the previous line with its breakdown and hover layer', JSON.stringify({ pos: back.pos, hits: back.hits }));
  await page.screenshot({ path: T + 'shot_watch_back.png' });
  // (the fake OCR model reads every picture the same, so hand the page a new line directly)
  await page.evaluate(() => { W.paused = true; setLine({ text: '新しい行です', chars: [], w: 10, h: 10, words: null }); });
  const kept = await page.evaluate(() => ({ pos: document.querySelector('#pos').textContent, view: W.view.text }));
  ok(kept.pos === '2 back' && kept.view !== '新しい行です', 'a new line while looking back keeps your place', JSON.stringify(kept));
  await page.evaluate(() => { W.paused = false; });
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await sleep(300);
  ok(await page.$eval('#pos', e => e.textContent) === 'Live', '→ goes back to the live line');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp');
  for (let i = 0; i < 20; i++) { await sleep(300); if (/Senpai/.test(await page.$eval('#bd', e => e.innerText))) break; }
  ok(/Senpai/.test(await page.$eval('#bd', e => e.innerText)), '↑ opens the breakdown');
  await page.keyboard.press('ArrowRight');
  // empty box clears the text
  await page.evaluate(() => { __game.lines = []; });
  let cleared = false;
  for (let i = 0; i < 20 && !cleared; i++) { await sleep(400); cleared = await page.$$eval('#hits span', s => s.length === 0); }
  ok(cleared, 'empty text box clears the layer');
  // a blinking ▼ (VN "next" mark) must not keep re-reading the box
  await page.evaluate(() => { __game.lines = ['先輩、何してるの？']; __game.blink = true; });
  await sleep(3000);
  const r0 = await page.evaluate(() => W.reads);
  await sleep(5000);
  const r1 = await page.evaluate(() => W.reads);
  ok(r1 - r0 <= 1, 'blinking next-page mark does not keep re-reading', `${r1 - r0} reads in 5 s`);

  // ---- sound switch: Manual (● Rec / ■ Stop, M) and Off ----
  await page.selectOption('#recMode', 'manual'); await sleep(300);
  ok(await page.$eval('#btnRec', b => !b.hidden && b.textContent === '● Rec') && await page.$eval('#btnAudio', b => /not recorded/.test(b.textContent)), 'Manual: Rec button, no audio until you record');
  await page.mouse.move(5, 5);
  await page.evaluate(() => __voice(1.2)); await page.keyboard.press('Shift+M'); await sleep(1500);
  ok(/■ Stop/.test(await page.$eval('#btnRec', b => b.textContent)), 'M starts recording');
  await page.keyboard.press('Shift+M'); await sleep(300);
  const man = await page.$eval('#btnAudio', b => b.textContent);
  const mSecs = parseFloat((man.match(/([\d.]+) s/) || [])[1]);
  ok(mSecs > 1.2 && mSecs < 2.2, 'M again stops: that recording is the line\'s audio', man);
  ok(await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.vnRec) === 'manual', 'the choice is saved');
  await page.selectOption('#recMode', 'off'); await sleep(300);
  ok(await page.$eval('#btnAudio', b => b.hidden) && await page.$eval('#btnRec', b => b.hidden), 'Off: no line audio');
  await page.selectOption('#recMode', 'auto'); await sleep(300);

  // ---- Add to Anki from the card on the shared tab ----
  for (const x of anki.notes) x.deleted = true;
  let nv = anki.notes.length;
  await vp.bringToFront(); await sleep(300);
  const vsp2 = await vp.$('#kotoba-manga-vn > div:first-child > span[style*="cursor"]');
  const vb2 = await vsp2.boundingBox();
  await vp.mouse.move(vb2.x + vb2.width / 2, vb2.y + vb2.height / 2); await sleep(1500);
  await vp.evaluate(() => document.querySelector('#kotoba-manga-vn-ui').shadowRoot.querySelector('.card .btn.anki').click());
  for (let i = 0; i < 40 && anki.notes.length <= nv; i++) await sleep(250);
  ok(anki.notes.length > nv && anki.notes[nv].tags.includes('km-game'), '＋ Anki on the shared tab makes the card', anki.notes[nv] && anki.notes[nv].fields.Word);
  // the video gets smaller (theater mode, window resized): the layer follows and the Game window reads the new place
  await vp.evaluate(() => { const v = document.getElementById('v'); v.style.width = '640px'; v.style.height = '360px'; });
  await sleep(1500);
  const geo = await page.evaluate(() => ({ ...W.box }));
  const vfirst = await vp.evaluate(() => { const s = document.querySelector('#kotoba-manga-vn > div:first-child'); return s.getBoundingClientRect().toJSON(); });
  ok(Math.abs(geo.w - 550) < 4 && Math.abs(geo.x - 45) < 3, 'the Game window follows the box when the video resizes', JSON.stringify({ x: Math.round(geo.x), w: Math.round(geo.w) }));
  ok(Math.abs(vfirst.left - 45) < 3 && Math.abs(vfirst.width - 550) < 4, 'the layer on the page follows the video', JSON.stringify({ x: Math.round(vfirst.left), w: Math.round(vfirst.width) }));
  // no capture handle (tab open before Kotoba Manga was reloaded): found by the shape of the shared picture
  const vnTabId = await page.evaluate(() => OV.tab);
  const found = await page.evaluate(async () => { MediaStreamTrack.prototype.getCaptureHandle = () => null; await findTab(); return OV.tab; });
  ok(found === vnTabId && found != null, 'without a capture handle the tab is found by its shape', String(found));
  // 🔗 Page: pick the tab by hand
  await page.bringToFront();
  await page.evaluate(() => { tabOff(); });
  ok(await page.$eval('#btnTab', b => !b.hidden && b.textContent === '🔗 Page'), '🔗 Page shows the layer is off');
  await page.click('#btnTab');
  for (let i = 0; i < 20 && !(await page.$('#tabList .tabItem')); i++) await sleep(200);
  await page.click('#tabList .tabItem:text("Playthrough")'); await sleep(800);
  ok(await page.evaluate(() => OV.tab) === vnTabId && await page.$eval('#btnTab', b => b.textContent === '🔗 On page'), 'picking the tab from 🔗 Page puts the layer on it');
  ok(!vpLog.length, 'no errors on the shared tab', vpLog.join(' | '));
  await page.bringToFront();
  // settings section
  await pop.goto(`chrome-extension://${KMG_ID}/popup.html?full=1#game`); await sleep(800);
  ok(await pop.$eval('#vnSeg', e => e.value === '10'), 'Game window settings in the popup');
  ok(await pop.$eval('#vnAudio', e => e.value === 'voice') && await pop.$eval('#vnCtxBefore', e => e.value === '1'), 'audio + context settings in the popup');
  for (let i = 0; i < 20 && !(await pop.$('#cardTypes .ct-row')); i++) await sleep(250);
  ok(await pop.$$eval('#cardTypes .ct-row', r => r.length >= 6), 'popup has the Cards section');
  ok(await pop.$eval('#vnShowPic', e => e.checked), 'picture toggle in the popup too');
  ok(await pop.$eval('#vnHover', e => e.value === 'hover'), 'hover / hold Shift setting in the popup');
  ok(await pop.$eval('#vnOutline', e => e.value === 'on'), 'outline setting in the popup');
  ok(await pop.$eval('#vnRec', e => e.value === 'auto') && await pop.$eval('#vnStrip', e => e.value === 'on') && await pop.$eval('#vnOverlay', e => e.checked), 'line audio, strip and shared-tab settings in the popup');
  await pop.screenshot({ path: T + 'shot_watch_settings.png', fullPage: true });
  // 1.10.0: lines read + look-ups reach Kotoba Mine's immersion tracker (batched every 10 s)
  let tr = {};
  for (let i = 0; i < 30 && !(tr.manga && tr.manga.lines); i++) { await sleep(500); tr = await kmSW.evaluate(async () => { await Tracker.flush(); return ((await chrome.storage.local.get('track')).track || {})[Tracker.day()] || {}; }); }
  ok(tr.manga && tr.manga.lines >= 2, 'game lines read counted in the Kotoba Mine tracker', JSON.stringify(tr.manga));
  ok(!log.length, 'no page errors', log.join(' | '));
  await ctx.close(); hubSrv.close(); ankiSrv.close(); vnSrv.close();
  // one picture of every state, to look at before a PR (UI.md)
  const shots = ['read', 'card', 'bd', 'cards', 'cards_narrow', 'nopic', 'audio', 'back'].map(n => T + 'shot_watch_' + n + '.png').concat([T + 'shot_vn_card.png', T + 'shot_vn_bd.png']);
  console.log('contact sheet:', await require('./sheet').sheet(T + 'sheet_watch.png', shots, { title: 'Kotoba Manga · Game window and page layer' }));
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
