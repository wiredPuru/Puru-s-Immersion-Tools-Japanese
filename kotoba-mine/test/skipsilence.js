// 0.51.0 skip silence (his ask): with Z on, a part with no talking longer than skipSilenceSec (3 s) is jumped over to just
// before the next line; short gaps play; a quiet part you go into yourself stays; nothing after the last line.
// Without subtitles it listens: quiet for 3 s → 4× until there's sound, then back to normal speed.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/', TMP = '/tmp/km-skip/';
fs.mkdirSync(TMP, { recursive: true });
// subtitles video: a steady tone (talking is from the subtitles); audio video: tone 0–3 s, quiet 3–16 s, tone 16–24 s
if (!fs.existsSync(TMP + 'skip.webm')) execSync(`ffmpeg -loglevel error -y -f lavfi -i "color=c=0x334455:s=320x180:d=40:r=10" -f lavfi -i "sine=f=330:r=48000:d=40" -t 40 -c:v libvpx -b:v 50k -c:a libopus -b:a 32k ${TMP}skip.webm`);
if (!fs.existsSync(TMP + 'quiet.webm')) execSync(`ffmpeg -loglevel error -y -f lavfi -i "color=c=0x443355:s=320x180:d=24:r=10" -f lavfi -i "aevalsrc='0.3*sin(2*PI*330*t)*(lt(t,3)+gte(t,16))':s=48000:d=24" -t 24 -c:v libvpx -b:v 50k -c:a libopus -b:a 32k ${TMP}quiet.webm`);
const LINES = [[1.0, 3.6, '先輩、何してるの？'], [4.0, 6.6, '猫が好きです。'], [14.0, 16.0, '明日は雨かな。'], [17.5, 19.0, 'そうだね。'], [30.0, 32.0, 'また明日。']];
const ts = x => { const ms = Math.round(x * 1000), h = 0, m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return `0${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
fs.writeFileSync(TMP + 'skip.srt', LINES.map(([a, b, t], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${t}\n`).join('\n'));

