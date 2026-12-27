// Layout check for the text layer on the shared tab (vnlayer.js): does it LOOK right, not only work?
// Real-world cases the owner hit (a tall box over most of the picture, Helium split view, letterboxed video)
// at several window sizes. For each case it hovers words on the top / middle / bottom row and opens the
// breakdown, checks layout rules, and saves a screenshot. All screenshots go on one contact sheet
// (kmgtest/sheet_layout.png) that Claude opens and looks at before a UI change goes into a PR.
// Run: node kotoba-manga/test/layout.js [case name…]
const fs = require('fs'), path = require('path'), http = require('http');
const { KM, KMG, T, KMG_ID, REPO, launch, sleep } = require('./env');
const { sheet } = require('./sheet');
let fails = 0;
const ok = (cond, name, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };

// text rows: words as [surface, content?]
const ROWS = [
  [['先輩', 1], ['、', 0], ['何', 1], ['して', 1], ['る', 0], ['の', 0], ['？', 0]],
  [['こんな', 1], ['所', 1], ['で', 0], ['一人', 1], ['で', 0], ['。', 0]],
  [['今日', 1], ['は', 0], ['雨', 1], ['が', 0], ['降る', 1], ['って', 0], ['言っ', 1], ['て', 0], ['た', 0], ['よ', 0], ['。', 0]],
  [['傘', 1], ['、', 0], ['持っ', 1], ['て', 0], ['き', 1], ['た', 0], ['？', 0]],
  [['……', 0], ['別に', 1], ['いい', 1], ['けど', 0], ['。', 0]],
  [['じゃあ', 1], ['一緒', 1], ['に', 0], ['帰ろ', 1], ['う', 0], ['か', 0], ['。', 0]],
  [['うん', 1], ['、', 0], ['ありがとう', 1], ['。', 0]],
];
// cases: viewport, the <video> element (CSS px, object-fit), its picture size, the text box (fractions of the picture), rows
const CASES = [
  { name: 'adv_1080p', vp: [1920, 1080], vid: [0, 0, 1920, 1080, 'fill'], pic: [1280, 720], box: [0.07, 0.70, 0.86, 0.25], rows: 2 },
  { name: 'tall_box', vp: [1280, 800], vid: [0, 0, 1280, 720, 'fill'], pic: [1280, 720], box: [0.05, 0.05, 0.90, 0.90], rows: 7 },
  { name: 'split_view', vp: [640, 800], vid: [0, 56, 640, 360, 'fill'], pic: [1280, 720], box: [0.07, 0.70, 0.86, 0.25], rows: 2 },
  { name: 'split_tall', vp: [640, 800], vid: [0, 56, 640, 360, 'fill'], pic: [1280, 720], box: [0.05, 0.05, 0.90, 0.90], rows: 5 },
  { name: 'letterbox', vp: [1280, 800], vid: [0, 0, 1280, 800, 'contain'], pic: [1024, 768], box: [0.06, 0.68, 0.88, 0.27], rows: 2 },
  { name: 'strip_on', vp: [1280, 800], vid: [0, 0, 1280, 720, 'fill'], pic: [1280, 720], box: [0.07, 0.70, 0.86, 0.25], rows: 2, settings: { vnStrip: 'on' } },
  { name: 'small_window', vp: [900, 560], vid: [0, 0, 900, 506, 'fill'], pic: [1280, 720], box: [0.07, 0.66, 0.86, 0.30], rows: 3 },
  { name: 'uhd_4k', vp: [3840, 2160], vid: [0, 0, 3840, 2160, 'fill'], pic: [1920, 1080], box: [0.07, 0.72, 0.86, 0.23], rows: 2 },
];

// characters as fractions of the box, rows evenly spaced, fixed-width glyphs (like most VNs)
function layoutText(c) {
  const rows = ROWS.slice(0, c.rows), words = [], chars = [];
  const [, , bw, bh] = c.box, picW = c.pic[0], picH = c.pic[1];
  const rowH = Math.min(1 / (rows.length + 0.6), 0.32), chH = rowH * 0.62;           // fractions of the box height
  const chW = (chH * bh * picH) / (bw * picW);                                      // square glyphs, in box-width fractions
  rows.forEach((row, ri) => {
    let x = 0.05; const y = 0.3 * rowH + ri * rowH;
    for (const [s, content] of row) {
      const wi = words.length; words.push({ surface: s, reading: '', base: s, content: !!content });
      for (const t of s) { chars.push({ t, wi, x, y, w: chW, h: chH }); x += chW; }
    }
  });
  return { text: rows.map(r => r.map(w => w[0]).join('')).join(''), words, statuses: words.map(w => (w.content ? 'new' : null)), chars };
}

