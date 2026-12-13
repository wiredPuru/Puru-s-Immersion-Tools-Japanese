// YouTube comment (4-line clamp, pre-wrap) with another extension that parses Japanese on the page
// (Migaku-style: wraps every Japanese run in its own ruby + coloured underline + padding).
// Before 1.1.0 it found our Japanese and drew its furigana on top of ours (doubled), split 見|せる
// and padded the words. Now our words sit in a closed shadow root it can't see.
// Also checks the wrong-sense swaps from his screenshot: "2 years ago" (歳 read さい) and "one single aspect" (独身).
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const KM = process.env.KM || path.join(ROOT, 'kotoba-mine/extension'), KE = path.join(ROOT, 'kotoba-everywhere/extension'), OUT = __dirname + '/';
const TEXT = 'I am an ESL teacher. I may share this video to my students as an illustration of why you cant focus on one single aspect of a language. It takes a balanced approach to achieve fluency.';
const PAGE = `<!doctype html><html><body style="background:#0f0f0f;color:#f1f1f1;font:14px Roboto,Arial,sans-serif;padding:30px;width:1000px">
<div id="meta">@someone <span id="date">2 years ago</span></div>
<div id="content" style="display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden">
<span id="c" style="white-space:pre-wrap;line-height:20px">${TEXT}</span></div>
<div id="reply">Reply</div><p id="ctl">日本語</p>
<script>
// stand-in for a page parser like Migaku: runs after the page settles, like the real one
setInterval(() => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const hits = []; let n;
  while ((n = w.nextNode())) if (/[\\u3040-\\u30ff\\u4e00-\\u9fff]/.test(n.nodeValue) && !n.parentElement.closest('.mgk, script')) hits.push(n);
  for (const t of hits) {
    const s = document.createElement('span'); s.className = 'mgk';
    s.style.cssText = 'padding:0 4px;border-bottom:3px solid #b33;display:inline-block';
    const r = document.createElement('ruby'); r.textContent = t.nodeValue; const rt = document.createElement('rt'); rt.textContent = 'ぎ'; r.appendChild(rt);
    s.appendChild(r); t.replaceWith(s);
  }
  window.parsed = (window.parsed || 0) + hits.length;
}, 300);
</script></body></html>`;
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/kep-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1100, height: 260 },
    args: [`--disable-extensions-except=${KM},${KE}`, `--load-extension=${KM},${KE}`] });
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await new Promise(r => setTimeout(r, 250)); sws = ctx.serviceWorkers(); }
  const keSW = sws.find(s => s.url().includes('fkmgenhfagaepfodeafnomflnelmamjk')), kmSW = sws.find(s => s !== keSW);
  const known = '先生:せんせい 見せる:みせる 動画:どうが 生徒:せいと 独身:どくしん 言葉:ことば 取る:とる 近づく:ちかづく 歳:さい 返事:へんじ 年:ねん'.split(' ').map(x => x.split(':'));
  await kmSW.evaluate(k => chrome.storage.local.set({ migakuWords: k.map(([f, r]) => [f, 'KNOWN', r, 0]), migakuMeta: { at: Date.now(), counts: {} } }), known);
  const pop = await ctx.newPage();
  await pop.goto('chrome-extension://fkmgenhfagaepfodeafnomflnelmamjk/popup.html');
  await pop.click('#refresh');
  await pop.waitForFunction(() => /Connected|Not connected/.test(document.getElementById('statusText').textContent), null, { timeout: 60000 });
  await keSW.evaluate(() => chrome.storage.sync.set({ pitchColors: true }));
  await ctx.route('https://example.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PAGE }));
  const page = await ctx.newPage(); page.on('pageerror', e => console.log('pageerror', e.message)); page.on('console', m => console.log('console', m.text()));
  await page.goto('https://example.test/');
  await page.waitForSelector('.ke-w', { timeout: 15000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const ws = [...document.querySelectorAll('.ke-w')];
    const gap = (a, b) => Math.round(b.getBoundingClientRect().left - a.getBoundingClientRect().right);
    const sp = w => { const s = w.previousSibling, t = w.nextSibling; return [s && s.getBoundingClientRect ? Math.round(s.getBoundingClientRect().width) : null, t && t.nodeType === 3 ? JSON.stringify(t.nodeValue.slice(0, 2)) : t && t.className]; };
    return {
      swaps: ws.map(w => w.dataset.en + '→' + w.dataset.ja).join(' '),
      parserTouched: document.querySelectorAll('.mgk').length, parsedRuns: window.parsed || 0,
      lightRuby: document.querySelectorAll('.ke-w ruby, .ke-w rt, .ke-w .mgk').length, ctl: !!document.querySelector('#ctl .mgk'),
      date: document.getElementById('date').textContent,
      teacherH: Math.round(ws.find(w => w.dataset.en === 'teacher').getBoundingClientRect().height),
      afterTeacher: sp(ws.find(w => w.dataset.en === 'teacher')),
    };
  });
  console.log(JSON.stringify(r, null, 1));
  // (the parser did run: it wrapped the plain 日本語 control line, and nothing of ours)
  // the period right after 先生 hugs the word (no padding added around it)
  const pad = await page.evaluate(() => { const w = [...document.querySelectorAll('.ke-w')].find(w => w.dataset.en === 'teacher'); const rg = document.createRange(); const t = w.nextSibling; rg.setStart(t, 0); rg.setEnd(t, 1); return Math.round(rg.getBoundingClientRect().left - w.getBoundingClientRect().right); });
  const ok = r.parserTouched === 1 && r.lightRuby === 0 && !/single→|独身|歳/.test(r.swaps) && !/takes→|approach→/.test(r.swaps) && pad <= 1;
  console.log('gap before "." :', pad, 'px');
  await page.screenshot({ path: OUT + 'shot_parser.png' });
  console.log(ok ? 'PASS' : 'FAIL');
  await ctx.close();
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
