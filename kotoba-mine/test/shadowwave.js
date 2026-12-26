// 0.45.0: shadowing shows the line's waveform (native) and yours under it on one time scale,
// then plays native → you → native … until Space. ▶ Native / ▶ You / ⇄ Both switch, ↻ Again re-records.
// The fake microphone plays test/pitch_you.wav.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-wave-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${out}pitch_you.wav`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', shadowRecord: true } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  const ink = (y0, y1) => v(([a, b]) => { const c = document.getElementById('waveCanvas'), g = c.getContext('2d');
    const d = g.getImageData(70, Math.round(c.height * a), c.width - 80, Math.round(c.height * (b - a))).data; let n = 0;
    for (let k = 3; k < d.length; k += 4) if (d[k] > 100) n++; return n; }, [y0, y1]);
  await page.setInputFiles('#pickVideo', [out + 'pitch.webm', out + 'pitch.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 2);
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const x = document.getElementById('video'); x.pause(); x.currentTime = 0.5; });
  await page.mouse.move(5, 300);
  await page.keyboard.press('h'); await page.waitForTimeout(200);
  await v(() => document.getElementById('video').play());
  await page.waitForFunction(() => window.__km.shadowWait, null, { timeout: 15000 });
  // 0.63.0 (his ask): nothing is recorded until you press; the same key stops it
  await page.waitForTimeout(3000);
  const rd = await v(() => ({ rec: window.__km.wave.recording, wait: !!window.__km.shadowWait, btn: document.querySelector('[data-wv=again]').textContent, badge: document.getElementById('shTxt').textContent, red: document.getElementById('shadowBadge').classList.contains('rec'), paused: document.getElementById('video').paused }));
  check('line over: waits, records nothing', !rd.rec && !rd.red && rd.wait && rd.paused && rd.btn === '● Record' && /Your turn/.test(rd.badge), JSON.stringify(rd));
  await page.screenshot({ path: out + 'shot_wave_ready.png' });
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500);
  check('↓ replays the line meanwhile, still not recording', await v(() => !document.getElementById('video').paused && !window.__km.wave.recording && !!window.__km.shadowWait));
  await page.waitForFunction(() => document.getElementById('video').paused, null, { timeout: 8000 });
  await page.keyboard.down(' '); await page.keyboard.down(' '); await page.keyboard.down(' '); await page.keyboard.up(' '); // held: one press
  await page.waitForFunction(() => window.__km.wave.recording && window.__km.shadowWait, null, { timeout: 5000 }).catch(() => {});
  const rs = await v(() => ({ rec: window.__km.wave.recording, btn: document.querySelector('[data-wv=again]').textContent, badge: document.getElementById('shTxt').textContent, paused: document.getElementById('video').paused }));
  check('Space starts the recording (holding it does not stop it)', rs.rec && rs.btn === '■ Stop' && /Recording/.test(rs.badge) && rs.paused, JSON.stringify(rs));
  check('panel opens while it waits for you', await v(() => !document.getElementById('wavePanel').hidden));
  check('Native / You buttons wait while it records', await v(() => document.querySelector('[data-wv=nat]').disabled && document.querySelector('[data-wv=you]').disabled));
  await page.waitForFunction(() => window.__km.wave && window.__km.wave.nat, null, { timeout: 8000 }).catch(() => {});
  const nat = await v(() => window.__km.wave.nat && { sec: window.__km.wave.nat.sec, voiced: window.__km.wave.nat.voiced });
  check('native waveform read from the episode audio', nat && nat.voiced && nat.sec > 1 && nat.sec < 3.5, JSON.stringify(nat));
  check('native lane drawn', await ink(0.05, 0.45) > 2000);
  await page.screenshot({ path: out + 'shot_wave_rec.png' });
  await page.waitForTimeout(4200); // you talk
  await page.keyboard.press(' ');
  await page.waitForFunction(() => window.__km.wave && window.__km.wave.you && window.__km.shadowAudio, null, { timeout: 8000 }).catch(() => {});
  const you = await v(() => window.__km.wave.you && { sec: window.__km.wave.you.sec, voiced: window.__km.wave.you.voiced, all: window.__km.wave.you.pcm.length / window.__km.wave.you.rate });
  check('your waveform', you && you.voiced && you.sec <= you.all + 0.05, JSON.stringify(you));
  const trim = await v(() => { const r = 16000, p = new Float32Array(r * 3); for (let k = r; k < r * 2; k++) p[k] = 0.4 * Math.sin(k / 8); return Wave.analyse(p, r).sec; });
  check('silence before and after you is trimmed', trim > 0.8 && trim < 1.6, String(trim));
  check('your lane drawn', await ink(0.5, 0.88) > 2000);
  check('length line', /s vs .* s/.test(await page.textContent('#waveLen')), await page.textContent('#waveLen'));
  check('plays the line first', await v(() => window.__km.wave.who === 'nat'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: out + 'shot_wave_nat.png' });
  await page.waitForFunction(() => window.__km.wave.who === 'you', null, { timeout: 8000 }).catch(() => {});
  check('then you', await v(() => window.__km.wave.who === 'you'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: out + 'shot_wave_you.png' });
  await page.waitForFunction(() => window.__km.wave.who === 'nat', null, { timeout: 12000 }).catch(() => {});
  check('then the line again (back and forth)', await v(() => window.__km.wave.who === 'nat'));
  check('video waits', await v(() => document.getElementById('video').paused));
  // only you
  await page.click('[data-wv=you]'); await page.waitForTimeout(200);
  check('▶ You plays you', await v(() => window.__km.wave.who === 'you' && document.querySelector('[data-wv=you]').classList.contains('on')));
  check('the pick is kept', await v(() => window.__km.settings.shadowWaveMode === 'you'));
  await page.click('[data-wv=both]');
  // again: records a new try
  await page.click('[data-wv=again]');
  await page.waitForFunction(() => window.__km.shadowWait && window.__km.wave.recording, null, { timeout: 5000 }).catch(() => {});
  check('↻ Again records another try', await v(() => !!window.__km.shadowWait && window.__km.wave.recording && !window.__km.wave.you));
  await page.waitForTimeout(2500);
  await page.click('[data-wv=again]'); // ■ Stop
  await page.waitForFunction(() => window.__km.wave.you && window.__km.shadowAudio, null, { timeout: 8000 }).catch(() => {});
  check('new try drawn and playing', await v(() => !!window.__km.wave.you && !!window.__km.wave.who));
  await page.keyboard.press(' '); await page.waitForTimeout(800);
  check('Space: video goes on, panel hides', await v(() => !document.getElementById('video').paused && document.getElementById('wavePanel').hidden));
  // off in Settings → plain playback of you
  await v(() => { const x = document.getElementById('video'); x.pause(); window.__km.settings.shadowWave = false; x.currentTime = 4.6; x.play(); });
  await page.waitForFunction(() => window.__km.shadowWait, null, { timeout: 15000 });
  check('setting off: no panel', await v(() => document.getElementById('wavePanel').hidden));
  // → skips the line without recording; with 'now' it records right away like before
  await v(() => { window.__km.settings.shadowWave = true; });
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(300);
  await page.waitForFunction(() => window.__km.wave && window.__km.wave.ready, null, { timeout: 12000 }).catch(() => {});
  check('← goes back a line: its turn starts', await v(() => !!window.__km.wave && window.__km.wave.i === 0 && window.__km.wave.ready));
  await v(() => { window.__km.settings.shadowStart = 'now'; });
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400);
  check('→ skips the turn, nothing recorded', await v(() => !window.__km.shadowWait && !document.getElementById('video').paused && document.getElementById('wavePanel').hidden && !document.getElementById('shadowBadge').classList.contains('rec')));
  await page.waitForFunction(() => document.getElementById('shadowBadge').classList.contains('rec'), null, { timeout: 12000 }).catch(() => {});
  check('"Right away": records when the line ends', await v(() => document.getElementById('shadowBadge').classList.contains('rec')));
  await page.keyboard.press('h'); await page.waitForTimeout(400);
  check('H turns it off mid-recording', await v(() => !window.__km.shadow && !document.getElementById('shadowBadge').classList.contains('rec') && document.getElementById('shadowBadge').hidden));
  check('settings rows', await v(() => !!document.querySelector('[name=shadowWave]') && !!document.querySelector('[name=shadowWaveMode]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
