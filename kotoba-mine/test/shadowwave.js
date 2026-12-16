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
  check('your waveform, silence trimmed', you && you.voiced && you.sec < you.all, JSON.stringify(you));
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
  await page.keyboard.press(' ');
  await page.waitForFunction(() => window.__km.wave.you && window.__km.shadowAudio, null, { timeout: 8000 }).catch(() => {});
  check('new try drawn and playing', await v(() => !!window.__km.wave.you && !!window.__km.wave.who));
  await page.keyboard.press(' '); await page.waitForTimeout(800);
  check('Space: video goes on, panel hides', await v(() => !document.getElementById('video').paused && document.getElementById('wavePanel').hidden));
  // off in Settings → plain playback of you
  await v(() => { const x = document.getElementById('video'); x.pause(); window.__km.settings.shadowWave = false; x.currentTime = 4.6; x.play(); });
  await page.waitForFunction(() => window.__km.shadowWait, null, { timeout: 15000 });
  check('setting off: no panel', await v(() => document.getElementById('wavePanel').hidden));
  check('settings rows', await v(() => !!document.querySelector('[name=shadowWave]') && !!document.querySelector('[name=shadowWaveMode]')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
