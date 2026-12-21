#!/usr/bin/env node
// Kotoba helper (Kotoba Mine 0.54.0, his ask): Kotoba Mine asks Claude through Claude Code on this Mac, signed in
// with your Claude subscription. No browser tab to keep alive, no API key, no API billing.
//
//   node server.js            listens on http://127.0.0.1:8767 (install.sh starts it at login with launchd)
//   GET  /health              {ok, version, claude, claudeVersion, models}
//   POST /ask {prompt, tier}  {ok, text} or {ok:false, error, code}   tier: quick | default | complex
//   GET  /check               asks a tiny question, {ok, ms, error}
//
// Only Kotoba Mine (a browser extension page, Origin chrome-extension://…) or a local program without an Origin
// may ask: a web page can't make this Mac spend your Claude usage.
// Each question runs `claude -p` with no tools, no MCP servers, no slash commands and no saved session, in an empty
// folder. One process per model is started ahead of time and waits, so a question doesn't wait for Claude Code to start.
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn, execFileSync } = require('child_process');

const VERSION = '1.0.0';
const PORT = +process.env.KOTOBA_HELPER_PORT || 8767;
const HOME = path.join(os.homedir(), '.kotoba-helper');
const WORK = path.join(HOME, 'work');
const LOG = path.join(HOME, 'helper.log');
const MODELS = { quick: process.env.KOTOBA_QUICK || 'haiku', default: process.env.KOTOBA_DEFAULT || 'sonnet', complex: process.env.KOTOBA_COMPLEX || 'opus' };
const ASK_MS = +process.env.KOTOBA_ASK_MS || 150000; // one answer may take this long
const IDLE_MS = 10 * 60000; // a waiting process older than this is replaced (fresh sign-in, fresh Claude Code)
const MAX_RUNNING = 6;
const SYSTEM = 'You are a text API inside a Japanese-learning app. Follow the format instructions in the user message exactly and reply with the answer only, no preamble.';
fs.mkdirSync(WORK, { recursive: true });

function log(...a) {
  try {
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 1e6) fs.renameSync(LOG, LOG + '.1');
    fs.appendFileSync(LOG, new Date().toISOString() + ' ' + a.join(' ') + '\n');
  } catch {}
}

// where Claude Code is: CLAUDE_BIN (install.sh sets it), then PATH, then the usual install places
function findClaude() {
  const cands = [process.env.CLAUDE_BIN];
  try { cands.push(execFileSync('/bin/sh', ['-lc', 'command -v claude'], { encoding: 'utf8' }).trim()); } catch {}
  for (const p of ['.local/bin/claude', '.claude/local/claude', '.npm-global/bin/claude']) cands.push(path.join(os.homedir(), p));
  cands.push('/opt/homebrew/bin/claude', '/usr/local/bin/claude');
  return cands.find(p => p && fs.existsSync(p)) || null;
}
const CLAUDE = findClaude();
let claudeVersion = '';
try { if (CLAUDE) claudeVersion = execFileSync(CLAUDE, ['--version'], { encoding: 'utf8', timeout: 15000 }).trim(); } catch {}