function pageHtml(c, line) {
  const [vx, vy, vw, vh, fit] = c.vid, [pw, ph] = c.pic;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Playthrough</title><style>body{margin:0;background:#0b0b0e;height:100vh;overflow:hidden}
  video{position:fixed;left:${vx}px;top:${vy}px;width:${vw}px;height:${vh}px;object-fit:${fit};background:#000}</style></head>
  <body><video id="v" muted autoplay playsinline></video><canvas id="g" width="${pw}" height="${ph}" hidden></canvas>
  <script>
  const c = document.getElementById('g'), g = c.getContext('2d'), L = ${JSON.stringify(line)}, B = ${JSON.stringify(c.box)};
  function draw() {
    const sky = g.createLinearGradient(0, 0, c.width, c.height); sky.addColorStop(0, '#5b7fb8'); sky.addColorStop(1, '#c99bb6');
    g.fillStyle = sky; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#e8d2ae'; g.beginPath(); g.arc(c.width / 2, c.height * 0.33, c.height * 0.18, 0, 7); g.fill();
    const bx = B[0] * c.width, by = B[1] * c.height, bw = B[2] * c.width, bh = B[3] * c.height;
    g.fillStyle = 'rgba(25,25,45,.88)'; g.fillRect(bx, by, bw, bh);
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center';
    for (const ch of L.chars) { const h = ch.h * bh; g.font = Math.round(h * 0.9) + 'px sans-serif'; g.fillText(ch.t, bx + (ch.x + ch.w / 2) * bw, by + (ch.y + ch.h / 2) * bh); }
  }
  draw(); setInterval(draw, 200);
  document.getElementById('v').srcObject = c.captureStream(5);
  </script></body></html>`;
}

const BD = { translation: 'Senpai, what are you doing in a place like this, all by yourself? It said it would rain today.',
  literal: 'Senior, what doing? In such a place, alone.', nuance: 'Friendly, a little worried; the second line softens the question.',
  chunks: [{ chunk: '先輩、', meaning: 'senpai (older student)', explanation: '' }, { chunk: '何してるの？', meaning: 'what are you doing?', explanation: 'casual question: te-form + いる, の makes it softer' },
    { chunk: 'こんな所で', meaning: 'in a place like this', explanation: 'こんな = this kind of' }, { chunk: '一人で。', meaning: 'by yourself', explanation: '' }] };

// geometry helpers (run in the page)
const PROBE = () => {
  const ui = document.querySelector('#kotoba-manga-vn-ui'), sr = ui && ui.shadowRoot;
  const R = e => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  const vis = e => e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
  const card = sr && sr.querySelector('.card'), bd = sr && sr.querySelector('.bd');
  // anything inside a panel that sticks out of it (sideways, or down when the panel doesn't scroll)
  const spill = p => {
    if (!vis(p)) return [];
    const pr = p.getBoundingClientRect(), scrollsY = /auto|scroll/.test(getComputedStyle(p).overflowY), out = [];
    for (const e of p.querySelectorAll('*')) {
      if (!vis(e)) continue; const r = e.getBoundingClientRect();
      if (r.left < pr.left - 1 || r.right > pr.right + 1 || (!scrollsY && (r.top < pr.top - 1 || r.bottom > pr.bottom + 1))) out.push((e.className || e.tagName) + ' ' + (e.textContent || '').slice(0, 12));
      if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'hidden') out.push('clipped ' + (e.className || e.tagName));
    }
    if (p.scrollWidth > p.clientWidth + 2) out.push('panel scrolls sideways');
    return out;
  };
  const box = document.querySelector('#kotoba-manga-vn > div:first-child'), strip = document.querySelector('#kotoba-manga-vn > div:nth-child(2)');
  const outl = [...document.querySelectorAll('#kotoba-manga-vn > div:nth-child(3) > div')].map(R);
  return { vw: innerWidth, vh: innerHeight, card: vis(card) ? R(card) : null, cardSpill: spill(card), bd: vis(bd) ? R(bd) : null, bdSpill: spill(bd),
    bdHidden: vis(bd) ? bd.scrollHeight - bd.clientHeight : 0,
    box: box ? R(box) : null, strip: vis(strip) ? R(strip) : null, outl };
};
const overlap = (a, b, m = 0) => a && b && a.left < b.right - m && a.right > b.left + m && a.top < b.bottom - m && a.bottom > b.top + m;
const inside = (a, v) => a.left >= -0.5 && a.top >= -0.5 && a.right <= v.vw + 0.5 && a.bottom <= v.vh + 0.5;
const gapY = (a, b) => Math.max(0, a.top - b.bottom, b.top - a.bottom);

(async () => {
  const only = process.argv.slice(2);
  const cases = only.length ? CASES.filter(c => only.includes(c.name)) : CASES;
  let cur = null;
  const srv = await new Promise(r => { const s = http.createServer((q, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(cur); }).listen(8897, '127.0.0.1', () => r(s)); });
  const ctx = await launch([KM, KMG], { viewport: { width: 1280, height: 800 } });
  let sws = ctx.serviceWorkers();
  for (let i = 0; i < 40 && sws.length < 2; i++) { await sleep(250); sws = ctx.serviceWorkers(); }
  const mgSW = sws.find(s => s.url().includes(KMG_ID)), kmSW = sws.find(s => s !== mgSW);
  ok(!!mgSW && !!kmSW, 'both extensions loaded');
  // Kotoba Mine dictionaries, so the card has real content
  const kmId = kmSW.url().split('/')[2], p0 = await ctx.newPage();
  await p0.goto(`chrome-extension://${kmId}/player.html`); await p0.waitForFunction(() => typeof DictDB !== 'undefined');
  for (const z of ['en', 'ja']) {
    const b64 = fs.readFileSync(path.join(REPO, `kotoba-mine/test/${z}.zip`)).toString('base64');
    await p0.evaluate(async ([b64, z]) => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await DictDB.importZip(new Blob([bin]), null, z); }, [b64, z]);
  }
  await p0.close();
  // stands in for the Game window: answers the page's breakdown request
  const gw = await ctx.newPage();
  await gw.goto(`chrome-extension://${KMG_ID}/popup.html?full=1`);
  await gw.evaluate(bd => chrome.runtime.onMessage.addListener((m, s, reply) => { if (m && m.type === 'vnl-bd') { reply({ bd, sentence: '先輩、何してるの？' }); return false; } return false; }), BD);

  const shots = [];
  for (const c of cases) {
    console.log(`— ${c.name} (${c.vp.join('×')})`);
    await mgSW.evaluate(async s => chrome.storage.sync.set({ settings: { vnStrip: 'off', vnOutline: 'on', vnHover: 'hover', ...s } }), c.settings || {});
    const line = layoutText(c); cur = pageHtml(c, line);
    const vp = await ctx.newPage(); await vp.setViewportSize({ width: c.vp[0], height: c.vp[1] });
    const errs = []; vp.on('pageerror', e => errs.push(e.message));
    await vp.goto('http://127.0.0.1:8897/' + c.name);
    await vp.waitForFunction(() => document.getElementById('v').videoWidth > 0);
    await vp.bringToFront();
    // the box in viewport fractions (what the Game window sends: fractions of the shared picture = this tab)
    const fr = await vp.evaluate(B => {
      const v = document.getElementById('v'), r = v.getBoundingClientRect(), fit = getComputedStyle(v).objectFit;
      let p = r; if (fit !== 'fill') { const k = Math.min(r.width / v.videoWidth, r.height / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k; p = { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h }; }
      return [(p.left + B[0] * p.width) / innerWidth, (p.top + B[1] * p.height) / innerHeight, B[2] * p.width / innerWidth, B[3] * p.height / innerHeight];
    }, c.box);
    const toTab = msg => mgSW.evaluate(async ([msg, n]) => { const [t] = await chrome.tabs.query({ url: 'http://127.0.0.1:8897/' + n }); return chrome.tabs.sendMessage(t.id, msg).catch(e => ({ error: e.message })); }, [msg, c.name]);
    let r = null; for (let i = 0; i < 20 && !(r && r.ok); i++) { await sleep(250); r = await toTab({ type: 'vnl-box', box: fr }); }
    ok(r && r.ok, `${c.name}: layer on the tab`);
    await toTab({ type: 'vnl-line', line }); await sleep(600);
    const g0 = await vp.evaluate(PROBE);
    ok(g0.outl.length > 0 && g0.outl.every(o => o.left >= g0.box.left - 1 && o.right <= g0.box.right + 1 && o.top >= g0.box.top - 1 && o.bottom <= g0.box.bottom + 1), `${c.name}: word outlines sit inside the box`, g0.outl.length + ' outlines');
    if (g0.strip) ok(inside(g0.strip, g0) && !overlap(g0.strip, g0.box), `${c.name}: strip on screen, not over the text`);
    const big = g0.box.height > g0.vh * 0.3;
    // hover a content word on the first, middle and last row
    const rowsY = [...new Set(line.chars.map(ch => ch.y))], pick = [...new Set([0, Math.floor((rowsY.length - 1) / 2), rowsY.length - 1])];
    for (const ri of pick) {
      await vp.mouse.move(2, 2); await vp.keyboard.press('Escape'); await sleep(250);
      const target = await vp.evaluate(([y, ri]) => {
        const sp = [...document.querySelectorAll('#kotoba-manga-vn > div:first-child > span')].filter(s => Math.abs(parseFloat(s.style.top) - y * 100) < 0.01 && s.style.cursor === 'pointer');
        const s = sp[0]; if (!s) return null; const wi = s.dataset.wi, word = [...document.querySelectorAll('#kotoba-manga-vn > div:first-child > span')].filter(x => x.dataset.wi === wi).map(x => x.getBoundingClientRect());
        const row = [...document.querySelectorAll('#kotoba-manga-vn > div:first-child > span')].filter(x => Math.abs(parseFloat(x.style.top) - y * 100) < 0.01).map(x => x.getBoundingClientRect());
        const U = rs => ({ left: Math.min(...rs.map(q => q.left)), top: Math.min(...rs.map(q => q.top)), right: Math.max(...rs.map(q => q.right)), bottom: Math.max(...rs.map(q => q.bottom)) });
        return { word: U(word), row: U(row), text: sp.filter(x => x.dataset.wi === wi).map(x => x.textContent).join('') };
      }, [rowsY[ri], ri]);
      if (!target) { ok(false, `${c.name}: row ${ri + 1} has a word to hover`); continue; }
      await vp.mouse.move((target.word.left + target.word.right) / 2, (target.word.top + target.word.bottom) / 2, { steps: 3 }); await sleep(900);
      const g = await vp.evaluate(PROBE), tag = `${c.name} row ${ri + 1} (${target.text})`;
      ok(!!g.card, `${tag}: card opens`);
      if (!g.card) continue;
      ok(inside(g.card, g), `${tag}: card fully on screen`, `${Math.round(g.card.left)},${Math.round(g.card.top)} → ${Math.round(g.card.right)},${Math.round(g.card.bottom)} in ${g.vw}×${g.vh}`);
      ok(!overlap(g.card, target.word), `${tag}: card doesn't cover the word`);
      ok(!overlap(g.card, target.row, 1), `${tag}: card doesn't cover the row being read`);
      if (!big) ok(!overlap(g.card, g.box, 1) || g.vh - g.box.bottom < 120 && g.box.top < 120, `${tag}: card stays off the text box`);
      const near = big ? gapY(g.card, target.row) : gapY(g.card, g.strip ? { top: Math.min(g.box.top, g.strip.top), bottom: Math.max(g.box.bottom, g.strip.bottom) } : g.box);
      ok(near <= 40, `${tag}: card is right next to the ${big ? 'row' : 'box'}, not far away`, `gap ${Math.round(near)} px`);
      ok(!g.cardSpill.length, `${tag}: nothing spills out of the card`, g.cardSpill.slice(0, 3).join(' | '));
      if (ri === pick[pick.length > 1 ? 1 : 0]) { const f = `${T}shot_layout_${c.name}_card.png`; await vp.screenshot({ path: f }); shots.push(f); }
    }
    // breakdown
    await vp.mouse.move(2, 2); await vp.keyboard.press('Escape'); await sleep(200);
    await vp.keyboard.press('Shift+B'); await sleep(900);
    const gb = await vp.evaluate(PROBE);
    ok(!!gb.bd, `${c.name}: B opens the breakdown`);
    if (gb.bd) {
      ok(inside(gb.bd, gb), `${c.name}: breakdown fully on screen`, `${Math.round(gb.bd.left)},${Math.round(gb.bd.top)} → ${Math.round(gb.bd.right)},${Math.round(gb.bd.bottom)}`);
      if (!big) ok(!overlap(gb.bd, gb.box, 1), `${c.name}: breakdown beside the text box, not over it`);
      ok(gb.bdHidden <= 2 || gb.bd.height >= gb.vh * 0.4, `${c.name}: breakdown big enough to read without scrolling`, `${Math.round(gb.bd.height)} px tall, ${gb.bdHidden} px hidden`);
      ok(!gb.bdSpill.length, `${c.name}: nothing spills out of the breakdown`, gb.bdSpill.slice(0, 3).join(' | '));
      const f = `${T}shot_layout_${c.name}_bd.png`; await vp.screenshot({ path: f }); shots.push(f);
    }
    ok(!errs.length, `${c.name}: no page errors`, errs.join(' | '));
    await vp.close();
  }
  const out = await sheet(T + 'sheet_layout.png', shots, { cols: 2, title: 'Kotoba Manga · page layer layout (card on the middle row, then breakdown)' });
  console.log('contact sheet:', out);
  await ctx.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
