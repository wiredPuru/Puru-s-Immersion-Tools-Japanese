// 0.65.1: the video controls hide while you drag the subtitles, and the subtitles stay where you drop them
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-sd-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1280, height: 720 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length);
  await page.evaluate(() => { const v = document.getElementById('video'); v.muted = true; v.pause(); v.currentTime = window.__km.cues[0].start + 0.2; });
  await page.waitForFunction(() => document.getElementById('subLine').textContent.trim());
  const st = () => page.evaluate(() => {
    const b = document.getElementById('subLine').getBoundingClientRect(), c = document.getElementById('vctl'), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { grip: +getComputedStyle(document.getElementById('subGrip')).opacity, bottom: Math.round(b.bottom), ctl: +getComputedStyle(c).opacity, top: !!(hit && hit.closest('#subLayer')), ctlTop: Math.round(c.getBoundingClientRect().top) };
  });
  const faded = v => page.waitForFunction(v => +getComputedStyle(document.getElementById('vctl')).opacity === v, v, { timeout: 8000 }).catch(() => {}); // the fade is done
  const grab = async () => { const g = await (await page.$('#subGrip')).boundingBox(); await page.mouse.move(g.x + 8, g.y + 8, { steps: 3 }); return { x: g.x + 8, y: g.y + 8 }; };
  const gripGone = () => page.waitForFunction(() => +getComputedStyle(document.getElementById('subGrip')).opacity === 0, null, { timeout: 5000 }).catch(() => {});
  const sb = await (await page.$('#stage')).boundingBox();
  await page.mouse.move(5, 5); await faded(0);
  const idle = await st();
  check('controls hidden when the mouse is away', idle.ctl === 0, JSON.stringify(idle));
  check('handle hidden too', idle.grip === 0);
  // 0.67.2: the handle comes and goes with the timeline
  await page.mouse.move(sb.x + 400, sb.y + 200, { steps: 4 }); await faded(1); await page.waitForTimeout(250);
  const mv = await st(); check('moving the mouse shows the timeline and the handle', mv.ctl === 1 && mv.grip === 0.75, JSON.stringify(mv));
  await page.screenshot({ path: out + 'shot_subdrag_0_moving.png' });
  await faded(0); await gripGone();
  const still = await st(); check('mouse still on the video: both go away', still.ctl === 0 && still.grip === 0, JSON.stringify(still));
  await page.screenshot({ path: out + 'shot_subdrag_0_still.png' });
  let p = await grab(); await faded(1); await page.waitForTimeout(2600);
  const rest = await st(); check('resting on the handle keeps both up', rest.ctl === 1 && rest.grip === 0.75, JSON.stringify(rest));
  const hov = await st();
  check('controls show on hover, subtitles do not move', hov.ctl === 1 && hov.bottom === idle.bottom, JSON.stringify(hov));
  await page.screenshot({ path: out + 'shot_subdrag_1_hover.png' });
  // down onto the controls
  await page.mouse.down(); await page.mouse.move(p.x, sb.y + sb.height - 12, { steps: 8 }); await faded(0);
  const low = await st();
  check('controls gone while dragging, handle stays', low.ctl === 0 && low.grip === 0.75, JSON.stringify(low));
  await page.screenshot({ path: out + 'shot_subdrag_2_dragging.png' });
  await page.mouse.up(); await page.mouse.move(p.x + 200, sb.y + 200, { steps: 4 }); await faded(1);
  const after = await st();
  check('controls back after the drop, subtitles where they were dropped', after.ctl === 1 && after.bottom === low.bottom, JSON.stringify(after));
  const clash = await page.evaluate(() => { const g = document.getElementById('subGrip').getBoundingClientRect(); return [...document.querySelectorAll('#vctl input, #vctl button')].filter(e => { const r = e.getBoundingClientRect(); return r.left < g.right && r.right > g.left && r.top < g.bottom && r.bottom > g.top; }).map(e => e.id); });
  check('the handle does not cover the controls', !clash.length, clash.join());
  check('subtitles are on top of the controls', after.bottom > after.ctlTop && after.top, JSON.stringify(after));
  await page.screenshot({ path: out + 'shot_subdrag_3_on_bar.png' });
  await faded(0);
  const gone = await st();
  check('controls fade out, subtitles still there', gone.ctl === 0 && gone.bottom === low.bottom, JSON.stringify(gone));
  // and back up from on top of the controls
  p = await grab(); await page.waitForTimeout(300);
  await page.mouse.down(); await page.mouse.move(p.x, p.y - 150, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
  const up = await st();
  check('dragged back up off the controls', Math.abs(low.bottom - 150 - up.bottom) <= 4, JSON.stringify(up));
  await page.screenshot({ path: out + 'shot_subdrag_4_up.png' });
  check('height saved', await page.evaluate(async () => (await chrome.storage.local.get('settings')).settings.subBottom === window.__km.settings.subBottom));
  await page.click('#subGrip', { button: 'right' }); await page.waitForFunction(() => !document.getElementById('subMenu').hidden, null, { timeout: 4000 }).catch(() => {});
  check('right-click the handle: subtitle menu', await page.evaluate(() => !document.getElementById('subMenu').hidden));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1); });