// ---------- Claude Code processes ----------
function start(tier) {
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--model', MODELS[tier] || MODELS.default, '--tools', '', '--disable-slash-commands', '--strict-mcp-config',
    '--no-session-persistence', '--system-prompt', SYSTEM, '--max-turns', '1'];
  const p = spawn(CLAUDE, args, { cwd: WORK, env: { ...process.env, CLAUDE_CODE_SKIP_PROMPT_HISTORY: '1' }, stdio: ['pipe', 'pipe', 'pipe'] });
  const proc = { p, tier, born: Date.now(), dead: false, lines: [], waiters: [], err: '' };
  let buf = '';
  p.stdout.on('data', d => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let o = null; try { o = JSON.parse(line); } catch { continue; }
      if (o.type === 'result') proc.waiters.splice(0).forEach(f => f(o));
    }
  });
  p.stderr.on('data', d => { proc.err = (proc.err + d).slice(-2000); });
  p.on('error', e => { proc.err = e.message; });
  p.on('exit', code => { proc.dead = true; proc.waiters.splice(0).forEach(f => f({ type: 'result', is_error: true, result: 'Claude Code stopped (' + code + '): ' + proc.err.trim().slice(-300) })); });
  p.stdin.on('error', () => {});
  return proc;
}
const spare = {}; // tier → a process that started and waits for its question
function take(tier) {
  let s = spare[tier]; spare[tier] = null;
  if (!s || s.dead || Date.now() - s.born > IDLE_MS) { if (s && !s.dead) s.p.kill(); s = start(tier); }
  setTimeout(() => { if (!spare[tier]) spare[tier] = start(tier); }, 200); // the next question's process starts now
  return s;
}
let running = 0; const queue = [];
async function ask(prompt, tier) {
  if (!CLAUDE) return { ok: false, code: 'no_claude', error: 'Claude Code was not found on this Mac. Install it and run "claude" once to sign in.' };
  if (running >= MAX_RUNNING) await new Promise(r => queue.push(r));
  running++;
  const t0 = Date.now(), proc = take(tier);
  try {
    const res = await new Promise(resolve => {
      const to = setTimeout(() => { proc.p.kill(); resolve({ type: 'result', is_error: true, result: 'timeout', _timeout: true }); }, ASK_MS);
      proc.waiters.push(o => { clearTimeout(to); resolve(o); });
      proc.p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: prompt } }) + '\n');
      proc.p.stdin.end();
    });
    const ms = Date.now() - t0;
    if (!res.is_error && typeof res.result === 'string') { log('ok', tier, ms + 'ms'); return { ok: true, text: res.result, ms }; }
    const msg = String(res.result || res.error || 'Claude Code gave no answer');
    const code = res._timeout ? 'timeout' : /sign|log ?in|auth|401|403|credential/i.test(msg) ? 'not_signed_in' : /limit|429|rate/i.test(msg) ? 'rate_limited' : /overload|529/i.test(msg) ? 'overloaded' : 'error';
    log('err', tier, ms + 'ms', code, msg.slice(0, 200));
    return { ok: false, code, error: code === 'not_signed_in' ? 'Claude Code is not signed in on this Mac. Open Terminal, run "claude" and sign in with your Claude account.' : msg.slice(0, 500), ms };
  } finally {
    running--; const n = queue.shift(); if (n) n();
    setTimeout(() => { if (!proc.dead) proc.p.kill(); }, 5000);
  }
}

// ---------- HTTP ----------
const okOrigin = o => !o || /^(chrome|moz)-extension:\/\//.test(o);
function send(res, origin, status, obj) {
  const h = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (origin && okOrigin(origin)) { h['access-control-allow-origin'] = origin; h['access-control-allow-headers'] = 'content-type'; h['access-control-allow-methods'] = 'GET, POST, OPTIONS'; h['access-control-allow-private-network'] = 'true'; }
  res.writeHead(status, h); res.end(JSON.stringify(obj));
}
const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (!okOrigin(origin)) return send(res, null, 403, { ok: false, error: 'Only Kotoba Mine may ask.' });
  if (req.method === 'OPTIONS') return send(res, origin, 204, {});
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/health')
    return send(res, origin, 200, { ok: !!CLAUDE, version: VERSION, claude: CLAUDE, claudeVersion, models: MODELS, running, error: CLAUDE ? '' : 'Claude Code was not found on this Mac.' });
  if (req.method === 'GET' && url.pathname === '/check')
    return ask('Reply with the single word OK.', 'quick').then(r => send(res, origin, 200, r));
  if (req.method === 'POST' && url.pathname === '/ask') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 2e6) req.destroy(); });
    req.on('end', async () => {
      let j; try { j = JSON.parse(body); } catch { return send(res, origin, 400, { ok: false, error: 'bad JSON' }); }
      if (!j || typeof j.prompt !== 'string' || !j.prompt.trim()) return send(res, origin, 400, { ok: false, error: 'no prompt' });
      const tier = ['quick', 'default', 'complex'].includes(j.tier) ? j.tier : 'default';
      send(res, origin, 200, await ask(j.prompt.slice(0, 200000), tier));
    });
    return;
  }
  send(res, origin, 404, { ok: false, error: 'not found' });
});
server.on('error', e => { log('server error', e.message); console.error(e.message); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => {
  log('listening', PORT, 'claude=' + CLAUDE, claudeVersion);
  console.log(`Kotoba helper ${VERSION} on http://127.0.0.1:${PORT} · Claude Code: ${CLAUDE || 'NOT FOUND'} ${claudeVersion}`);
  if (CLAUDE) { spare.quick = start('quick'); spare.default = start('default'); }
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { for (const k in spare) if (spare[k]) spare[k].p.kill(); process.exit(0); });
