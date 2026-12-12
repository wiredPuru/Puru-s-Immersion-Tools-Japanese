// 0.32.2: card types (and decks, context) picked in the Make card chooser (C) become the defaults for every card
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ct-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'fixline.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 3);
  const ticked = () => v(() => [...document.querySelectorAll('#chooseList [data-ct]')].filter(c => c.checked).map(c => c.dataset.ct).join(','));
  const open = () => v(() => { const ws = wordsFor(1); const idx = ws.findIndex(w => w.surface === '京都'); openCardChooser({ cue: 1, idx, w: ws[idx] }); });
  await open();
  check('first time: sentence cloze + listening cloze', (await ticked()) === 'cloze,listenCloze', await ticked());
  await v(() => {
    document.querySelectorAll('#chooseList [data-ct]').forEach(c => c.checked = c.dataset.ct === 'wordListen');
    document.querySelector('#chooseList [data-deck=wordListen]').value = 'My Deck::Ears';
    document.getElementById('chooseCtx').checked = true;
    window.makeCard = async () => ({ ok: true }); // the card itself isn't the point here
  });
  await page.click('#chooseGo'); await page.waitForTimeout(1200);
  await open();
  check('next time: word listening is ticked, nothing else', (await ticked()) === 'wordListen', await ticked());
  check('its deck is remembered', await v(() => document.querySelector('#chooseList [data-deck=wordListen]').value) === 'My Deck::Ears');
  check('other decks stay on their defaults', await v(() => document.querySelector('#chooseList [data-deck=cloze]').value) === 'Kotoba Mine::Sentence Cloze', await v(() => document.querySelector('#chooseList [data-deck=cloze]').value));
  check('context lines remembered', await v(() => document.getElementById('chooseCtx').checked));
  check('normal mining (no chooser) uses it too', await v(() => window.__km.settings.ct_wordListen && !window.__km.settings.ct_cloze && !window.__km.settings.ct_listenCloze));
  check('saved for next session', await v(async () => { const s = (await chrome.storage.local.get('settings')).settings; return s.ct_wordListen === true && s.ct_cloze === false && s.ctDeck_wordListen === 'My Deck::Ears'; }));
  await page.keyboard.press('Escape');
  await page.click('#btnSettings');
  await page.waitForTimeout(300);
  check('Settings → Cards shows the same ticks', await v(() => { const b = document.querySelector('#dlgSettings [name=ct_wordListen]'), c = document.querySelector('#dlgSettings [name=ct_cloze]'); return b.checked && !c.checked; }));
  // 0.32.3: Shift+Q is gone; Q follows the saved context choice
  check('Settings → Cards has the context checkbox, ticked', await v(() => document.querySelector('#dlgSettings [name=chooseCtx]').checked));
  check('no Shift+Q hotkey left', await v(() => !('cardContext' in window.__km.settings.hotkeys) && !HOTKEY_LABELS.cardContext && !HOTKEY_GROUPS.some(g => g[1].includes('cardContext'))));
  await page.keyboard.press('Escape'); await v(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const calls = await v(() => { const got = []; window.makeCard = (t, ctx) => { got.push(ctx); return Promise.resolve({ ok: true }); }; S.hover = null; return got; });
  await v(() => { const ws = wordsFor(1); window.__km.hover = { cue: 1, idx: 0, w: ws[0] }; window.__got = []; window.makeCard = (t, ctx) => { window.__got.push(ctx); return Promise.resolve({ ok: true }); }; });
  await page.keyboard.press('q'); await page.waitForTimeout(300);
  check('Q makes the card with context (saved default)', await v(() => window.__got[0] === true), JSON.stringify(await v(() => window.__got)));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
