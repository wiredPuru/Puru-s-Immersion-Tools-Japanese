// mocks Jimaku + OpenSubtitles and checks the Find subtitles online flow
const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-ss-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1290, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const srt = fs.readFileSync(out + 'test.srt');
  const seen = [];
  await ctx.route('https://jimaku.cc/**', r => {
    const u = r.request().url(); seen.push('J ' + u.replace('https://jimaku.cc', '') + ' auth=' + r.request().headers()['authorization']);
    if (u.includes('/api/entries/search')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 42, name: 'K-On!', english_name: 'K-ON!', japanese_name: 'けいおん!', anilist_id: 5680 }]) });
    if (u.includes('/api/entries/42/files')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(u.includes('episode=13') ? [{ name: 'K-ON! - 13.ja.srt', url: 'https://jimaku.cc/entry/42/download/K-ON!%20-%2013.ja.srt', size: 4000 }] : []) });
    if (u.includes('/download/')) return r.fulfill({ status: 200, contentType: 'text/plain', body: srt });
    r.fulfill({ status: 404, body: '' });
  });
  await ctx.route('https://api.opensubtitles.com/**', r => {
    const u = r.request().url(); seen.push('O ' + r.request().method() + ' ' + u.replace('https://api.opensubtitles.com', '') + ' key=' + r.request().headers()['api-key']);
    if (u.includes('/subtitles?')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ attributes: { language: 'en', download_count: 999, release: 'K-ON 13', files: [{ file_id: 7, file_name: 'kon13.en.srt' }] } }] }) });
    if (u.endsWith('/download')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ link: 'https://dl.opensubtitles.com/x/kon13.en.srt', file_name: 'kon13.en.srt', remaining: 4 }) });
    r.fulfill({ status: 404, body: '' });
  });
  await ctx.route('https://dl.opensubtitles.com/**', r => r.fulfill({ status: 200, contentType: 'text/plain', body: fs.readFileSync(out + 'test_en.srt') }));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', { name: '[MTBB] K-ON! - 13 (BD 1080p) [0F0757EA].webm', mimeType: 'video/webm', buffer: fs.readFileSync(out + 'test.webm') });
  await page.waitForTimeout(500);
  await page.click('#btnSubs'); await page.click('[data-act=subSearch]'); await page.waitForTimeout(300);
  console.log('prefill:', await page.inputValue('#ssQ'), 'ep', await page.inputValue('#ssEp'));
  await page.fill('#ssKey', 'JKEY'); await page.dispatchEvent('#ssKey', 'change');
  await page.click('#ssGo'); await page.waitForSelector('[data-entry]');
  console.log('shows:', await page.textContent('#ssList'));
  await page.click('[data-entry="0"]'); await page.waitForSelector('[data-file]');
  console.log('files:', await page.textContent('#ssList'));
  await page.screenshot({ path: out + 'shot_subsearch.png' });
  await page.click('[data-file="0"] button'); await page.waitForTimeout(800);
  console.log('loaded JP:', await page.evaluate(() => [window.__km.subName, window.__km.cues.length, document.getElementById('dlgSubSearch').open]));
  // OpenSubtitles English
  await page.click('#btnSubs'); await page.click('[data-act=subSearch]'); await page.waitForTimeout(200);
  await page.click('[data-src=os]'); await page.selectOption('#ssLang', 'en');
  await page.fill('#ssKey', 'OKEY'); await page.dispatchEvent('#ssKey', 'change');
  await page.click('#ssGo'); await page.waitForSelector('[data-file]');
  await page.click('[data-file="0"] button'); await page.waitForTimeout(800);
  console.log('loaded EN:', await page.evaluate(() => [window.__km.enName, (window.__km.enCues || []).length]));
  console.log('requests:\n ' + seen.join('\n '));
  console.log('errors', errors);
  await ctx.close();
})();
