const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const KMG = process.env.KMG || '/root/japanese-tools/kotoba-manga/extension', T = '/root/kmgtest/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/kmgb-' + Date.now(), {
    executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1100, height: 800 },
    args: [`--disable-extensions-except=${KMG}`, `--load-extension=${KMG}`],
  });
  await ctx.route('https://manga.test/**', r => { const u = new URL(r.request().url()).pathname; const f = u === '/' ? 'page.html' : u.slice(1);
    r.fulfill({ status: 200, contentType: f.endsWith('png') ? 'image/png' : 'text/html', body: fs.readFileSync(T + f) }); });
  let sw; for (let i = 0; i < 40 && !sw; i++) { await sleep(250); sw = ctx.serviceWorkers()[0]; }
  const page = await ctx.newPage(); const log = [];
  page.on('pageerror', e => log.push('pageerror ' + e.message));
  await page.goto('https://manga.test/'); await sleep(1500);
  console.log('1 normal:', JSON.stringify(await sw.evaluate(() => popupCmd('draw:ellipse').catch(e => 'ERR ' + e.message))));
  await sleep(300);
  const hosts = () => page.evaluate(() => document.querySelectorAll('#kotoba-manga-host').length);
  console.log('hosts', await hosts());
  await page.keyboard.press('Escape'); await sleep(200);
  // simulate a stale copy: retire the running page script without a replacement
  await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, currentWindow: true }); await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => document.dispatchEvent(new CustomEvent('kotoba-manga-replaced')) }); });
  await sleep(200); console.log('hosts after retire', await hosts());
  await page.keyboard.press('s'); await sleep(200); console.log('hosts after S on dead copy', await hosts());
  await page.bringToFront();
  console.log('2 after reload:', JSON.stringify(await sw.evaluate(() => popupCmd('draw:free').catch(e => 'ERR ' + e.message))));
  await sleep(400);
  console.log('hosts', await hosts());
  await page.screenshot({ path: T + 'shot_btn2.png', clip: { x: 700, y: 0, width: 400, height: 60 } });
  // draw a freehand shape
  const m = page.mouse; await m.move(200, 200); await m.down(); for (let i = 0; i < 20; i++) { await m.move(200 + i * 8, 200 + Math.sin(i / 3) * 40, { steps: 2 }); await sleep(10); }
  await m.up(); await sleep(300);
  await page.screenshot({ path: T + 'shot_btn3.png' });
  // a key press reaches only one copy (toggle draw off once)
  await page.keyboard.press('s'); await sleep(200);
  console.log('3 second cmd:', JSON.stringify(await sw.evaluate(() => popupCmd('draw').catch(e => 'ERR ' + e.message))));
  const p2 = await ctx.newPage(); await p2.goto('chrome://version'); await sleep(300);
  console.log('4 chrome page:', JSON.stringify(await sw.evaluate(() => popupCmd('draw').catch(e => 'ERR ' + e.message))));
  console.log(log.join('\n') || 'errors: none');
  await ctx.close();
})();
