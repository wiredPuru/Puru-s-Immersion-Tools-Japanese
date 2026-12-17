// bettermelon.ru (1.19.0): the YouTube features on another site's own player. A fake bettermelon page (routed
// https://bettermelon.ru) that, like a real site, fetches its subtitle files itself and draws its own subtitle
// line (with furigana) over the video. Checks: sub-hook.js passes the files on, our line shows, the site's own
// line is hidden (its transcript isn't), English line, 字 button + menu, hover card, Q card, B breakdown,
// G transcript, a new episode without a page reload (pushState, .ass file), and .srt + JSON shapes.
// Run: node kotoba-manga/test/melon.js
const fs = require('fs'), path = require('path'), http = require('http'), { execSync } = require('child_process');
const { KM, KMG, T, KMG_ID, REPO, hub, launch, sleep } = require('./env');
const { sheet } = require('./sheet');
let fails = 0;
const ok = (cond, name, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };
const VID = '/tmp/kmg_yt.webm';
if (!fs.existsSync(VID)) execSync(`ffmpeg -loglevel error -y -f lavfi -i "color=c=0x334455:s=320x180:d=12:r=10" -f lavfi -i "sine=f=330:r=48000:d=12" -t 12 -c:v libvpx -b:v 50k -c:a libopus -b:a 32k ${VID}`);

