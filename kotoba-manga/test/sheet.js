// Contact sheet: puts screenshots side by side, labelled, in one PNG, so a person (or Claude) can look at
// every state of a UI change at once. Used by layout.js; also: node kotoba-manga/test/sheet.js out.png a.png b.png …
const fs = require('fs'), path = require('path');
const { T, REPO } = require('./env');
const pw = require(path.join(REPO, 'kotoba-mine/test/pw.js'));

async function sheet(out, files, { cols = 2, width = 760, title = '' } = {}) {
  files = files.filter(f => fs.existsSync(f));
  const cells = files.map(f => `<figure><img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"><figcaption>${path.basename(f, '.png').replace(/^shot_/, '')}</figcaption></figure>`).join('');
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:12px;background:#202228;font:13px system-ui,sans-serif;color:#ddd}
    h1{font-size:15px;margin:0 0 10px}
    .g{display:grid;grid-template-columns:repeat(${cols},${width}px);gap:12px}
    figure{margin:0;background:#111;border:1px solid #444;border-radius:6px;overflow:hidden}
    img{display:block;width:100%;height:auto} figcaption{padding:4px 8px;color:#bbb}
  </style><h1>${title}</h1><div class="g">${cells}</div>`;
  const b = await pw.chromium.launch({ executablePath: pw.executablePath, headless: true });
  const p = await b.newPage({ viewport: { width: cols * (width + 12) + 24, height: 400 } });
  await p.setContent(html); await p.waitForFunction(() => [...document.images].every(i => i.complete));
  await p.screenshot({ path: out, fullPage: true });
  await b.close();
  return out;
}
module.exports = { sheet };

if (require.main === module) {
  const [out, ...files] = process.argv.slice(2);
  if (!out || !files.length) { console.log('node sheet.js out.png a.png b.png …'); process.exit(1); }
  sheet(path.resolve(out), files.map(f => path.resolve(T, f))).then(o => console.log('sheet:', o));
}
