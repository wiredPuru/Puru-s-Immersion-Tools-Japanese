// Shared setup for Kotoba Manga tests: paths, Playwright, the fake manga-ocr model server.
// Works in the cloud sandbox and on a Mac (KM / KMG / CHROME / PW env vars override).
const path = require('path'), fs = require('fs'), os = require('os'), http = require('http');
const REPO = path.resolve(__dirname, '../..');
const pw = require(path.join(REPO, 'kotoba-mine/test/pw.js'));
const KM = process.env.KM || path.join(REPO, 'kotoba-mine/extension');
const KMG = process.env.KMG || path.join(REPO, 'kotoba-manga/extension');
const T = path.join(os.tmpdir(), 'kmgtest') + '/'; // screenshots and page copies
fs.mkdirSync(T, { recursive: true });
for (const f of ['page.html', 'page1.png', 'page2.png']) if (fs.existsSync(path.join(__dirname, f))) fs.copyFileSync(path.join(__dirname, f), T + f);
const FAKE = path.join(__dirname, 'fake-model') + '/';
const KMG_ID = 'eihbpodnkeancllbedoncgcjlmdckkop';
// stands in for huggingface.co (settings.hub): tiny fake encoder/decoder that always reads テストです
function hub(port = 8899) {
  const srv = http.createServer((req, res) => {
    const f = /vocab\.txt$/.test(req.url) ? 'vocab.txt' : /encoder/.test(req.url) ? 'encoder.onnx' : 'decoder.onnx';
    res.writeHead(200, { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'content-type': 'application/octet-stream' });
    res.end(fs.readFileSync(FAKE + f));
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r(srv)));
}
async function launch(exts, opts = {}) {
  return pw.chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'kmg-')), {
    executablePath: pw.executablePath, headless: true, viewport: opts.viewport || { width: 1100, height: 800 },
    args: [`--disable-extensions-except=${exts.join(',')}`, `--load-extension=${exts.join(',')}`, ...(opts.args || [])],
  });
}
module.exports = { REPO, KM, KMG, T, FAKE, KMG_ID, hub, launch, sleep: ms => new Promise(r => setTimeout(r, ms)) };
