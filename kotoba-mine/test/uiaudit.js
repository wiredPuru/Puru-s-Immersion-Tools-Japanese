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
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', lineFilter: 'known' }, watchPos: { '[SubsPlease] A Really Long Show Name That Goes On - S02E11 (1080p) [ABCD1234].mkv': { t: 754, dur: 1420, at: Date.now(), show: 'Long Show' }, 'Other Show - 03.mkv': { t: 1400, dur: 1420, at: Date.now() - 9e5, show: 'Other' } } })); await page.reload();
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
    // 0.38.1: nothing may sit on top of anything else: each piece of text (measured line by line) and each control
    // must not overlap another one (his screenshot: the AI row's text under its Reconnect button)
    const clipOf = (el, self) => { let c = { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 }; for (let a = self ? el : el.parentElement; a && a !== document.body; a = a.parentElement) { const st = getComputedStyle(a); if (st.overflowX !== 'visible' || st.overflowY !== 'visible') { const r = a.getBoundingClientRect(); c = { left: Math.max(c.left, r.left), top: Math.max(c.top, r.top), right: Math.min(c.right, r.right), bottom: Math.min(c.bottom, r.bottom) }; } } return c; };
    const atoms = [];
    const add = (el, r, self) => { const c = clipOf(el, self), q = { left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) }; if (q.right - q.left > 1 && q.bottom - q.top > 1) atoms.push({ el, r: q }); };
    for (const el of R.querySelectorAll('*')) {
      if (el.matches('option, optgroup, script, style, datalist, svg *, rt, rp') || el.closest('#subLayer, #video, #vctl, #sideGrip, [hidden], details:not([open]) > :not(summary)')) continue;
      if (!el.getClientRects().length) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0 || cs.position === 'fixed' && el !== R) continue;
      if (el.matches('button, select, input:not([type=hidden]), textarea, .btn')) { add(el, el.getBoundingClientRect()); continue; }
      if (el.closest('button, select, .btn, label.btn')) continue;
      for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); for (const r of rg.getClientRects()) add(el, r, true); }
    }
    for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) {
      const a = atoms[i], b = atoms[j]; if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 2 && h > 2) bad.push(name(a.el) + ' overlaps ' + name(b.el));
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
    // top-bar panels: status (Anki / AI / Migaku / Dictionaries) and the immersion tracker
    await v(() => { STATUS.ai = { s: 'ok', t: 'Companion tab connected' }; S.settings.aiMode = 'companion'; S.settings.companionUrl = 'https://claude.ai/x'; const p = document.getElementById('statusPanel'); p.hidden = false; renderStatusPanel(); });
    await page.waitForTimeout(150); note(tag + ' status panel', await audit('#statusPanel'));
    if (W === 1280) await page.locator('#statusPanel').screenshot({ path: out + 'shot_statuspanel.png' });
    await v(() => { document.getElementById('statusPanel').hidden = true; document.getElementById('trackPanel').hidden = false; renderTrackChip(); });
    await page.waitForTimeout(300); note(tag + ' tracker panel', await audit('#trackPanel'));
    await v(() => { document.getElementById('trackPanel').hidden = true; S.settings.aiMode = 'off'; });
    // 0.45.0 shadowing waveforms panel (on the video)
    await v(() => { waveOpen(0); const pcm = new Float32Array(48000).map((_, k) => Math.sin(k / 9) * (k % 16000 < 11000 ? 0.5 : 0.01)); S.wave.nat = Wave.analyse(pcm, 24000); S.wave.you = Wave.analyse(pcm.slice(0, 40000), 24000); waveDraw(); });
    await page.waitForTimeout(150); note(tag + ' wave panel', await audit('#wavePanel'));
    await page.locator('#wavePanel').screenshot({ path: out + `shot_wave_${W}.png` });
    await v(() => waveClose());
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
