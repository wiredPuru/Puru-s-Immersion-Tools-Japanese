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

const anki = { notes: [], media: [], browse: [] };
function ankiServer() {
  return new Promise(r => {
    const srv = http.createServer((req, res) => {
      let b = ''; req.on('data', c => b += c); req.on('end', () => {
        res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.end('{}'); return; }
        const j = JSON.parse(b), p = j.params || {}; let result = null;
        if (j.action === 'modelNames') result = []; else if (j.action === 'deckNames') result = ['Default', 'Kotoba Mine'];
        else if (j.action === 'findNotes') { // "Word:何" or "何": notes made here with that word
          const w = ((p.query || '').match(/"(?:Word:)?([^"]+)"\s*$/) || [])[1] || '';
          result = anki.notes.map((n, i) => (n.fields.Word === w || (!/Word:/.test(p.query) && JSON.stringify(n.fields).includes(w))) && w ? 1001 + i : 0).filter(Boolean);
          if (/note:/.test(p.query) && !/Word:/.test(p.query)) result = []; }
        else if (j.action === 'guiBrowse') { anki.browse.push(p.query); result = []; }
        else if (j.action === 'notesInfo') result = p.notes.map(id => { const n = anki.notes[id - 1001]; return { noteId: id, modelName: n.modelName, fields: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, { value: v }])), cards: [id + 5000] }; });
        else if (j.action === 'cardsInfo') result = p.cards.map(c => ({ cardId: c, deckName: anki.notes[c - 6001].deckName }));
        else if (j.action === 'deleteNotes') { for (const id of p.notes) anki.notes[id - 1001] = { fields: {}, deleted: true }; anki.deleted = (anki.deleted || 0) + p.notes.length; result = null; }
        else if (j.action === 'storeMediaFile') { anki.media.push([p.filename, p.data.length]); result = p.filename; }
        else if (j.action === 'addNote') { anki.notes.push(p.note); result = 1000 + anki.notes.length; }
        res.end(JSON.stringify({ result, error: null }));
      });
    }).listen(8765, '127.0.0.1', () => r(srv));
  });
}
const LINES = [[1.0, 3.6, '先輩、何してるの？'], [4.0, 6.6, '（花子）猫が好きです。'], [8.0, 10.6, '明日は雨かな。']]; // （花子）: a speaker name, hidden (ytNoNames)
// auto-generated captions as YouTube sends them (json3, an "append" event in between)
const JSON3 = JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 12000, id: 1, wpWinPosId: 1, wsWinStyleId: 1 },
  ...LINES.flatMap(([a, b, t], i) => [{ tStartMs: a * 1000, dDurationMs: (b - a) * 1000 + 800, wWinId: 1, segs: [{ utf8: t.slice(0, 2) }, { utf8: t.slice(2), tOffsetMs: 300 }] }, { tStartMs: b * 1000, dDurationMs: 50, wWinId: 1, aAppend: 1, segs: [{ utf8: '\n' }] }])] });
