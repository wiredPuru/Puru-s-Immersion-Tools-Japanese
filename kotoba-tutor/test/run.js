// Kotoba Tutor test: loads index.html with a stub window.claude (sample, dictation, tts) and walks the main flow:
// Valorant scene → mic key → spoken line → Claude answer → furigana, breakdown, audio, follow-up, history, settings.
// node kotoba-tutor/test/run.js   (screenshots + contact sheet in $TMPDIR/kttest/)
const fs = require('fs'), path = require('path'), os = require('os');
const REPO = path.resolve(__dirname, '../..');
const pw = require(path.join(REPO, 'kotoba-mine/test/pw.js'));
const { sheet } = require(path.join(REPO, 'kotoba-manga/test/sheet.js'));
const T = path.join(os.tmpdir(), 'kttest') + '/'; fs.mkdirSync(T, { recursive: true });

const ANSWER = {
  scene: 'Valorant match, warning a teammate', intent: "There's a guy behind you!",
  best: { parts: [{ t: '後', r: 'うし' }, { t: 'ろ' }, { t: '！' }, { t: '一人', r: 'ひとり' }, { t: 'いる' }, { t: '！' }], en: 'Behind you! There’s one!', register: 'casual' },
  why: 'In a fight you shout the place first. 後ろ！ alone is what players actually yell; いる says an enemy is there.',
  literal: 'Behind! One person is there!', nuance: 'Urgent, short, friendly team callout.',
  chunks: [{ jp: '後ろ！', meaning: 'behind (you)!', note: 'place word shouted on its own' }, { jp: '一人', meaning: 'one (enemy)', note: '' }, { jp: 'いる！', meaning: 'is there!', note: 'いる for people and animals',
    parts: [{ jp: 'いる', base: 'いる', meaning: 'to be (people, animals)', form: 'plain' }, { jp: '！', base: '', meaning: 'shouted', form: '' }], lit: '(someone) exists!',
    pattern: { name: '〜がいる', use: 'says a person or animal is there', politer: '〜がいます', casual: '', vs: 'ある is for things, いる for living beings', ex: { parts: [{ t: '猫', r: 'ねこ' }, { t: 'がいる。' }], en: "There's a cat." } } }],
  alts: [{ parts: [{ t: '後', r: 'うし' }, { t: 'ろ' }, { t: '敵', r: 'てき' }, { t: 'いるよ！' }], en: 'Enemy behind you!', when: 'a bit calmer, still casual' },
         { parts: [{ t: 'うしろうしろ！' }], en: 'Behind, behind!', when: 'the panicked version' }],
};
const FOLLOW = { ...ANSWER, why: 'For a stranger in ranked, 後ろにいます！ is polite but still short.', best: { parts: [{ t: '後', r: 'うし' }, { t: 'ろにいます！' }], en: 'They’re behind you!', register: 'polite' } };

const stub = `(() => {
  const log = window.__log = { sample: [], spoken: [], dict: [] };
  let st = () => {}, fin = () => {}, part = () => {};
  const sample = async () => ({ text: '' });
  sample.json = async (msgs, opts) => { log.sample.push(msgs); (log.tiers = log.tiers || []).push(opts && opts.modelTier);
    const detail = /A quick draft/.test(msgs[0].content);
    await new Promise(r => setTimeout(r, detail ? 900 : 150));
    if (msgs.length > 1) return ${JSON.stringify(FOLLOW)};
    return detail ? ${JSON.stringify(ANSWER)} : { scene: ${JSON.stringify(ANSWER.scene)}, best: ${JSON.stringify(ANSWER.best)} }; };
  const dictation = {
    start: async () => { log.dict.push('start'); setTimeout(() => { st({ state: 'listening' }); part({ text: 'there\\'s a guy' }); fin({ text: "there's a guy behind you" }); }, 50); },
    stop: async () => { log.dict.push('stop'); st({ state: 'idle', reason: 'stopped' }); },
    onPartial: f => part = f, onFinal: f => fin = f, onState: f => st = f,
  };
  const tts = { speak: async (t, o) => { log.spoken.push([t, o && o.rate]); }, stop() {}, onState() {} };
  window.claude = { use: async n => ({ sample, dictation, tts }[n] ?? null) };
})();`;

let fails = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };

