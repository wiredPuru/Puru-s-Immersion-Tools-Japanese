#!/usr/bin/env node
// Stand-in for `claude -p --input-format stream-json --output-format stream-json` in the helper tests.
// FAKE_CLAUDE_MODE=signin → answers like a signed-out Claude Code; FAKE_CLAUDE_MS = answer delay.
if (process.argv.includes('--version')) { console.log('9.9.9 (Fake Claude Code)'); process.exit(0); }
const model = process.argv[process.argv.indexOf('--model') + 1];
let buf = '';
process.stdout.write(JSON.stringify({ type: 'system', subtype: 'init', model }) + '\n');
process.stdin.on('data', d => { buf += d; });
process.stdin.on('end', () => {
  const m = JSON.parse(buf.trim().split('\n')[0]); const p = m.message.content;
  setTimeout(() => {
    const bad = process.env.FAKE_CLAUDE_MODE === 'signin';
    const text = /single word OK/.test(p) ? 'OK' : /TARGET: (.*)/.test(p) ? 'T: (' + model + ') ' + p.match(/TARGET: (.*)/)[1] : 'ANSWER(' + model + '): ' + p.slice(0, 30);
    process.stdout.write(JSON.stringify({ type: 'result', subtype: 'success', is_error: bad, result: bad ? 'Not logged in · Please run /login' : text }) + '\n');
    process.exit(0);
  }, +(process.env.FAKE_CLAUDE_MS || 50));
});