const anki = { notes: [] };
function ankiServer() {
  return new Promise(r => {
    const srv = http.createServer((req, res) => {
      let b = ''; req.on('data', c => b += c); req.on('end', () => {
        res.setHeader('access-control-allow-origin', '*'); res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.end('{}'); return; }
        const j = JSON.parse(b), p = j.params || {}; let result = null;
        if (j.action === 'modelNames') result = []; else if (j.action === 'deckNames') result = ['Default', 'Kotoba Mine'];
        else if (j.action === 'findNotes' || j.action === 'guiBrowse') result = [];
        else if (j.action === 'storeMediaFile') result = p.filename;
        else if (j.action === 'addNote') { anki.notes.push(p.note); result = 1000 + anki.notes.length; }
        res.end(JSON.stringify({ result, error: null }));
      });
    }).listen(8765, '127.0.0.1', () => r(srv));
  });
}
const t = s => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = (s % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x}`; };
const LINES = [[1.0, 3.6, '先輩、何してるの？'], [4.0, 6.6, '猫が好きです。'], [8.0, 10.6, '明日は雨かな。']];
const EN = ['Senpai, what are you doing?', 'I like cats.', 'Rain tomorrow, I wonder.'];
const VTT = 'WEBVTT\n\n' + LINES.map(([a, b, x], i) => `${i + 1}\n${t(a)} --> ${t(b)} line:85%\n<c.ja>${x}</c>`).join('\n\n') + '\n';
const EN_JSON = JSON.stringify({ ok: true, data: { subtitles: LINES.map(([a, b], i) => ({ id: i, startTime: a, endTime: b, text: EN[i] })) } });
const LINES2 = [[0.5, 3.0, '今日はいい天気ですね。'], [3.5, 6.0, '散歩に行きましょう。'], [6.5, 9.0, 'お腹が空いた。']];
// episode 3 like the real site (Next.js server actions): Japanese as a gzipped JSON row (2:o<hex>,<bytes>), with ruby
// furigana and tokens; English as a plain row. The site shows its Japanese 2 s later than the file says (its own sync).
const zlib = require('zlib');
const LINES3 = [[1.0, 3.0, '（エレン）<ruby>今<rp>(</rp><rt>いま</rt><rp>)</rp></ruby>から<ruby>行<rp>(</rp><rt>い</rt><rp>)</rp></ruby>くぞ'], [4.0, 6.0, '<ruby>壁<rp>(</rp><rt>かべ</rt><rp>)</rp></ruby>が<ruby>壊<rp>(</rp><rt>こわ</rt><rp>)</rp></ruby>された！'], [7.0, 9.0, 'みんな<ruby>逃<rp>(</rp><rt>に</rt><rp>)</rp></ruby>げろ']];
const JA3 = zlib.gzipSync(Buffer.from(JSON.stringify(LINES3.map(([a, b, c], i) => ({ transcription: 'japanese', id: i + 1, from: a, to: b, content: c, tokens: [{ word_id: 1, surface_form: c.slice(0, 2), pos: '名詞' }] })))));
const RSC_JA = Buffer.concat([Buffer.from('0:{"a":"$@1","f":"","q":"","i":false}\n2:o' + JA3.length.toString(16) + ','), JA3, Buffer.from('1:"$2"\n')]);
const RSC_EN = Buffer.from('0:{"a":"$@1","f":"","q":"","i":false}\n1:' + JSON.stringify(LINES3.map(([a, b], i) => ({ transcription: 'english', from: a + 2, to: b + 2, content: ['From now on, let\'s go', 'The wall was broken!', 'Everyone, run'][i] }))) + '\n');
// 2026-12-16 the real site changed (it also fetches a thumbnail .vtt of picture addresses): Japanese now comes as a PLAIN row 1:[…] (no gzip), the big one with ruby content,
// original_content and a token list per line (first a plain one without ruby). Episode 4 is like that.
const LINES4 = LINES3.map(([a, b, c], i) => [a, b, i === 0 ? '（ナレーション）<ruby>富<rp>(</rp><rt>とみ</rt><rp>)</rp></ruby> <ruby>名声<rp>(</rp><rt>めいせい</rt><rp>)</rp></ruby>' : c]);
const plain4 = c => c.replace(/<rt>.*?<\/rt>|<rp>.*?<\/rp>|<[^>]+>/g, '');
const RSC_JA4A = Buffer.from('0:{"a":"$@1","f":"","q":"","i":false}\n1:' + JSON.stringify(LINES4.map(([a, b, c], i) => ({ transcription: 'japanese', id: i + 1, from: a, to: b, content: plain4(c) }))) + '\n');
const RSC_JA4 = Buffer.from('0:{"a":"$@1","f":"","q":"","i":false}\n1:' + JSON.stringify(LINES4.map(([a, b, c], i) => ({ transcription: 'japanese', id: i + 1, from: a, to: b, content: c, tokens: [{ word_id: 90130, word_type: 'KNOWN', word_position: 1, surface_form: c.slice(0, 1), pos: '記号', basic_form: '*' }], original_content: plain4(c) }))) + '\n');
// episode 6: bettermelon sends only English (10 short lines); Jimaku has the Japanese, 5 s later than this video
const L6 = ['おはよう', '元気ですか', '今日は暑い', '水を飲む', '本を読む', '猫が寝てる', '空が青い', '駅に行く', '雨が降る', 'また明日'];
const RSC_EN6 = Buffer.from('0:{"a":"$@1","f":"","q":"","i":false}\n1:' + JSON.stringify(L6.map((x, i) => ({ transcription: 'english', from: 0.5 + i * 1.1, to: 1.3 + i * 1.1, content: 'English ' + (i + 1) }))) + '\n');
const srtT = x => { const ms = Math.round(x * 1000); return `00:00:${String(Math.floor(ms / 1000)).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
const SRT6 = (tag) => L6.map((x, i) => `${i + 1}\n${srtT(5.5 + i * 1.1)} --> ${srtT(6.3 + i * 1.1)}\n${tag}${x}\n`).join('\n');
const jimakuAsked = [];
const ASS = `[Script Info]\nScriptType: v4.00+\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` +
  LINES2.map(([a, b, x]) => `Dialogue: 0,${t(a).slice(1, -1)},${t(b).slice(1, -1)},Default,,0,0,0,,{\\an2}${x.slice(0, 3)}\\N${x.slice(3)}`).join('\n') + '\n';

// the site: its own player, its own subtitle line (ruby furigana, a span per word), and a transcript under the video
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Test Show - Episode 1 | bettermelon</title><style>
body{margin:0;background:#15161a;color:#ddd;font:14px sans-serif} .wrap{position:relative;width:860px;height:484px;margin:16px}
video{width:100%;height:100%;background:#000;display:block} .site-sub{position:absolute;left:0;right:0;bottom:48px;text-align:center;font:26px sans-serif;color:#ff0}
.site-sub span{margin:0 1px} .tr{margin:16px;width:860px} .tr p{margin:2px 0}
.ctrl{position:absolute;left:0;right:0;bottom:0;height:40px;background:rgba(0,0,0,.5)}</style></head><body>
<div id="app"><div class="wrap"><video id="v" src="/media/ep.webm" autoplay></video><div class="site-sub" id="sub"></div><div class="ctrl"></div></div><div class="tr" id="tr"></div></div>
<script>
let cues = [], site3 = false;
const parseVtt = s => s.split(/\\n\\n/).map(b => { const m = /(\\S+) --> (\\S+)/.exec(b); if (!m) return null; const sec = x => x.split(':').reduce((a, y) => a * 60 + +y, 0); return { a: sec(m[1]), b: sec(m[2]), t: b.split('\\n').pop().replace(/<[^>]+>/g, '') }; }).filter(Boolean);
async function ep(n) {
  if (n === 1) { cues = parseVtt(await (await fetch('/api/subs/1/ja.vtt')).text()); const x = new XMLHttpRequest(); x.open('GET', '/api/episode/1/translation'); x.responseType = 'json'; x.send(); }
  else if (n === 2) { const r = await fetch('/api/subs/2/ja.ass'); await r.text(); cues = []; }
  else { const act = a => fetch(location.pathname, { method: 'POST', headers: { Accept: 'text/x-component', 'next-action': 'abc' }, body: JSON.stringify(['subtitle:file:' + a]) }).then(r => r.arrayBuffer());
    if (n === 5) { cues = []; } else if (n === 6) { await act('en6'); cues = []; site3 = true; return; } else if (n === 4) { await (await fetch('/api/thumbs.vtt')).text(); await act('en'); await act('ja4a'); await act('ja4'); } else { await act('ja'); await act('en'); } cues = [[3, 5, '今から行くぞ'], [6, 8, '壁が壊された！'], [9, 11, 'みんな逃げろ']].map(([a, b, t]) => ({ a, b, t })); site3 = true; }
  document.getElementById('tr').innerHTML = cues.map(c => '<p>' + c.t + '</p>').join('');
}
const v = document.getElementById('v'), sub = document.getElementById('sub');
setInterval(() => { const c = cues.find(c => v.currentTime >= c.a && v.currentTime < c.b);
  if (site3) { sub.className = 'site-sub'; sub.innerHTML = c ? '<div class="group/subtitles flex flex-col"><div><span>' + c.t + '</span></div></div>' : ''; return; }
  sub.innerHTML = c ? [...c.t].map((ch, i) => i === 0 && /[一-龯]/.test(ch) ? '<span><ruby>' + ch + '<rt>x</rt></ruby></span>' : '<span>' + ch + '</span>').join('') : ''; }, 100);
window.next = n => { n = n || 2; history.pushState({}, '', n === 6 ? '/watch/777/6' : '/watch/test-show/' + n); document.title = 'Test Show - Episode ' + n + ' | bettermelon'; ep(n); v.currentTime = 0; v.play(); };
ep(1);
</script></body></html>`;

(async () => {
  const hubSrv = await hub(), ankiSrv = await ankiServer();
  const ctx = await launch([KM, KMG], { viewport: { width: 1280, height: 720 }, args: ['--autoplay-policy=no-user-gesture-required'] });
  const asked = [];
  await ctx.route('https://jimaku.cc/**', r => {
    const u = new URL(r.request().url()); jimakuAsked.push(u.pathname + u.search + ' ' + (r.request().headers().authorization || ''));
    if (u.pathname === '/api/entries/search') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([...Array(220)].map((_, i) => ({ id: 1000 + i, name: 'Other ' + i, english_name: 'Other ' + i, anilist_id: 5000 + i })).concat({ id: 55, name: 'Test Show', english_name: 'Test Show', japanese_name: 'テスト', anilist_id: 777 })) });
    if (u.pathname === '/api/entries/55/files') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(u.searchParams.get('episode') === '6' ? [{ name: 'Test Show - 06.srt', url: 'https://jimaku.cc/entry/55/download/a.srt', size: 1, last_modified: '' }, { name: 'Test Show - 06 [cc].srt', url: 'https://jimaku.cc/entry/55/download/b.srt', size: 1, last_modified: '' }] : []) });
    if (u.pathname.endsWith('/a.srt')) return r.fulfill({ status: 200, contentType: 'text/plain', body: SRT6('') });
    if (u.pathname.endsWith('/b.srt')) return r.fulfill({ status: 200, contentType: 'text/plain', body: SRT6('ねえ、') });
    return r.fulfill({ status: 404, body: '' });
  });
  await ctx.route('https://bettermelon.ru/**', r => {
    const u = new URL(r.request().url()); asked.push(u.pathname);
    if (u.pathname.startsWith('/watch/') && r.request().method() === 'POST' && /"subtitle:file:en6"/.test(r.request().postData() || '')) return r.fulfill({ status: 200, contentType: 'text/x-component', body: RSC_EN6 });
    if (u.pathname.startsWith('/watch/') && r.request().method() === 'POST') return r.fulfill({ status: 200, contentType: 'text/x-component', body: (pd => /"subtitle:file:ja4a"/.test(pd) ? RSC_JA4A : /"subtitle:file:ja4"/.test(pd) ? RSC_JA4 : /"subtitle:file:ja"/.test(pd) ? RSC_JA : RSC_EN)(r.request().postData() || '') });
    if (u.pathname.startsWith('/watch/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE });
    if (u.pathname === '/media/ep.webm') {
      const all = fs.readFileSync(VID), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '');
      if (!m) return r.fulfill({ status: 200, contentType: 'video/webm', body: all, headers: { 'accept-ranges': 'bytes' } });
      const a = +m[1], b = m[2] ? +m[2] : all.length - 1;
      return r.fulfill({ status: 206, contentType: 'video/webm', body: all.subarray(a, b + 1), headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${all.length}` } });
    }
    if (u.pathname === '/api/thumbs.vtt') return r.fulfill({ status: 200, contentType: 'text/vtt', body: 'WEBVTT\n\n' + [0, 5, 10, 15].map(a => `${t(a)} --> ${t(a + 5)}\n/proxy?url=https%3A%2F%2Fx.example%2Fsprite.jpg#xywh=0,0,160,90`).join('\n\n') + '\n' });
    if (u.pathname === '/api/subs/1/ja.vtt') return r.fulfill({ status: 200, contentType: 'text/vtt; charset=utf-8', body: VTT });
    if (u.pathname === '/api/episode/1/translation') return r.fulfill({ status: 200, contentType: 'application/json', body: EN_JSON });
    if (u.pathname === '/api/subs/2/ja.ass') return r.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: ASS });
    return r.fulfill({ status: 404, body: '' });
  });
  await ctx.route('https://api.anthropic.com/**', r => { const pd = r.request().postData() || ''; return r.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ content: [{ type: 'text', text: /NOT vocabulary/.test(pd) ? 'none' : 'T: Senpai, what are you doing?\nL: Senior, what doing?\n#1 先輩、\n#2 senpai (older student)\n#3\n#1 何してるの？\n#2 what are you doing?\n#3 casual question\nN: Friendly tone.' }], stop_reason: 'end_turn' }) }); });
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
  await kmSW.evaluate(async () => { const s = (await chrome.storage.local.get('settings')).settings || {}; await chrome.storage.local.set({ migakuWords: [['先輩', 'KNOWN', 'せんぱい', 0]], migakuMeta: { at: Date.now(), counts: {} }, jimakuKey: 'jk-test', settings: { ...s, aiMode: 'apikey', apiKey: 'test-key', wordAudio: false } }); });
  await mgSW.evaluate(async () => chrome.storage.sync.set({ settings: { hub: 'http://127.0.0.1:8899', vnCtxBefore: 1, vnCtxAfter: 0 } }));
  await p0.close();

  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (/error|warn/i.test(m.type()) || /Kotoba/.test(m.text())) console.log('  console:', m.type(), m.text().slice(0, 200)); });
  await pg.goto('https://bettermelon.ru/watch/test-show/1');
  await pg.bringToFront();
  const R = 'document.getElementById("kotoba-manga-yt").shadowRoot';
  const line = () => pg.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'); const l = h && h.shadowRoot.querySelector('.line'); return l && !l.hidden ? l.textContent : ''; });
  let txt = '';
  for (let i = 0; i < 60 && !/先輩/.test(txt); i++) { await sleep(250); txt = await line(); }
  ok(/先輩、何してるの？/.test(txt.replace(/せんぱい|なに/g, '')), 'bettermelon: our line shows over the video at its time (from the .vtt the site fetched)', txt);
  await pg.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 1.4; }); await sleep(700);
  const st = await pg.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'), r = h.shadowRoot; return { how: h.dataset.track, en: h.dataset.en || '', enText: r.querySelector('.en') && !r.querySelector('.en').hidden ? r.querySelector('.en').textContent : '',
    siteHidden: getComputedStyle(document.getElementById('sub')).visibility, siteText: document.getElementById('sub').textContent, trVisible: getComputedStyle(document.querySelector('#tr p')).visibility, n: +h.dataset.lines }; });
  ok(st.how === 'Japanese' && st.n === 3, 'Japanese track, 3 lines', JSON.stringify(st));
  ok(/先輩/.test(st.siteText.replace(/x/g, '')) && st.siteHidden === 'hidden', "the site's own subtitle line is hidden while ours show", st.siteHidden);
  ok(st.trVisible === 'visible', "the site's transcript under the video stays");
  ok(st.en === 'English' && /Senpai/.test(st.enText), 'English line from the site\'s JSON (XHR, responseType json)', st.enText);
  for (let i = 0; i < 20 && !await pg.evaluate(() => /st-/.test(document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.line').innerHTML)); i++) await sleep(250);
  await pg.screenshot({ path: T + 'shot_bm_line.png' });

  // 字: our own button in the video's corner (shows when the mouse moves over the video) → the settings menu
  await pg.mouse.move(400, 200); await pg.mouse.move(420, 210); await sleep(300);
  const btn = await pg.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.sbtn'), r = b.getBoundingClientRect(), v = document.querySelector('video').getBoundingClientRect(); return { on: b.classList.contains('on'), hidden: b.hidden, op: getComputedStyle(b).opacity, x: r.left + r.width / 2, y: r.top + r.height / 2, inside: r.left >= v.left && r.right <= v.right && r.top >= v.top, title: b.title }; });
  await sleep(400);
  ok(!btn.hidden && btn.on && btn.inside, '字 button in the video\'s top-right corner while the mouse is over the video', JSON.stringify(btn));
  await pg.screenshot({ path: T + 'shot_bm_button.png' });
  await pg.mouse.click(btn.x, btn.y); await sleep(500);
  const menu = await pg.evaluate(() => { const m = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu'); return m && !m.hidden ? m.innerText : ''; });
  ok(/Kotoba subtitles/.test(menu) && /Japanese · 3 lines/.test(menu) && /hotkeys on bettermelon/.test(menu), '字 opens the settings menu', menu.slice(0, 120).replace(/\n/g, ' '));
  await pg.screenshot({ path: T + 'shot_bm_menu.png' });
  await pg.keyboard.press('Escape'); await sleep(200);
  await pg.mouse.move(1200, 700); await sleep(3200);
  ok(await pg.evaluate(() => !document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.sbtn').classList.contains('on')), '字 fades when the mouse leaves');

  // hover a word → card; Q → card in Anki through Kotoba Mine
  const box = await pg.evaluate(() => { const s = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.line .w.content')].find(x => /何/.test(x.textContent)); const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await pg.mouse.move(box.x - 3, box.y); await pg.mouse.move(box.x, box.y); await sleep(1200);
  const card = await pg.evaluate(() => { const c = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.card'); return c && !c.hidden ? c.innerText : ''; });
  ok(/何/.test(card), 'hover a word → Kotoba Mine card', card.slice(0, 60).replace(/\n/g, ' '));
  await pg.screenshot({ path: T + 'shot_bm_card.png' });
  await pg.keyboard.press('Shift+Q');
  for (let i = 0; i < 60 && !anki.notes.length; i++) await sleep(250);
  const n = anki.notes[0];
  ok(!!n, 'Q → a card in Anki', n ? Object.keys(n.fields).join(',') : '');
  ok(n && /bettermelon/.test(JSON.stringify(n.fields)) && /Test Show - Episode 1/.test(JSON.stringify(n.fields)), 'the card says where it came from (bettermelon · show)', n ? (JSON.stringify(n.fields).match(/bettermelon[^"]{0,40}/) || [''])[0] : '');

  // B breakdown, G transcript
  await pg.mouse.move(1200, 700); await sleep(300);
  await pg.keyboard.press('Shift+B'); await sleep(1500);
  const bd = await pg.evaluate(() => { const b = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.bd'); return b && !b.hidden ? b.innerText : ''; });
  ok(/Senpai/.test(bd), 'B → breakdown of the line', bd.slice(0, 60).replace(/\n/g, ' '));
  await pg.screenshot({ path: T + 'shot_bm_breakdown.png' });
  await pg.keyboard.press('Shift+B'); await sleep(200);
  await pg.keyboard.press('Shift+G'); await sleep(800);
  const tx = await pg.evaluate(() => { const x = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.tx'); if (!x || x.hidden) return ''; const c = x.cloneNode(true); c.querySelectorAll('rt').forEach(r => r.remove()); return c.textContent; });
  ok(/猫が好き/.test(tx) && /明日は雨/.test(tx), 'G → transcript of every line', tx.slice(0, 80).replace(/\n/g, ' '));
  await pg.screenshot({ path: T + 'shot_bm_transcript.png' });
  await pg.keyboard.press('Shift+G'); await sleep(300);

  // next episode without a page reload: a new .ass file
  await pg.evaluate(() => window.next());
  let n2 = '';
  for (let i = 0; i < 60; i++) { await sleep(250); n2 = await pg.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'); return h.dataset.vid + ' ' + h.dataset.lines; }); if (/\/2 3$/.test(n2)) break; }
  ok(/test-show\/2 3$/.test(n2), 'next episode (no reload): its .ass subtitles load', n2);
  ok(await pg.evaluate(() => !document.getElementById('kotoba-manga-yt').dataset.en), 'episode 1\'s English is not carried over');
  await pg.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 4.0; }); await sleep(800);
  txt = await line();
  ok(/散歩/.test(txt), 'its lines show at their times', txt);
  await pg.screenshot({ path: T + 'shot_bm_ep2.png' });

  // episode 3: subtitles from server actions (gzipped JSON with furigana, English row); timing matched to the site's own line
  await pg.evaluate(() => window.next(3));
  let n3 = '';
  for (let i = 0; i < 60; i++) { await sleep(250); n3 = await pg.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'); return h.dataset.vid + ' ' + h.dataset.lines + ' ' + (h.dataset.en || ''); }); if (/\/3 3 English$/.test(n3)) break; }
  ok(/test-show\/3 3 English$/.test(n3), 'episode 3: Japanese from the gzipped server-action row, English from the plain row', n3);
  await pg.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 0; v.play(); });
  let synced = '';
  for (let i = 0; i < 50 && !/timing matched/.test(synced); i++) { await sleep(200); synced = await pg.evaluate(() => { const n = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.note'); return n && !n.hidden ? n.textContent : ''; }); }
  ok(/timing matched to bettermelon \(\+(1\.9|2\.0|2\.1|2\.2) s\)/.test(synced), "our lines move to the site's timing (+2 s, within a check)", synced);
  await pg.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 6.5; }); await sleep(700);
  txt = await line();
  ok(/壁が壊された/.test(txt.replace(/かべ|こわ/g, '')) && !/[()]/.test(txt), 'at 6.5 s our line is the one the site shows (furigana tags gone)', txt);
  ok(await pg.evaluate(() => getComputedStyle(document.querySelector('[class*="group/subtitles"]')).visibility === 'hidden'), "the site's own line is hidden");
  await pg.screenshot({ path: T + 'shot_bm_ep3.png' });

  // episode 4: the site's format since 2026-12-16 (plain 1:[…] rows, English first, then plain Japanese, then ruby + tokens)
  await pg.evaluate(() => window.next(4));
  let n4 = '';
  for (let i = 0; i < 60; i++) { await sleep(250); n4 = await pg.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'); return h.dataset.vid + ' ' + h.dataset.lines + ' ' + (h.dataset.en || ''); }); if (/\/4 3 English$/.test(n4)) break; }
  ok(/test-show\/4 3 English$/.test(n4), 'episode 4: Japanese from the plain server-action rows (new site format), English too', n4);
  await pg.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 1.5; }); await sleep(700);
  txt = await line();
  ok(/名声/.test(txt) && !/ruby|rt>/.test(txt), 'episode 4 line shows without tags', txt);
  const en4 = await pg.evaluate(() => { const e = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.en'); return e ? e.textContent : ''; });
  ok(!/proxy|xywh/.test(en4), "the site's thumbnail .vtt is never used as the English line", en4);

  // a small window, a narrower video: 字 menu opens below the button and stays on screen
  await pg.setViewportSize({ width: 1024, height: 600 }); await pg.evaluate(() => { document.querySelector('.wrap').style.width = '560px'; document.querySelector('.wrap').style.height = '315px'; }); await sleep(400);
  await pg.mouse.move(300, 150); await pg.mouse.move(310, 160); await sleep(300);
  const b2 = await pg.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.sbtn').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await pg.mouse.click(b2.x, b2.y); await sleep(500);
  const mr = await pg.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot; const m = r.querySelector('.menu').getBoundingClientRect(), b = r.querySelector('.sbtn').getBoundingClientRect(), st = r.querySelector('.stats').getBoundingClientRect(); return { m: m.toJSON(), b: b.toJSON(), barHitsBtn: !(st.right <= b.left || b.right <= st.left || st.bottom <= b.top || b.bottom <= st.top) }; });
  ok(mr.m.top >= mr.b.bottom && mr.m.bottom <= 600 && mr.m.left >= 0 && mr.m.right <= 1024, '字 menu opens below the button, fully on screen (1024×600)', JSON.stringify(mr.m));
  ok(!mr.barHitsBtn, 'the comprehension bar never sits under 字');
  await pg.screenshot({ path: T + 'shot_bm_menu_small.png' });
  await pg.keyboard.press('Escape');
  // a page whose subtitles never come: 字 says why (1.20.3, his ask "why isn't it working on some pages")
  await pg.evaluate(() => window.next(5)); await sleep(2500);
  await pg.mouse.move(300, 150); await pg.mouse.move(310, 160); await sleep(300);
  await pg.mouse.click(b2.x, b2.y); await sleep(700);
  const why = await pg.evaluate(() => { const m = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu'); return m && !m.hidden ? m.querySelector('.hd').innerText : ''; });
  ok(/No subtitle files yet: start the video/.test(why), '字 menu says why there is no line on this page', why.replace(/\n/g, ' '));
  await pg.screenshot({ path: T + 'shot_bm_menu_why.png' });
  await pg.keyboard.press('Escape');

  // episode 6: bettermelon sends no Japanese → after a while Jimaku's (found by the AniList number in the address),
  // lined up with the site's English (+/- seconds); 字 lets you pick the episode's other Jimaku file
  await pg.setViewportSize({ width: 1280, height: 720 }); await pg.evaluate(() => { document.querySelector('.wrap').style.width = '860px'; document.querySelector('.wrap').style.height = '484px'; });
  await pg.evaluate(() => window.next(6));
  let j6 = '';
  for (let i = 0; i < 100; i++) { await sleep(250); j6 = await pg.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'); return (h.dataset.track || '') + ' ' + h.dataset.lines + ' ' + (h.dataset.en || ''); }); if (/Jimaku/.test(j6)) break; }
  ok(/^Japanese \(Jimaku\) 10 English$/.test(j6), 'no Japanese from the site → Jimaku\'s, on its own, English kept', j6);
  ok(jimakuAsked.some(a => /entries\/55\/files\?episode=6 jk-test/.test(a)), 'Jimaku asked with your key, show found by AniList 777, episode 6', jimakuAsked.join(' | '));
  const n6 = await pg.evaluate(() => { const n = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.note'); return n ? n.textContent : ''; });
  ok(/timing matched to the English \(-5\.0 s\)/.test(n6), 'Jimaku lines moved to the English timing (−5 s)', n6);
  await pg.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 0.5 + 3 * 1.1 + 0.3; }); await sleep(700);
  txt = await line();
  ok(/水を飲む/.test(txt.replace(/みず|の/g, (m, i) => m)) || /水/.test(txt), 'the right Japanese line shows with its English', txt);
  await pg.screenshot({ path: T + 'shot_bm_jimaku.png' });
  await pg.mouse.move(400, 200); await pg.mouse.move(410, 210); await sleep(300);
  const b6 = await pg.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.sbtn').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await pg.mouse.click(b6.x, b6.y); await sleep(500);
  const jrow = await pg.evaluate(() => { const r = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu [data-key="jimaku"]'); r.scrollIntoView({ block: 'center' }); return { text: r.innerText.replace(/\n/g, ' '), opts: [...r.querySelectorAll('option')].map(o => o.value) }; });
  ok(/Japanese from Jimaku/.test(jrow.text) && jrow.opts.length === 2, '字: Jimaku row with the episode\'s 2 files', JSON.stringify(jrow));
  await pg.screenshot({ path: T + 'shot_bm_jimaku_menu.png' });
  const askedBefore = jimakuAsked.length;
  await pg.evaluate(() => { const s = document.getElementById('kotoba-manga-yt').shadowRoot.querySelector('.menu [data-key="jimaku"] select'); s.value = 'Test Show - 06 [cc].srt'; s.dispatchEvent(new Event('change')); });
  let cc = '';
  for (let i = 0; i < 40 && !/ねえ/.test(cc); i++) { await sleep(250); cc = await line(); }
  ok(/ねえ/.test(cc), 'picking the other file loads it', cc);
  ok(jimakuAsked.slice(askedBefore).every(a => /download/.test(a)), 'no new Jimaku search for the second file (kept a day)', jimakuAsked.slice(askedBefore).join(' | '));
  await pg.keyboard.press('Escape');

  // the other shapes, straight through the parser (in the page: the same code)
  const shapes = await pg.evaluate(() => {
    const k = s => { document.dispatchEvent(new CustomEvent('kmg-yt-test-parse', { detail: s })); const r = document.documentElement.dataset.kmgParsed; return /^error/.test(r) ? [{ start: 0, end: 0, text: r }] : JSON.parse(r); };
    const srt = '1\r\n00:00:01,000 --> 00:00:02,500\r\nこんにちは\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\n<i>さようなら</i>\r\n';
    const ms = JSON.stringify([{ startMs: 1000, endMs: 2500, text: 'あいう' }, { startMs: 3000, endMs: 4000, text: 'えお' }]);
    const nested = JSON.stringify({ episode: { lines: [{ from: '00:00:01.000', to: '00:00:02.000', words: [{ surface: '猫' }, { surface: 'だ' }] }, { from: '00:00:03.000', to: '00:00:04.000', words: [{ surface: '犬' }] }] } });
    return [k(srt), k(ms), k(nested)].map(l => l.map(c => `${c.start}-${c.end}:${c.text}`).join(' | ')).join(' // ');
  });
  ok(shapes === '1-2.5:こんにちは | 3-4:さようなら // 1-2.5:あいう | 3-4:えお // 1-2:猫だ | 3-4:犬', '.srt, JSON in ms, JSON with word lists all read', shapes);

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  const out = await sheet(T + 'sheet_bettermelon.png', ['line', 'button', 'menu', 'card', 'breakdown', 'transcript', 'ep2', 'ep3', 'menu_small', 'menu_why', 'jimaku', 'jimaku_menu'].map(s => T + 'shot_bm_' + s + '.png'), { title: 'Kotoba Manga 1.19 · bettermelon.ru (fake page)' });
  console.log('sheet:', out);
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  await ctx.close(); hubSrv.close(); ankiSrv.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