const EN = ['Senpai, what are you doing?', 'I like cats.', 'Rain tomorrow, I wonder.'];
const JSON3_EN = JSON.stringify({ events: LINES.map(([a, b], i) => ({ tStartMs: a * 1000, dDurationMs: (b - a) * 1000, segs: [{ utf8: EN[i] }] })) });
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>テスト動画 - YouTube</title><style>body{margin:0;background:#0f0f0f}#movie_player{position:relative;width:960px;height:540px;margin:20px}
video{width:100%;height:100%;background:#000}.ytp-right-controls{position:absolute;right:8px;bottom:6px;height:40px;display:flex}.ytp-button{width:40px;height:40px;background:none;border:0}
.ytp-caption-window-container{position:absolute;left:0;right:0;bottom:60px;text-align:center;color:#fff;font:24px sans-serif}</style></head><body>
<div id="movie_player"><video class="html5-main-video" src="/fake.webm" autoplay></video><div class="ytp-caption-window-container">YT caption</div><div class="ytp-right-controls"><button class="ytp-subtitles-button ytp-button" aria-pressed="false">CC</button><button class="ytp-button">⚙</button></div></div>
<script>
window.ytInitialPlayerResponse = { videoDetails: { videoId: 'abc123', title: 'テスト動画', author: 'テストch' }, captions: { playerCaptionsTracklistRenderer: {
  captionTracks: [{ baseUrl: '/api/timedtext?v=abc123&lang=en', languageCode: 'en', name: { simpleText: 'English' }, isTranslatable: true },
                  { baseUrl: '/api/timedtext?v=abc123&lang=ja&kind=asr', languageCode: 'ja', kind: 'asr', name: { simpleText: 'Japanese (auto-generated)' }, isTranslatable: true }],
  translationLanguages: [{ languageCode: 'ja' }] } } };
const mp = document.getElementById('movie_player'); window.__loads = [];
mp.getPlayerResponse = () => window.ytInitialPlayerResponse; mp.loadModule = () => {};
const cc = document.querySelector('.ytp-subtitles-button'); let ccT = null; window.__ccOffs = 0;
cc.onclick = () => { const on = cc.getAttribute('aria-pressed') !== 'true'; cc.setAttribute('aria-pressed', String(on)); if (!on) { ccT = null; __ccOffs++; } };
mp.getOption = (a, b) => (a === 'captions' && b === 'track' ? ccT || {} : undefined);
mp.setOption = (a, b, t) => { __loads.push(t); ccT = t; cc.setAttribute('aria-pressed', 'true'); fetch('/api/timedtext?v=abc123&lang=' + t.languageCode + (t.kind ? '&kind=' + t.kind : '') + '&pot=token&fmt=json3&c=WEB'); };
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
    if (u.pathname === '/api/timedtext') { if (!u.searchParams.get('pot')) { plain.push(u.search); return r.fulfill({ status: 200, contentType: 'text/plain', body: '' }); } return r.fulfill({ status: 200, contentType: 'application/json', body: u.searchParams.get('lang') === 'en' || u.searchParams.get('tlang') === 'en' ? JSON3_EN : JSON3 }); }
    return r.fulfill({ status: 404, body: '' });
  });
  const bdAsked = []; let aiDown = false, bdSlow = 0; const gramAsked = [], gcardAsked = [], quickAsked = [], deepAsked = [], cardAsked = [];
  const noiseAsked = [];
  await ctx.route('https://api.anthropic.com/**', async r => { const pd = r.request().postData() || ''; if (/You mark JLPT grammar points/.test(pd)) { gramAsked.push(pd); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ hits: [{ line: 0, point: 'N5: ている', text: 'てる' }, { line: 1, point: 'N5: です / だ', text: 'です' }] }) }], stop_reason: 'end_turn' }) }); } if (/is making a flashcard for a Japanese grammar point/.test(pd)) { gcardAsked.push(pd); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ uses: true, point: '', part: 'してるの', here: 'TESTHERE an action going on right now', note: 'TESTGNOTE し + てる = している, casual', examples: [{ ja: '本を読んでいる。', part: 'でいる', en: 'I am reading a book.' }, { ja: '雨が降っている。', part: 'ている', en: 'It is raining.' }] }) }], stop_reason: 'end_turn' }) }); } if (/NOT vocabulary/.test(pd)) { noiseAsked.push(pd); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: '猫 | name' }], stop_reason: 'end_turn' }) }); } if (/A Japanese learner is looking at the chunk/.test(pd)) { deepAsked.push(pd); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: '#4 し = する (to do), te-form ; てる = ている (be doing), contraction ; の (question)\n#5 doing what?\n#6 〜てる | casual short form of 〜ている: an action going on now | polite: 〜ています | 今、何してる？ = What are you doing right now?' }], stop_reason: 'end_turn' }) }); } if (/is making a flashcard for the word/.test(pd)) { cardAsked.push(pd); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ definition_en: '1. TESTDEF senior at school', meaning_here: 'TESTMEAN senpai', sentence_en: 'Senpai, what are you doing?', note: 'TESTNOTE used to call an older student' }) }], stop_reason: 'end_turn' }) }); } if (/Translate the Japanese TARGET line/.test(pd)) { quickAsked.push(JSON.parse(pd).model); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: 'T: QUICK ' + ((/TARGET: ([^"\\]*)/.exec(pd) || [])[1] || '') }], stop_reason: 'end_turn' }) }); } if (bdSlow) await sleep(bdSlow); if (aiDown) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"type":"error","error":{"type":"api_error","message":"test: AI down"}}' }); try { bdAsked.push(JSON.stringify(JSON.parse(r.request().postData()).messages)); } catch {} return r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ content: [{ type: 'text', text: 'T: Senpai, what are you doing?\nL: Senior, what doing?\n#1 先輩、\n#2 senpai (older student)\n#3\n#1 何してるの？\n#2 what are you doing?\n#3 casual question, te-form + いる\n#4 〜てる\nR: 何=なん\nN: Friendly tone.' }], stop_reason: 'end_turn' }) }); });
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
  await mgSW.evaluate(async () => chrome.storage.sync.set({ settings: { hub: 'http://127.0.0.1:8899', vnCtxBefore: 1, vnCtxAfter: 0, ytNoiseAI: true } }));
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
  const cc0 = await yt.evaluate(() => ({ pressed: document.querySelector('.ytp-subtitles-button').getAttribute('aria-pressed'), offs: __ccOffs }));
  ok(cc0.pressed === 'false' && cc0.offs === 1, "1.26.1: YouTube's captions the player turned on for us are switched off again once we have the file", JSON.stringify(cc0));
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

  // on the way to the card you pass other words: the card stays; stop on a word and it switches
  const geo = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot; const ws = [...r.querySelectorAll('.line .w.content')]; const other = ws[ws.findIndex(x => /何/.test(x.textContent)) + 1] || ws.find(x => !/何/.test(x.textContent));
    const c = r.querySelector('.card').getBoundingClientRect(), o = other.getBoundingClientRect(); return { other: other.textContent, ox: o.left + o.width / 2, oy: o.bottom - 4, card: c.toJSON() }; });
  const cardWord = () => yt.evaluate(() => { const c = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card'); return c && !c.hidden ? c.innerText.split('\n')[0] : ''; });
  // from 何 down toward the card, crossing the other word (pausing on it a little, like a hand does)
  for (let k = 1; k <= 8; k++) { await yt.mouse.move(box.x + (geo.ox - box.x) * k / 8, box.y + (geo.oy - box.y) * k / 8 + k); await sleep(16); }
  await sleep(160);
  const tx = geo.card.left + Math.min(80, geo.card.width / 3), ty = geo.card.top + 30;
  for (let k = 1; k <= 5; k++) { await yt.mouse.move(geo.ox + (tx - geo.ox) * k / 5, geo.oy + (ty - geo.oy) * k / 5); await sleep(25); }
  await sleep(700);
  const cw = await cardWord();
  ok(/何/.test(cw), 'moving to the card over another word keeps the card (' + geo.other + ' crossed)', cw);
  // stopping on another word (moving sideways, not toward the card) switches to it
  await yt.mouse.move(box.x, box.y); await sleep(500);
  await yt.mouse.move((box.x + geo.ox) / 2, box.y - 4, { steps: 2 }); await yt.mouse.move(geo.ox, box.y - 4, { steps: 3 }); await sleep(700);
  const cw2 = await cardWord();
  ok(cw2 && !/^何/.test(cw2), 'resting on another word switches the card to it', cw2);
  await yt.mouse.move(box.x - 2, box.y); await yt.mouse.move(box.x, box.y); await sleep(600);

  // Q: card with the line's audio (it played from the start) + picture + the line's AI breakdown
  bdAsked.length = 0;
  await yt.keyboard.press('Shift+Q');
  for (let i = 0; i < 60 && !anki.notes.length; i++) await sleep(250);
  const n = anki.notes[0];
  ok(!!n, 'Q made a Kotoba Mine card', n ? n.modelName + ' → ' + n.deckName : '');
  if (n) {
    ok(/\[sound:/.test(JSON.stringify(n.fields)) && anki.media.some(m => /\.mp3$/.test(m[0])), 'card has the line audio', anki.media.map(m => m[0]).join(','));
    ok(anki.media.some(m => /\.jpg$/.test(m[0])), 'card has a picture of the video');
    ok(/YouTube/.test(JSON.stringify(n.fields)), 'source says YouTube');
    // 1.20.6 (his ask): the breakdown reads 何 as なん (R: line) → the card's furigana says なん, fixed before Anki
    const fj = JSON.stringify(n.fields);
    ok(/何<rt>なん<\/rt>/.test(fj) && !/何<rt>なに<\/rt>/.test(fj), "the breakdown's reading fixes the card's furigana before Anki (何 なに → なん)", (fj.match(/何<rt>[^<]*<\/rt>/g) || []).join(' ') || fj.slice(0, 200));
    // 1.20.8 / KM 0.45.5 (his ask): the card explains its grammar (Pattern + example) and has Kotoba Mine's AI word note
    ok(/km-form-pat/.test(fj) && /〜てる/.test(fj) && /action going on now/.test(fj) && /What are you doing right now/.test(fj) && deepAsked.length === 1, 'the card explains the grammar point (pattern, what it does, example), not just its name', (fj.match(/km-form[^]{0,200}/) || [''])[0].slice(0, 200));
    ok(/TESTMEAN senpai — TESTNOTE/.test(fj) && /TESTDEF/.test(fj), "the card has Kotoba Mine's AI note (meaning here + how it's used) and the English definition", fj.slice(0, 120));
    const rfx = await mgSW.evaluate(async () => (await chrome.storage.local.get('readFix')).readFix || {});
    ok(rfx['先輩、何してるの？'] && rfx['先輩、何してるの？']['何'] && rfx['先輩、何してるの？']['何'].reading === 'なん', 'the fix is saved for the line (transcript and later cards use it)', JSON.stringify(rfx));
    const txFix = await mgSW.evaluate(async () => (await wordsFixed(['先輩、何してるの？'])).words[0].filter(w => w.surface === '何').map(w => w.reading + (w.fix ? '*' : '')).join());
    ok(txFix === 'なん*', 'the line\'s words now come with the fixed reading', txFix);
    // 1.22.0 (his screenshot: しずかちゃん came out as しず|かちゃ, かちゃ underlined): the breakdown fixes where words start and end
    const SZ = '次はしずかちゃんもやってみるっピ';
    const sz = await mgSW.evaluate(async t => {
      const before = (await off({ type: 'mo-words', texts: [t] })).words[0].map(w => w.surface);
      const bd = Breakdown.parseBreakdown('T: Next up, Shizuka-chan gets to try it too!\n#1 次は\n#2 next up\n#1 しずかちゃんも\n#2 Shizuka as well\n#1 やってみる\n#2 give it a go\n#1 っピ\n#2 cute ending\nR: しずか=しずか(name)');
      await learnReadings(t, { ...bd, source: 'anthropic' });
      const after = (await wordsFixed([t])).words[0];
      return { before, names: bd.readings, after: after.map(w => w.surface + (w.name ? '(name)' : '')), noise: after.filter(w => KMNoise.local(w) === 'name').map(w => w.surface) };
    }, SZ);
    ok(sz.names.length === 1 && sz.names[0].surface === 'しずか' && sz.names[0].name, 'a name in kana on the R: line is read as a name', JSON.stringify(sz.names));
    ok(sz.after.includes('しずか(name)') && sz.after.includes('ちゃん') && !sz.after.some(x => /かちゃ/.test(x)) && sz.after.join('').replace(/\(name\)/g, '') === SZ, 'the breakdown re-splits the line: しずか (a name) | ちゃん, no かちゃ', sz.before.join('|') + ' → ' + sz.after.join('|'));
    ok(sz.noise.includes('しずか'), 'and the name is skipped like other names (not underlined, not counted)', sz.noise.join());
    ok(/Senpai, what are you doing/.test(JSON.stringify(n.fields)) && bdAsked.length === 1 && /猫が好き/.test(bdAsked[0]), "the card has the line's AI breakdown (asked with the next line as context)", bdAsked.length + ' ' + JSON.stringify(n.fields).slice(0, 120));
  }
  // the word is in Anki now: the pop-up offers "Open in Anki ↗" (Anki's browser with its cards)
  const openBtn = () => yt.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card:not([hidden]) .open-anki'); return b ? b.textContent : ''; });
  let ob = ''; for (let i = 0; i < 30 && !ob; i++) { await sleep(200); ob = await openBtn(); }
  ok(/Open in Anki/.test(ob), 'a word that has a card in Anki: Open in Anki ↗ on the pop-up', ob || 'no button');
  await yt.screenshot({ path: T + 'shot_yt_openanki.png' });
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card .open-anki').click());
  for (let i = 0; i < 20 && !anki.browse.length; i++) await sleep(200);
  ok(anki.browse.length === 1 && /何/.test(anki.browse[0]), "clicking it opens Anki's browser on that word", anki.browse.join(' | '));
  // 🗑 Remove from Anki: Kotoba Mine's cards for the word, by deck; Delete removes them
  const rmq = () => yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, b = r.querySelector('.card .rmbox'); return b ? { text: b.innerText.replace(/\n/g, ' · '), n: b.querySelectorAll('.rmrow').length, go: [...b.querySelectorAll('button')].map(x => x.textContent + (x.disabled ? '(off)' : '')) } : null; });
  ok(await yt.evaluate(() => !!document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card:not([hidden]) .rm-anki')), 'a word with a Kotoba Mine card: 🗑 Remove from Anki on the pop-up');
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card .rm-anki').click());
  let rmb = null; for (let i = 0; i < 20 && !(rmb && rmb.n); i++) { await sleep(200); rmb = await rmq(); }
  ok(rmb && rmb.n >= 1 && /Remove 何 from Anki/.test(rmb.text) && rmb.go.includes('Delete(off)'), 'it lists the decks the cards are in (two decks: none ticked yet), Delete + Cancel', JSON.stringify(rmb));
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card .rmbox .rmrow input').click()); await sleep(150);
  rmb = await rmq(); ok(rmb.go.includes('Delete 1'), 'tick one deck: Delete 1', rmb.go.join(','));
  await yt.screenshot({ path: T + 'shot_yt_remove_anki.png' });
  const notesLeft = anki.notes.filter(n => !n.deleted).length;
  await yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.card .rmbox button')].find(b => /^Delete/.test(b.textContent)).click());
  for (let i = 0; i < 20 && !anki.deleted; i++) await sleep(200);
  await sleep(300); rmb = await rmq();
  ok(anki.deleted === 1 && anki.notes.filter(n => !n.deleted).length === notesLeft - 1 && /Deleted 1 card.*1 left/.test(rmb && rmb.text), 'Delete: only that deck\'s card is gone from Anki, the other stays', JSON.stringify({ deleted: anki.deleted, rmb }));
  // 1.20.9 (his ask): Shift+O does the same while the pop-up is open
  const nb0 = anki.browse.length; await sleep(400); await yt.keyboard.press('Shift+O');
  for (let i = 0; i < 20 && anki.browse.length < nb0 + 1; i++) await sleep(200);
  ok(anki.browse.length === nb0 + 1 && /何/.test(anki.browse[nb0]), 'Shift+O on the open pop-up opens Anki too', anki.browse.join(' | '));
  const otitle = await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card .open-anki').title);
  ok(/\(Shift\+O\)/.test(otitle), 'the button says its key', otitle);
  // B on the hovered word: Kotoba Mine's breakdown of the line, the word's chunk marked, the video waits
  const deepForCard = deepAsked.length; deepAsked.length = 0; // (the card above asked for its grammar itself)
  await yt.mouse.move(box.x - 2, box.y); await yt.mouse.move(box.x, box.y); await sleep(300);
  bdAsked.length = 0;
  await yt.keyboard.press('Shift+B');
  const bdq = () => yt.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd'); if (!b || b.hidden) return null; const hit = b.querySelector('tr.hit td.c'); return { text: b.innerText, hit: hit ? hit.textContent : '', ruby: !!b.querySelector('td.c ruby'), pa: !!b.querySelector('td.c .pa-heiban, td.c .pa-atamadaka'), r: b.getBoundingClientRect().toJSON(), line: b.getRootNode().querySelector('.line').getBoundingClientRect().toJSON() }; });
  let bdv = null;
  for (let i = 0; i < 40 && !(bdv && bdv.ruby); i++) { await sleep(250); bdv = await bdq(); }
  ok(bdv && /what are you doing/.test(bdv.text), 'B → breakdown of the line', bdv && bdv.text.slice(0, 80).replace(/\n/g, ' '));
  ok(bdv && /何/.test(bdv.hit), 'the chunk with the word you were on is marked', bdv && bdv.hit);
  ok(bdv && bdv.ruby && bdv.pa, 'chunks get furigana and pitch colours', JSON.stringify(bdv && { ruby: bdv.ruby, pa: bdv.pa }));
  ok(bdv && bdv.r.bottom <= bdv.line.top + 1, 'the breakdown sits above the line, not on it', bdv && (bdv.r.bottom + ' / ' + bdv.line.top));
  ok(bdAsked.length === 0, 'B shows the breakdown already made for the card (no second ask)', bdAsked.length + '');
  ok(await yt.evaluate(() => document.querySelector('video').paused), 'the video waits while the breakdown is open');
  const tgq = () => yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.bd tr.tg details')].map(d => d.querySelector('summary').textContent + (d.open ? ' open' : '')));
  let tg = await tgq();
  ok(tg.length === 1 && tg[0] === 'Parts & pattern: 〜てる' && !deepAsked.length, '1.18: a grammar chunk gets one closed "Parts & pattern" toggle, nothing asked yet', JSON.stringify(tg));
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd tr.tg details summary').click());
  for (let i = 0; i < 40; i++) { await sleep(150); tg = await tgq(); if (tg.length === 2) break; }
  ok(tg.length === 2 && tg[0] === 'Parts open' && tg[1] === 'Pattern: 〜てる open' && deepAsked.length === 1 && /何してるの/.test(deepAsked[0]), 'opening it asks for Parts + Pattern once and shows them', JSON.stringify(tg) + ' asks ' + deepAsked.length);
  await yt.screenshot({ path: T + 'shot_yt_bd_grammar.png' });
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.bd tr.tg details').forEach(d => { d.open = false; })); await sleep(100);
  await yt.screenshot({ path: T + 'shot_yt_bd.png' });
  // 1.20.8 (his ask): "Explain grammar" opens every grammar point at once; again closes them
  await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot; const c = r.querySelector('.card'); if (c) c.hidden = true; });
  const gab = () => yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, b = r.querySelector('.bd .gram-all'); return b ? { t: b.textContent, open: [...r.querySelectorAll('.bd tr.tg details')].filter(d => d.open).length } : null; });
  let ga = await gab();
  ok(ga && /^Explain grammar \(1\)$/.test(ga.t) && ga.open === 0, 'the breakdown has an "Explain grammar" button', JSON.stringify(ga));
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd .gram-all').click()); await sleep(300); ga = await gab();
  ok(ga && ga.open === 2 && /Hide grammar/.test(ga.t), 'Explain grammar opens Parts and Pattern', JSON.stringify(ga));
  await yt.mouse.move(5, 5); await sleep(200); await yt.evaluate(() => { const c = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card'); if (c) c.hidden = true; });
  await yt.screenshot({ path: T + 'shot_yt_bd_gramall.png' });
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd .gram-all').click()); await sleep(200); ga = await gab();
  ok(ga && ga.open === 0 && /Explain grammar/.test(ga.t), 'and again closes them', JSON.stringify(ga));
  // ▶ Replay in the breakdown (and S): the line plays once, the breakdown stays open
  const vq = () => yt.evaluate(() => { const v = document.querySelector('video'); return { t: v.currentTime, paused: v.paused }; });
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd .rp').click()); await sleep(400);
  let rq = await vq();
  ok(!rq.paused && rq.t >= 1 && rq.t < 2 && !!(await bdq()), 'Replay: the line plays from its start, the breakdown stays open', JSON.stringify(rq));
  for (let i = 0; i < 40; i++) { await sleep(150); rq = await vq(); if (rq.paused) break; }
  ok(rq.paused && rq.t > 3.5 && rq.t < 4.4 && !!(await bdq()), 'it stops at the end of the line', JSON.stringify(rq));
  await yt.keyboard.press('Shift+S'); await sleep(400); rq = await vq();
  ok(!rq.paused && rq.t >= 1 && rq.t < 2 && !!(await bdq()), 'S replays it too while the breakdown is open', JSON.stringify(rq));
  for (let i = 0; i < 40; i++) { await sleep(150); rq = await vq(); if (rq.paused) break; }
  // this line's own timing: Start − (0.2 s earlier), End + (0.3 s later); saved for this video, the line plays again
  const bdClick = sel => yt.evaluate(sel => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.bd .ltb'); ({ sm: b[0], sp: b[1], em: b[2], ep: b[3], rs: b[4] })[sel].click(); }, sel);
  await bdClick('sm'); await bdClick('sm'); await bdClick('ep'); await bdClick('ep'); await bdClick('ep');
  const lt = await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd .lt').innerText.replace(/\n/g, ' '));
  const lfix = await mgSW.evaluate(async () => (await chrome.storage.local.get('ytLineFix')).ytLineFix);
  ok(/−0\.2 s/.test(lt) && /\+0\.3 s/.test(lt) && /Reset/.test(lt) && lfix && JSON.stringify(lfix.abc123) === '{"0":[-0.2,0.3]}', 'line timing in the breakdown: start −0.2 s, end +0.3 s, saved for this video', lt + ' ' + JSON.stringify(lfix));
  await sleep(700); rq = await vq();
  ok(!rq.paused && rq.t >= 0.8 && rq.t < 1.5, 'the line plays again from its new start (0.8 s)', JSON.stringify(rq));
  for (let i = 0; i < 40; i++) { await sleep(150); rq = await vq(); if (rq.paused) break; }
  ok(rq.paused && rq.t > 4.2 && rq.t < 4.6, 'and stops at its new end (4.3 s)', JSON.stringify(rq));
  await yt.screenshot({ path: T + 'shot_yt_bd_timing.png' });
  await bdClick('rs'); await sleep(900); // (it plays the line again)
  const lfix2 = await mgSW.evaluate(async () => (await chrome.storage.local.get('ytLineFix')).ytLineFix);
  ok(lfix2 && lfix2.abc123 == null, 'Reset: back to YouTube\'s timing', JSON.stringify(lfix2));
  for (let i = 0; i < 40; i++) { await sleep(150); rq = await vq(); if (rq.paused) break; }
  await yt.keyboard.press('Shift+B'); await sleep(300);
  ok(!(await bdq()), 'B again closes it');
  await yt.mouse.move(5, 5); await sleep(500);
  ok(!(await yt.evaluate(() => document.querySelector('video').paused)), 'video plays on when you move away');
  // 1.27.0 (his ask): Shift+V = only the English of the line, no breakdown
  {
    const qq = () => yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, b = r.querySelector('.km-qtr'); if (!b || b.hidden) return null; const l = r.querySelector('.line').getBoundingClientRect(), q = b.getBoundingClientRect(), c = r.querySelector('.card'); return { t: b.innerText, top: q.top, bottom: q.bottom, lt: l.top, lb: l.bottom, card: !!c && !c.hidden, bd: !r.querySelector('.bd').hidden }; });
    const qgot = async re => { let x = null; for (let i = 0; i < 50; i++) { x = await qq(); if (x && re.test(x.t)) return x; await sleep(100); } return x; };
    quickAsked.length = 0; bdAsked.length = 0;
    await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 8.6; v.play(); }); await sleep(500);
    const wq = await yt.evaluate(() => { const s = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.line .w')].find(x => /雨/.test(x.textContent)).getBoundingClientRect(); return { x: s.left + s.width / 2, y: s.top + s.height / 2 }; });
    await yt.mouse.move(wq.x, wq.y - 90); await yt.mouse.move(wq.x, wq.y, { steps: 3 }); await sleep(1300);
    const tr = await yt.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card .qtbtn'); return b && b.textContent + ' ' + b.title; });
    ok(/^Translate .*\(Shift\+V\)/.test(tr || ''), 'the pop-up has a Translate button that says its key', tr);
    await yt.screenshot({ path: T + 'shot_yt_quick_card.png' });
    await yt.keyboard.press('Shift+V'); let x = await qgot(/QUICK/);
    ok(x && /QUICK 明日は雨かな/.test(x.t) && !x.card && !x.bd && quickAsked.length === 1 && !bdAsked.length, 'Shift+V: only the English of the line, no breakdown asked', JSON.stringify(x));
    ok(x && (x.bottom <= x.lt || x.top >= x.lb), 'beside the line, not on it');
    ok(await yt.evaluate(() => document.querySelector('video').paused), 'the video waits');
    await yt.screenshot({ path: T + 'shot_yt_quick.png' });
    await yt.mouse.move(wq.x + 1, wq.y + 1); await sleep(900); x = await qq(); ok(x && !x.card, 'a small move on the word keeps it');
    await yt.mouse.move(5, 5, { steps: 3 }); await sleep(400);
    ok(!(await qq()) && !(await yt.evaluate(() => document.querySelector('video').paused)), 'moving away closes it and the video plays on');
    await yt.evaluate(() => { document.querySelector('video').currentTime = 8.6; }); await sleep(400);
    await yt.keyboard.press('Shift+V'); x = await qgot(/QUICK/); ok(x && quickAsked.length === 1 && await yt.evaluate(() => document.querySelector('video').paused), 'mouse elsewhere: the line on screen, from memory');
    await yt.keyboard.press('Shift+V'); await sleep(200); ok(!(await qq()) && !(await yt.evaluate(() => document.querySelector('video').paused)), 'Shift+V again closes it and plays on');
  }
  // 1.16 (his ask: faster): B on a line with no breakdown yet: the quick translation shows first, the word by word after
  bdSlow = 3000; quickAsked.length = 0;
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 8.6; v.pause(); }); await sleep(700);
  const tB = Date.now(); await yt.keyboard.press('Shift+B');
  let qv = null; for (let i = 0; i < 40; i++) { await sleep(100); qv = await bdq(); if (qv && /QUICK/.test(qv.text)) break; }
  ok(qv && /QUICK 明日は雨かな/.test(qv.text) && /Adding the word by word/.test(qv.text), 'B on a new line: translation first, word by word still coming', (Date.now() - tB) + ' ms ' + (qv && qv.text.replace(/\n/g, ' ').slice(0, 120)));
  ok(quickAsked.length === 1 && /haiku/.test(quickAsked[0]), 'the quick step asks the quick model (Balanced)', quickAsked.join());
  await yt.screenshot({ path: T + 'shot_yt_bd_quick.png' });
  // (the full breakdown fails here, so line 3 stays without one for the AI-down checks below; Kotoba Mine's quickbd test checks the replace)
  aiDown = true;
  for (let i = 0; i < 60; i++) { await sleep(150); qv = await bdq(); if (qv && !/Adding the word/.test(qv.text)) break; }
  ok(qv && /AI down|failed/i.test(qv.text) && !/Adding the word/.test(qv.text), 'when the breakdown then fails, the waiting note goes', qv && qv.text.replace(/\n/g, ' ').slice(-120));
  aiDown = false; bdSlow = 0;
  await yt.keyboard.press('Shift+B'); await sleep(300);


  // hotkeys off on this site (popup / 字 menu): D is YouTube's again, our line stays; back on → D works
  const host = await yt.evaluate(() => location.hostname);
  await setYt({ offSites: [host] }); await sleep(500);
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 1.5; v.play(); }); await sleep(300);
  await yt.keyboard.press('Shift+D'); await sleep(500);
  ok(/先輩/.test(await line()), 'hotkeys off on this site: D does nothing of ours', await line());
  await yt.evaluate(() => document.querySelector('.kmg-yt-btn').click()); await sleep(400);
  const skRow = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu [data-key="siteKeys"]'); return r ? { text: r.innerText, on: r.querySelector('input').checked } : null; });
  ok(skRow && /hotkeys on YouTube/.test(skRow.text) && skRow.on === false, '字 menu shows the switch, off', JSON.stringify(skRow));
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu [data-key="siteKeys"] input').click()); await sleep(600);
  ok(!(await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.offSites)).length, 'switching it on removes the site from the list');
  await yt.keyboard.press('Escape'); await sleep(200);
  { const pp = await ctx.newPage(); await pp.setViewportSize({ width: 380, height: 420 }); await pp.goto(`chrome-extension://${KMG_ID}/popup.html`); await sleep(600);
    await pp.evaluate(() => { document.getElementById('siteHost').textContent = 'www.youtube.com'; document.getElementById('siteRow').hidden = false; });
    await pp.screenshot({ path: T + 'shot_popup_sitekeys.png' }); await pp.close(); }
  { // 1.16: AI speed in the popup = Kotoba Mine's Settings › AI › Speed (one setting)
    const pp = await ctx.newPage(); await pp.setViewportSize({ width: 380, height: 700 }); await pp.goto(`chrome-extension://${KMG_ID}/popup.html?full=1`); await sleep(900);
    const row = await pp.evaluate(() => ({ shown: !document.getElementById('aiSpeedRow').hidden, v: document.getElementById('aiSpeed').value }));
    ok(row.shown && row.v === 'balanced', 'popup shows AI speed (from Kotoba Mine)', JSON.stringify(row));
    await pp.selectOption('#aiSpeed', 'fastest'); await sleep(600);
    const kmSp = await kmSW.evaluate(async () => (await chrome.storage.local.get('settings')).settings.aiSpeed);
    ok(kmSp === 'fastest', "changing it changes Kotoba Mine's setting", kmSp);
    await pp.evaluate(() => document.getElementById('aiSpeedRow').scrollIntoView({ block: 'center' }));
    await pp.screenshot({ path: T + 'shot_popup_speed.png' });
    await pp.selectOption('#aiSpeed', 'balanced'); await sleep(400); await pp.close(); }

  // D / A / S
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 1.5; v.play(); }); await sleep(300);
  await yt.keyboard.press('Shift+D'); await sleep(500);
  { const dd = await yt.evaluate(() => { const v = document.querySelector('video'); return v.currentTime.toFixed(2) + (v.paused ? ' paused' : ' playing'); }); ok(/猫/.test(await line()), 'D → next line', (await line()) + ' @ ' + dd); }
  await yt.keyboard.press('Shift+A'); await sleep(200); await yt.keyboard.press('Shift+A'); await sleep(500);
  ok(/先輩/.test(await line()), 'A → previous line', await line());
  await sleep(1300); const ts = await yt.evaluate(() => document.querySelector('video').currentTime); await yt.keyboard.press('Shift+S'); await sleep(200);
  const ts2 = await yt.evaluate(() => document.querySelector('video').currentTime);
  ok(ts > 1.8 && ts2 < 1.6, 'S → replay the line', ts.toFixed(2) + ' → ' + ts2.toFixed(2));

  // a line you never heard (jump straight to line 3, paused): Q replays it to record, then goes back
  const before = anki.notes.length;
  await yt.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 8.4; }); await sleep(800);
  const b3 = await yt.evaluate(() => { const s = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.line .w.content')].find(x => /雨/.test(x.textContent)); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  ok(!!b3, 'line 3 shows when you jump there', await line());
  if (b3) {
    // the AI is down: Q asks first ("Unable to create the AI breakdown"); Cancel makes nothing, "anyway" makes the card
    aiDown = true;
    const askQ = () => yt.evaluate(() => { const a = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.ask'); return a && !a.hidden ? { text: a.innerText, btns: [...a.querySelectorAll('button')].map(b => b.textContent) } : null; });
    await yt.mouse.move(b3.x, b3.y); await sleep(900); await yt.keyboard.press('Shift+Q');
    let aq = null; for (let i = 0; i < 120 && !aq; i++) { await sleep(250); aq = await askQ(); }
    ok(aq && /Unable to create the AI breakdown/.test(aq.text) && aq.btns.includes('Cancel') && aq.btns.some(b => /anyway/.test(b)), 'AI down: it asks before making the card without a breakdown', JSON.stringify(aq));
    await yt.screenshot({ path: T + 'shot_yt_ask_bd.png' });
    await yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.ask button')].find(b => b.textContent === 'Cancel').click());
    await sleep(1500);
    ok(anki.notes.length === before && !(await askQ()), 'Cancel: no card is made', String(anki.notes.length - before));
    await yt.mouse.move(b3.x, b3.y - 2); await yt.mouse.move(b3.x, b3.y); await sleep(700); await yt.keyboard.press('Shift+Q');
    aq = null; for (let i = 0; i < 120 && !aq; i++) { await sleep(250); aq = await askQ(); }
    ok(!!aq, 'Q again asks again', JSON.stringify(aq));
    if (aq) await yt.keyboard.press('Enter');
    for (let i = 0; i < 80 && anki.notes.length === before; i++) await sleep(250);
    ok(anki.notes.length > before, '"Make the card anyway" (Enter) makes it', String(anki.notes.length - before));
    aiDown = false;
    const n3 = anki.notes[before];
    ok(n3 && /\[sound:/.test(JSON.stringify(n3.fields)), 'a line not heard yet is replayed to get its audio', n3 ? Object.keys(n3.fields).join(',') : 'no note');
    const back = await yt.evaluate(() => document.querySelector('video').currentTime);
    ok(Math.abs(back - 8.4) < 0.3, 'and the video goes back to where you were', back.toFixed(2));
  }


  // 1.20.6 (his ask): names and sounds without AI (lib/noise.js on the parser's words)
  const scan = await mgSW.evaluate(async () => { const r = await off({ type: 'mo-words', texts: ['田中さんがドアをガタッと開けた。', 'うわあああ、日本のテレビだ！'] }); return r.words.flat().filter(w => w.content).map(w => w.surface + ':' + (KMNoise.local(w) || '-')).join(' '); });
  ok(/田中:name/.test(scan) && /ガタッ:sound/.test(scan) && /日本:-/.test(scan) && /テレビ:-/.test(scan) && /ドア:-/.test(scan), 'free scan: 田中 is a name, ガタッ a sound; 日本, テレビ, ドア stay words', scan);
  // Shift+X comprehension bar (on by default): words known, lines known, i+1, new words; AI says 猫 is a name → ignored
  const statsQ = () => yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, s = r.querySelector('.stats'); if (!s || s.hidden) return null; return { text: s.innerText.replace(/\n/g, ' '), titles: [...s.querySelectorAll('[title]')].map(x => x.title).join(' | '), r: s.getBoundingClientRect().toJSON(), line: r.querySelector('.line').getBoundingClientRect().toJSON() }; });
  let sq = null;
  for (let i = 0; i < 40 && !(sq && /Ignored\s*1/.test(sq.text)); i++) { await sleep(250); sq = await statsQ(); }
  ok(sq && /Words known \d+%/.test(sq.text) && /Lines known \d+%/.test(sq.text) && /i\+1 lines \d+/.test(sq.text) && /New words \d+/.test(sq.text), 'comprehension bar shows words known, lines known, i+1, new words', sq && sq.text);
  ok(sq && /Ignored\s*1/.test(sq.text) && /猫/.test(sq.titles) && noiseAsked.length >= 1 && /テストch/.test(noiseAsked[0]) && /猫/.test(noiseAsked[0]), 'AI found the name (猫 here): ignored, not counted', sq && sq.text + ' / ' + noiseAsked.length + ' ' + noiseAsked.join(' || ').slice(0, 300));
  const st0 = await yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.line .w')].map(s => s.textContent + ':' + s.className).join(' '));
  const yNoise = await mgSW.evaluate(async () => (await chrome.storage.local.get('ytNoise')).ytNoise);
  ok(yNoise && yNoise['yt:テストch'] && yNoise['yt:テストch'].skip['猫'] === 'name', 'kept per channel (asked once)', JSON.stringify(yNoise));
  await yt.keyboard.press('Shift+X'); await sleep(500);
  ok(!(await statsQ()), 'Shift+X hides the bar');
  await yt.keyboard.press('Shift+X'); await sleep(500);
  ok(!!(await statsQ()), 'Shift+X shows it again');
  // G: transcript (no room beside this player: over the video's right side)
  await yt.keyboard.press('Shift+G'); await sleep(700);
  const txQ = () => yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, t = r.querySelector('.tx'); if (!t || t.hidden) return null; return { rows: [...t.querySelectorAll('.r')].map(x => x.innerText.replace(/\n/g, ' ')), cur: (t.querySelector('.r.cur') || {}).dataset ? t.querySelector('.r.cur') && t.querySelector('.r.cur').dataset.i : null, marks: [...t.querySelectorAll('.m')].map(m => m.textContent), r: t.getBoundingClientRect().toJSON(), vw: innerWidth, vh: innerHeight }; });
  let tq = await txQ();
  ok(tq && tq.rows.length === 3 && /猫/.test(tq.rows[1]) && /0:04/.test(tq.rows[1]), 'G opens the transcript: every line with its time', tq && JSON.stringify(tq.rows));
  const curI = await yt.evaluate(t => { const v = document.querySelector('video').currentTime; return String(t.findIndex(([a, b]) => v >= a && v < b + 0.85)); }, LINES);
  ok(tq && tq.cur === curI, 'the line you are on is marked', tq && tq.cur + ' / ' + curI);
  ok(tq && tq.r.left > 400, 'no room beside the player: over the right side of the video', tq && JSON.stringify(tq.r));
  const ovl = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, t = r.querySelector('.tx').getBoundingClientRect(); const hit = el => { const b = el.getBoundingClientRect(); return b.width && !(b.right <= t.left || t.right <= b.left || b.bottom <= t.top || t.bottom <= b.top); }; return { stats: hit(r.querySelector('.stats')), line: !r.querySelector('.line').hidden && hit(r.querySelector('.line')) }; });
  ok(!ovl.stats && !ovl.line, 'the bar and the subtitle move left of it (nothing overlaps)', JSON.stringify(ovl));
  ok(!(await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, t = r.querySelector('.tx').getBoundingClientRect(), e = r.querySelector('.en'); if (e.hidden) return false; const b = e.getBoundingClientRect(); return !(b.right <= t.left || t.right <= b.left || b.bottom <= t.top || t.bottom <= b.top); })), 'the English line moves left of it too');
  ok(tq && tq.r.left >= 0 && tq.r.right <= tq.vw && tq.r.bottom <= tq.vh, 'transcript fully on screen', tq && JSON.stringify(tq.r));
  await yt.screenshot({ path: T + 'shot_yt_tx.png' });
  // hover a word in the transcript → card
  const tw = await yt.evaluate(() => { const s = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.tx .r .w.content')].find(x => /雨/.test(x.textContent)); const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  // 1.21.0 (his ask): the transcript's pop-up waits 0.6 s, and passing over a word doesn't open it
  const cardUp = () => yt.evaluate(() => { const c = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card'); return !!c && !c.hidden; });
  await yt.mouse.move(tw.x - 3, tw.y); await yt.mouse.move(tw.x, tw.y); await sleep(300); await yt.mouse.move(20, 20); await sleep(800);
  ok(!(await cardUp()), 'transcript: passing over a word (0.3 s) opens no pop-up');
  await yt.mouse.move(tw.x - 3, tw.y); await yt.mouse.move(tw.x, tw.y); await sleep(350);
  ok(!(await cardUp()), 'transcript: still waiting after 0.35 s');
  await sleep(650);
  const tcard = await yt.evaluate(() => { const c = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card'); return c && !c.hidden ? c.innerText.split('\n')[0] : ''; });
  ok(/雨/.test(tcard), 'hover a word in the transcript → card', tcard);
  // 1.22.0 (his ask): ✦ Breakdown subtitles = AI breaks down every line and fixes it
  await yt.mouse.move(20, 20); await sleep(200);
  const bdN0 = bdAsked.length;
  const bdaT = () => yt.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx .bdall'); return b ? b.textContent : null; });
  ok(/Breakdown subtitles/.test(await bdaT() || ''), 'transcript: a ✦ Breakdown subtitles button', await bdaT());
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx .bdall').click());
  await sleep(150); const bdaRun = await bdaT();
  for (let n = 0; n < 40 && !/Breakdown subtitles/.test(await bdaT() || ''); n++) await sleep(250);
  ok(/Stop · \d+\/\d+/.test(bdaRun) || bdAsked.length > bdN0, 'while it runs: ■ Stop · N/M', bdaRun);
  const bdN1 = bdAsked.length;
  ok(bdN1 - bdN0 >= 1 && /Breakdown subtitles/.test(await bdaT()), 'the lines not broken down yet are asked (the others were by earlier cards), then the button is back', String(bdN1 - bdN0));
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx .bdall').click()); await sleep(600);
  ok(bdAsked.length === bdN1, 'again: nothing left to ask (every line is done)', String(bdAsked.length - bdN1));
  // click a line → the video goes there
  await yt.evaluate(() => { [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.tx .r .t')][2].click(); }); await sleep(600);
  const tnow = await yt.evaluate(() => document.querySelector('video').currentTime);
  tq = await txQ();
  ok(tnow >= 8 && tnow < 9.5 && tq.cur === '2', 'click a line → the video jumps there and it follows', tnow.toFixed(2) + ' cur ' + (tq && tq.cur));
  await yt.mouse.move(5, 5); await yt.evaluate(() => document.querySelector('video').pause());
  // a wide window: the transcript sits beside the player
  await yt.setViewportSize({ width: 1500, height: 700 }); await sleep(600);
  tq = await txQ();
  ok(tq && tq.r.left >= 980 && tq.r.right <= 1500, 'wide window: transcript beside the player', tq && JSON.stringify(tq.r));
  await yt.screenshot({ path: T + 'shot_yt_tx_wide.png' });
  await yt.keyboard.press('Shift+G'); await sleep(500);
  ok(!(await txQ()), 'G closes it');
  await yt.setViewportSize({ width: 1100, height: 700 }); await sleep(400);

  // 字: the subtitle settings menu on the video
  await yt.mouse.move(5, 5); await sleep(300);
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 1.2; v.pause(); }); await sleep(500);
  const R = () => document.getElementById('kotoba-manga-yt').shadowRoot;
  const menuQ = () => yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, m = r.querySelector('.menu'); if (!m || m.hidden) return null;
    const mr = m.getBoundingClientRect(), bad = [];
    for (const row of m.querySelectorAll('.row')) { const kids = [...row.children].map(k => k.getBoundingClientRect()); for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) { const a = kids[i], b = kids[j]; if (a.right > b.left + 0.5 && b.right > a.left + 0.5 && a.bottom > b.top + 0.5 && b.bottom > a.top + 0.5) bad.push(row.dataset.key); } if (row.scrollWidth > row.clientWidth + 1) bad.push(row.dataset.key + ' spills'); }
    return { keys: [...m.querySelectorAll('.row')].map(x => x.dataset.key), sub: m.querySelector('.sub').textContent, r: mr.toJSON(), vw: innerWidth, vh: innerHeight, bad, scroll: m.scrollHeight > m.clientHeight }; });
  await yt.click('.kmg-yt-btn'); await sleep(300);
  let mq = await menuQ();
  ok(mq && ['ytOn', 'ytAuto', 'ytTranslate', 'ytSize', 'ytFuri', 'ytPitch', 'ytUnderline', 'ytPause', 'ytAudio', 'ytPic', 'ctx'].every(k => mq.keys.includes(k)), '字 opens a menu with every YouTube setting', mq && mq.keys.join(','));
  ok(mq && /auto-generated\) · 3 lines/.test(mq.sub), 'it says which subtitles are used', mq && mq.sub);
  ok(mq && mq.r.left >= 0 && mq.r.top >= 0 && mq.r.right <= mq.vw && mq.r.bottom <= mq.vh && !mq.bad.length, 'menu fully on screen, nothing overlaps in it', mq && JSON.stringify({ r: mq.r, bad: mq.bad }));
  await yt.screenshot({ path: T + 'shot_yt_menu.png' });
  const menuTop = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, m = r.querySelector('.menu').getBoundingClientRect(), st = r.querySelector('.stats'); if (st.hidden) return 'no bar'; const e = document.elementFromPoint ? null : null; const s2 = st.getBoundingClientRect(); const x = Math.max(m.left, s2.left) + 4, y = Math.max(m.top, s2.top) + 4; const hit = r.elementFromPoint(x, y); return hit && hit.closest('.menu') ? 'menu' : hit ? hit.className : 'none'; });
  ok(menuTop === 'menu' || menuTop === 'no bar', 'the menu is on top of the comprehension bar where they meet', menuTop);
  await yt.evaluate(() => { const m = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu'); m.scrollTop = m.querySelector('[data-key=ytListen]').offsetTop - 40; }); await sleep(200);
  await yt.screenshot({ path: T + 'shot_yt_menu_play.png' });
  await yt.evaluate(() => { document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu').scrollTop = 0; });
  // looks like Kotoba Mine: its shadow / dark box / height settings carry over ("Same as Kotoba Mine", on by default)
  const lineLook = () => yt.evaluate(() => { const l = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.line'); return { bg: l.style.background, sh: l.style.textShadow, bottom: parseFloat(l.style.bottom) }; });
  let lk0 = await lineLook();
  ok(/rgba\(0, 0, 0, 0\)/.test(lk0.bg) && lk0.sh && lk0.sh !== 'none', 'default: Kotoba Mine look (shadow, no dark box)', JSON.stringify(lk0));
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; await chrome.storage.local.set({ settings: { ...s, subBox: 60, subShadow: 0, subBottom: 20 } }); });
  await yt.keyboard.press('Escape'); await yt.click('.kmg-yt-btn'); await sleep(600);
  const lk1 = await lineLook();
  ok(/0\.6\)/.test(lk1.bg) && lk1.sh === 'none' && lk1.bottom > lk0.bottom + 20, 'changing Kotoba Mine\'s subtitle settings changes these too', JSON.stringify(lk1));
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; await chrome.storage.local.set({ settings: { ...s, subBox: 0, subShadow: 4, subBottom: 7 } }); });
  await yt.keyboard.press('Escape'); await yt.click('.kmg-yt-btn'); await sleep(600);
  // pitch colours off from the menu → the line follows, and so does the popup's setting
  await yt.evaluate(() => { const s = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu [data-key=ytPitch] select'); s.value = 'off'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(700);
  ok(!/pa-/.test(await pas()) && (await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.ytPitch)) === 'off', 'menu: pitch colours off → line changes, saved like the popup', await pas());
  const fs0 = await yt.evaluate(() => parseFloat(document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.line').style.fontSize));
  await yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.menu [data-key=ytSize] button')][1].click()); await sleep(500);
  const fs1 = await yt.evaluate(() => parseFloat(document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.line').style.fontSize));
  ok(fs1 > fs0 * 1.05, 'menu: + makes the subtitles bigger', fs0.toFixed(1) + ' → ' + fs1.toFixed(1));
  ok((await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.ytMatchKM)) === false, 'changing the look here switches to your own values (from Kotoba Mine\'s)');
  ok(!!(await menuQ()), 'the menu stays open while you change things');
  ok(await yt.evaluate(() => document.querySelector('video').paused), 'clicks in the menu do not play / pause the video');
  // off switch → ours hidden, YouTube's captions back
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu [data-key=ytOn] input').click()); await sleep(600);
  ok(!(await line()) && await yt.evaluate(() => getComputedStyle(document.querySelector('.ytp-caption-window-container')).display !== 'none'), "menu: Show Kotoba subtitles off → ours hidden, YouTube's captions back");
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu [data-key=ytOn] input').click()); await sleep(600);
  ok(/先輩/.test(await line()), 'and on again');
  await yt.keyboard.press('Escape'); await sleep(200);
  ok(!(await menuQ()), 'Esc closes the menu');
  // 1.21.0: Kotoba Web on / off for this site (Shift+H, 字 menu, popup)
  await yt.mouse.move(5, 5); await yt.evaluate(() => document.body.focus()); await yt.keyboard.press('Shift+H'); await sleep(900);
  const offSaved = await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.siteOff || []);
  ok(!(await line()) && offSaved.includes('www.youtube.com'), 'Shift+H: Kotoba Web off for this site → our line gone, saved per site', JSON.stringify(offSaved));
  ok(await yt.evaluate(() => getComputedStyle(document.querySelector('.ytp-caption-window-container')).display !== 'none'), "…and YouTube's own captions are back");
  ok(await yt.evaluate(() => document.querySelector('.ytp-subtitles-button').getAttribute('aria-pressed') === 'false'), "…but YouTube's captions stay off (no Japanese captions left on to turn off by hand)");
  await yt.keyboard.press('Shift+D'); await sleep(400);
  ok(!(await line()), 'while off, our other keys do nothing (Shift+D)');
  await yt.click('.kmg-yt-btn'); await sleep(400);
  const sOn = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, i = r.querySelector('.menu [data-key=siteOn] input'); return i ? { first: r.querySelector('.menu .row').dataset.key, checked: i.checked, label: i.closest('.row').textContent } : null; });
  ok(sOn && sOn.first === 'siteOn' && !sOn.checked && /Kotoba Web on YouTube \(Shift\+H\)/.test(sOn.label), '字 menu: first row "Kotoba Web on YouTube (Shift+H)", unticked while off', JSON.stringify(sOn));
  await yt.screenshot({ path: T + 'shot_yt_siteoff_menu.png' });
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu [data-key=siteOn] input').click()); await sleep(900);
  ok(/先輩/.test(await line()) && !(await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.siteOff || [])).length, 'menu switch on → the line is back');
  await yt.keyboard.press('Escape'); await sleep(200);
  await yt.keyboard.press('Shift+H'); await sleep(700); await yt.keyboard.press('Shift+H'); await sleep(900);
  ok(/先輩/.test(await line()), 'Shift+H twice: off and on again');
  await yt.click('.kmg-yt-btn'); await sleep(300); await yt.mouse.click(60, 60); await sleep(300);
  ok(!(await menuQ()), 'a click outside closes it');
  // a small window: the menu still fits (it scrolls)
  await yt.setViewportSize({ width: 760, height: 430 }); await sleep(400);
  await yt.click('.kmg-yt-btn'); await sleep(300);
  mq = await menuQ();
  ok(mq && mq.r.left >= 0 && mq.r.top >= 0 && mq.r.right <= mq.vw && mq.r.bottom <= mq.vh && !mq.bad.length, 'small window: menu on screen (scrolls when needed)', mq && JSON.stringify({ r: mq.r, scroll: mq.scroll, bad: mq.bad }));
  await yt.screenshot({ path: T + 'shot_yt_menu_small.png' });
  await mgSW.evaluate(async () => { const s = (await chrome.storage.sync.get('settings')).settings; await chrome.storage.sync.set({ settings: { ...s, ytPitch: 'all', ytSize: 100, ytMatchKM: true } }); });

  // ---------- 1.12.0: the English line, playback modes (pause after each line, prime), transcript tools, tracker ----------
  await yt.keyboard.press('Escape'); await yt.setViewportSize({ width: 1100, height: 700 }); await yt.mouse.move(5, 5); await sleep(500);
  const Q = () => yt.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'), r = h.shadowRoot, l = r.querySelector('.line'), e = r.querySelector('.en'), m = r.querySelector('.modes'), c = r.querySelector('.card'), v = document.querySelector('video');
    return { ja: l.hidden ? '' : l.textContent, jaCls: l.className, jr: l.getBoundingClientRect().toJSON(), en: e.hidden ? '' : e.textContent, enCls: e.className, er: e.getBoundingClientRect().toJSON(), modes: m.hidden ? '' : m.textContent, mr: m.getBoundingClientRect().toJSON(),
      card: c && !c.hidden ? c.innerText.split('\n')[0] : '', t: v.currentTime, paused: v.paused, enHow: h.dataset.en || '' }; });
  const until = async (f, ms = 4000) => { let q; for (let i = 0; i < ms / 100; i++) { q = await Q(); if (f(q)) return q; await sleep(100); } return q; };
  await yt.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 1.5; });
  let q = await until(x => /Senpai/.test(x.en));
  ok(q.enHow === 'English' && /Senpai, what are you doing\?/.test(q.en), "English line: the video's English shows with the Japanese line", q.enHow + ' · ' + q.en);
  ok(q.er.top >= q.jr.bottom - 1 && q.ja, 'English below the Japanese (default), both on screen', JSON.stringify({ ja: q.jr.bottom, en: q.er.top }));
  ok(await yt.evaluate(() => __loads.length) === 1, "the English came with the player's own token (no extra load, YouTube's track unchanged)");
  await yt.screenshot({ path: T + 'shot_yt_dual.png' });
  await setYt({ ytEnPos: 'above' }); q = await until(x => x.er.bottom <= x.jr.top + 1, 2000);
  ok(q.er.bottom <= q.jr.top + 1, 'English goes: above → over the Japanese', JSON.stringify({ en: q.er.bottom, ja: q.jr.top }));
  await setYt({ ytEnPos: 'below' }); await sleep(400);
  await yt.keyboard.press('Shift+E'); q = await until(x => /blur/.test(x.enCls), 1500);
  ok(/blur/.test(q.enCls) && q.en, 'E → English blurred (hover to read it)', q.enCls);
  await yt.keyboard.press('Shift+E'); q = await until(x => !x.en, 1500);
  ok(!q.en && q.ja, 'E again → English hidden', q.en);
  await yt.keyboard.press('Shift+E'); q = await until(x => x.en && !/blur/.test(x.enCls), 1500);
  ok(q.en && !/blur/.test(q.enCls), 'E again → shown', q.enCls);
  ok((await mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings.ytEn)) === 'show', 'saved like the popup setting');
  await yt.keyboard.press('Shift+J'); q = await until(x => /blur/.test(x.jaCls), 1500);
  ok(/blur/.test(q.jaCls), 'Shift+J → Japanese blurred', q.jaCls);
  await yt.keyboard.press('Shift+J'); q = await until(x => !x.ja, 1500);
  ok(!q.ja && q.en, 'Shift+J again → Japanese hidden, English stays', JSON.stringify({ ja: q.ja, en: q.en, cls: q.jaCls }));
  await yt.keyboard.press('Shift+J'); q = await until(x => x.ja && !/blur/.test(x.jaCls), 1500);
  ok(q.ja && !/blur/.test(q.jaCls), 'and shown again');

  // P: pause after each line
  await yt.keyboard.press('Shift+P'); await sleep(200);
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 6.2; v.play(); });
  q = await until(x => x.paused, 3000);
  ok(q.paused && q.t > 7.1 && q.t < 7.6, 'P: the video pauses at the end of the line', q.t.toFixed(2));
  ok(/Pause after each line/.test(q.modes), 'a small tag on the video says so', q.modes);
  await yt.screenshot({ path: T + 'shot_yt_pause.png' });
  await yt.keyboard.press('Shift+P'); await sleep(300);
  ok(!(await Q()).modes, 'P again → off, tag gone');

  // N: prime listening — the English first (Japanese hidden), then the line plays
  await yt.keyboard.press('Shift+N'); await sleep(300);
  ok(/Prime listening/.test((await Q()).modes), 'N → prime listening (tag says so)', (await Q()).modes);
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 3.3; v.play(); });
  q = await until(x => /prime-hide/.test(x.jaCls), 3000);
  ok(/prime-hide/.test(q.jaCls) && q.paused && /I like cats/.test(q.en) && q.t >= 3.95 && q.t < 4.3, 'line 2: paused at its start, its English shows first, the Japanese waits', JSON.stringify({ t: q.t.toFixed(2), en: q.en, cls: q.jaCls }));
  await yt.screenshot({ path: T + 'shot_yt_prime.png' });
  q = await until(x => !x.paused, 4000);
  ok(!q.paused && !/prime-hide/.test(q.jaCls) && /猫/.test(q.ja), 'then the Japanese shows and the line plays', JSON.stringify({ t: q.t.toFixed(2), cls: q.jaCls }));
  await yt.evaluate(() => document.querySelector('video').pause());
  // prime + i+1: on line 2 (one word you don't know: 好き; 猫 is a name) it stops on the Japanese, that word's card open
  await yt.keyboard.press('Shift+N'); await sleep(300);
  ok(/Prime \+ i\+1/.test((await Q()).modes), 'N again → prime + i+1', (await Q()).modes);
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 3.3; v.play(); });
  q = await until(x => x.paused && x.t > 3.9, 3000);
  await sleep(300); q = await Q();
  ok(q.paused && /猫/.test(q.ja) && !/prime-hide/.test(q.jaCls) && !q.en && /好/.test(q.card), "i+1 line: it stops on the Japanese with the new word's card open (no English)", JSON.stringify({ t: q.t.toFixed(2), en: q.en, card: q.card }));
  await yt.screenshot({ path: T + 'shot_yt_primeplus.png' });
  await sleep(1500);
  ok((await Q()).paused, 'and waits until you press play');
  await yt.evaluate(() => document.querySelector('video').play()); await sleep(400);
  ok(!(await Q()).paused, 'play → it goes on');
  await yt.keyboard.press('Shift+N'); await sleep(300);
  ok(!(await Q()).modes, 'N again → normal');
  await yt.evaluate(() => document.querySelector('video').pause()); await yt.mouse.click(1050, 680); await yt.mouse.move(5, 5); await sleep(300);

  // the transcript, like Kotoba Mine's: filter, search, Play in a row, Test myself + Check, Sync
  await yt.keyboard.press('Shift+G'); await sleep(700);
  const TX = () => yt.evaluate(() => { const t = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx'); if (!t || t.hidden) return null;
    const vis = [...t.querySelectorAll('.r')].filter(r => r.offsetParent); return { shown: vis.map(r => r.querySelector('.j').textContent), note: t.querySelector('.fnote').hidden ? '' : t.querySelector('.fnote').textContent,
      run: t.querySelector('.runw').hidden ? '' : t.querySelector('.runbtn').textContent, test: !t.querySelector('.testw').hidden, testing: t.classList.contains('testing'), chk: vis.map(r => getComputedStyle(r.querySelector('.chk')).display), sync: t.querySelector('.sync').textContent, cen: [...t.querySelectorAll('.cen')].map(x => x.textContent) }; });
  const txDo = (sel, fn) => yt.evaluate(([sel, fn]) => { const n = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx ' + sel); (new Function('n', fn))(n); }, [sel, fn]);
  const setFilter = v => txDo('.flt', `n.value = '${v}'; n.dispatchEvent(new Event('change'));`);
  let x0 = await TX();
  ok(x0 && x0.shown.length === 3 && !x0.note && !x0.run && /Synced/.test(x0.sync), 'transcript: all lines, Sync on, no filter note', JSON.stringify(x0));
  await setFilter('i1'); await sleep(400); x0 = await TX();
  ok(x0.shown.length === 1 && /猫/.test(x0.shown[0]) && /^1 line with exactly one new word/.test(x0.note) && /Play in a row/.test(x0.run), 'i+1 lines: only line 2, a note, ▶ Play in a row', JSON.stringify(x0));
  await setFilter('all'); await sleep(300);
  // search: typing is not a shortcut (D would jump)
  const tBefore = (await Q()).t;
  await txDo('.q', 'n.focus();'); await yt.keyboard.type('doing'); await sleep(500); x0 = await TX();
  ok(x0.shown.length === 1 && /先輩/.test(x0.shown[0]) && /1 line with “doing”/.test(x0.note), 'search finds the English', JSON.stringify(x0));
  ok(Math.abs((await Q()).t - tBefore) < 0.05, 'typing in the search box fires no keys (no D jump)');
  await yt.keyboard.press('Enter'); await sleep(500); q = await Q();
  ok(!q.paused && q.t > 1 && q.t < 2, 'Enter plays the first match', q.t.toFixed(2));
  q = await until(x => x.paused, 4000);
  ok(q.paused && q.t > 3.8 && q.t < 4.3, 'once: it stops at the end of that line', q.t.toFixed(2));
  await txDo('.q', "n.value = ''; n.dispatchEvent(new Event('input'));"); await sleep(300);
  await txDo('.q', 'n.focus();'); await yt.keyboard.type('あめ'); await sleep(500); x0 = await TX();
  ok(x0.shown.length === 1 && /雨/.test(x0.shown[0]), 'search by kana reading (あめ → 雨)', JSON.stringify(x0.shown));
  await yt.keyboard.press('Escape'); await sleep(300); x0 = await TX();
  ok(x0.shown.length === 3 && !x0.note, 'Esc clears the search', JSON.stringify(x0));
  // Play in a row: the two lines with 。, a 0.5 s pause between them
  await mgSW.evaluate(async () => { const s = (await chrome.storage.sync.get('settings')).settings; await chrome.storage.sync.set({ settings: { ...s, ytRunGap: 0.5 } }); });
  await txDo('.q', "n.value = '。'; n.dispatchEvent(new Event('input'));"); await sleep(400);
  await yt.evaluate(() => { document.querySelector('video').currentTime = 0.2; }); await sleep(300);
  await txDo('.runbtn', 'n.click();'); await sleep(600);
  x0 = await TX(); q = await Q();
  ok(/Stop · 1\/2/.test(x0.run) && /In a row 1\/2/.test(q.modes) && !q.paused && q.t >= 4 && q.t < 5, 'Play in a row: line 2 plays first, the button and the tag count', JSON.stringify({ run: x0.run, modes: q.modes, t: q.t.toFixed(2) }));
  q = await until(x => x.t > 8.05 && !x.paused, 6000);
  ok(q.t > 8 && q.t < 9.5 && /2\/2/.test(q.modes), 'then line 3', JSON.stringify({ t: q.t.toFixed(2), modes: q.modes }));
  q = await until(x => x.paused && !x.modes, 6000); x0 = await TX();
  ok(q.paused && q.t > 11 && q.t < 11.6 && /▶ Play in a row/.test(x0.run), 'it stops after the last line', JSON.stringify({ t: q.t.toFixed(2), run: x0.run }));
  await txDo('.q', "n.value = ''; n.dispatchEvent(new Event('input'));"); await sleep(300);
  // Known lines + Test myself: you learn 好き → line 2 is known
  await mgSW.evaluate(async () => { await km({ type: 'km-mark', word: '好き', status: 'KNOWN' }); knownP = null; broadcast({ type: 'mm-known-changed' }); });
  await setFilter('known');
  for (let i = 0; i < 30; i++) { x0 = await TX(); if (x0.shown.length === 1) break; await sleep(200); }
  ok(x0.shown.length === 1 && /猫/.test(x0.shown[0]) && /1 line where you know every word/.test(x0.note) && x0.test, 'Known lines: the line you know every word of, Test myself offered', JSON.stringify(x0));
  await txDo('.tst', 'n.click();'); await sleep(300);
  await txDo('.r:not(.out) .chk', 'n.click();'); await sleep(300); x0 = await TX();
  ok(x0.testing && x0.chk[0] !== 'none' && /I like cats/.test(x0.cen[0] || ''), 'Test myself: Check shows the English of the line', JSON.stringify(x0));
  await yt.screenshot({ path: T + 'shot_yt_tx_test.png' });
  await txDo('.ro summary', 'n.click();'); await sleep(300);
  await yt.screenshot({ path: T + 'shot_yt_tx_tools.png' });
  const txOv = await yt.evaluate(() => { const t = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx'), bad = [];
    const els = [...t.querySelectorAll('.tb > *, .tb .runw > *, .rm > *')].filter(e => e.offsetParent);
    const r = t.getBoundingClientRect(); for (const e of els) { const b = e.getBoundingClientRect(); if (b.right > r.right + 0.5 || b.left < r.left - 0.5) bad.push('out ' + e.className); }
    const tb = [...t.querySelectorAll('.tb > *')].filter(e => e.offsetParent).map(e => [e.className || e.tagName, e.getBoundingClientRect()]);
    for (let i = 0; i < tb.length; i++) for (let j = i + 1; j < tb.length; j++) { const a = tb[i][1], b = tb[j][1]; if (a.right > b.left + 0.5 && b.right > a.left + 0.5 && a.bottom > b.top + 0.5 && b.bottom > a.top + 0.5) bad.push(tb[i][0] + ' × ' + tb[j][0]); }
    return bad; });
  ok(!txOv.length, 'transcript tools: nothing overlaps, nothing sticks out', txOv.join(', '));
  await txDo('.ro summary', 'n.click();'); await sleep(200);
  await txDo('.tst', 'n.click();');
  // Learning words (何 became Learning when its card was made) and Words in Anki (Kotoba Mine's Anki sync)
  await setFilter('learning');
  for (let i = 0; i < 20; i++) { await sleep(200); x0 = await TX(); if (/learning/.test(x0.note)) break; }
  ok(x0.shown.length === 2 && /何/.test(x0.shown[0]) && !x0.shown.some(t => /猫/.test(t)) && /2 lines with a word you're learning/.test(x0.note) && /Play in a row/.test(x0.run), 'Learning words: the lines with 何 and 雨 (cards made earlier), not the known line; Play in a row offered', JSON.stringify(x0));
  await setFilter('anki'); await sleep(400); x0 = await TX();
  ok(x0.shown.length === 0 && /No words here have an Anki card/.test(x0.note), 'Words in Anki: none before Kotoba Mine knows any', JSON.stringify(x0));
  await kmSW.evaluate(async () => chrome.storage.local.set({ ankiWords: [['雨', 'LEARNING', 3, 0]], ankiMeta: { at: Date.now() } }));
  await mgSW.evaluate(() => { knownP = null; broadcast({ type: 'mm-known-changed' }); });
  for (let i = 0; i < 30; i++) { x0 = await TX(); if (x0.shown.length === 1) break; await sleep(200); }
  ok(x0.shown.length === 1 && /雨/.test(x0.shown[0]) && /1 line with a word that has an Anki card/.test(x0.note), 'Words in Anki: the line with 雨 after the Anki sync', JSON.stringify(x0));
  await yt.screenshot({ path: T + 'shot_yt_tx_anki.png' });
  await setFilter('all'); await sleep(300);
  // where we are: always one line highlighted (between lines: the last one said), Sync jumps there at once
  const HL = () => yt.evaluate(() => { const t = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx'), rows = t.querySelector('.rows'), c = [...t.querySelectorAll('.r.cur')];
    return { cur: c.map(r => +r.dataset.i), gap: c.map(r => r.classList.contains('gap')), top: rows.scrollTop, want: c[0] ? Math.min(rows.scrollHeight - rows.clientHeight, Math.max(0, (c[0].previousElementSibling || c[0]).offsetTop - 4)) : -1 }; });
  await yt.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 0.3; }); await sleep(400);
  let hl = await HL();
  ok(hl.cur.length === 1 && hl.cur[0] === 0, 'before the first line: line 1 is highlighted', JSON.stringify(hl));
  await yt.evaluate(() => { document.querySelector('video').currentTime = 7.6; }); await sleep(400); hl = await HL();
  ok(hl.cur.length === 1 && hl.cur[0] === 1 && hl.gap[0], 'between lines: the line just said stays highlighted', JSON.stringify(hl));
  await yt.evaluate(() => { document.querySelector('video').currentTime = 8.5; }); await sleep(400); hl = await HL();
  ok(hl.cur.length === 1 && hl.cur[0] === 2 && !hl.gap[0], 'a line playing: that line', JSON.stringify(hl));
  await txDo('.rows', "n.style.maxHeight = '60px';"); // small, so the list scrolls
  await txDo('.sync', 'n.click();'); await sleep(200);
  ok(!/Synced/.test((await TX()).sync), 'Sync button turns following off');
  await txDo('.rows', 'n.scrollTop = 0;'); await sleep(100);
  await txDo('.sync', 'n.click();'); hl = await HL();
  ok(/Synced/.test((await TX()).sync) && hl.want > 0 && Math.abs(hl.top - hl.want) < 6, 'Sync jumps to the line at once (no smooth scroll)', JSON.stringify(hl));
  await setFilter('known'); await sleep(300); hl = await HL();
  ok(hl.cur.length === 1 && hl.cur[0] === 1, 'filtered list: the nearest line shown before it is highlighted', JSON.stringify(hl));
  await setFilter('all'); await txDo('.rows', "n.style.maxHeight = '';"); await sleep(200);

  // Mine and Queue tabs, like Kotoba Mine's (1.13)
  const tabDo = id => txDo(`.tab[data-tab="${id}"]`, 'n.click();');
  const PANE = () => yt.evaluate(() => { const t = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx'), p = t.querySelector('.pane.' + t.dataset.tab);
    return { tab: t.dataset.tab, rows: p ? [...p.querySelectorAll('.pl > .mrow')].map(r => ({ w: r.querySelector('.mw').firstChild.textContent, line: r.querySelector('.mline').textContent, tgt: (() => { const t = r.querySelector('.tgt'); if (!t) return ''; const c = t.cloneNode(true); c.querySelectorAll('rt').forEach(x => x.remove()); return c.textContent; })(), mean: (r.querySelector('.mean') || {}).textContent || '', btn: [...r.querySelectorAll('.mbtn button')].map(b => b.textContent) })) : [],
      head: p ? p.querySelector('.ph').innerText : '', qn: t.querySelector('.tab .qn').textContent, rowsShown: !!t.querySelector('.rows').offsetParent }; });
  await tabDo('mine'); await sleep(900); let pm = await PANE();
  ok(pm.tab === 'mine' && !pm.rowsShown && /of words known/.test(pm.head) && /Filters/.test(pm.head), 'Mine tab: the summary and the filters, the transcript lines hidden', JSON.stringify(pm).slice(0, 300));
  await txDo('.pane.mine .lk', 'n.click();'); await sleep(900); pm = await PANE(); // Clear filters
  ok(pm.rows.length >= 2 && pm.rows.every(r => r.tgt && r.line.includes(r.tgt)), 'Clear filters: every new word, each with its line and the word marked', JSON.stringify(pm.rows));
  ok(!pm.rows.some(r => /先輩|好き/.test(r.w)), 'known words are not in the list', pm.rows.map(r => r.w).join(','));
  await yt.screenshot({ path: T + 'shot_yt_mine.png' });
  const mineW = pm.rows.map(r => r.w), mineTgt = pm.rows.map(r => r.tgt);
  await txDo('.pane.mine .pl > .mrow .mbtn .sb:not(.pri)', 'n.click();'); await sleep(300); pm = await PANE();
  ok(pm.rows[0].btn[0] === '✓ Queued' && pm.qn === '(1)', '+ Queue: the word goes to the Queue (count on its tab)', JSON.stringify({ b: pm.rows[0].btn, qn: pm.qn }));
  // W on a hovered word queues it
  const wq = await yt.evaluate(() => { const s = document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.pane.mine .pl > .mrow')[1].querySelector('.tgt'); s.scrollIntoView({ block: 'center' }); const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await yt.mouse.move(wq.x - 3, wq.y); await yt.mouse.move(wq.x, wq.y); await sleep(500);
  await yt.keyboard.press('Shift+W'); await sleep(400); pm = await PANE();
  ok(pm.qn === '(2)', 'W on a hovered word queues it', pm.qn);
  // K / L / U / I on a hovered word mark it (again = unmark); the mark shows at once
  await yt.keyboard.press('Shift+K'); await sleep(1200);
  const markedK = await kmSW.evaluate(async () => { const st = (await chrome.storage.local.get('wordMarks')).wordMarks || {}; return JSON.stringify(st); });
  ok(new RegExp(mineW[1] + '[^,]*KNOWN').test(markedK), 'K on a hovered word: marked known in Kotoba Mine', markedK.slice(0, 200));
  pm = await PANE();
  ok(!pm.rows.some(r => r.w === mineW[1]), 'and it leaves the Mine list (you know it now)', pm.rows.map(r => r.w).join(','));
  // the word left the list: K again on it in the transcript
  await tabDo('transcript'); await sleep(400);
  const tw2 = await yt.evaluate(t => { const s = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.tx .r .w.content')].find(x => { const c = x.cloneNode(true); c.querySelectorAll('rt').forEach(y => y.remove()); return c.textContent === t; }); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, mineTgt[1]);
  ok(!!tw2, 'the word in the transcript', mineTgt[1]);
  if (tw2) { await yt.mouse.move(tw2.x - 3, tw2.y); await yt.mouse.move(tw2.x, tw2.y); await sleep(500); await yt.keyboard.press('Shift+K'); await sleep(1200); }
  const markedK2 = await kmSW.evaluate(async () => JSON.stringify((await chrome.storage.local.get('wordMarks')).wordMarks || {}));
  ok(!new RegExp(mineW[1] + '[^,]*KNOWN').test(markedK2), 'K again: the mark is removed', markedK2.slice(0, 200));
  await yt.mouse.move(5, 5); await sleep(300);
  // Mine › Grammar (1.24, Kotoba Mine 0.48): grammar points by pattern at once, filters, I know this (greyed), grammar cloze card, Check with AI
  await tabDo('mine'); await sleep(500);
  await txDo('.pane.mine .mview .sb:nth-child(2)', 'n.click();');
  const GR = () => yt.evaluate(() => { const p = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.pane.mine'); return { head: p.querySelector('.ph').innerText, rows: [...p.querySelectorAll('.pl > .grow')].map(r => ({ name: r.querySelector('.gn').textContent, tags: r.querySelector('.mtags').innerText, known: r.classList.contains('known'), tgt: [...r.querySelectorAll('.tgt')].map(t => { const c = t.cloneNode(true); c.querySelectorAll('rt').forEach(x => x.remove()); return c.textContent; }).join('') })) }; });
  let gr = null; for (let i = 0; i < 40 && !(gr && gr.rows.length); i++) { await sleep(250); gr = await GR(); }
  const teiru = gr.rows.find(r => r.name === 'ている');
  ok(teiru && /N5/.test(teiru.tags) && /て/.test(teiru.tgt) && /Found by patterns/.test(gr.head) && /Check with AI/.test(gr.head) && gr.rows.some(r => /です/.test(r.name)), 'Grammar: points from patterns with level and the grammar part marked in the line', JSON.stringify(gr).slice(0, 500));
  await txDo('.pane.mine .mf .chip:nth-child(2)', 'n.click();'); await sleep(500); gr = await GR(); // N4 only
  ok(!gr.rows.some(r => /N5/.test(r.tags)), 'Level chip N4: N5 points hidden', gr.rows.map(r => r.name).join(','));
  await txDo('.pane.mine .mf .chip:nth-child(2)', 'n.click();'); await sleep(500);
  await yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.pane.mine .grow')].find(r => /です/.test(r.querySelector('.gn').textContent)).querySelector('.mbtn .sb:not(.pri)').click()); await sleep(1200); gr = await GR();
  const gk = await kmSW.evaluate(async () => (await chrome.storage.local.get('grammarKnown')).grammarKnown || []);
  ok(gr.rows.some(r => /です/.test(r.name) && r.known && /Known/.test(r.tags)) && gk.some(x => /です/.test(x)), 'I know this: greyed out here and saved in Kotoba Mine', JSON.stringify(gk));
  await yt.screenshot({ path: T + 'shot_yt_grammar.png' });
  const gn0 = anki.notes.length;
  await yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.pane.mine .grow')].find(r => r.querySelector('.gn').textContent === 'ている').querySelector('.mbtn .sb.pri').click());
  for (let i = 0; i < 240 && anki.notes.length === gn0; i++) await sleep(250);
  await sleep(500);
  const gnote = anki.notes[gn0];
  ok(gnote && anki.notes.length === gn0 + 1 && /Grammar$/.test(gnote.deckName) && /\{\{c1::<span class="km-gram">/.test(gnote.fields.Text) && gnote.fields.Word === 'ている' && (gnote.tags || []).includes('km-grammar'), 'Card: one sentence cloze, grammar part hidden and highlighted on the back, Grammar deck', gnote ? JSON.stringify({ deck: gnote.deckName, model: gnote.modelName, text: gnote.fields.Text.slice(0, 300), n: anki.notes.length - gn0 }) : 'no note');
  ok(gnote && /\[sound:/.test(gnote.fields.Audio) && !gnote.fields.WordSound, 'Grammar card has the sentence audio (no word audio)', gnote ? JSON.stringify({ audio: gnote.fields.Audio, ws: gnote.fields.WordSound }) : '');
  ok(gcardAsked.length === 1 && /何してるの|してる/.test(gcardAsked[0]) && gnote && /c1::<span class="km-gram">[^}]*してる[^}]*の<\/span>/.test(gnote.fields.Text.replace(/<ruby>|<\/ruby>|<rt>.*?<\/rt>/g, '')) && /TESTHERE/.test(gnote.fields.AIExplanation) && /N5 grammar/.test(gnote.fields.PitchPattern), 'AI checks the grammar card and fixes which part is hidden', gnote ? JSON.stringify({ text: gnote.fields.Text, ai: gnote.fields.AIExplanation, asks: gcardAsked.length }).slice(0, 600) : '');
  ok(gnote && /Cure Dolly · <a href="https:\/\/www\.youtube\.com\/watch\?v=lU5rmrAORDY"[^>]*>Lesson 4/.test(gnote.fields.AIExplanation), 'Grammar card links the Cure Dolly lesson for the point', gnote ? gnote.fields.AIExplanation.slice(-300) : '');
  { const gcd = await yt.evaluate(() => { const r = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.pane.mine .grow')].find(r => r.querySelector('.gn').textContent === 'ている'); const a = r && r.querySelector('.gm a.cdl'); return a ? a.textContent + ' ' + a.href : ''; });
    ok(/Lesson 4.*lU5rmrAORDY/.test(gcd), 'Grammar row links its Cure Dolly lesson', gcd); }
  ok(bdAsked.some(x => /Cure Dolly/.test(x) && /receptive/.test(x)), 'Breakdown prompt follows the Cure Dolly style', bdAsked.length + ' asks');
  ok(gcardAsked.length && /Cure Dolly/.test(gcardAsked[0]) && /zero pronoun/.test(gcardAsked[0]), 'Grammar card prompt asks for the Cure Dolly style', '');
  ok(gnote && (gnote.fields.Examples.match(/class="km-ex km-gex"/g) || []).length === 2 && /<ruby>/.test(gnote.fields.Examples) && /I am reading a book/.test(gnote.fields.Examples) && /km-gram/.test(gnote.fields.Examples), 'Two simple examples with furigana, English and the grammar part marked', gnote ? gnote.fields.Examples.slice(0, 500) : '');
  if (gnote) { // what the back of the card looks like in Anki (cloze revealed), for the screenshot
    const css = /const CSS = `([\s\S]*?)`;/.exec(fs.readFileSync(path.join(__dirname, '../../kotoba-mine/extension/js/anki.js'), 'utf8'))[1], f = gnote.fields;
    const sec = (h, v) => v ? `<div class="km-sec"><h4>${h}</h4>${v}</div>` : '';
    const html = `<style>${css}</style><div class="card nightMode" style="padding:16px"><div class="km-text">${f.Text.replace(/\{\{c1::([\s\S]*?)(::[^}]*)?\}\}/g, '<span class="cloze">$1</span>')}</div>${f.Audio ? '<div>▶ (sentence audio)</div>' : ''}<hr><div class="km-word">${f.PitchGraph}</div><div class="km-pattern">${f.PitchPattern}</div>${sec('SENTENCE', f.SentenceEN)}${sec('IN THIS SENTENCE', f.AIExplanation)}${sec('MORE EXAMPLES', f.Examples)}</div>`;
    const pg = await ctx.newPage(); await pg.setViewportSize({ width: 760, height: 900 }); await pg.setContent(html); await pg.screenshot({ path: T + 'shot_grammar_card_back.png', fullPage: true }); await pg.close();
  }
  await txDo('.pane.mine .gsrc .sb', 'n.click();');
  for (let i = 0; i < 60; i++) { await sleep(250); gr = await GR(); if (/Checked by AI/.test(gr.head)) break; }
  ok(/Checked by AI/.test(gr.head) && gramAsked.length === 1 && gr.rows.length === 2 && gr.rows.every(r => /ている|です/.test(r.name)), 'Check with AI: only the grammar the AI confirmed, saved for the video', JSON.stringify(gr.rows.map(r => r.name)) + ' asks ' + gramAsked.length);
  await yt.screenshot({ path: T + 'shot_yt_grammar_ai.png' });
  await txDo('.pane.mine .mview .sb:nth-child(1)', 'n.click();'); await sleep(400);
  // Queue tab: the words, Make all cards → Anki, Recently made, ▶ Listen
  await tabDo('queue'); await sleep(700); pm = await PANE();
  ok(pm.tab === 'queue' && pm.rows.length === 2 && /2 words queued/.test(pm.head) && /Make all cards/.test(pm.head) && /Cards: types, decks, context/.test(pm.head), 'Queue tab: the 2 words, Make all cards, card types', JSON.stringify(pm).slice(0, 400));
  await txDo('.pane.queue details.qd summary', 'n.click();'); await sleep(1500);
  const cts = await yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.pane.queue .ct-row')].length);
  ok(cts >= 3, "Cards: Kotoba Mine's card types and decks, changeable here", String(cts));
  await yt.screenshot({ path: T + 'shot_yt_queue.png' });
  await txDo('.pane.queue details.qd summary', 'n.click();'); await sleep(200);
  const notes0 = anki.notes.length;
  // 1.20.3 (his ask: see the state): a live box with card N of M, the step + its timer; a slow step warns and offers Skip
  bdSlow = 2500; await setYt({ qSlowX: 0.02 }); await sleep(300);
  await txDo('.pane.queue .qtop .sb.pri', 'n.click();');
  let live = '', warn = false;
  for (let i = 0; i < 40; i++) { await sleep(150); pm = await PANE(); if (/Card [12] of 2/.test(pm.head) && /(AI breakdown|Recording the line audio[^·]*|Adding to Anki through Kotoba Mine) · \d+ s/.test(pm.head)) { live = pm.head; warn = /Taking longer than usual/.test(pm.head) && /Skip this card/.test(pm.head); if (warn) break; } }
  ok(/Card [12] of 2/.test(live) && / · \d+ s/.test(live) && /Making cards: [01] of 2 done/.test(live), 'while making: card 1 of 2, its step and a timer', live.slice(0, 200));
  ok(warn, 'a slow step warns (with what to check) and offers Skip this card', live.slice(0, 300));
  ok(await yt.evaluate(() => !!document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.pane.queue .qrow.busy .bdg.busy')), 'the word being made is marked "making…" in the list');
  await yt.screenshot({ path: T + 'shot_yt_queue_live.png' });
  await setYt({ qSlowX: null }); bdSlow = 0;
  // 1.20.5 (his ask): while you press keys / click / go fullscreen, the batch waits for you, then goes on by itself
  let paused = '';
  for (let i = 0; i < 150 && !paused; i++) { await yt.keyboard.press('Control'); await sleep(160); pm = await PANE(); if (/Paused while you do something/.test(pm.head)) paused = pm.head; if (/Done|Stopped/.test(pm.head)) break; }
  ok(!!paused, 'while you keep pressing keys, card making pauses for you', paused.slice(0, 200) || pm.head.slice(0, 200));
  for (let i = 0; i < 160; i++) { await sleep(250); pm = await PANE(); if (/Done|Stopped/.test(pm.head)) break; }
  ok(/Done: 2 cards made in \d+ s/.test(pm.head) && pm.rows.length === 0 && anki.notes.length >= notes0 + 2 && pm.qn === '', 'Make all cards: both cards go to Anki, the queue empties', JSON.stringify({ head: pm.head.slice(0, 200), notes: anki.notes.length - notes0 }));
  ok(/Recently made \(2\)/.test(pm.head), 'Recently made lists them', pm.head.slice(0, 300));
  // 1.20.7 (his ask): after clicking our buttons, Space still plays / pauses the video (focus goes back to the page)
  await yt.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx .tab[data-tab="queue"]'); b.focus(); b.click(); });
  await sleep(200);
  const foc = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot; return r.activeElement ? r.activeElement.tagName : 'none'; });
  ok(foc === 'none', 'a click on our tab gives the focus back to the page', foc);
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx .tab[data-tab="queue"]').focus());
  const sp0 = await yt.evaluate(() => document.querySelector('video').paused);
  await yt.keyboard.press(' '); await sleep(400);
  const sp1 = await yt.evaluate(() => document.querySelector('video').paused);
  const foc2 = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot; return r.activeElement ? r.activeElement.tagName : 'none'; });
  ok(sp1 !== sp0 && foc2 === 'none', 'Space with the focus on our panel plays / pauses the video (and the next Space goes to the site)', JSON.stringify([sp0, sp1, foc2]));
  await yt.evaluate(() => document.querySelector('video').pause());
  // 1.20.4 (his ask): a word in Recently made opens the dictionary card (Open in Anki ↗ / 🗑 there); click keeps it open
  await txDo('.pane.queue details.qd:nth-of-type(2) summary', 'n.click();'); await sleep(1200);
  const hk = await yt.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.pane.queue .hrow .hk'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, t: b.textContent }; });
  ok(!!hk, 'Recently made: the word is a dictionary word', JSON.stringify(hk));
  if (hk) {
    await yt.mouse.move(hk.x - 3, hk.y); await yt.mouse.move(hk.x, hk.y); await sleep(700);
    await yt.mouse.click(hk.x, hk.y); await sleep(1500);
    const cs = await yt.evaluate(() => { const c = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card:not([hidden])'); return c ? c.innerText : ''; });
    ok(cs && cs.includes(hk.t) && /Open in Anki/.test(cs), 'hover / click it: the dictionary card, with Open in Anki ↗', cs.slice(0, 160).replace(/\n/g, ' '));
    await yt.screenshot({ path: T + 'shot_yt_recent_card.png' });
    await yt.mouse.move(5, 5); await yt.keyboard.press('Escape'); await sleep(300);
  }
  await txDo('.pane.queue details.qd:nth-of-type(2) summary', 'n.click();'); await sleep(200);
  await txDo('.pane.queue details.qd:nth-of-type(2) summary', 'n.click();'); await sleep(200);
  await txDo('.pane.queue details.qd[open] > .sb', 'n.click();'); await sleep(400); pm = await PANE();
  ok(pm.rows.length === 2 && pm.qn === '(2)', 'Queue all again', JSON.stringify({ n: pm.rows.length, qn: pm.qn }));
  await txDo('.pane.queue .qlisten', 'n.click();'); await sleep(600); q = await Q();
  ok(!q.paused && /In a row 1\/2/.test(q.modes), '▶ Listen plays the queued lines one after another', JSON.stringify({ t: q.t, modes: q.modes }));
  await txDo('.pane.queue .qlisten', 'n.click();'); await sleep(300); q = await Q();
  ok(!/In a row/.test(q.modes), 'and stops', q.modes);
  await txDo('.pane.queue .qtop .sb:last-child', 'n.click();'); await sleep(200); // Clear
  await yt.evaluate(() => document.querySelector('video').pause());
  await tabDo('transcript'); await sleep(300);

  // line timing: [ / ] move this video's subtitles, saved per video; start earlier / end later for playing a line
  const firstT = () => yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx .r .t').textContent);
  await yt.keyboard.press(']'); await yt.keyboard.press(']'); await sleep(300);
  let shift = await mgSW.evaluate(async () => (await chrome.storage.local.get('ytShift')).ytShift);
  ok(shift && Math.abs(shift.abc123 - 0.2) < 1e-6, '] ] → subtitles 0.2 s later, saved for this video', JSON.stringify(shift));
  await txDo('.r[data-i="1"] .j', 'n.click();'); await sleep(250); q = await Q();
  ok(q.t >= 4.2 && q.t < 4.8, 'a line now plays from its moved start', q.t.toFixed(2));
  await yt.keyboard.press('['); await yt.keyboard.press('['); await sleep(300);
  shift = await mgSW.evaluate(async () => (await chrome.storage.local.get('ytShift')).ytShift);
  ok(shift && shift.abc123 == null, '[ [ → back to YouTube\'s timing', JSON.stringify(shift));
  await setYt({ ytStartPad: 0.5, ytStopPad: 0.4 }); await sleep(400);
  await txDo('.r[data-i="1"] .j', 'n.click();'); await sleep(200); q = await Q();
  ok(q.t >= 3.5 && q.t < 3.9, 'start earlier by 0.5 s', q.t.toFixed(2));
  q = await until(x => x.paused, 5000);
  ok(q.paused && q.t > 7.7 && q.t < 8.1, 'end later by 0.4 s (line ends 7.4)', q.t.toFixed(2));
  await setYt({ ytStartPad: 0, ytStopPad: 0 }); await sleep(300);
  await yt.evaluate(() => document.querySelector('.kmg-yt-btn').click()); await sleep(400);
  await yt.screenshot({ path: T + 'shot_yt_timing_menu.png' });
  const tmenu = await yt.evaluate(() => { const m = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu'); const r = m.querySelector('[data-key="ytShift"]'); r.scrollIntoView({ block: 'center' }); return r ? r.innerText.replace(/\n/g, ' ') : ''; });
  ok(/Subtitles on this video/.test(tmenu) && /0\.0 s/.test(tmenu) && /Reset/.test(tmenu), '字 menu: line timing section', tmenu);
  await yt.screenshot({ path: T + 'shot_yt_timing_menu.png' });
  await yt.keyboard.press('Escape'); await sleep(200);
  await yt.keyboard.press('Shift+G'); await sleep(300);

  // 1.20.0: （names） hidden, drag the line, right-click it for the 字 menu
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 4.6; v.pause(); }); await sleep(700);
  const l1 = await line();
  ok(/猫.*好き/.test(l1) && !/花子|（/.test(l1), '（花子） speaker name is not in the line', l1);
  const lr = () => yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.line').getBoundingClientRect().toJSON());
  const r0 = await lr();
  await yt.mouse.move(r0.x + 4, r0.y + r0.height / 2); await yt.mouse.down(); await yt.mouse.move(r0.x - 60, r0.y - 120, { steps: 8 }); await yt.mouse.up(); await sleep(500);
  const r1 = await lr(), saved = await mgSW.evaluate(async () => { const s = (await chrome.storage.sync.get('settings')).settings || {}; return { ytBottom: s.ytBottom, ytX: s.ytX, km: s.ytMatchKM }; });
  ok(r1.y < r0.y - 90 && r1.x < r0.x - 40, 'drag: the line moved up and left', JSON.stringify({ r0: [r0.x, r0.y], r1: [r1.x, r1.y] }));
  ok(saved.ytBottom > 7 && saved.ytX < 50, 'drag: height and side saved (ytBottom, ytX)', JSON.stringify(saved));
  await yt.screenshot({ path: T + 'shot_yt_dragged.png' });
  await yt.mouse.click(r1.x + r1.width / 2, r1.y + r1.height / 2, { button: 'right' }); await sleep(400);
  const rmenu = await yt.evaluate(() => { const m = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu'); return m && !m.hidden ? m.innerText : ''; });
  ok(/Kotoba subtitles/.test(rmenu) && /Hide （names）/.test(rmenu) && /Position/.test(rmenu) && /Shift\+G/.test(rmenu), 'right-click the line: the subtitle settings menu (with keys and name filter)', rmenu.slice(0, 160).replace(/\n/g, ' · '));
  await yt.screenshot({ path: T + 'shot_yt_rightclick_menu.png' });
  await yt.evaluate(() => [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.menu [data-key="ytX"] button')].find(b => b.textContent === 'Reset').click()); await sleep(300);
  ok(await mgSW.evaluate(async () => ((await chrome.storage.sync.get('settings')).settings || {}).ytX) === 50, 'Position › Reset: back to the middle');
  await yt.keyboard.press('Escape'); await sleep(200);
  // 1.20.9 (his ask): the card is open FIRST, then the breakdown opens (Shift+B): the card moves off it, never covers it
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 1.5; v.pause(); }); await sleep(700);
  { const w0 = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot; const s = [...r.querySelectorAll('.line .w.content')].find(x => /何/.test(x.textContent)); const b = s.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    await yt.mouse.move(w0.x, w0.y + 25); await yt.mouse.move(w0.x, w0.y, { steps: 3 }); await sleep(900);
    await yt.keyboard.press('Shift+B'); await sleep(2500);
    const cb0 = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, c = r.querySelector('.card'), b = r.querySelector('.bd'); if (!c || c.hidden || b.hidden) return { card: !!(c && !c.hidden), bd: !b.hidden }; const x = c.getBoundingClientRect(), y = b.getBoundingClientRect(); return { over: !(x.right <= y.left || x.left >= y.right || x.bottom <= y.top || x.top >= y.bottom), on: x.top >= 0 && x.bottom <= innerHeight, c: x.toJSON(), b: y.toJSON() }; });
    ok(cb0 && (cb0.over === false || cb0.card === false), 'card open, then the breakdown opens: the card is never over it', JSON.stringify(cb0));
    await yt.screenshot({ path: T + 'shot_yt_card_then_bd.png' });
    await yt.mouse.move(5, 5); await yt.keyboard.press('Escape'); await sleep(300); await yt.keyboard.press('Escape'); await sleep(300);
    await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, b = r.querySelector('.bd'); if (b && !b.hidden) b.querySelector('.x').click(); });  await sleep(300); }
  // breakdown open + hover a word on the line: the card never covers the breakdown; drag the breakdown; a click outside closes it
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 1.5; v.pause(); }); await sleep(700);
  await yt.mouse.move(5, 5); await yt.keyboard.press('Shift+B'); await sleep(1500);
  const wq2 = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot; const s = [...r.querySelectorAll('.line .w.content')].find(x => /何/.test(x.textContent)); const b = s.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await yt.mouse.move(wq2.x, wq2.y + 25); await yt.mouse.move(wq2.x, wq2.y, { steps: 3 }); await sleep(900);
  const cb2 = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, c = r.querySelector('.card'), b = r.querySelector('.bd'); if (!c || c.hidden || b.hidden) return null; const x = c.getBoundingClientRect(), y = b.getBoundingClientRect(); return { over: !(x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top), on: x.left >= 0 && x.top >= 0 && x.right <= innerWidth && x.bottom <= innerHeight, c: x.toJSON(), b: y.toJSON() }; });
  ok(cb2 && !cb2.over && cb2.on, 'breakdown open: the dictionary card sits beside it, never over it, fully on screen', JSON.stringify(cb2));
  await yt.screenshot({ path: T + 'shot_yt_bd_card.png' });
  const bt0 = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd .bdtop').getBoundingClientRect(); return { x: r.right - 6, y: r.top + r.height / 2, top: r.top }; });
  await yt.mouse.move(bt0.x, bt0.y); await yt.mouse.down(); await yt.mouse.move(bt0.x - 150, bt0.y + 60, { steps: 6 }); await yt.mouse.up(); await sleep(400);
  const bt3 = await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd').getBoundingClientRect().toJSON());
  ok(bt3.y > bt0.top + 30, 'drag the breakdown by its top row: it moves', JSON.stringify([bt0.top, bt3.y]));
  await yt.screenshot({ path: T + 'shot_yt_bd_dragged.png' });
  await yt.mouse.click(20, 20); await sleep(400);
  ok(await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd').hidden), 'a click outside closes the breakdown');
  // 1.20.1: "Breakdown" on the dictionary card opens the line's breakdown
  await yt.mouse.move(wq2.x, wq2.y + 25); await yt.mouse.move(wq2.x, wq2.y, { steps: 3 }); await sleep(900);
  const hasBtn = await yt.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card:not([hidden]) .bdbtn'); return b ? b.textContent + ' | ' + b.title : ''; });
  ok(/Breakdown/.test(hasBtn) && /Shift\+B/.test(hasBtn), 'the dictionary card has a Breakdown button (with its key)', hasBtn);
  // ⚙ on the card: Kotoba Mine's card types and decks, changeable right there
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card:not([hidden]) .ctbtn').click()); await sleep(1200);
  const ctq = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot, c = r.querySelector('.card'); const rows = [...c.querySelectorAll('.ctbox .ct-row')]; const b = c.getBoundingClientRect(); return { n: rows.length, first: rows[0] ? rows[0].innerText : '', on: b.top >= 0 && b.bottom <= innerHeight }; });
  ok(ctq.n >= 3 && ctq.on, '⚙ on the dictionary card: the card types and decks, card still on screen', JSON.stringify(ctq));
  await yt.screenshot({ path: T + 'shot_yt_card_types.png' });
  const ct0 = await kmSW.evaluate(async () => ((await chrome.storage.local.get('settings')).settings || {}));
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card .ctbox .ct-row input[type=checkbox]').click()); await sleep(600);
  const ct1 = await kmSW.evaluate(async () => ((await chrome.storage.local.get('settings')).settings || {}));
  const changed = Object.keys(ct1).filter(k => /^ct_/.test(k) && ct1[k] !== ct0[k]);
  ok(changed.length === 1, 'ticking a type there changes Kotoba Mine\'s setting', changed.join(','));
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card .ctbox .ct-row input[type=checkbox]').click()); await sleep(400);
  await yt.mouse.move(wq2.x, wq2.y + 25); await yt.mouse.move(wq2.x, wq2.y, { steps: 3 }); await sleep(900);
  await yt.screenshot({ path: T + 'shot_yt_card_bdbtn.png' });
  await yt.evaluate(() => document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card:not([hidden]) .bdbtn').click()); await sleep(1200);
  const bdo = await yt.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot; return { bd: !r.querySelector('.bd').hidden && r.querySelector('.bd').innerText.slice(0, 60), card: !r.querySelector('.card').hidden }; });
  ok(bdo.bd && /Senpai/.test(bdo.bd) && !bdo.card, 'clicking it opens the breakdown of that line (card closes)', JSON.stringify(bdo));
  await yt.mouse.click(20, 20); await sleep(300);
  await setYt({ ytNoNames: false }); await sleep(1500);
  await yt.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 4.7; v.pause(); }); await sleep(700);
  ok(/花子/.test(await line()), 'name filter off: （花子） shows again', await line());
  await setYt({ ytNoNames: true }); await sleep(1200);

  // tracker: time watched with these subtitles, words of the lines that played, lookups and cards → Kotoba Mine's tracker
  await yt.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(500); // (as when the tab goes behind) it sends what it counted
  await mgSW.evaluate(async () => { clearTimeout(trackT); trackT = null; const add = { ...tracked }; for (const k in tracked) delete tracked[k]; await km({ type: 'km-track', add }, 5000); }); // Kotoba Manga's 10 s batch, now
  const tr = await kmSW.evaluate(async () => { await Tracker.flush(); return ((await chrome.storage.local.get('track')).track || {})[Tracker.day()] || {}; });
  const y = tr.yt || {};
  ok(y.activeSec >= 5 && y.words > 0, "YouTube time and words reach Kotoba Mine's tracker", JSON.stringify(y));
  ok(y.lookups > 0 && y.cards >= 2 && !(tr.manga && tr.manga.cards), 'lookups and cards count as YouTube (not manga)', JSON.stringify({ yt: y, manga: tr.manga }));
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  await ctx.close(); hubSrv.close(); ankiSrv.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
