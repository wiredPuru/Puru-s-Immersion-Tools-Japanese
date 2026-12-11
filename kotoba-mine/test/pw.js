// Playwright + Chromium for the tests, in the cloud sandbox and on a Mac.
// Cloud: the preinstalled Playwright (/opt/node22) and Chromium (/opt/pw-browsers).
// Mac / elsewhere: `npm install` in kotoba-mine/ then `npx playwright install chromium`; or set PW / CHROME.
const fs = require('fs'), path = require('path');
const tries = [process.env.PW, 'playwright', path.join(__dirname, '../node_modules/playwright'), '/opt/node22/lib/node_modules/playwright'].filter(Boolean);
let pw;
for (const t of tries) { try { pw = require(t); break; } catch {} }
if (!pw) throw new Error('Playwright not found. In kotoba-mine/: npm install && npx playwright install chromium');
const CLOUD = '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
module.exports = { ...pw, chromium: pw.chromium, executablePath: process.env.CHROME || (fs.existsSync(CLOUD) ? CLOUD : undefined) };
