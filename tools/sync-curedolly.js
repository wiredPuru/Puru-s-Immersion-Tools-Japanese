// Copies the Cure Dolly master (kotoba-mine/extension/js/curedolly.js) to Kotoba Web and into Kotoba Tutor's
// single-file page (between the CUREDOLLY markers). Run after editing the master: node tools/sync-curedolly.js
const fs = require('fs'), path = require('path');
const R = p => path.join(__dirname, '..', p);
const src = fs.readFileSync(R('kotoba-mine/extension/js/curedolly.js'), 'utf8');
fs.writeFileSync(R('kotoba-manga/extension/lib/curedolly.js'), src);
// the quick translation box is shared the same way
fs.copyFileSync(R('kotoba-mine/extension/js/quicktr.js'), R('kotoba-manga/extension/lib/quicktr.js'));
const tp = R('kotoba-tutor/index.html'), t = fs.readFileSync(tp, 'utf8');
const re = /(<script>\/\/ CUREDOLLY-START[^\n]*\n)[\s\S]*?(\/\/ CUREDOLLY-END<\/script>)/;
if (!re.test(t)) throw new Error('kotoba-tutor/index.html has no CUREDOLLY markers');
fs.writeFileSync(tp, t.replace(re, (_, a, b) => a + src + b));
console.log('synced curedolly.js → Kotoba Web, Kotoba Tutor; quicktr.js → Kotoba Web');