(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-pw-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', setupDismissed: true, resume: false } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  let fails = 0;
  const check = (n, ok, x = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (x !== '' ? ' | ' + x : '')); if (!ok) fails++; };
  const v = (js, a) => page.evaluate(js, a);
  const T = () => v(() => document.getElementById('video').currentTime);
  const at = t => v(t => { const x = document.getElementById('video'); x.currentTime = t; return x.play(); }, t);
  const pause = () => v(() => document.getElementById('video').pause());
  const until = async (f, ms = 4000) => { let t; for (let i = 0; i < ms / 100; i++) { t = await T(); if (f(t)) return t; await page.waitForTimeout(100); } return t; };

  await page.setInputFiles('#pickVideo', [TMP + 'skip.webm', TMP + 'skip.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 5);
  await v(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await pause();

  // off: plays through
  await at(6.3); let t = await until(x => x > 7.6, 3000);
  check('off: the quiet part after line 2 plays normally', t > 7.6 && t < 9, t.toFixed(2));
  await pause();

  // Z → on (saved, dot)
  await page.mouse.move(600, 300); await page.keyboard.press('z'); await page.waitForTimeout(300);
  const on = await v(() => ({ on: window.__km.settings.skipSilence, dot: !!document.getElementById('skipDot') }));
  check('Z → skip silence on, no dot (0.60.2: the paused box says it)', on.on === true && !on.dot, JSON.stringify(on));
  check('saved', (await v(() => chrome.storage.local.get('settings'))).settings.skipSilence === true);

  await at(6.0); t = await until(x => x >= 13.4, 4000);
  check('gap of 7.4 s → jumps to 0.5 s before the next line', t >= 13.4 && t < 14.6, t.toFixed(2));
  const info = () => v(() => { const e = document.getElementById('skipInfo'); return e.hidden ? '' : e.innerText.replace(/\n+/g, ' | '); });
  const tst = await info();
  check('a box says what it skipped, and from where to where', /Skipped \| 7 s .*0:06 → 0:13/.test(tst), tst);
  await page.screenshot({ path: out + 'shot_skip_jump.png' });
  await pause();
  // paused: what it does next
  const pausedAt = async (t, own) => { await v(([t, own]) => { S.skipSaid = null; const x = document.getElementById('video'); x.pause(); x.currentTime = t; }, [t]); await page.waitForTimeout(500); if (own) await v(() => { S.skipNot = -1; }); await page.waitForTimeout(300); return info(); };
  let m = await pausedAt(5.0);
  check('paused on a line: next jump, when and how long', /is on \| Next: at 0:06, skips 7 s/.test(m), m);
  await page.screenshot({ path: out + 'shot_skip_paused.png' });
  m = await pausedAt(7.5, true); check('paused in a quiet part it will skip: says so', /Press play: skips 6 s to 0:13/.test(m), m);
  m = await pausedAt(9); check('paused in a quiet part you went to: says it plays', /so it plays/.test(m), m);
  m = await pausedAt(31); check('nothing after the last line', /Nothing left to skip/.test(m), m);
  await v(() => setListenMode('prime')); await pausedAt(5.0); await page.screenshot({ path: out + 'shot_skip_paused_prime.png' });
  const over = await v(() => { const a = document.getElementById('modeBadge').getBoundingClientRect(), b = document.getElementById('skipInfo').getBoundingClientRect(); return a.bottom <= b.top; });
  check('sits under the listening mode badge', over); await v(() => setListenMode('normal'));
  await at(4.5); await page.waitForTimeout(500); m = await info(); check('playing a line: no box', m === '', m); await pause();
  await at(15.6); t = await until(x => x > 17.0, 3000);
  check('a 1.5 s gap is not skipped', t > 16.8 && t < 18, t.toFixed(2));
  t = await until(x => x > 29, 4000);
  check('gap of 11 s → jumps to just before line 5', t >= 29.4 && t < 30.6, t.toFixed(2));
  await pause();
  await at(22.0); await page.waitForTimeout(1500); t = await T();
  check('you jumped into the quiet part yourself: it plays (no bounce)', t > 22.8 && t < 24.5, t.toFixed(2));
  await pause();
  await v(() => { window.__km.settings.skipSilenceSec = 8; });
  await at(6.2); await page.waitForTimeout(1600); t = await T();
  check('longer than 8 s: the 7.4 s gap now plays', t > 7.2 && t < 9, t.toFixed(2));
  await pause();
  await at(18.6); t = await until(x => x > 29, 3000);
  check('…and the 11 s one still jumps', t >= 29.4 && t < 30.6, t.toFixed(2));
  await v(() => { window.__km.settings.skipSilenceSec = 3; });
  await at(31.6); t = await until(x => x > 33.2, 3000);
  check('after the last line nothing is skipped', t > 33.2, t.toFixed(2));
  await pause();

  // with prime listening: jump, then the next line still primes
  await v(() => setListenMode('prime'));
  await at(6.4); t = await until(x => x > 13, 4000);
  check('prime listening on: still jumps', t >= 13.4 && t < 14.6, t.toFixed(2));
  await v(() => setListenMode('normal')); await pause();

  // right-click menu + Settings
  const menu = await v(() => { openSubMenu(200, 200); return [...document.querySelectorAll('#subMenu .mi')].map(x => x.textContent).find(x => /Skip silence/.test(x)) || ''; });
  check('right-click menu: Skip silence Off / On', /Off/.test(menu) && /On/.test(menu), menu);
  await page.screenshot({ path: out + 'shot_skip_menu.png' });
  await v(() => { const b = document.querySelector('#subMenu [data-set="skipSilence"][data-val="false"]'); b.click(); });
  await page.waitForTimeout(200);
  check('menu Off → off, box gone', await v(() => !window.__km.settings.skipSilence && document.getElementById('skipInfo').hidden));
  await v(() => { document.getElementById('subMenu').hidden = true; });
  check('Settings → Player has the switch and the seconds', await v(() => ['skipSilence', 'skipSilenceSec'].every(n => document.querySelector(`[name=${n}]`))));
  check('hotkey list has it (Z)', await v(() => DEFAULTS.hotkeys.skipSilence === 'z' && HOTKEY_GROUPS.some(g => g[1].includes('skipSilence'))));

  // no subtitles: listens to the sound
  await page.setInputFiles('#pickVideo', [TMP + 'quiet.webm']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && /quiet/.test(document.getElementById('video').currentSrc || window.__km.videoName || ''), null, { timeout: 15000 }).catch(() => {});
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); });
  const noSubs = await v(() => window.__km.cues.length);
  check('second video opened with no subtitles', noSubs === 0, noSubs);
  await v(() => setSkipSilence(true));
  await at(0.5);
  let ffInfo = '', rates = [], t0 = Date.now(), reached = 0;
  for (let i = 0; i < 120; i++) { const s = await v(() => ({ t: document.getElementById('video').currentTime, r: document.getElementById('video').playbackRate })); rates.push(s.r); if (s.r === 4) ffInfo = await info(); if (s.t > 17) { reached = (Date.now() - t0) / 1000; break; } await page.waitForTimeout(100); }
  const st = await v(() => ({ r: document.getElementById('video').playbackRate, t: document.getElementById('video').currentTime }));
  check('quiet for 3 s → plays at 4× until there is sound', rates.includes(4), [...new Set(rates)].join(','));
  check('the box says 4× while it is', /4×/.test(ffInfo), ffInfo);
  check('…so 16 s of video took far less than 16 s', reached > 0 && reached < 12, reached.toFixed(1) + ' s');
  check('sound again → normal speed', st.r === 1, JSON.stringify(st));
  await pause();
  check('no page errors', !errors.length, errors.join('\n'));
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
