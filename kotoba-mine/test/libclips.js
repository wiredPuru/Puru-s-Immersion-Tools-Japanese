// 0.52.0 (his ask): Library tidy + Clips tab.
// Continue watching folds to the newest episode; saved shows are chips inside the Episode folder fold;
// clips you made live in their own Clips tab with a picture each (made from the episode for older clips), ▶ plays the clip.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
const VID = '/tmp/km_libclips.webm';
if (!fs.existsSync(VID)) execSync(`ffmpeg -loglevel error -y -f lavfi -i testsrc2=s=320x180:d=40:r=4 -f lavfi -i anullsrc=r=24000:cl=mono -t 40 -c:v libvpx -b:v 80k -c:a libopus -b:a 16k ${VID}`);
const W = +(process.env.W || 1300), H = +(process.env.H || 900);
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-lc-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: W, height: H },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', autoBreakdownAI: false, setupDismissed: true } }));
  await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const shot = async n => { await v(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove())); await page.locator('#side').screenshot({ path: out + 'shot_' + n + '.png' }); };

  // folder "Oreimo.S01.1080p.BluRay.10-Bit.FLAC2.0.x265-YURASUKA" with 2 episodes + a clips folder with one clip's MP3
  const b64 = fs.readFileSync(VID).toString('base64'), srt = fs.readFileSync(out + 'clips.srt', 'utf8');
  await v(async ([b64, srt]) => {
    const root = await navigator.storage.getDirectory(), d = await root.getDirectoryHandle('Oreimo.S01.1080p.BluRay.10-Bit.FLAC2.0.x265-YURASUKA', { create: true });
    const put = async (dir, n, data) => { const w = await (await dir.getFileHandle(n, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    await put(d, 'Oreimo - 01.webm', bytes); await put(d, 'Oreimo - 02.webm', bytes); await put(d, 'Oreimo - 01.ja.srt', srt);
    const lib = await root.getDirectoryHandle('Kotoba Mine', { create: true }), ep = await lib.getDirectoryHandle('Oreimo Ep 01', { create: true });
    await put(ep, 'Oreimo Ep 01 Clip 01.mp3', new Uint8Array([0xff, 0xfb, 0x90, 0]));
    await Folders.saveKey('clipLib', lib);
    window.showDirectoryPicker = async () => d;
  }, [b64, srt]);
  await page.click('#btnFolder'); await page.waitForSelector('.fd-table tr[data-k="1"]', { timeout: 10000 });
  await page.click('#fdSave'); await page.waitForTimeout(200);
  // a second saved show
  await v(async () => { const l = await Folders.loadSaved(); l.push({ name: '[B-Bass] Seitokai Yakuindomo S1v2', handle: l[0].handle, at: Date.now() - 9e5, opened: Date.now() - 9e5, eps: 23 }); await Folders.saveSaved(l); });
  await page.selectOption('#epPick', '0');
  await page.waitForFunction(() => window.__km.videoName === 'Oreimo - 01.webm' && window.__km.cues.length > 8 && window.__km.posReady, null, { timeout: 15000 });
  await v(() => document.getElementById('video').pause()); await page.waitForTimeout(800); // its own save lands first

  // continue watching: 4 more shows, one of them twice under two names (the "Little Busters!" ×2 he saw)
  await v(async () => {
    const st = (await chrome.storage.local.get('watchPos')).watchPos || {}, now = Date.now();
    Object.assign(st, {
      'Seitokai Yakuindomo - 10.mkv': { t: 214, dur: 1440, at: now - 6e4, show: 'Seitokai' },
      'Little Busters! - 01.mkv': { t: 754, dur: 1440, at: now - 12e4, show: 'LB' },
      '[Group] Little Busters! - 01 [1080p].mkv': { t: 51, dur: 1440, at: now - 18e4, show: 'LB2' },
      'Denpa Onna - 01.mkv': { t: 118, dur: 1440, at: now - 24e4, show: 'Denpa' } });
    const self = st['Oreimo - 01.webm']; if (self) self.at = now;
    await chrome.storage.local.set({ watchPos: st });
  });
  await v(() => showTab('library')); await page.waitForTimeout(700);
  const cw = () => v(() => [...document.querySelectorAll('#libCont .cw-row b')].map(b => b.textContent));
  let rows = await cw();
  check('Continue watching folded: only the newest one', rows.length === 1 && /Oreimo/.test(rows[0]), JSON.stringify(rows));
  check('the heading says how many more', /3 more/.test(await page.textContent('#libCont .lib-foldh')), await page.textContent('#libCont .lib-foldh'));
  check('Episode folder is one fold, saved shows are chips inside (no fold inside it)', await v(() => !!document.querySelector('details.lib-fd[open] #fdShows') && !document.querySelector('#libFolder details')));
  const chips = await v(() => [...document.querySelectorAll('#fdShowList [data-show] b')].map(b => b.textContent));
  check('chips have short show names', JSON.stringify(chips) === JSON.stringify(['Oreimo S1', 'Seitokai Yakuindomo S1']), JSON.stringify(chips));
  check('the open show is highlighted', await v(() => document.querySelector('#fdShowList .fd-show.cur b').textContent === 'Oreimo S1'));
  check('fold summary names the open show', /17|2 episodes/.test(await page.textContent('#libFdSum')) && /2 saved shows/.test(await page.textContent('#libFdSum')), await page.textContent('#libFdSum'));
  check('My clips moved out of the Library', await v(() => !document.getElementById('libMyClips') && !!document.getElementById('libMyClipsGo')));
  await shot('lib_folded');
  await page.click('#libCont .lib-foldh'); await page.waitForTimeout(300);
  rows = await cw();
  check('opened: every show once (same episode under two names shows once)', rows.length === 4 && rows.filter(r => /Little Busters/.test(r)).length === 1, JSON.stringify(rows));
  check('open/closed is remembered', await v(async () => (await chrome.storage.local.get('settings')).settings.libFold.cont === true));
  await shot('lib_open');
  await page.click('#libCont .lib-foldh'); await page.waitForTimeout(200);

  // clips made before 0.52 (no picture, no label): 3 auto clips of 4 lines + one marked range
  await v(async () => {
    const S = window.__km, now = Date.now();
    await Library.update(S.subName, { scenes: [{ id: 'k1', name: 'Teacher scene', a: 2, b: 4 }], clips: { name: 'Oreimo Ep 01', n: 4, video: 'Oreimo - 01.webm', made: {
      '0-3': { at: now - 3000, cards: 4, deck: 'Mine::Clips::Oreimo Ep 01::Clip 01', files: ['Oreimo Ep 01 Clip 01.mp3'] },
      '4-7': { at: now - 2000, cards: 4, deck: 'Mine::Clips::Oreimo Ep 01::Clip 02', files: [] },
      '8-11': { at: now - 1000, files: [] },
      's-k1': { at: now, cards: 3, deck: 'Mine::Clips::Oreimo Ep 01::My clips::Teacher scene', files: [] } } } });
  });
  await v(() => showTab('clips'));
  await page.waitForSelector('.ct-card', { timeout: 8000 });
  const labels = await v(() => [...document.querySelectorAll('.ct-card .ct-txt b')].map(b => b.textContent));
  check('Clips tab: one card per clip, marked range first, then clip order', JSON.stringify(labels) === JSON.stringify(['★ Teacher scene', 'Clip 01', 'Clip 02', 'Clip 03']), JSON.stringify(labels));
  check('each card shows its time and first line', await v(() => /0:01–0:12/.test(document.querySelectorAll('.ct-card')[1].textContent) && /今日はいい天気だね/.test(document.querySelectorAll('.ct-card')[1].textContent)),
    await v(() => document.querySelectorAll('.ct-card')[1].textContent));
  await page.waitForFunction(() => document.querySelectorAll('.ct-card .ct-pic img').length === 4, null, { timeout: 20000 }).catch(() => {});
  check('pictures made for the older clips (from the open episode)', await v(() => document.querySelectorAll('.ct-card .ct-pic img').length) === 4, String(await v(() => document.querySelectorAll('.ct-card .ct-pic img').length)));
  check('pictures saved with the clips', await v(async () => Object.values((await Library.get(window.__km.subName)).clips.made).every(r => /^data:image\/jpeg/.test(r.thumb || ''))));
  check('pictures differ (each from its own line)', await v(() => new Set([...document.querySelectorAll('.ct-card .ct-pic img')].map(i => i.src.slice(-200))).size === 4));
  await page.waitForSelector('.ct-card [data-ctfile]', { timeout: 5000 }).catch(() => {});
  check('clip files found in the clips folder get ▶ MP3', await v(() => /MP3/.test(document.querySelectorAll('.ct-card')[1].querySelector('.ct-files').textContent) && !document.querySelectorAll('.ct-card')[2].querySelector('[data-ctfile]')));
  check('cards with a deck get Anki ↗', await v(() => document.querySelectorAll('.ct-card [data-ctanki]').length === 3));
  await shot('clips_tab');
  // ▶ on Clip 02 plays its range in the open episode and stops at its end
  await page.click('.ct-card:nth-child(3) [data-ctplay]');
  await page.waitForTimeout(600);
  const t0 = await v(() => document.getElementById('video').currentTime);
  check('▶ plays the clip in the open episode', t0 >= 12.5 && t0 < 15 && await v(() => !document.getElementById('video').paused), String(t0));
  await v(() => { document.getElementById('video').playbackRate = 4; });
  await page.waitForFunction(() => document.getElementById('video').paused, null, { timeout: 12000 }).catch(() => {});
  const t1 = await v(() => document.getElementById('video').currentTime);
  check('…and stops at the end of the clip', t1 >= 24 && t1 < 26.5, String(t1));
  await v(() => { document.getElementById('video').playbackRate = 1; });
  // fold per episode, remembered
  await page.click('details.ct-ep > summary'); await page.waitForTimeout(200);
  check('episode group folds, remembered', await v(async () => (await chrome.storage.local.get('settings')).settings.clipFold['Oreimo - 01.ja.srt'] === false || Object.values((await chrome.storage.local.get('settings')).settings.clipFold || {}).includes(false)));
  await page.click('details.ct-ep > summary'); await page.waitForTimeout(200);
  // narrow side panel
  await page.setViewportSize({ width: 1024, height: 600 }); await page.waitForTimeout(500);
  await shot('clips_tab_1024');
  await v(() => showTab('library')); await page.waitForTimeout(600);
  await shot('lib_1024');
  check('no page errors', !errors.length, errors.join('\n').slice(0, 600));
  await ctx.close();
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
