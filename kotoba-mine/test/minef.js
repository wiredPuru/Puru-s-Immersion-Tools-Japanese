const { chromium } = require('/home/user/deps/node_modules/playwright');
const fs = require('fs');
const EXT = '/home/user/km/extension', out = '/home/user/km/test/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-mf-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const mock = fs.readFileSync(out + 'migaku_mock.html', 'utf8');
  await ctx.route('https://study.migaku.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  const errors = [];
  const mig = await ctx.newPage(); await mig.goto('https://study.migaku.com/'); await mig.waitForFunction(() => document.title === 'ready');
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(`chrome-extension://${id}/player.html`);
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.setInputFiles('#pickDict', out + 'en.zip');
  await page.waitForFunction(() => document.getElementById('dictProgress').textContent.includes('Installed'));
  await page.setInputFiles('#pickDict', out + 'jpdb_freq.zip');
  await page.waitForFunction(() => /Installed JPDB/.test(document.getElementById('dictProgress').textContent), null, { timeout: 160000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', out + 'test.webm');
  await page.setInputFiles('#pickSubs', out + (process.env.SRT || 'mine.srt'));
  await page.waitForFunction(() => window.__km.cues.length > 0);
  await page.click('#btnSync'); await page.waitForFunction(() => /Known ✓/.test(document.getElementById('btnSync').textContent), null, { timeout: 30000 });
  await page.click('.tab[data-tab=mine]'); await page.waitForSelector('.mf-count', { timeout: 20000 });
  const dump = async (l) => console.log(l, (await page.textContent('.mf-count')).trim(), await page.$$eval('.mf-item .mr-top', es => es.map(e => e.textContent.replace(/\s+/g, ' ').trim())));
  await dump('default:');
  await page.click('[data-mf=rec]'); await page.waitForTimeout(400); await dump('no rec:');
  await page.click('[data-mf=newN][data-v="1"]'); await page.waitForTimeout(400); await dump('any new:');
  await page.click('[data-mf=newN][data-v="2"]'); await page.waitForTimeout(400); await dump('i+2:');
  await page.click('[data-mf=newN][data-v="2"]'); await page.waitForTimeout(300);
  await page.click('[data-mf=pos][data-v=noun]'); await page.waitForTimeout(400); await dump('nouns:');
  await page.selectOption('#mfTop', '1000'); await page.waitForTimeout(400); await dump('top1k nouns:');
  await page.click('#mfClear'); await page.waitForTimeout(400);
  await page.click('[data-mf=lv][data-v=rare]'); await page.waitForTimeout(400); await dump('rare:');
  await page.click('#mfReset'); await page.waitForTimeout(400);
  await page.click('.mf-item [data-mfq] >> nth=0').catch(() => {}); await page.waitForTimeout(300);
  console.log('queue:', await page.evaluate(() => window.__km.queue ? window.__km.queue.length : 'n/a'));
  await page.screenshot({ path: out + 'shot_minef.png' });
  console.log('errors:', errors);
  await ctx.close();
})();
