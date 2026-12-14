// 0.33.5: clip videos get an English subtitle track beside the Japanese one (both toggleable, Japanese default),
// plus a .en.srt when "subtitle files" is ticked. Runs the made ffmpeg script for real when ffmpeg is installed.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs'), cp = require('child_process');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-entrack-' + Date.now(), {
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
  // English track = same timings, English text
  await v(() => { S.enCues = S.cues.map((c, i) => ({ start: c.start, end: c.end, text: 'English line ' + (i + 1) })); });

  const make = async () => { await v(() => { document.getElementById('clipCmd').value = ''; }); await page.click('#clipGo'); await page.waitForTimeout(500); const c = await page.inputValue('#clipCmd'); if (!c) console.log('  msg:', await page.textContent('#clipMsg')); return c; };
  await v(() => openClips()); await page.waitForSelector('#dlgClips[open]');
  const setup = async () => {
  await page.selectOption('#clipHow', 'ffmpeg'); await page.uncheck('#clipCards'); await page.uncheck('#clipAudio');
  await page.check('#clipSrt'); await page.check('#clipVideo'); await page.selectOption('#clipBurn', 'none'); await page.check('#clipSoft');
  await v(() => { const rows = [...document.querySelectorAll('#clipList .clip-row input')]; rows.forEach((x, i) => { x.checked = i === 0; x.dispatchEvent(new Event('change', { bubbles: true })); }); });
  };
  await setup();
  await make();
  const build = (en, extra = {}) => v(([en, extra]) => { const a = S.clipCmdArgs; const keep = S.enCues; if (!en) S.enCues = null;
    const want = { ...a.want, video: true, soft: true, srt: true, burn: 'none', audio: false, srtEn: true, ...extra };
    try { return clipFfmpeg(a.list.slice(0, 1), a.name, want); } finally { S.enCues = keep; } }, [en, extra]);
  const cmd = await build(true);
  check('English srt written next to the Japanese one', /km_clip01\.en\.srt <<'KM_SUB_END'\n1\n[^\n]+\nEnglish line 1/.test(cmd));
  check('video gets both tracks, Japanese default', /-map 1:0 -map 2:0 .*language=jpn.*title=Japanese.*-disposition:s:0 default.*language=eng.*title=English/.test(cmd));
  check('.en.srt file saved with the clip', /cp km_clip01\.en\.srt '[^']+\.en\.srt'/.test(cmd));
  const cmdEn = await build(true, { video: false, soft: false, srt: false });
  check('English .srt alone (no video, no Japanese .srt)', /cp km_clip01\.en\.srt '[^']+\.en\.srt'/.test(cmdEn) && !/mv km_clip01\.ja\.srt/.test(cmdEn));
  const cmdNoEn = await build(true, { srtEn: false });
  check('English .srt box off: no .en.srt file, track still there', !/cp km_clip01\.en\.srt/.test(cmdNoEn) && /-map 2:0/.test(cmdNoEn));
  // no English loaded → Japanese only, as before
  const cmd2 = await build(false);
  check('without English: Japanese track only', !/cat > km_clip01\.en\.srt|-i km_clip01\.en\.srt/.test(cmd2) && /-map 1:0 -c:s mov_text/.test(cmd2));

  if (cp.spawnSync('which', ['ffprobe']).status === 0) {
    const dir = '/tmp/km-entrack-run-' + Date.now(); fs.mkdirSync(dir); fs.copyFileSync(out + 'clips.webm', dir + '/clips.webm');
    const r = cp.spawnSync('bash', ['-c', cmd.replace(/^.*Video folder.*$/m, '')], { cwd: dir, env: { ...process.env, HOME: dir }, encoding: 'utf8', timeout: 120000 });
    const mp4 = cp.execSync(`find ${dir} -name '*.mp4'`).toString().trim().split('\n')[0];
    const probe = mp4 ? cp.spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type:stream_tags=language,handler_name', '-of', 'csv=p=0', mp4], { encoding: 'utf8' }).stdout : '';
    const enFile = cp.execSync(`find ${dir} -name '*.en.srt' -not -name 'km_*'`).toString().trim();
    check('real ffmpeg run: mp4 has a Japanese and an English subtitle track + .en.srt file', /subtitle,jpn,Japanese/.test(probe) && /subtitle,eng,English/.test(probe) && !!enFile && /English line/.test(require('fs').readFileSync(enFile.split('\n')[0], 'utf8')), (probe || r.stderr.slice(-400) || r.stdout.slice(-400)).replace(/\n/g, ' '));
  }
  check('no page errors', !errors.length, errors.join('\n').slice(0, 400));
  await ctx.close();
})();
