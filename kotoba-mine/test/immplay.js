// 0.35.0: ▶ Play here — queued / mined lines back to back in the player (with lines around them, repeats, gap),
// saved as playlists in Library › My clips; lines from another episode open that video from a saved folder.
const { chromium } = require('./pw');
const path = require('path'), fs = require('fs');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-immplay-' + Date.now(), {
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

  await v(() => { S.queue = [{ key: 'a', cue: 2, idx: 0 }, { key: 'b', cue: 5, idx: 0 }]; saveQueue(); showTab('queue'); });
  await page.waitForSelector('#qImm'); await page.click('#qImm'); await page.waitForSelector('#dlgImm[open]');
  check('queue opens the window on "My queue", range hidden, context on by default', await page.inputValue('#imSrc') === 'queue' && await v(() => document.getElementById('imRangeBox').hidden) && await page.isChecked('#imContext'));
  check('counts the 2 queued lines', /^2 lines from 1 episode/.test(await page.textContent('#imCount')), await page.textContent('#imCount'));
  await page.fill('#imRepeat', '2'); await page.dispatchEvent('#imRepeat', 'change');
  await page.fill('#imGap', '0.3'); await page.dispatchEvent('#imGap', 'change');
  await page.fill('#imName', 'Queue test');
  const segs = await v(() => immSegs([mineSegOf(2, 'a', ''), mineSegOf(5, 'b', '')], immOpts()).map(g => [g.t0, g.t1]));
  // watch what plays
  await v(() => { window.__log = []; setInterval(() => { if (S.imm && !video.paused) window.__log.push([S.imm.k, S.imm.rep, +video.currentTime.toFixed(2)]); }, 50); });
  await page.click('#imPlay');
  await page.waitForFunction(() => !S.imm && window.__log.length > 10, null, { timeout: 60000 }).catch(() => {});
  const log = await v(() => window.__log);
  const plays = []; for (const [k, rep, t] of log) { const last = plays[plays.length - 1]; if (!last || last.k !== k || last.rep !== rep) plays.push({ k, rep, from: t, to: t }); else last.to = t; }
  console.log('  segs', JSON.stringify(segs), 'plays', JSON.stringify(plays));
  check('plays line 1 twice, then line 2 twice', plays.map(p => p.k + ':' + p.rep).join(' ') === '0:0 0:1 1:0 1:1', plays.map(p => p.k + ':' + p.rep).join(' '));
  check('each play covers the line with the lines around it (context)', plays.every(p => { const [a, b] = segs[p.k]; return p.from <= a + 0.4 && p.to >= b - 0.4 && p.to <= b + 0.3; }));
  check('context reaches the line before', segs[0][0] < await v(() => S.cues[2].start + S.offset) - 0.5);
  check('stops after the last one, bar hidden', await v(() => !S.imm && document.getElementById('immBar').hidden && video.paused));
  const lists = await v(async () => (await chrome.storage.local.get('immLists')).immLists);
  check('saved as a playlist', lists.length === 1 && lists[0].name === 'Queue test' && lists[0].lines.length === 2);

  // a playlist line from another episode, reached through a saved show folder
  await v(async files => { const root = await navigator.storage.getDirectory(); const d = await root.getDirectoryHandle('Other show', { create: true });
    const w = await (await d.getFileHandle('other.webm', { create: true })).createWritable(); await w.write(Uint8Array.from(atob(files), c => c.charCodeAt(0))); await w.close();
    await Folders.saveSaved([{ name: 'Other show', handle: d, at: Date.now() }]);
    const st = await chrome.storage.local.get('immLists'); const l = st.immLists[0];
    l.lines.push({ ...mineSegOf(1, 'x', ''), video: 'other.webm', sub: 'other.srt' }); l.o.repeat = 1;
    await chrome.storage.local.set({ immLists: st.immLists }); }, fs.readFileSync(out + 'clips.webm').toString('base64'));
  await v(() => { window.__log = []; window.__vids = []; setInterval(() => { if (S.imm && !__vids.includes(S.videoName)) __vids.push(S.videoName); }, 50); showTab('library'); });
  await page.waitForSelector('#libMyClips [data-pl]', { timeout: 15000 });
  check('Library › My clips lists the playlist', /Queue test/.test(await page.textContent('#libMyClips')));
  await page.click('#libMyClips [data-pl]');
  await page.waitForFunction(() => !S.imm && window.__vids.length >= 2, null, { timeout: 60000 }).catch(() => {});
  const vids = await v(() => window.__vids);
  check('plays the open episode, then opens the other episode for its line', vids[0] === 'clips.webm' && vids.includes('other.webm'), JSON.stringify(vids));
  check('ends on the other episode, stopped', await v(() => !S.imm && S.videoName === 'other.webm'));
  check('no page errors', !errors.length, errors.join('\n').slice(0, 500));
  await ctx.close();
})();
