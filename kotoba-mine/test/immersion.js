// 0.34.0: mined lines → one immersion MP4 (JP + EN toggle tracks) + MP3 via an ffmpeg script; My clips in Library plays it back.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs'), cp = require('child_process');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-imm-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  await v(() => { S.enCues = S.cues.map((c, i) => ({ start: c.start, end: c.end, text: 'English line ' + (i + 1) })); });

  // three mined lines today, one older line from queue history (open episode), one from last week
  await v(async () => { await mineLog(1, 'a'); await mineLog(3, 'b'); await mineLog(3, 'b'); await mineLog(5, 'c');
    const st = await chrome.storage.local.get('minedLines'); st.minedLines.push({ ...mineSegOf(7, 'old', ''), at: Date.now() - 8 * 864e5 });
    await chrome.storage.local.set({ minedLines: st.minedLines, queueHist: [{ key: 'q', cue: 6, idx: 0, sub: S.subName, video: S.videoName, line: S.cues[6].text, at: Date.now() - 3600e3 }] }); });
  const logged = await v(async () => (await chrome.storage.local.get('minedLines')).minedLines);
  check('mining logs the line with times, Japanese and English', logged.length === 4 && logged[0].line.en === 'English line 6' && logged[0].prev.ja && logged[0].line.b > logged[0].line.a, JSON.stringify(logged[0]).slice(0, 200));

  await page.click('#tabs [data-tab="queue"], [data-tab="queue"]').catch(() => {});
  await v(() => openImm()); await page.waitForSelector('#dlgImm[open]');
  const count = await page.textContent('#imCount');
  check('Today: 4 lines (3 mined + 1 from queue history), same line once', /^4 lines from 1 episode/.test(count), count);
  await page.selectOption('#imRange', '0'); await page.waitForTimeout(200);
  check('Everything: 5 lines', /^5 lines/.test(await page.textContent('#imCount')), await page.textContent('#imCount'));
  await page.selectOption('#imRange', '1');
  await page.fill('#imRepeat', '2'); await page.dispatchEvent('#imRepeat', 'change');
  await page.fill('#imGap', '1'); await page.dispatchEvent('#imGap', 'change');
  await page.selectOption('#imSize', '480');
  await page.check('#imMp4'); await page.check('#imMp3'); await page.uncheck('#imContext');
  check('save-to folder shown, default Movies', (await page.inputValue('#imOut')) === '~/Movies/Kotoba Mine/Immersion');
  await page.fill('#imOut', '~/Japanese/My immersion'); await page.dispatchEvent('#imOut', 'change');
  await page.click('#imGo'); await page.waitForTimeout(400);
  const cmd = await page.inputValue('#imCmd');
  check('script made', /Immersion/.test(cmd) && (cmd.match(/^echo 'Line \d+ of 4'/gm) || []).length === 4, cmd.length + ' chars');
  check('settings remembered (incl. folder)', await v(() => S.settings.immSize === '480' && S.settings.immRepeat === 2 && S.settings.immOut === '~/Japanese/My immersion'));
  check('script saves into that folder', cmd.includes(`OUT="$HOME"'/Japanese/My immersion'`));
  const made = await v(async () => (await chrome.storage.local.get('immersionMade')).immersionMade);
  check('recorded in My clips list', made.length === 1 && made[0].n === 4, JSON.stringify(made));

  // run it for real
  const home = '/tmp/km-imm-home-' + Date.now(); fs.mkdirSync(home + '/Videos', { recursive: true }); fs.copyFileSync(out + 'clips.webm', home + '/Videos/clips.webm');
  const r = cp.spawnSync('bash', ['-c', cmd], { env: { ...process.env, HOME: home }, encoding: 'utf8', timeout: 300000 });
  const dir = home + '/Japanese/My immersion', name = made[0].name;
  const has = f => fs.existsSync(dir + '/' + f);
  check('real ffmpeg: mp4, mp3, ja.srt, en.srt made', has(name + '.mp4') && has(name + '.mp3') && has(name + '.ja.srt') && has(name + '.en.srt'), (r.stdout + r.stderr).slice(-500).replace(/\n/g, ' '));
  if (has(name + '.mp4')) {
    const probe = cp.spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height:stream_tags=language:format=duration', '-of', 'csv=p=0', dir + '/' + name + '.mp4'], { encoding: 'utf8' }).stdout;
    check('mp4: 854×480 video, jpn + eng subtitle tracks', /video,854,480/.test(probe) && /subtitle,[^\n]*jpn/.test(probe) && /subtitle,[^\n]*eng/.test(probe), probe.replace(/\n/g, ' '));
    const ja = fs.readFileSync(dir + '/' + name + '.ja.srt', 'utf8'), en = fs.readFileSync(dir + '/' + name + '.en.srt', 'utf8');
    const segs = await v(() => immSegs([], {}).length); // smoke
    const n = (ja.match(/-->/g) || []).length;
    check('ja.srt: each of 4 lines twice = 8 cues', n === 8, n + ' cues');
    check('en.srt has the English', /English line 2/.test(en) && /English line 6/.test(en));
    // the 2nd play of line 1 starts after (clip + 1 s gap)
    const times = [...ja.matchAll(/(\d\d):(\d\d):(\d\d),(\d\d\d) -->/g)].map(m => +m[1] * 3600 + +m[2] * 60 + +m[3] + m[4] / 1000);
    const want = await v(() => { const st = S.settings; return null; });
    const dur = +probe.trim().split('\n').pop();
    check('timings line up (2nd play later than 1st, total length sane)', times[1] > times[0] + 1 && times.every((t, i) => !i || t >= times[i - 1]) && dur > 10 && dur < 80, times.map(t => t.toFixed(2)).join(' ') + ' | ' + dur);
    // copy into OPFS and play from My clips
    const files = [name + '.mp4', name + '.ja.srt', name + '.en.srt'].map(f => ({ f, b64: fs.readFileSync(dir + '/' + f).toString('base64') }));
    await v(async files => { const root = await navigator.storage.getDirectory(); const d = await root.getDirectoryHandle('My immersion', { create: true });
      for (const { f, b64 } of files) { const w = await (await d.getFileHandle(f, { create: true })).createWritable(); await w.write(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); await w.close(); }
      await Folders.saveKey('clipLib', root); }, files);
    await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); showTab('library'); });
    await page.waitForSelector('#libMyClips [data-mc]', { timeout: 15000 }).catch(() => {});
    const row = await page.textContent('#libMyClips').catch(() => '');
    check('Library › My clips lists it with ▶', /Immersion/.test(row) && await page.$('#libMyClips [data-mc]') !== null, row.slice(0, 200));
    await page.click('#libMyClips [data-mc]').catch(() => {});
    await page.waitForFunction(n => window.__km.videoName === n + '.mp4', name, { timeout: 15000 }).catch(() => {});
    const st = await v(() => ({ video: S.videoName, sub: S.subName, cues: S.cues.length, en: S.enCues && S.enCues.length }));
    check('▶ opens the video with both subtitle files', st.video === name + '.mp4' && st.cues === 8 && st.en >= 8, JSON.stringify(st));
    await page.screenshot({ path: out + 'shot_immersion.png' });
  }
  check('no page errors', !errors.length, errors.join('\n').slice(0, 500));
  await ctx.close();
})();
