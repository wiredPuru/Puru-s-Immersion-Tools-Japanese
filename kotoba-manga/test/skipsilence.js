// Skip silence (1.26.0, his ask): with the mode on, a part with no talking longer than ytSkipSec (3 s) is jumped over,
// to just before the next line. Short gaps play. A quiet part you go into yourself stays. Shift+Z, the 字 menu, the popup
// and the small mode tag. Works with prime listening (no extra prime on the jumped-to line).
// Run: node kotoba-manga/test/skipsilence.js
const fs = require('fs'), { execSync } = require('child_process');
const { KM, KMG, T, KMG_ID, launch, sleep } = require('./env');
let fails = 0;
const ok = (cond, name, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };
const VID = '/tmp/kmg_skip.webm';
if (!fs.existsSync(VID)) execSync(`ffmpeg -loglevel error -y -f lavfi -i "color=c=0x334455:s=320x180:d=40:r=10" -f lavfi -i "sine=f=330:r=48000:d=40" -t 40 -c:v libvpx -b:v 50k -c:a libopus -b:a 32k ${VID}`);
// gaps: 3.6→4.0 (short), 6.6→14.0 (7.4 s: skipped), 16.0→17.5 (short), 19.0→30.0 (11 s: skipped), after 32: the ending, left alone
const LINES = [[1.0, 3.6, '先輩、何してるの？'], [4.0, 6.6, '猫が好きです。'], [14.0, 16.0, '明日は雨かな。'], [17.5, 19.0, 'そうだね。'], [30.0, 32.0, 'また明日。']];
const EN = ['Senpai, what are you doing?', 'I like cats.', 'Rain tomorrow, I wonder.', 'I guess so.', 'See you tomorrow.'];
const j3 = texts => JSON.stringify({ events: LINES.map(([a, b], i) => ({ tStartMs: a * 1000, dDurationMs: (b - a) * 1000, segs: [{ utf8: texts[i] }] })) });
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>テスト動画 - YouTube</title><style>body{margin:0;background:#0f0f0f}#movie_player{position:relative;width:960px;height:540px;margin:20px}
video{width:100%;height:100%;background:#000}.ytp-right-controls{position:absolute;right:8px;bottom:6px;height:40px;display:flex}.ytp-button{width:40px;height:40px;background:none;border:0}</style></head><body>
<div id="movie_player"><video class="html5-main-video" src="/fake.webm"></video><div class="ytp-right-controls"><button class="ytp-button">⚙</button></div></div>
<script>
window.ytInitialPlayerResponse = { videoDetails: { videoId: 'skip123', title: 'テスト動画', author: 'テストch' }, captions: { playerCaptionsTracklistRenderer: {
  captionTracks: [{ baseUrl: '/api/timedtext?v=skip123&lang=ja', languageCode: 'ja', name: { simpleText: 'Japanese' } }, { baseUrl: '/api/timedtext?v=skip123&lang=en', languageCode: 'en', name: { simpleText: 'English' } }] } } };
const mp = document.getElementById('movie_player'); mp.getPlayerResponse = () => window.ytInitialPlayerResponse; mp.loadModule = () => {}; mp.setOption = () => {};
</script></body></html>`;

(async () => {
  const ctx = await launch([KM, KMG], { viewport: { width: 1100, height: 700 }, args: ['--autoplay-policy=no-user-gesture-required'] });
  await ctx.route('https://www.youtube.com/**', r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/watch') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE });
    if (u.pathname === '/fake.webm') {
      const all = fs.readFileSync(VID), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '');
      if (!m) return r.fulfill({ status: 200, contentType: 'video/webm', body: all, headers: { 'accept-ranges': 'bytes' } });
      const a = +m[1], b = m[2] ? +m[2] : all.length - 1;
      return r.fulfill({ status: 206, contentType: 'video/webm', body: all.subarray(a, b + 1), headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${all.length}` } });
    }
    if (u.pathname === '/api/timedtext') return r.fulfill({ status: 200, contentType: 'application/json', body: j3(u.searchParams.get('lang') === 'en' ? EN : LINES.map(l => l[2])) });
    return r.fulfill({ status: 404, body: '' });
  });
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await sleep(250); sws = ctx.serviceWorkers(); }
  const mgSW = sws.find(s => s.url().includes(KMG_ID));
  ok(!!mgSW, 'Kotoba Web loaded');
  const setYt = patch => mgSW.evaluate(async p => { const s = (await chrome.storage.sync.get('settings')).settings || {}; await chrome.storage.sync.set({ settings: { ...s, ...p } }); }, patch);
  const getYt = () => mgSW.evaluate(async () => (await chrome.storage.sync.get('settings')).settings || {});
  await setYt({ ytAudio: 'off' });

  const yt = await ctx.newPage(); const errs = [];
  yt.on('pageerror', e => errs.push(e.message));
  await yt.goto('https://www.youtube.com/watch?v=skip123'); await yt.bringToFront();
  const Q = () => yt.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'), r = h && h.shadowRoot, l = r && r.querySelector('.line'), m = r && r.querySelector('.modes'), v = document.querySelector('video'), say = r && [...r.querySelectorAll('.say, .toast, .msg')].filter(x => !x.hidden).map(x => x.textContent).join(' | ');
    return { ja: l && !l.hidden ? l.textContent : '', modes: m && !m.hidden ? m.textContent : '', t: v.currentTime, paused: v.paused, say: say || '' }; });
  const until = async (f, ms = 4000) => { let q; for (let i = 0; i < ms / 100; i++) { q = await Q(); if (f(q)) return q; await sleep(100); } return q; };
  const at = t => yt.evaluate(t => { const v = document.querySelector('video'); v.currentTime = t; return v.play(); }, t);
  let q = await until(x => /先輩/.test(x.ja) || x.t > 0, 2000);
  await yt.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 1.5; });
  q = await until(x => /先輩/.test(x.ja), 8000);
  ok(/先輩/.test(q.ja), 'subtitles loaded', q.ja);

  // off (default): the long gap plays through
  await at(6.3); q = await until(x => x.t > 7.6, 3000);
  ok(q.t > 7.6 && q.t < 9, 'off: the quiet part after line 2 plays normally', q.t.toFixed(2));

  // Shift+Z → on, tag says so, saved
  await yt.keyboard.press('Shift+Z'); await sleep(400);
  q = await Q();
  ok(/Skip silence/.test(q.modes), 'Shift+Z → on, the small mode tag says "Skip silence"', q.modes);
  ok((await getYt()).ytSkip === true, 'saved (same setting as the popup and 字 menu)');
  await yt.screenshot({ path: T + 'shot_skip_tag.png' });

  // in the long gap: it jumps to just before line 3 (14.0 - 0.5)
  await at(6.0); // line 2 plays its end, then the 7.4 s gap
  q = await until(x => x.t >= 13.4 && x.t < 14.6, 4000);
  ok(q.t >= 13.4 && q.t < 14.6, 'gap of 7.4 s → jumps to 0.5 s before the next line', q.t.toFixed(2));
  await yt.screenshot({ path: T + 'shot_skip_jump.png' });
  q = await until(x => /明日.*雨/.test(x.ja), 2000);
  ok(/明日.*雨/.test(q.ja), 'and the next line plays', q.ja);

  // short gaps play: 16.0 → 17.5
  await yt.evaluate(() => document.querySelector('video').pause());
  await at(15.6); q = await until(x => x.t > 17.0, 3000);
  ok(q.t > 16.8 && q.t < 18, 'a 1.5 s gap is not skipped', q.t.toFixed(2));
  // the second long gap: 19.0 → 30.0
  q = await until(x => x.t > 29, 4000);
  ok(q.t >= 29.4 && q.t < 30.6, 'gap of 11 s after line 4 → jumps to just before line 5', q.t.toFixed(2));

  // a quiet part you go into yourself stays
  await yt.evaluate(() => document.querySelector('video').pause());
  await at(22.0); await sleep(1500); q = await Q();
  ok(q.t > 22.8 && q.t < 24.5, 'you jumped into the quiet part yourself: it plays (no bounce)', q.t.toFixed(2));

  // the threshold: 8 s → the 7.4 s gap plays, the 11 s gap still jumps
  await setYt({ ytSkipSec: 8 }); await sleep(500);
  await yt.evaluate(() => document.querySelector('video').pause());
  await at(6.2); await sleep(1600); q = await Q();
  ok(q.t > 7.2 && q.t < 9, 'longer than 8 s: the 7.4 s gap now plays', q.t.toFixed(2));
  await yt.evaluate(() => document.querySelector('video').pause());
  await at(18.6); q = await until(x => x.t > 29, 3000);
  ok(q.t >= 29.4 && q.t < 30.6, '…and the 11 s one still jumps', q.t.toFixed(2));
  await setYt({ ytSkipSec: 3 }); await sleep(400);

  // after the last line: the ending is left alone
  await at(31.6); q = await until(x => x.t > 33.2, 3000);
  ok(q.t > 33.2, 'after the last line nothing is skipped', q.t.toFixed(2));

  // with prime listening: the line after a jump still gets its prime (English first)
  await yt.evaluate(() => document.querySelector('video').pause());
  await setYt({ ytListen: 'prime' }); await sleep(500);
  await at(6.4);
  q = await until(x => x.paused && x.t > 13, 5000);
  ok(q.paused && q.t >= 13.9 && q.t < 14.3, 'prime listening on: jumps, then line 3 pauses at its start for the English', q.t.toFixed(2));
  q = await until(x => !x.paused, 6000);
  ok(!q.paused, '…then plays on');
  await setYt({ ytListen: 'normal' }); await sleep(300);

  // the 字 menu has the switch + seconds; Shift+Z again → off
  await yt.evaluate(() => document.querySelector('video').pause());
  const menuRows = await yt.evaluate(() => { const h = document.getElementById('kotoba-manga-yt'); const b = document.querySelector('#movie_player .kmg-yt-btn'); if (b) b.click(); return new Promise(r => setTimeout(() => r([...h.shadowRoot.querySelectorAll('.menu .row')].map(x => x.textContent).filter(t => /Skip silence/.test(t))), 600)); });
  await yt.evaluate(() => { const r = [...document.getElementById('kotoba-manga-yt').shadowRoot.querySelectorAll('.menu .row')].find(x => /Skip silence/.test(x.textContent)); if (r) r.scrollIntoView({ block: 'center' }); }); await sleep(200);
  ok(menuRows.length === 2 && /Shift\+Z/.test(menuRows[0]), '字 menu: "Skip silence (Shift+Z)" switch and its seconds', JSON.stringify(menuRows));
  await yt.screenshot({ path: T + 'shot_skip_menu.png' });
  await yt.keyboard.press('Escape'); await sleep(300);
  await yt.keyboard.press('Shift+Z'); await sleep(400);
  ok(!/Skip silence/.test((await Q()).modes) && (await getYt()).ytSkip === false, 'Shift+Z again → off');

  // the popup has both too
  const pop = await ctx.newPage(); await pop.goto(`chrome-extension://${KMG_ID}/popup.html`); await sleep(600);
  const pp = await pop.evaluate(() => ({ cb: !!document.getElementById('ytSkip'), sec: document.getElementById('ytSkipSec') && document.getElementById('ytSkipSec').value }));
  ok(pp.cb && +pp.sec === 3, 'popup: Skip silence switch + seconds (3)', JSON.stringify(pp));
  await pop.close();

  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