(async () => {
  const b = await pw.chromium.launch({ executablePath: pw.executablePath, headless: true });
  const shots = [];
  const url = 'file://' + path.join(REPO, 'kotoba-tutor/index.html');
  for (const [w, h, scheme] of [[420, 900, 'light'], [720, 900, 'dark']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
    await ctx.addInitScript(stub);
    const p = await ctx.newPage();
    p.on('pageerror', e => { console.log('pageerror', e.message); fails++; });
    await p.goto(url);
    await p.waitForFunction(() => /Ready/.test(document.querySelector('#status').textContent));
    const tag = `${w}_${scheme}`;
    await p.screenshot({ path: T + `shot_empty_${tag}.png`, fullPage: true }); shots.push(T + `shot_empty_${tag}.png`);

    await p.fill('#scene', 'Valorant match');
    await p.keyboard.press('Backslash');                       // scene mic on
    await p.waitForFunction(() => document.querySelector('#sceneMic').classList.contains('rec'));
    ok(await p.inputValue('#scene') === "there's a guy behind you", 'scene key starts the scene from scratch with what you say');
    await p.keyboard.press('Backslash');                       // scene mic off: nothing sent
    await p.waitForFunction(() => !document.querySelector('#sceneMic').classList.contains('rec'));
    await p.waitForTimeout(300);
    ok(await p.evaluate(() => window.__log.sample.length) === 0, 'stopping the scene mic sends nothing');
    await p.fill('#scene', 'Valorant match, my teammate');
    await p.click('#regs [data-r=casual]');
    await p.fill('#say', 'old text from before');
    await p.keyboard.press('Backquote');                       // mic on
    await p.waitForFunction(() => document.querySelector('#mic').classList.contains('rec'));
    await p.screenshot({ path: T + `shot_listening_${tag}.png` }); shots.push(T + `shot_listening_${tag}.png`);
    ok(await p.inputValue('#say') === "there's a guy behind you", 'mic replaces the old text (starts from scratch)');
    await p.keyboard.press('Backquote');                       // mic off → sends
    await p.waitForSelector('#thinking');
    ok(/guy behind you/.test(await p.textContent('#thinking')), 'right away: old answer gone, "thinking" card with what you said');
    await p.screenshot({ path: T + `shot_thinking_${tag}.png` }); shots.push(T + `shot_thinking_${tag}.png`);
    await p.waitForSelector('#bestJp ruby');
    ok(await p.$('#pendingRow') !== null, 'sentence shows first, breakdown still coming');
    await p.screenshot({ path: T + `shot_pending_${tag}.png` }); shots.push(T + `shot_pending_${tag}.png`);
    await p.waitForFunction(() => window.__log.spoken.length === 1);
    ok(true, 'and it is spoken before the breakdown arrives');
    await p.waitForSelector('.ch');
    ok(await p.$('#pendingRow') === null && /Ready/.test(await p.textContent('#status')), 'breakdown fills in, same sentence (no refine)');
    ok(JSON.stringify(await p.evaluate(() => window.__log.tiers)) === '["quick","default"]', 'Balanced: quick model for the sentence, default for details');
    const prompt = await p.evaluate(() => window.__log.sample[0][0].content);
    ok(/Valorant match, my teammate/.test(prompt) && /casual speech/.test(prompt) && /guy behind you/.test(prompt), 'prompt carries scene, politeness and the line');
    ok(await p.$eval('#bestJp', e => e.querySelector('rt').textContent) === 'うし', 'furigana on 後');
    ok(await p.$$eval('.ch', e => e.length) === 3, 'breakdown has 3 chunks');
    ok(await p.$$eval('.ch > .jp', e => e.map(x => [...x.querySelectorAll('rt')].map(r => r.textContent).join('|')).join(',')) === 'うし,ひとり,', 'breakdown chunks have furigana (後ろ！ → うし, 一人 → ひとり)');
    ok(await p.$$eval('.alt', e => e.length) === 2, 'two other ways');
    await p.waitForFunction(() => window.__log.spoken.length === 1);
    ok(await p.evaluate(() => window.__log.spoken[0][0]) === 'うしろ！ひとりいる！', 'answer read aloud by its furigana (kana)');
    ok(await p.$$eval('.ch details', d => d.length === 2 && d.every(x => !x.open)), 'grammar chunk gets Parts + Pattern, folded');
    for (const sm of await p.$$('.ch summary')) await sm.click();
    const more = await p.$eval('.ch:nth-child(3)', e => e.textContent);
    ok(/to be \(people, animals\)/.test(more) && /Literally/.test(more) && /〜がいます/.test(more) && /ある is for things/.test(more) && /There's a cat/.test(more), 'opened: parts, literal, politer, vs, example');
    ok(await p.$eval('.ch:nth-child(3) details rt', e => e.textContent) === 'ねこ', 'example has furigana');
    await p.screenshot({ path: T + `shot_grammar_${tag}.png`, fullPage: true }); shots.push(T + `shot_grammar_${tag}.png`);
    await p.click('[data-slow="1"]');
    ok(await p.evaluate(() => window.__log.spoken[1][1]) === 0.75, 'slow button plays at 0.75×');
    await p.screenshot({ path: T + `shot_answer_${tag}.png`, fullPage: true }); shots.push(T + `shot_answer_${tag}.png`);

    await p.fill('#ask', 'what if it is a stranger in ranked?');
    await p.click('#askF button');
    await p.waitForFunction(() => /ろにいます/.test(document.querySelector('#bestJp').textContent));
    ok(await p.evaluate(() => window.__log.sample[2].length) === 3, 'follow-up sends the earlier answer as context');
    ok(await p.$$eval('#hist .h', e => e.length) === 2, 'history has both');

    await p.click('#setBtn');
    await p.selectOption('#sFuri', 'off');
    ok(await p.$eval('rt', e => getComputedStyle(e).display) === 'none', 'furigana off hides readings');
    await p.click('#keyBtn'); await p.keyboard.press('KeyM');
    ok(await p.$eval('#keyBtn', e => e.textContent) === 'M', 'mic key can be changed');
    await p.click('#sceneKeyBtn'); await p.keyboard.press('KeyM');
    ok(await p.$eval('#sceneKeyBtn', e => e.textContent) === 'M' && await p.$eval('#keyBtn', e => e.textContent) === '\\', 'picking the other key swaps them');
    ok(await p.$eval('#bestJp', e => e.hasAttribute('data-kt-ja')) && JSON.parse(await p.textContent('#ktData')).best.breakdown.chunks.length === 3, 'Japanese marked + data for Kotoba Manga');
    await p.screenshot({ path: T + `shot_settings_${tag}.png` }); shots.push(T + `shot_settings_${tag}.png`);
    await p.mouse.click(5, 5);
    ok(!(await p.$eval('#dlgSet', d => d.open)), 'outside click closes settings');
    await p.reload(); await p.waitForSelector('#bestJp');
    ok(await p.$$eval('#hist .h', e => e.length) === 2 && await p.inputValue('#scene') === 'Valorant match, my teammate', 'scene and history kept after reload');
    // no horizontal overflow
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing spills sideways at ' + w + 'px');
    await ctx.close();
  }
  // Claude voice fails (e.g. phone): 🔊 tap unlocks + falls back to the device voice, and says so
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
    await ctx.addInitScript(stub.replace('speak: async (t, o) => { log.spoken.push([t, o && o.rate]); }', "speak: async () => { throw { code: 'unavailable' }; }"));
    await ctx.addInitScript(() => { window.__sys = []; const orig = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = u => { window.__sys.push([u.text, u.volume, u.lang]); }; });
    const p = await ctx.newPage();
    await p.goto(url); await p.waitForFunction(() => /Ready/.test(document.querySelector('#status').textContent));
    await p.fill('#say', "there's a guy behind you"); await p.click('#send');
    await p.waitForSelector('#bestJp ruby');
    await p.waitForTimeout(400);
    ok(!(await p.evaluate(() => window.__sys.some(x => x[1] !== 0 && x[0]))), 'auto-read never falls back to the computer voice');
    await p.evaluate(() => window.__sys.length = 0);
    await p.click('[data-say=best]:not([data-slow])');
    await p.waitForFunction(() => window.__sys.some(x => x[0] === 'うしろ！ひとりいる！'));
    const sys = await p.evaluate(() => window.__sys);
    ok(sys[0][1] === 0 && sys.at(-1)[2] === 'ja-JP', 'tap unlocks the device voice first, then plays the line in Japanese');
    ok(/device voice/.test(await p.textContent('#status')), 'status says it fell back to the device voice');
    // the Claude voice being cut off (e.g. a new line replaced it) never brings in the computer voice
    await p.evaluate(() => window.__sys.length = 0);
    await ctx.close();
  }
  // no Claude (opened outside claude.ai): typing still possible, clear status
  const ctx = await b.newContext({ viewport: { width: 420, height: 500 } });
  const p = await ctx.newPage();
  await p.goto(url);
  await p.waitForFunction(() => /claude\.ai/.test(document.querySelector('#status').textContent), null, { timeout: 15000 });
  ok(true, 'without Claude it says to open it on claude.ai');
  await b.close();
  await sheet(T + 'sheet.png', shots, { cols: 4, width: 420, title: 'Kotoba Tutor 0.1' });
  console.log(fails ? `${fails} FAILED` : 'all passed', '· sheet:', T + 'sheet.png');
  process.exit(fails ? 1 : 0);
})();
