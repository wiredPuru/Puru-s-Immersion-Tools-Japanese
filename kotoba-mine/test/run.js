const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension';
const out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-profile-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required']
  });
  let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  console.log('ext id', id);
  const jpodMp3 = fs.readFileSync(out + 'jpod.mp3');
  await ctx.route('https://assets.languagepod101.com/**', r => r.fulfill({ status: 200, contentType: 'audio/mpeg', body: jpodMp3 }));
  const errors = [];
  // companion page
  const comp = await ctx.newPage();
  comp.on('console', m => m.type() === 'error' && errors.push('comp: ' + m.text()));
  await comp.goto('http://127.0.0.1:8766/companion.html');
  await comp.waitForTimeout(800);
  await comp.click('#connect');
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  console.log('companion:', await comp.textContent('#status'));

  const page = (ctx.pages().find(p => p.url().includes('player.html'))) || await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push('player: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.evaluate(all => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', ...(all ? { ct_cloze: true, ct_listenCloze: true, ct_listen: true, ct_word: true, ct_production: true, ct_pitch: true } : {}) } }), !!process.env.ALLTYPES);
  await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 }).catch(async e => { console.log('ERR', errors, await page.textContent('#toasts')); throw e; });
  console.log('tokenizer ready');
  // dictionaries
  await page.click('#btnDicts');
  for (const z of ['ja.zip', 'en.zip']) {
    await page.setInputFiles('#pickDict', out + z);
    await page.waitForFunction(t => document.getElementById('dictProgress').textContent.includes('Installed'), null, { timeout: 20000 });
    console.log(await page.textContent('#dictProgress'));
  }
  await page.screenshot({ path: out + 'shot_dicts.png' });
  await page.click('#dlgDicts button[value=close]');
  // media
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + process.argv[2] || out + 'test.srt');
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  await page.evaluate(() => { const v = document.getElementById('video'); v.pause(); v.currentTime = 4.6; });
  await page.waitForTimeout(700);
  console.log('subline:', await page.textContent('#subLine'));
  const target = page.locator('#subLine .w', { hasText: '特徴' }).first();
  await target.hover();
  await page.waitForSelector('#popup:not([hidden]) .pp-word', { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: out + 'shot_popup.png' });
  console.log('popup:', (await page.textContent('#popup')).slice(0, 300));
  await page.keyboard.press('q');
  for (let i = 0; i < 60 && !fs.existsSync(out + 'out_note.json'); i++) await page.waitForTimeout(500);
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + 'shot_card.png' });
  const n1 = JSON.parse(fs.readFileSync(out + 'out_note.json'));
  console.log('Q WordAudio:', n1.fields.WordAudio.slice(0, 160)); console.log('Q PitchAudio:', n1.fields.PitchAudio.replace(/<audio[^>]*><\/audio>/g, '').slice(0, 600)); console.log('Q MeaningJA:', n1.fields.MeaningJA.slice(0, 200));
  console.log('toasts:', await page.textContent('#toasts'));
  // breakdown
  await page.mouse.move(10, 10);
  await page.keyboard.press('b');
  await page.waitForSelector('#bdAI .bd-chunk', { timeout: 30000 }).catch(e => console.log('no AI result', e.message));
  await page.screenshot({ path: out + 'shot_breakdown.png' });
  console.log('breakdown AI:', (await page.textContent('#bdAI')).slice(0, 200));
  fs.unlinkSync(out + 'out_note.json');
  await page.locator('.bd-chunk button').nth(2).click();
  for (let i = 0; i < 60 && !fs.existsSync(out + 'out_note.json'); i++) await page.waitForTimeout(500);
  const n2 = JSON.parse(fs.readFileSync(out + 'out_note.json'));
  console.log('CHUNK CARD Text:', n2.fields.Text); console.log('Word:', n2.fields.Word, '| Reading:', n2.fields.Reading, '| AIExpl:', n2.fields.AIExplanation); console.log('Breakdown:', n2.fields.Breakdown.slice(0, 200));
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.getElementById('bdClose').click());
  await page.keyboard.press('t');
  await page.waitForTimeout(300);
  console.log('side display after T:', await page.evaluate(() => getComputedStyle(document.getElementById('side')).display));
  await page.screenshot({ path: out + 'shot_notranscript.png' });
  await page.keyboard.press('t');
  // conjugated verb
  await page.evaluate(() => { document.getElementById('breakdown').hidden = true; const v = document.getElementById('video'); v.currentTime = 7.5; });
  await page.waitForTimeout(600);
  const verb = page.locator('#subLine .w', { hasText: '食' }).first();
  console.log('verb span:', await verb.textContent());
  await verb.hover();
  await page.waitForSelector('#popup:not([hidden]) .pp-word');
  await page.waitForTimeout(300);
  console.log('verb popup:', (await page.textContent('#popup')).slice(0, 160));
  await page.screenshot({ path: out + 'shot_verb.png' });
  // melody fallback check
  const mel = await page.evaluate(async () => { const b = WordAudio.melody('はし', 1); const s = await WordAudio.pitchSet({ reading: 'はし', correct: [1], mode: 'melody' }); return [b.size, s.length, s.map(x => x.label + x.accent).join(',')]; });
  console.log('melody:', mel);
  console.log('ERRORS:', errors.join('\n'));
  await ctx.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
