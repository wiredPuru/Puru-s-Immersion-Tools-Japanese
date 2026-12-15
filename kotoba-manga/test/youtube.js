// YouTube (1.11.0): a fake YouTube watch page (routed www.youtube.com) with only auto-generated Japanese
// captions that come back empty without the player's own token → yt.js asks the player to load them.
// Our line over the video, YouTube's captions hidden, word colours + furigana, hover card (video waits),
// Q → Kotoba Mine card with the line's audio (kept while it played) + picture, a line never heard → replayed,
// A / D / S keys, the 字 button. Run: node kotoba-manga/test/youtube.js
const fs = require('fs'), path = require('path'), http = require('http'), { execSync } = require('child_process');
const { KM, KMG, T, KMG_ID, REPO, hub, launch, sleep } = require('./env');
let fails = 0;
const ok = (cond, name, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };
const VID = '/tmp/kmg_yt.webm';
if (!fs.existsSync(VID)) execSync(`ffmpeg -loglevel error -y -f lavfi -i "color=c=0x334455:s=320x180:d=12:r=10" -f lavfi -i "sine=f=330:r=48000:d=12" -t 12 -c:v libvpx -b:v 50k -c:a libopus -b:a 32k ${VID}`);

const anki = { notes: [], media: [] };
function ankiServer() {
  return new Promise(r => {
    const srv = http.createServer((req, res) => {
      let b = ''; req.on('data', c => b += c); req.on('end', () => {
        res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.end('{}'); return; }
        const j = JSON.parse(b), p = j.params || {}; let result = null;
        if (j.action === 'modelNames') result = []; else if (j.action === 'deckNames') result = ['Default', 'Kotoba Mine'];
        else if (j.action === 'findNotes') result = [];
        else if (j.action === 'storeMediaFile') { anki.media.push([p.filename, p.data.length]); result = p.filename; }
        else if (j.action === 'addNote') { anki.notes.push(p.note); result = 1000 + anki.notes.length; }
        res.end(JSON.stringify({ result, error: null }));
      });
    }).listen(8765, '127.0.0.1', () => r(srv));
  });
}
const LINES = [[1.0, 3.6, '先輩、何してるの？'], [4.0, 6.6, '猫が好きです。'], [8.0, 10.6, '明日は雨かな。']];
// auto-generated captions as YouTube sends them (json3, an "append" event in between)
const JSON3 = JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 12000, id: 1, wpWinPosId: 1, wsWinStyleId: 1 },
  ...LINES.flatMap(([a, b, t], i) => [{ tStartMs: a * 1000, dDurationMs: (b - a) * 1000 + 800, wWinId: 1, segs: [{ utf8: t.slice(0, 2) }, { utf8: t.slice(2), tOffsetMs: 300 }] }, { tStartMs: b * 1000, dDurationMs: 50, wWinId: 1, aAppend: 1, segs: [{ utf8: '\n' }] }])] });
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>テスト動画 - YouTube</title><style>body{margin:0;background:#0f0f0f}#movie_player{position:relative;width:960px;height:540px;margin:20px}
video{width:100%;height:100%;background:#000}.ytp-right-controls{position:absolute;right:8px;bottom:6px;height:40px;display:flex}.ytp-button{width:40px;height:40px;background:none;border:0}
.ytp-caption-window-container{position:absolute;left:0;right:0;bottom:60px;text-align:center;color:#fff;font:24px sans-serif}</style></head><body>
<div id="movie_player"><video class="html5-main-video" src="/fake.webm" autoplay></video><div class="ytp-caption-window-container">YT caption</div><div class="ytp-right-controls"><button class="ytp-button">⚙</button></div></div>
<script>
window.ytInitialPlayerResponse = { videoDetails: { videoId: 'abc123', title: 'テスト動画' }, captions: { playerCaptionsTracklistRenderer: {
  captionTracks: [{ baseUrl: '/api/timedtext?v=abc123&lang=en', languageCode: 'en', name: { simpleText: 'English' }, isTranslatable: true },
                  { baseUrl: '/api/timedtext?v=abc123&lang=ja&kind=asr', languageCode: 'ja', kind: 'asr', name: { simpleText: 'Japanese (auto-generated)' }, isTranslatable: true }],
  translationLanguages: [{ languageCode: 'ja' }] } } };
const mp = document.getElementById('movie_player'); window.__loads = [];
mp.getPlayerResponse = () => window.ytInitialPlayerResponse; mp.loadModule = () => {};
mp.setOption = (a, b, t) => { __loads.push(t); fetch('/api/timedtext?v=abc123&lang=' + t.languageCode + (t.kind ? '&kind=' + t.kind : '') + '&pot=token&fmt=json3&c=WEB'); };
</script></body></html>`;

(async () => {
  const hubSrv = await hub(), ankiSrv = await ankiServer();
  const ctx = await launch([KM, KMG], { viewport: { width: 1100, height: 700 }, args: ['--autoplay-policy=no-user-gesture-required'] });
  const plain = [];
  await ctx.route('https://www.youtube.com/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/watch') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE });
    if (u.pathname === '/fake.webm') { // with byte ranges, so the video can seek
      const all = fs.readFileSync(VID), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '');
      if (!m) return r.fulfill({ status: 200, contentType: 'video/webm', body: all, headers: { 'accept-ranges': 'bytes' } });
      const a = +m[1], b = m[2] ? +m[2] : all.length - 1;
      return r.fulfill({ status: 206, contentType: 'video/webm', body: all.subarray(a, b + 1), headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${all.length}` } });
    }
    if (u.pathname === '/api/timedtext') { if (!u.searchParams.get('pot')) { plain.push(u.search); return r.fulfill({ status: 200, contentType: 'text/plain', body: '' }); } return r.fulfill({ status: 200, contentType: 'application/json', body: JSON3 }); }
    return r.fulfill({ status: 404, body: '' });
  });
  const bdAsked = [];
  await ctx.route('https://api.anthropic.com/**', r => { try { bdAsked.push(JSON.stringify(JSON.parse(r.request().postData()).messages)); } catch {} return r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ content: [{ type: 'text', text: 'T: Senpai, what are you doing?\nL: Senior, what doing?\n#1 先輩、\n#2 senpai (older student)\n#3\n#1 何してるの？\n#2 what are you doing?\n#3 casual question, te-form + いる\nN: Friendly tone.' }], stop_reason: 'end_turn' }) }); });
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
  await mgSW.evaluate(async () => chrome.storage.sync.set({ settings: { hub: 'http://127.0.0.1:8899', vnCtxBefore: 1, vnCtxAfter: 0 } }));
  await p0.close();

  const yt = await ctx.newPage(); const errs = [];
  yt.on('pageerror', e => errs.push(e.message)); yt.on('console', m => { if (/error|warn/i.test(m.type()) || /Kotoba/.test(m.text())) console.log('  console:', m.type(), m.text().slice(0, 200)); });
  await yt.goto('https://www.youtube.com/watch?v=abc123');
  await yt.bringToFront();
  const line = () => yt.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'); const l = h && h.shadowRoot.querySelector('.line'); return l && !l.hidden ? l.textContent : ''; });
  let txt = '';
  for (let i = 0; i < 40 && !/先輩/.test(txt); i++) { await sleep(250); txt = await line(); }
  for (let i = 0; i < 20; i++) { if (await yt.evaluate(() => !!document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.line .w'))) break; await sleep(250); }
  ok(/先輩、何してるの？/.test(txt.replace(/せんぱい|なに/g, '')), 'our line shows over the video at its time', txt);
  const st = await yt.evaluate(() => ({ how: (document.getElementById('kotoba-manga-yt') || {dataset:{}}).dataset.track || '', loads: __loads, ytHidden: getComputedStyle(document.querySelector('.ytp-caption-window-container')).display === 'none' }));
  ok(/auto-generated/.test(st.how), 'auto-generated Japanese picked (no human Japanese, English not used)', st.how);
  ok(plain.length >= 1 && st.loads.length === 1 && st.loads[0].languageCode === 'ja' && st.loads[0].kind === 'asr', 'empty plain request → the player was asked to load them, its download was used', JSON.stringify(st.loads));
  ok(st.ytHidden, "YouTube's own captions are hidden while ours show");
  for (let i = 0; i < 20 && !await yt.evaluate(() => /st-/.test(document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.line').innerHTML)); i++) await sleep(250);
  const words = await yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.line .w')].map(s => ({ t: s.textContent, c: s.className, ruby: !!s.querySelector('ruby') })));
  const senpai = words.find(w => /先輩/.test(w.t)), nani = words.find(w => /何/.test(w.t));
  ok(senpai && !/st-new/.test(senpai.c) && !senpai.ruby, 'known word: no underline, no furigana', JSON.stringify(senpai));
  ok(nani && (/st-new/.test(nani.c) || nani.ruby), 'new word: underline / furigana', JSON.stringify(nani));
  await yt.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 1.2; });
  // pitch colours (Kotoba Mine's pitch data): all words, words you don't know, off
  const pas = () => yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.line .w')].map(s => s.textContent.replace(/[ぁ-ゖ]+(?=[^ぁ-ゖ]|$)/g, m => m) + ':' + ((s.className.match(/pa-\w+/) || [''])[0]) + ':' + getComputedStyle(s).color).join(' '));
  let pa = '';
  for (let i = 0; i < 20 && !/pa-/.test(pa); i++) { await sleep(250); pa = await pas(); }
  ok(/先輩[^ ]*:pa-heiban:rgb\(76, 157, 255\)/.test(pa), 'pitch colours on by default: 先輩 is blue (heiban)', pa);
  const setYt = patch => mgSW.evaluate(async p => { const s = (await chrome.storage.sync.get('settings')).settings || {}; await chrome.storage.sync.set({ settings: { ...s, ...p } }); }, patch);
  await setYt({ ytPitch: 'new' }); await sleep(600); pa = await pas();
  ok(/先輩[^ ]*::/.test(pa) && /pa-/.test(pa), "'Words you don't know': known 先輩 loses its colour, new words keep theirs", pa);
  await setYt({ ytPitch: 'off' }); await sleep(600); pa = await pas();
  ok(!/pa-/.test(pa), 'Off: no pitch colours', pa);
  await setYt({ ytPitch: 'all' }); await sleep(600);
  await yt.screenshot({ path: T + 'shot_yt_line.png' });

  // hover a word: the card opens, the video waits
  await yt.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 1.2; });
  const spanOf = re => yt.evaluate(re => { const s = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.line .w.content')].find(x => new RegExp(re).test(x.textContent)); return !!s; }, re);
  for (let i = 0; i < 20 && !await spanOf('何'); i++) await sleep(200);
  const box = await yt.evaluate(() => { const s = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.line .w.content')].find(x => /何/.test(x.textContent)); const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await yt.evaluate(() => document.querySelector('video').play());
  await yt.mouse.move(box.x - 3, box.y); await yt.mouse.move(box.x, box.y); await sleep(1200);
  const card = await yt.evaluate(() => { const c = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card'); return c && !c.hidden ? c.innerText : ''; });
  ok(/何/.test(card), 'hover a word → Kotoba Mine card', card.slice(0, 80).replace(/\n/g, ' '));
  ok(await yt.evaluate(() => document.querySelector('video').paused), 'the video waits while you read');
  await yt.screenshot({ path: T + 'shot_yt_card.png' });
  const ov = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot; const a = r.querySelector('.line').getBoundingClientRect(), b = r.querySelector('.card').getBoundingClientRect(); return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top); });
  ok(!ov, 'the card does not cover the line');

  // Q: card with the line's audio (it played from the start) + picture
  await yt.keyboard.press('q');
  for (let i = 0; i < 60 && !anki.notes.length; i++) await sleep(250);
  const n = anki.notes[0];
  ok(!!n, 'Q made a Kotoba Mine card', n ? n.modelName + ' → ' + n.deckName : '');
  if (n) {
    ok(/\[sound:/.test(JSON.stringify(n.fields)) && anki.media.some(m => /\.mp3$/.test(m[0])), 'card has the line audio', anki.media.map(m => m[0]).join(','));
    ok(anki.media.some(m => /\.jpg$/.test(m[0])), 'card has a picture of the video');
    ok(/YouTube/.test(JSON.stringify(n.fields)), 'source says YouTube');
  }
  // B on the hovered word: Kotoba Mine's breakdown of the line, the word's chunk marked, the video waits
  await yt.mouse.move(box.x - 2, box.y); await yt.mouse.move(box.x, box.y); await sleep(300);
  bdAsked.length = 0;
  await yt.keyboard.press('b');
  const bdq = () => yt.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd'); if (!b || b.hidden) return null; const hit = b.querySelector('tr.hit td.c'); return { text: b.innerText, hit: hit ? hit.textContent : '', ruby: !!b.querySelector('td.c ruby'), pa: !!b.querySelector('td.c .pa-heiban, td.c .pa-atamadaka'), r: b.getBoundingClientRect().toJSON(), line: b.getRootNode().querySelector('.line').getBoundingClientRect().toJSON() }; });
  let bdv = null;
  for (let i = 0; i < 40 && !(bdv && bdv.ruby); i++) { await sleep(250); bdv = await bdq(); }
  ok(bdv && /what are you doing/.test(bdv.text), 'B → breakdown of the line', bdv && bdv.text.slice(0, 80).replace(/\n/g, ' '));
  ok(bdv && /何/.test(bdv.hit), 'the chunk with the word you were on is marked', bdv && bdv.hit);
  ok(bdv && bdv.ruby && bdv.pa, 'chunks get furigana and pitch colours', JSON.stringify(bdv && { ruby: bdv.ruby, pa: bdv.pa }));
  ok(bdv && bdv.r.bottom <= bdv.line.top + 1, 'the breakdown sits above the line, not on it', bdv && (bdv.r.bottom + ' / ' + bdv.line.top));
  ok(bdAsked.length === 1 && /猫が好き/.test(bdAsked[0]), 'it asks with the next line as context', bdAsked.length + '');
  ok(await yt.evaluate(() => document.querySelector('video').paused), 'the video waits while the breakdown is open');
  await yt.screenshot({ path: T + 'shot_yt_bd.png' });
  await yt.keyboard.press('b'); await sleep(300);
  ok(!(await bdq()), 'B again closes it');
  await yt.mouse.move(5, 5); await sleep(500);
  ok(!(await yt.evaluate(() => document.querySelector('video').paused)), 'video plays on when you move away');

  // D / A / S
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 1.5; v.play(); }); await sleep(300);
  await yt.keyboard.press('d'); await sleep(500);
  ok(/猫/.test(await line()), 'D → next line', await line());
  await yt.keyboard.press('a'); await sleep(200); await yt.keyboard.press('a'); await sleep(500);
  ok(/先輩/.test(await line()), 'A → previous line', await line());
  await sleep(1300); const ts = await yt.evaluate(() => document.querySelector('video').currentTime); await yt.keyboard.press('s'); await sleep(200);
  const ts2 = await yt.evaluate(() => document.querySelector('video').currentTime);
  ok(ts > 1.8 && ts2 < 1.6, 'S → replay the line', ts.toFixed(2) + ' → ' + ts2.toFixed(2));

  // a line you never heard (jump straight to line 3, paused): Q replays it to record, then goes back
  const before = anki.notes.length;
  await yt.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 8.4; }); await sleep(800);
  const b3 = await yt.evaluate(() => { const s = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.line .w.content')].find(x => /雨/.test(x.textContent)); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  ok(!!b3, 'line 3 shows when you jump there', await line());
  if (b3) {
    await yt.mouse.move(b3.x, b3.y); await sleep(900); await yt.keyboard.press('q');
    for (let i = 0; i < 80 && anki.notes.length === before; i++) await sleep(250);
    const n3 = anki.notes[before];
    ok(n3 && /\[sound:/.test(JSON.stringify(n3.fields)), 'a line not heard yet is replayed to get its audio', n3 ? Object.keys(n3.fields).join(',') : 'no note');
    const back = await yt.evaluate(() => document.querySelector('video').currentTime);
    ok(Math.abs(back - 8.4) < 0.3, 'and the video goes back to where you were', back.toFixed(2));
  }

  // 字: off → our line hidden, YouTube's captions back
  await yt.mouse.move(5, 5); await sleep(300);
  await yt.click('.kmg-yt-btn', { timeout: 3000 }).catch(e => console.log('  click blocked')); await sleep(400);
  ok(!(await line()) && await yt.evaluate(() => getComputedStyle(document.querySelector('.ytp-caption-window-container')).display !== 'none'), '字 hides ours and gives YouTube\'s captions back');
  await yt.click('.kmg-yt-btn'); await sleep(400);
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  await ctx.close(); hubSrv.close(); ankiSrv.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
