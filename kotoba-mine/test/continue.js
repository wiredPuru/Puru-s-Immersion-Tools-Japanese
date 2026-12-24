// 0.39.0 (his ask): continue watching (where you stopped, per video; Library + start screen) and auto next episode.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/', shots = '/tmp/kmcont/';
fs.mkdirSync(shots, { recursive: true });
const srt = ls => ls.map((t, i) => `${i + 1}\n00:00:${String(1 + 3 * i).padStart(2, '0')},000 --> 00:00:${String(3 + 3 * i).padStart(2, '0')},000\n${t}\n`).join('\n');
// a 90 s video (resume needs > 20 s in and > 45 s left)
const VID = '/tmp/km_cont90.webm';
if (!fs.existsSync(VID)) execSync(`ffmpeg -loglevel error -y -f lavfi -i color=c=navy:s=160x90:d=90:r=4 -f lavfi -i anullsrc=r=24000:cl=mono -t 90 -c:v libvpx -b:v 20k -c:a libopus -b:a 16k ${VID}`);
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-cont-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  const url = `chrome-extension://${sw.url().split('/')[2]}/player.html`;
  await page.goto(url); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off', autoBreakdownAI: false, setupDismissed: true } }));
  const ready = async () => { await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 }); await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); };
  await page.reload(); await ready();
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const pos = () => v(() => chrome.storage.local.get('watchPos').then(o => o.watchPos || {}));
  const toasts = () => v(() => [...document.querySelectorAll('#toasts .toast')].map(t => t.textContent).join(' || '));

  // folder "Show" with 2 episodes (OPFS stands in for the folder picker)
  const b64 = fs.readFileSync(VID).toString('base64');
  await v(async ([b64, s]) => {
    const root = await navigator.storage.getDirectory(), d = await root.getDirectoryHandle('Show', { create: true });
    const put = async (n, data) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(data); await w.close(); };
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    await put('Show - 01.webm', bytes); await put('Show - 02.webm', bytes); await put('Show - 01.ja.srt', s); await put('Show - 02.ja.srt', s);
    window.showDirectoryPicker = async () => d;
  }, [b64, srt(['猫が好きです。', '犬も好きです。', '魚を食べた。'])]);
  await page.click('#btnFolder'); await page.waitForSelector('.fd-table tr[data-k="1"]', { timeout: 10000 });
  await page.click('#fdSave'); await page.waitForTimeout(200);
  await page.selectOption('#epPick', '0');
  await page.waitForFunction(() => window.__km.videoName === 'Show - 01.webm' && window.__km.posReady, null, { timeout: 10000 });

  // watch a bit at 0:40, pause → saved
  await v(() => { const vd = document.getElementById('video'); vd.currentTime = 40; vd.play(); });
  await page.waitForTimeout(1200); await v(() => document.getElementById('video').pause()); await page.waitForTimeout(400);
  let p = (await pos())['Show - 01.webm'];
  check('position saved on pause, with its show', p && p.t >= 40 && p.t <= 43 && p.show === 'Show' && p.dur === 90, JSON.stringify(p));
  await v(() => showTab('library')); await page.waitForTimeout(500);
  check('Library: Continue watching lists the episode (open one has no button)', await v(() => !document.getElementById('libCont').hidden && /0:4\d · \d+ min left/.test(document.querySelector('#libCont .cw-row').textContent) && document.querySelector('#libCont .cw-row.cur') && !document.querySelector('#libCont [data-cwgo]')),
    await v(() => document.getElementById('libCont').textContent));

  // switch to episode 2 and back: episode 1 resumes at 0:40
  await page.selectOption('#epPick', '1'); await page.waitForFunction(() => window.__km.videoName === 'Show - 02.webm' && window.__km.posReady, null, { timeout: 10000 });
  check('a new episode starts at the beginning', await v(() => document.getElementById('video').currentTime < 3));
  await page.selectOption('#epPick', '0'); await page.waitForFunction(() => window.__km.videoName === 'Show - 01.webm' && window.__km.posReady, null, { timeout: 10000 });
  await page.waitForTimeout(300);
  const t1 = await v(() => document.getElementById('video').currentTime);
  check('going back resumes where you stopped + says so', t1 >= 39 && t1 < 46 && /Continuing at 0:4\d/.test(await toasts()), `${t1} · ${await toasts()}`);
  await v(() => document.getElementById('video').pause());
  await page.screenshot({ path: shots + 'library.png' });

  // start screen after a reload (no folder open): Continue ▶ reopens the saved show at 0:4x
  await page.click('#fdClear').catch(() => {}); await page.waitForTimeout(200);
  await v(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
  await page.reload(); await ready(); await page.waitForTimeout(600);
  check('start screen shows Continue watching', await v(() => !document.getElementById('cwEmpty').hidden && /Show/.test(document.getElementById('cwEmpty').textContent) && !!document.querySelector('#cwEmpty [data-cwgo]')),
    await v(() => document.getElementById('cwEmpty').outerHTML.slice(0, 300)));
  await page.screenshot({ path: shots + 'start.png' });
  await page.click('#cwEmpty [data-cwgo]');
  await page.waitForFunction(() => window.__km.videoName === 'Show - 01.webm' && window.__km.posReady, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  const t2 = await v(() => [window.__km.videoName, document.getElementById('video').currentTime, window.__km.folder && window.__km.folder.label]);
  check('Continue ▶ reopens the saved show and the episode where you stopped', t2[0] === 'Show - 01.webm' && t2[1] >= 39 && t2[2] === 'Show', JSON.stringify(t2) + ' · ' + await toasts());

  // the end: countdown to the next episode, then it plays
  await v(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
  await v(() => { const vd = document.getElementById('video'); vd.currentTime = 89.2; vd.play(); });
  await page.waitForSelector('#toasts .toast.next-ep', { timeout: 6000 }).catch(() => {});
  const c1 = await toasts(); await page.waitForTimeout(2100); const c2 = await toasts();
  check('episode end: "Next: … in 10 s" counts down', /Next: .*0?2.* in (9|10) s/.test(c1) && /in [78] s/.test(c2), c1 + ' → ' + c2);
  await page.screenshot({ path: shots + 'next.png' });
  await page.waitForFunction(() => window.__km.videoName === 'Show - 02.webm', null, { timeout: 12000 }).catch(() => {});
  check('after the countdown the next episode opens', await v(() => window.__km.videoName === 'Show - 02.webm'));
  p = (await pos())['Show - 01.webm'];
  check('finished episode is saved as done', p && p.t === 90, JSON.stringify(p));
  await v(() => showTab('library')); await page.waitForTimeout(500);
  check('Library: Continue watching follows you to episode 2 (one row per show)', await v(() => document.querySelectorAll('#libCont .cw-row').length === 1 && /02/.test(document.querySelector('#libCont .cw-row').textContent)),
    await v(() => document.getElementById('libCont').textContent));

  // Cancel stops it; Settings "Ask" asks instead
  await page.bringToFront(); // a background tab hardly draws, and the click waits for a still banner
  await page.selectOption('#epPick', '0'); await page.waitForFunction(() => window.__km.videoName === 'Show - 01.webm' && window.__km.posReady, null, { timeout: 10000 });
  await v(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
  await v(() => { const vd = document.getElementById('video'); vd.currentTime = 89.4; vd.play(); });
  await page.waitForSelector('#toasts .toast.next-ep', { timeout: 6000 }).catch(() => {});
  await page.click('#toasts .toast.next-ep a:text("Cancel")').catch(() => {});
  await page.waitForTimeout(11000);
  check('Cancel keeps you on the episode', await v(() => window.__km.videoName === 'Show - 01.webm' && !document.querySelector('#toasts .toast.next-ep')));
  await v(() => { window.__km.settings.autoNext = 'ask'; document.querySelectorAll('#toasts .toast').forEach(t => t.remove()); const vd = document.getElementById('video'); vd.currentTime = 89.4; vd.play(); });
  await page.waitForTimeout(1500);
  check('setting "Ask": a question instead of a countdown', /Episode finished\..*Next episode/.test(await toasts()) && !await v(() => document.querySelector('.toast.next-ep')), await toasts());
  check('Settings → Player has both options', await v(() => !!document.querySelector('[name=resume]') && document.querySelectorAll('[name=autoNext] option').length === 3));
  check('no page errors', !errors.length, errors.join('\n').slice(0, 500));
  await ctx.close();
})().catch(e => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
