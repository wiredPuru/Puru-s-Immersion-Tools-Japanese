// 0.54.0 (his ask: use Claude Code on his Mac, no browser tab, no API key): the Kotoba helper (helper/server.js)
// answers through Claude Code; Kotoba Mine uses it whenever it runs and falls back to the companion tab when it
// doesn't. Claude Code is replaced by test/helper/fake-claude.js.
const { chromium } = require('./pw');
const path = require('path'), { spawn, execSync } = require('child_process');
const EXT = path.join(__dirname, '../extension');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let helper = null;
function startHelper(mode) {
  try { execSync('fuser -k 8767/tcp', { stdio: 'ignore' }); } catch {}
  helper = spawn(process.execPath, [path.join(__dirname, '../helper/server.js')], {
    env: { ...process.env, CLAUDE_BIN: path.join(__dirname, 'helper/fake-claude.js'), HOME: '/tmp/km-helper-home', FAKE_CLAUDE_MODE: mode || '', FAKE_CLAUDE_MS: '300' }, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise(r => helper.stdout.on('data', d => /Kotoba helper/.test(d) && r()));
}
(async () => {
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  await startHelper();
  // only Kotoba Mine may ask: a web page's Origin is refused
  const evil = await fetch('http://127.0.0.1:8767/ask', { method: 'POST', headers: { Origin: 'https://evil.example', 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'x' }) }).then(r => r.status).catch(e => e.message);
  check('helper refuses web pages (Origin https://…)', evil === 403, String(evil));

  const ctx = await chromium.launchPersistentContext('/tmp/km-aihelper-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html');
  await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.settings && window.__km.settings.companionUrl);
  const v = (js, a) => page.evaluate(js, a);
  const ask = (p, o) => v(async ([p, o]) => { try { return await AI.ask(p, o || {}); } catch (e) { return 'ERR ' + e.message; } }, [p, o]);
  const compCalls = () => comp.evaluate(() => (window.__tiers || []).length);

  let c0 = await compCalls();
  const bd = await ask('TARGET: 雨だ', { tier: 'default' });
  check('breakdown answered by Claude Code (helper), not the companion tab', bd === 'T: (sonnet) 雨だ' && await compCalls() === c0, bd);
  const q = await ask('Translate this', { tier: 'quick' });
  check('quick step uses the quick model (haiku)', /\(haiku\)/.test(q), q);
  const j = await ask('Reply with the single word OK.', { json: false });
  check('plain question', j === 'OK', j);
  await v(() => checkAI()); await page.waitForTimeout(300);
  const st = await v(() => STATUS.ai);
  check('status: Claude Code on this Mac', st.s === 'ok' && /Claude Code on this Mac/.test(st.t), JSON.stringify(st));
  check('the setting is on by default', await v(() => S.settings.useHelper !== false));

  // the helper stops: the next question goes through the companion tab, no error for him
  helper.kill(); await sleep(500);
  c0 = await compCalls();
  const fb = await ask('TARGET: 雨だ', { tier: 'default' });
  check('helper not running: the companion tab answers instead', /jaw features/.test(fb) && await compCalls() > c0, String(fb).slice(0, 50));
  await v(() => AI.helperHealth(true)); await v(() => checkAI()); await page.waitForTimeout(300);
  check('status shows the companion route then', !/Claude Code/.test((await v(() => STATUS.ai)).t), JSON.stringify(await v(() => STATUS.ai)));

  // it comes back
  await startHelper();
  await v(() => AI.helperHealth(true));
  const back = await ask('TARGET: 雨だ', { tier: 'default' });
  check('helper back: questions go through Claude Code again', back === 'T: (sonnet) 雨だ', back);

  // Claude Code not signed in on the Mac: a clear message, red status
  helper.kill(); await sleep(300); await startHelper('signin'); await v(() => AI.helperHealth(true));
  const si = await ask('TARGET: 雨だ', { tier: 'default' });
  check('not signed in: clear error', /not signed in/.test(si), si);
  await v(() => checkAI()); await page.waitForTimeout(300);
  check('status red: sign in to Claude Code', /not signed in/.test((await v(() => STATUS.ai)).t), JSON.stringify(await v(() => STATUS.ai)));

  // turning the setting off uses the companion tab even with the helper running
  helper.kill(); await sleep(300); await startHelper();
  await v(() => { S.settings.useHelper = false; AI.configure(S.settings); });
  c0 = await compCalls();
  await ask('TARGET: 雨だ', { tier: 'default' });
  check('setting off: companion tab', await compCalls() > c0);
  const log = await v(() => AI.logText());
  check('AI log notes the route changes', /helper is running/.test(log) && /not reachable/.test(log), log.split('\n').slice(-5).join(' / '));
  check('no page errors', !errors.length, errors.join('\n').slice(0, 400));
  await ctx.close(); helper.kill();
})().catch(e => { console.log('FAIL crashed | ' + e.message); if (helper) helper.kill(); process.exit(1); });
