const { chromium } = require('/home/user/deps/node_modules/playwright');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-a-' + Date.now(), { channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`); await page.bringToFront();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickVideo', out + 'test_multiaudio.mkv');
  await page.waitForFunction(() => !document.getElementById('audioTrack').hidden, null, { timeout: 10000 });
  await page.waitForTimeout(1500);
  const freq = () => page.evaluate(async () => {
    const v = document.getElementById('video'); v.muted = false; await v.play().catch(() => {});
    const ac = window.__ac || (window.__ac = new AudioContext()); await ac.resume();
    const src = ac.createMediaStreamSource(v.captureStream()); const an = ac.createAnalyser(); an.fftSize = 8192; src.connect(an);
    await new Promise(r => setTimeout(r, 900));
    const d = new Float32Array(an.frequencyBinCount); an.getFloatFrequencyData(d);
    let m = 0; for (let i = 1; i < d.length; i++) if (d[i] > d[m]) m = i;
    src.disconnect();
    return { hz: Math.round(m * ac.sampleRate / an.fftSize), t: v.currentTime.toFixed(1), tracks: v.audioTracks ? v.audioTracks.length : 'n/a' };
  });
  console.log('options:', await page.evaluate(() => [...document.querySelectorAll('#audioTrack option')].map(o => o.value + ':' + o.textContent + (o.disabled ? ' [disabled]' : ''))));
  console.log('selected:', await page.inputValue('#audioTrack'), 'measured:', await freq());
  await page.selectOption('#audioTrack', '2');
  await page.waitForTimeout(1200);
  console.log('after switch to eng:', await freq());
  console.log('toasts:', await page.textContent('#toasts'));
  await page.screenshot({ path: out + 'shot_audiotrack.png', clip: { x: 0, y: 0, width: 1400, height: 60 } });
  console.log('ERR', errors); await ctx.close();
})();
