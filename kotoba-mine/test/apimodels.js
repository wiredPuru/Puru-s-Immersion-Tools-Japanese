// 0.35.2: Settings › AI › API model is a list: models from GET /v1/models with your key (cached a day), fallback list, Other… for any id.
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-models-' + Date.now(), {
    channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  let calls = 0, seenKey = '';
  await ctx.route('https://api.anthropic.com/v1/models**', r => { calls++; seenKey = r.request().headers()['x-api-key']; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ id: 'claude-fable-5-2', display_name: 'Claude Fable 5.2', type: 'model' }, { id: 'claude-sonnet-5-5', display_name: 'Claude Sonnet 5.5', type: 'model' }], has_more: false }) }); });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { apiModel: 'claude-opus-4-1' } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.settings);
  const v = (js, a) => page.evaluate(js, a);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));
  const opts = () => v(() => [...document.querySelectorAll('#apiModelSel option')].map(o => o.value));
  await v(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('btnSettings').click(); });
  await page.waitForTimeout(300); await page.click('#setTabs .set-tab >> text=AI'); await page.waitForTimeout(200);
  let o = await opts();
  check('no key: fallback list + your saved model kept + Other', o.includes('claude-opus-5-5') && o.includes('claude-sonnet-5-5') && o.includes('claude-haiku-5-5') && o.includes('claude-opus-4-1') && o.at(-1) === '__other' && await page.inputValue('#apiModelSel') === 'claude-opus-4-1', o.join());
  check('no request without a key', calls === 0);
  await v(() => { const f = document.getElementById('settingsForm').elements.apiKey; f.value = 'sk-ant-test-123456'; f.dispatchEvent(new Event('change')); });
  await page.waitForFunction(() => [...document.querySelectorAll('#apiModelSel option')].some(o => o.value === 'claude-fable-5-2'), null, { timeout: 5000 }).catch(() => {});
  o = await opts();
  check('with a key: your models from the API', calls === 1 && seenKey === 'sk-ant-test-123456' && o.includes('claude-fable-5-2') && !o.includes('claude-haiku-5-5'), o.join());
  check('saved choice still selected', await page.inputValue('#apiModelSel') === 'claude-opus-4-1');
  await page.selectOption('#apiModelSel', '__other');
  check('Other shows a box', await page.isVisible('#apiModelOther'));
  await page.fill('#apiModelOther', 'claude-custom-x'); await page.dispatchEvent('#apiModelOther', 'change');
  check('typed id becomes the choice', await page.inputValue('#apiModelSel') === 'claude-custom-x' && !(await page.isVisible('#apiModelOther')));
  await page.selectOption('#apiModelSel', 'claude-sonnet-5-5');
  await page.click('#saveSettings'); await page.waitForTimeout(1500);
  const savedM = await v(async () => [window.__km.settings.apiModel, (await chrome.storage.local.get('settings')).settings.apiModel, document.getElementById('dlgSettings').open, document.getElementById('apiModelSel').value]); check('saves the picked model', savedM[0] === 'claude-sonnet-5-5', JSON.stringify(savedM));
  const cache = await v(async () => (await chrome.storage.local.get('apiModels')).apiModels);
  check('list cached (no full key stored)', cache && cache.ids.length === 2 && cache.key === '123456');
  check('no page errors', !errors.length, errors.join('\n').slice(0, 400));
  await ctx.close();
})();
