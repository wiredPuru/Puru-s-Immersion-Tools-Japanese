// 0.33.4: nothing overflows anywhere at common screen sizes: 720p, 1080p (= a 4K screen zoomed to 1080p size), 4K at 100 %,
// and a small 1024×600 (usable). Checks the top bar, every side-panel tab, every dialog (every Settings tab) and the menus.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
const SIZES = [[1280, 720], [1920, 1080], [3840, 2160], [1024, 600]];
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ui-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', lineFilter: 'known' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await v(() => { Migaku.has = () => true; Migaku.status = k => ['学校', '行く', '猫', '明日'].includes(k) ? 'KNOWN' : null; });
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt', out + 'enmix.en.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length > 2);
  await v(() => { const ws = wordsFor(1); window.__km.queue = [{ key: ws[0].base, cue: 1, idx: 0 }]; renderQueue(); });
  // what's cut off or sticking out of its box, inside `root`
  const audit = root => v(root => {
    const R = document.querySelector(root); if (!R) return [];
    fitText(); // what the page does on its own a moment after anything changes
    const box = R.getBoundingClientRect(), bad = [];
    const name = el => (el.id ? '#' + el.id : el.tagName.toLowerCase()) + ' "' + (el.textContent || el.placeholder || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 26) + '"';
    for (const el of R.querySelectorAll('*')) {
      if (el.matches('option, optgroup, br, rt, rp, script, style, datalist, svg *')) continue;
      if (!el.getClientRects().length || el.closest('[hidden], details:not([open]) > :not(summary)')) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const r = el.getBoundingClientRect(); if (r.width < 2) continue;
      const scroller = el.parentElement.closest('.tabs, .set-tabs, #fdShowList, #qHistList, .lib-table, table, #transcript, #subLine, #subEn, .tx-scroll');
      if (el.closest('#subLayer, #video, #vctl, #sideGrip')) continue;
      if (!scroller && (r.right > box.right + 1 || r.left < box.left - 1)) { bad.push(name(el) + ' sticks out'); continue; }
      if (el.tagName === 'SELECT' || el.matches('button, .btn, .tab, .set-tab, summary, .badge, legend, h2, h3, h4')) {
        if (el.scrollWidth > el.clientWidth + 1) bad.push(name(el) + ' text cut/spills');
        if (el.dataset.fit) window.__shrunk = (window.__shrunk || 0) + 1;
      }
    }
    return bad;
  }, root);
  const results = [];
  const note = (where, bad) => { if (bad.length) results.push(where + ': ' + [...new Set(bad)].slice(0, 6).join(' · ')); };
  for (const [W, H] of SIZES) {
    await page.setViewportSize({ width: W, height: H }); await page.waitForTimeout(400);
    const tag = `${W}×${H}`;
    note(tag + ' top bar', await audit('#bar'));
    for (const t of await v(() => [...document.querySelectorAll('#side .tab')].map(t => t.dataset.tab))) {
      await v(t => showTab(t), t); await page.waitForTimeout(t === 'level' || t === 'stats' ? 900 : 250);
      note(`${tag} side/${t}`, await audit('#side'));
    }
    // Subs ▾ menu
    await page.click('#btnSubs').catch(() => {}); await page.waitForTimeout(200);
    note(tag + ' Subs menu', await audit('#subMenu')); await v(() => { document.getElementById('subMenu').hidden = true; });
    // Settings, every tab
    await page.click('#btnSettings'); await page.waitForTimeout(250);
    for (const t of await v(() => [...document.querySelectorAll('#setTabs .set-tab')].map(b => b.textContent))) {
      await page.click(`#setTabs .set-tab >> text="${t}"`); await page.waitForTimeout(120);
      note(`${tag} Settings/${t}`, await audit('#dlgSettings'));
    }
    await v(() => document.getElementById('dlgSettings').close());
    // the other dialogs
    for (const [id, open] of [['dlgChoose', () => { const ws = wordsFor(1); openCardChooser({ cue: 1, idx: 0, w: ws[0] }); }], ['dlgAddTypes', () => openAddTypes()], ['dlgDicts', () => { renderDicts(); document.getElementById('dlgDicts').showModal(); }],
      ['dlgClips', () => openClips()], ['dlgImm', () => openImm()], ['dlgSubSearch', () => openSubSearch()], ['dlgKeys', () => document.getElementById('dlgKeys').showModal()], ['dlgLineEdit', () => openLineEdit && openLineEdit(1)], ['dlgFix', () => openFixDialog(null)]]) {
      const ok = await v(async f => { try { await (0, eval)('(' + f + ')')(); return true; } catch (e) { return e.message; } }, open.toString());
      await page.waitForTimeout(300);
      if (ok === true && await v(id => document.getElementById(id).open, id)) note(`${tag} ${id}`, await audit('#' + id)); else if (W === 1280) console.log('  (could not open ' + id + ': ' + ok + ')');
      await v(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    }
    if (W === 1280) await page.screenshot({ path: out + 'shot_ui720.png' });
  }
  for (const r of results) console.log('  ' + r);
  console.log('  text shrunk to fit:', await v(() => window.__shrunk || 0), 'times');
  check('nothing cut off or sticking out at 720p, 1080p, 4K and 1024×600', !results.length, results.length + ' places');
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
