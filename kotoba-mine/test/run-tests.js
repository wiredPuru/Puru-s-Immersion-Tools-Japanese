#!/usr/bin/env node
// One command for every Kotoba Mine test.
//   node test/run-tests.js              all tests
//   node test/run-tests.js clips stats  only these (file names without .js; partial names work)
//   node test/run-tests.js --list       list the tests
//   node test/run-tests.js --failed     only the ones that failed last time (test/out_last_run.json)
// Each test gets a FRESH mock AnkiConnect (:8765) + stub Claude companion (:8766) from servers.js,
// so a stale mock from another run can never leak in. A test passes when it prints no FAIL line,
// prints at least one PASS line and exits 0 within the time limit.
const { spawn, execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const DIR = __dirname;
// not tests: helpers, the mock servers, debugging scratch files
const NOT_TESTS = new Set(['servers.js', 'run-tests.js', 'pw.js']);
const LIMIT = +(process.env.TEST_TIMEOUT || 300) * 1000;

const args = process.argv.slice(2);
const flags = new Set(args.filter(a => a.startsWith('--')));
const names = args.filter(a => !a.startsWith('--'));
let tests = fs.readdirSync(DIR).filter(f => f.endsWith('.js') && !NOT_TESTS.has(f)).map(f => f.slice(0, -3)).sort();
if (flags.has('--list')) { console.log(tests.join('\n')); process.exit(0); }
const LAST = path.join(DIR, 'out_last_run.json');
if (flags.has('--failed')) { const last = fs.existsSync(LAST) ? JSON.parse(fs.readFileSync(LAST, 'utf8')) : {}; tests = tests.filter(t => last[t] && last[t] !== 'pass'); }
if (names.length) tests = tests.filter(t => names.some(n => t === n || t.includes(n)));
if (!tests.length) { console.log('No tests match.'); process.exit(1); }

const sleep = ms => new Promise(r => setTimeout(r, ms));
function freePorts() {
  try { execSync('pkill -f "servers.js"', { stdio: 'ignore' }); } catch {}
  for (const p of [8765, 8766]) { try { execSync(`fuser -k ${p}/tcp`, { stdio: 'ignore' }); } catch {} }
}
async function startServers() {
  freePorts(); await sleep(300);
  const srv = spawn(process.execPath, [path.join(DIR, 'servers.js')], { cwd: DIR, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('servers.js did not start')), 10000);
    srv.stdout.on('data', d => { if (/servers up/.test(d)) { clearTimeout(to); res(); } });
    srv.on('exit', c => { clearTimeout(to); rej(new Error('servers.js exited ' + c)); });
  });
  return srv;
}
function runOne(t) {
  return new Promise(res => {
    const t0 = Date.now(), out = [];
    const p = spawn(process.execPath, [path.join(DIR, t + '.js')], { cwd: DIR, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stdout.on('data', d => out.push(String(d))); p.stderr.on('data', d => out.push(String(d)));
    const to = setTimeout(() => { out.push(`\n(timed out after ${LIMIT / 1000} s)`); p.kill('SIGKILL'); }, LIMIT);
    p.on('exit', code => {
      clearTimeout(to);
      const text = out.join(''), pass = (text.match(/^PASS /gm) || []).length, fail = text.match(/^FAIL .*$/gm) || [];
      res({ t, code, pass, fail, text, sec: Math.round((Date.now() - t0) / 1000) });
    });
  });
}
(async () => {
  const results = {}, bad = [];
  const last = fs.existsSync(LAST) ? JSON.parse(fs.readFileSync(LAST, 'utf8')) : {};
  for (const [k, t] of tests.entries()) {
    let srv;
    try { srv = await startServers(); } catch (e) { console.log(`✗ ${t}: ${e.message}`); results[t] = 'error'; continue; }
    const r = await runOne(t);
    srv.kill();
    const ok = r.code === 0 && r.pass > 0 && !r.fail.length;
    results[t] = ok ? 'pass' : 'fail';
    console.log(`${ok ? '✓' : '✗'} ${t.padEnd(16)} ${String(r.pass).padStart(3)} pass ${r.fail.length ? r.fail.length + ' FAIL ' : ''}${r.code ? `exit ${r.code} ` : ''}${r.sec} s  (${k + 1}/${tests.length})`);
    if (!ok) {
      bad.push(t);
      const tail = r.fail.length ? r.fail.join('\n') : r.text.trim().split('\n').slice(-8).join('\n');
      console.log(tail.replace(/^/gm, '    '));
    }
  }
  freePorts();
  fs.writeFileSync(LAST, JSON.stringify({ ...last, ...results }, null, 1));
  const n = Object.values(results).filter(x => x === 'pass').length;
  console.log(`\n${n} of ${tests.length} passed${bad.length ? ' · failed: ' + bad.join(', ') + '\nRe-run only those: node test/run-tests.js --failed' : ''}`);
  process.exit(bad.length ? 1 : 0);
})();
