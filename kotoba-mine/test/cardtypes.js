// Renders front + back of every note in out_notes.jsonl with its model's templates
const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
function render(tpl, f, side, front) {
  let t = tpl.replace(/\{\{FrontSide\}\}/g, front || '');
  for (let k = 0; k < 6; k++) t = t.replace(/\{\{([#^])(\w+)\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\2\}\}/g, (m, op, n, inner) => (op === '#') === !!(f[n] && String(f[n]).trim()) ? inner : '');
  t = t.replace(/\{\{cloze:Text\}\}/g, f.Text.replace(/\{\{c1::([\s\S]*?)(?:::([^}]*))?\}\}/g, (m, a, h) => side === 'front' ? `<span class="cloze">[${h || '...'}]</span>` : `<span class="cloze">${a}</span>`));
  t = t.replace(/\{\{(\w+)\}\}/g, (m, n) => f[n] || '');
  t = t.replace(/\[sound:([^\]]+)\]/g, '<span class="replay" style="font-size:22px">🔊</span>');
  return t.replace(/src="(kotobamine[^"]+)"/g, (m, x) => `src="out_${x}"`);
}
(async () => {
  const notes = fs.readFileSync('out_notes.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  const last = notes.slice(-+process.argv[2] || -5);
  let html = '';
  for (const n of last) {
    const m = JSON.parse(fs.readFileSync('out_model_' + n.modelName.replace(/\W+/g, '_') + '.json'));
    const T = m.cardTemplates[0];
    const fr = render(T.Front, n.fields, 'front'); const bk = render(T.Back, n.fields, 'back', fr);
    html += `<h2 style="font:14px sans-serif;color:#aaa">${n.modelName} → ${n.deckName}</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="card nightMode" style="border:1px solid #444;padding:8px">${fr}</div><div class="card nightMode" style="border:1px solid #444;padding:8px">${bk}</div></div>`;
    var css = m.css;
  }
  fs.writeFileSync('cardtypes.html', `<html><head><meta charset=utf-8><style>${css} body{background:#111} .card{font-size:16px} .km-pic img{max-height:120px}</style></head><body>${html}</body></html>`);
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' });
  const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
  await p.goto('file://' + process.cwd() + '/cardtypes.html');
  await p.screenshot({ path: 'shot_cardtypes.png', fullPage: true });
  await b.close();
  console.log(last.map(n => n.modelName + ' → ' + n.deckName + ' tags ' + n.tags.join(',')).join('\n'));
})();
