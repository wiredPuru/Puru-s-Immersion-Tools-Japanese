// 0.33.3: add card types to Kotoba Mine cards already in Anki (made from the note's own fields), and queue history
const { chromium } = require('./pw');
const path = require('path');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-at-' + Date.now(), { channel: 'chromium', executablePath: require('./pw').executablePath, headless: true, viewport: { width: 1300, height: 820 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.stack));
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`);
  await page.evaluate(() => chrome.storage.local.set({ settings: { aiMode: 'off' } })); await page.reload();
  await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  const check = (n, ok, x = '') => console.log((ok ? 'PASS ' : 'FAIL ') + n + (x ? ' | ' + x : ''));
  const v = (js, a) => page.evaluate(js, a);
  // a fake Anki with 3 word-listening notes; one of them already has a sentence cloze
  await v(() => {
    const M = t => Anki.TYPES[t].model;
    const wl = (w, ts, extra) => ({ id: 0, model: M('wordListen'), deck: 'Kotoba Mine::Word Audio', fields: { Text: 'x', Word: w, Timestamp: ts, Source: 'Show 01', Hint: 'school', WordSound: '<audio src="kotobamine_w.mp3"></audio>', Audio: '[sound:kotobamine_1.mp3]', Picture: '<img src="kotobamine_1.jpg">', Sentence: `明日は<span class="km-target"><ruby>${w}<rt>がっこう</rt></ruby></span>に行く`, SentenceEN: 'Tomorrow I go to school', ...extra } });
    const db = window.__db = [wl('学校', '0:01'), wl('猫', '0:05', { Sentence: '<span class="km-target">猫</span>が好き', Hint: 'cat' }), wl('犬', '0:09', { Sentence: '犬が好き', Hint: '' })];
    db.push({ model: M('cloze'), deck: 'Kotoba Mine::Sentence Cloze', fields: { ...db[1].fields, Text: '{{c1::猫}}が好き' } });
    db.forEach((n, k) => n.id = 100 + k);
    window.__queries = [];
    Anki.invoke = async (action, p = {}) => {
      if (action === 'deckNames') return ['Kotoba Mine::Word Audio'];
      if (action === 'findNotes') {
        __queries.push(p.query);
        const q = p.query, deck = (q.match(/"deck:([^"]+)"/) || [])[1], word = (q.match(/"Word:([^"]+)"/) || [])[1], ts = (q.match(/"Timestamp:([^"]+)"/) || [])[1];
        const models = [...q.matchAll(/"note:([^"]+?)(\*?)"/g)].map(m => [m[1], !!m[2]]);
        return __db.filter(n => models.some(([m, pre]) => pre ? n.model.startsWith(m) : n.model === m) && (!deck || n.deck === deck) && (!word || n.fields.Word === word) && (!ts || n.fields.Timestamp === ts)).map(n => n.id);
      }
      if (action === 'notesInfo') return p.notes.map(id => { const n = __db.find(x => x.id === id); return { noteId: id, modelName: n.model, fields: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, { value: v }])) }; });
      return null;
    };
    Anki.ensureModel = async () => {}; Anki.ensureDeck = async () => {};
    Anki.addNote = async (deck, fields, tags, t) => { const n = { id: 200 + __db.length, model: Anki.TYPES[t].model, deck, fields, tags }; __db.push(n); return n.id; };
  });
  await v(() => openAddTypes('Kotoba Mine::Word Audio'));
  await page.click('#atFind'); await page.waitForTimeout(300);
  check('finds the 3 word-audio cards in that deck', /^3 cards/.test(await page.textContent('#atFound')), await page.textContent('#atFound'));
  check('sentence cloze is ticked by default', await v(() => document.querySelector('#atTypes [data-at=cloze]').checked));
  await page.click('#atGo'); await page.waitForFunction(() => /Made/.test(document.getElementById('atMsg').textContent), null, { timeout: 8000 });
  console.log('  ', await page.textContent('#atMsg'));
  const made = await v(() => __db.filter(n => n.id >= 200)); const clozeModel = await v(() => Anki.TYPES.cloze.model);
  check('2 new sentence cloze cards (猫 already had one)', made.length === 2 && made.every(n => n.model === clozeModel) && /already there/.test(await page.textContent('#atMsg')), JSON.stringify(made.map(n => n.fields.Word)));
  const g = made.find(n => n.fields.Word === '学校');
  check('cloze rebuilt on the word, with its hint and furigana', g && g.fields.Text === '明日は{{c1::<ruby>学校<rt>がっこう</rt></ruby>::school}}に行く', g && g.fields.Text);
  check('picture, audio and English carried over', g && g.fields.Picture.includes('kotobamine_1.jpg') && g.fields.Audio === '[sound:kotobamine_1.mp3]' && g.fields.SentenceEN);
  check('into the Sentence Cloze deck, tagged', g && g.deck === 'Kotoba Mine::Sentence Cloze' && g.tags.includes('km-added-later'), g && g.deck);
  const d = made.find(n => n.fields.Word === '犬');
  check('old card without a marked word: the word is found in the sentence', d && d.fields.Text === '{{c1::犬}}が好き', d && d.fields.Text);
  await page.click('#atGo'); await page.waitForFunction(() => /Made 0/.test(document.getElementById('atMsg').textContent), null, { timeout: 8000 }).catch(() => {});
  check('running it again makes nothing new', await v(() => __db.filter(n => n.id >= 200).length === 2), await page.textContent('#atMsg'));
  await v(() => document.getElementById('dlgAddTypes').close());
  // queue history
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'fixline.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2 && window.__km.cues.length === 3);
  await v(async () => { const ws = wordsFor(1); const idx = ws.findIndex(w => w.surface === '京都'); window.__km.queue = [{ key: '京都', cue: 1, idx }]; window.makeCard = async () => ({ ok: true }); showTab('queue'); await runQueue(); });
  await page.waitForTimeout(400);
  check('made words go into "Recently made"', await v(async () => ((await chrome.storage.local.get('queueHist')).queueHist || [])[0]?.key === '京都'));
  await page.click('#qHist summary'); await page.waitForTimeout(300);
  await page.click('#qHistList [data-qh="0"]'); await page.waitForTimeout(300);
  check('"Queue again" puts it back in the queue', await v(() => window.__km.queue.length === 1 && window.__km.queue[0].key === '京都'));
  check('Settings → Cards has the button', await v(() => !!document.getElementById('setAddTypes')));
  check('no page errors', !errors.length, errors.join('\n'));
  await ctx.close();
})();
