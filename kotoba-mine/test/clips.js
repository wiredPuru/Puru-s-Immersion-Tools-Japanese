// 0.21.0: Episode → clips. Split into N-line clips, pick some, make one card per line in a deck per clip
// (clip context on the back, AI breakdown), save audio / srt / video to a folder or Downloads.
// Run a FRESH `node test/servers.js` first (mock AnkiConnect :8765 + stub companion :8766; it remembers notes, so restart it between runs).
const { chromium } = require(process.env.PW || '/opt/node22/lib/node_modules/playwright');
const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
const EXT = path.join(__dirname, '../extension'), out = __dirname + '/';
for (const f of fs.readdirSync(out)) if (/^out_/.test(f)) fs.rmSync(out + f, { force: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/km-clips-' + Date.now(), {
    channel: 'chromium', executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', headless: true, viewport: { width: 1300, height: 820 }, acceptDownloads: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const comp = await ctx.newPage(); await comp.goto('http://127.0.0.1:8766/companion.html'); await comp.waitForTimeout(800);
  await comp.click('#connect'); await comp.waitForFunction(() => /Connected/.test(document.getElementById('status').textContent));
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  const downloads = []; page.on('download', async d => { const p = out + 'out_dl_' + d.suggestedFilename(); await d.saveAs(p); downloads.push([d.suggestedFilename(), fs.statSync(p).size]); });
  await page.goto(`chrome-extension://${sw.url().split('/')[2]}/player.html`); await page.bringToFront();
  await page.evaluate(() => chrome.storage.local.set({ settings: { companionUrl: 'http://127.0.0.1:8766/companion.html', autoBreakdownAI: false } }));
  await page.reload(); await page.waitForFunction(() => window.__km && window.__km.tokenizer, null, { timeout: 60000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await page.setInputFiles('#pickVideo', [out + 'clips.webm', out + 'clips.srt']);
  await page.waitForFunction(() => document.getElementById('video').readyState >= 2);
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.getElementById('video').pause(); });
  const v = js => page.evaluate(js);
  const check = (name, ok, extra = '') => console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' | ' + extra : ''));

  // Settings has a Clips tab with the default (10 lines)
  await page.click('#btnSettings'); await page.waitForTimeout(200);
  check('settings Clips tab', await v(() => !![...document.querySelectorAll('.set-tab')].find(b => b.textContent === 'Clips')));
  check('default lines per clip = 10', await v(() => document.querySelector('[name=clipLines]').value === '10'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  // Library → Episode → clips
  await page.click('.tab[data-tab=library]'); await page.waitForSelector('#libClips');
  await page.click('#libClips'); await page.waitForTimeout(400);
  check('dialog opens', await v(() => document.getElementById('dlgClips').open));
  console.log('  name:', await page.inputValue('#clipName'), '| count:', await page.textContent('#clipCount'));
  check('12 lines at 10 per clip = 1 clip (leftover of 2 joins it)', await v(() => window.__km.clips.length === 1 && window.__km.clips[0].lines.length === 12));
  await page.fill('#clipN', '4'); await page.waitForTimeout(500);
  check('4 per clip = 3 clips, all picked', await v(() => window.__km.clips.length === 3 && document.querySelectorAll('#clipList input:checked').length === 3), await page.textContent('#clipCount'));
  check('dialog has ✕ and no lone Close', await v(() => !!document.querySelector('#dlgClips > .dlg-x') && ![...document.querySelectorAll('#dlgClips button')].some(b => /^(Close|Done)$/.test(b.textContent.trim()))));
  console.log('  deck example:', await page.textContent('#clipDeckEx'), '| video time:', await page.textContent('#clipVideoTime'));
  await page.screenshot({ path: out + 'shot_clips.png' });

  // Run 1: clips 1 and 2, cards + audio + srt to a folder (OPFS stands in for a picked folder)
  await page.click('#clipNone');
  await page.check('#clipList .clip-row[data-key] >> nth=0'); await page.check('#clipList .clip-row[data-key] >> nth=1');
  await page.check('#clipSrt');
  // pretend Migaku knows everything except 学校 in line 2 (an i+1 line); the other lines have 2 unknowns
  await v(() => { const n = window.__km.cues.length; window.__km.mine = { lines: Array.from({ length: n }, (_, i) => ({ i, unk: new Map(i === 1 ? [['学校', 0]] : [['x', 0], ['y', 1]]) })), knownLines: new Set(), i1: new Set([1]), list: [] }; });
  await v(async () => { window.__km.clipOut = await navigator.storage.getDirectory(); renderClipFolder(); });
  console.log('  folder:', await page.textContent('#clipFolder'), '| button:', await page.textContent('#clipGo'));
  check('files default to ffmpeg', await page.inputValue('#clipHow') === 'ffmpeg');
  await page.selectOption('#clipHow', 'browser');
  const t0run = Date.now();
  await page.click('#clipGo');
  await page.waitForFunction(() => !window.__km.clipRun, null, { timeout: 180000 });
  console.log('  run 1 took', ((Date.now() - t0run) / 1000).toFixed(1), 's for 2 clips of ~11 s (captured at 2× speed)');
  console.log('  msg:', await page.textContent('#clipMsg'));
  const notes = fs.readFileSync(out + 'out_notes.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  check('8 notes (4 lines × 2 clips)', notes.length === 8, notes.length + ' notes');
  check('i+1 line = listening cloze, others = clip cards', notes[1].modelName === 'Kotoba Mine Listening Cloze' && notes.filter(n => n.modelName === 'Kotoba Mine Clip').length === 7, notes.map(n => n.modelName.replace('Kotoba Mine ', '')).join(','));
  const i1 = notes[1].fields;
  check('i+1 card: cloze on 学校 with English hint, clip on the back', /\{\{c1::.*学.*::[^}]+\}\}/.test(i1.Text) && /km-clip-cur/.test(i1.ClipContext) && /Whole clip 01/.test(i1.ClipAudio) && /\[sound:/.test(i1.Audio), i1.Text.replace(/<rt>.*?<\/rt>|<[^>]+>/g, ''));
  check('i+1 card in the clip deck', notes[1].deckName === notes[0].deckName);
  const decks = [...new Set(notes.map(n => n.deckName))];
  check('one deck per clip', decks.length === 2 && /::Clips::.*Clip 01$/.test(decks[0]) && /Clip 02$/.test(decks[1]), decks.join(' , '));
  const n0 = notes[2].fields;
  check('front = the line, with furigana', /<ruby>/.test(n0.Sentence) && /先生/.test(n0.Sentence.replace(/<rt>.*?<\/rt>|<[^>]+>/g, '')));
  check('back: clip context has all 4 lines, this one highlighted', (n0.ClipContext.match(/<div/g) || []).length === 4 && /km-clip-cur[^>]*>.*先/.test(n0.ClipContext));
  check('back: breakdown + English', /km-bd/.test(n0.Breakdown) && n0.SentenceEN.length > 3, n0.SentenceEN);
  check('line audio + whole clip audio + picture', /\[sound:kotobamine_clip_\d+_03\.mp3\]/.test(n0.Audio) && /Whole clip 01/.test(n0.ClipAudio) && /<img/.test(n0.Picture));
  check('tags', notes[2].tags.includes('km-clip') && notes[2].tags.some(t => /^clip::/.test(t)), JSON.stringify(notes[2].tags));
  check('no cloze markup on clip cards', !notes.filter(n => n.modelName === 'Kotoba Mine Clip').some(n => /\{\{c\d::/.test(JSON.stringify(n.fields))));
  const model = JSON.parse(fs.readFileSync(out + 'out_model_Kotoba_Mine_Clip.json', 'utf8'));
  check('model has ClipContext field + CLIP section', model.inOrderFields.includes('ClipContext') && /CLIP/.test(model.cardTemplates[0].Back) && model.isCloze === false);
  check('clip front: audio + blurred sentence', /\{\{Audio\}\}/.test(model.cardTemplates[0].Front) && /km-blur/.test(model.cardTemplates[0].Front));
  const lc = JSON.parse(fs.readFileSync(out + 'out_model_Kotoba_Mine_Listening_Cloze.json', 'utf8'));
  check('listening cloze back shows the clip', /ClipContext/.test(lc.cardTemplates[0].Back));
  const files = await v(async () => { const root = await navigator.storage.getDirectory(); const out = []; for await (const [n, h] of root.entries()) if (h.kind === 'directory') for await (const [m, f] of h.entries()) out.push(n + '/' + m + ' ' + (await f.getFile()).size); return out.sort(); });
  console.log('  folder files:', files.join(' , '));
  check('folder has 2 mp3 + 2 srt in an episode subfolder', files.filter(f => /Clip 0[12]\.mp3 \d{3,}/.test(f)).length === 2 && files.filter(f => /\.ja\.srt/.test(f)).length === 2);
  const lineMp3 = fs.statSync(out + 'out_' + n0.Audio.match(/kotobamine_clip_\d+_03\.mp3/)[0]).size;
  check('line mp3 stored in Anki', lineMp3 > 1000, lineMp3 + ' bytes');
  // the 2× capture must sound right: right length, and the 440 Hz test tone still 440 Hz
  const probe = f => { const d = +execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${f}"`).toString();
    const raw = execSync(`ffmpeg -v error -i "${f}" -ac 1 -ar 16000 -f s16le -`, { maxBuffer: 1e8 }); const a = new Int16Array(raw.buffer, raw.byteOffset, raw.length >> 1);
    let z = 0; for (let k = 1600; k < a.length - 1600; k++) if ((a[k - 1] < 0) !== (a[k] < 0)) z++; return { d, hz: z / 2 / ((a.length - 3200) / 16000) }; };
  const lp = probe(out + 'out_' + n0.Audio.match(/kotobamine_clip_\d+_03\.mp3/)[0]);
  check('line audio: length ≈ line + padding, tone 440 Hz', Math.abs(lp.d - 2.7) < 0.35 && Math.abs(lp.hz - 440) < 25, JSON.stringify(lp));
  check('made marks', await v(() => document.querySelectorAll('#clipList .clip-made').length === 2));
  check('remembered in Library', await v(async () => Object.keys((await Library.get(window.__km.subName)).clips.made).length === 2));

  // Run 2: reopen — the made clips are unticked; make clip 3 as video only to Downloads
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.click('#libClips'); await page.waitForTimeout(400);
  check('reopen remembers 4 lines/clip + only clip 3 picked', await v(() => document.getElementById('clipN').value === '4' && document.querySelectorAll('#clipList input:checked').length === 1));
  await page.uncheck('#clipCards'); await page.uncheck('#clipAudio'); await page.uncheck('#clipSrt'); await page.check('#clipVideo');
  if (await page.isVisible('#clipUnpick')) await page.click('#clipUnpick');
  await page.selectOption('#clipHow', 'browser');
  await page.click('#clipGo');
  await page.waitForFunction(() => !window.__km.clipRun, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  console.log('  msg:', await page.textContent('#clipMsg'));
  check('video downloaded', downloads.some(([n, s]) => /Clip 03\.(webm|mp4)$/.test(n) && s > 5000), JSON.stringify(downloads));
  await page.screenshot({ path: out + 'shot_clips_done.png' });
  // Re-make clip 1 (cards only): every line is already in Anki, nothing is added
  const before = fs.readFileSync(out + 'out_notes.jsonl', 'utf8').trim().split('\n').length;
  await page.click('#clipNone'); await page.check('#clipList .clip-row >> nth=0 >> input');
  console.log('  count:', await page.textContent('#clipCount'));
  await page.check('#clipCards'); await page.uncheck('#clipVideo'); await page.uncheck('#clipAudio'); await page.uncheck('#clipSrt');
  await page.click('#clipGo'); await page.waitForFunction(() => !window.__km.clipRun, null, { timeout: 120000 });
  console.log('  msg:', await page.textContent('#clipMsg'));
  const after = fs.readFileSync(out + 'out_notes.jsonl', 'utf8').trim().split('\n').length;
  check('re-making a clip adds no duplicate cards', after === before && /4 lines were already in Anki/.test(await page.textContent('#clipMsg')), `${before} → ${after}`);
  // Run 3: ffmpeg route, all 3 clips, audio + video with burned subtitles + srt, no cards: commands only, then run them for real
  await page.click('#clipAll'); await page.selectOption('#clipHow', 'ffmpeg');
  await page.check('#clipAudio'); await page.check('#clipVideo'); await page.selectOption('#clipBurn', 'furi'); await page.selectOption('#clipSize', '0'); await page.check('#clipSoft'); await page.check('#clipSrt'); await page.uncheck('#clipCards');
  const tmp = fs.mkdtempSync('/tmp/kmff-'); fs.copyFileSync(out + 'clips.webm', tmp + '/clips.webm');
  await v(() => { window.__km.assFont = 'IPAPGothic'; }); // a proportional Japanese font this machine has (his Mac uses Hiragino Sans)
  await page.fill('#clipPath', `"${tmp}/clips.webm"`); await page.press('#clipPath', 'Tab'); await page.waitForTimeout(200);
  check('pasted file path becomes its folder', await page.inputValue('#clipPath') === tmp, await page.inputValue('#clipPath'));
  check('folder row hidden for ffmpeg', !(await page.isVisible('#clipWhere')));
  await page.click('#clipGo'); await page.waitForTimeout(300);
  const cmd = await page.inputValue('#clipCmd');
  await page.click('#clipPath', { clickCount: 3 }); await page.keyboard.type('/Users/me/Anime/Movie');
  check('shown commands follow the Video folder box while typing', (await page.inputValue('#clipCmd')).includes("cd '/Users/me/Anime/Movie'"));
  await page.fill('#clipPath', tmp);
  console.log('  msg:', await page.textContent('#clipMsg'));
  check('no job for ffmpeg-only', !(await v(() => !!window.__km.clipRun)));
  fs.writeFileSync('/tmp/km_run.sh', cmd);
  let ffout = ''; try { ffout = execSync('bash /tmp/km_run.sh 2>&1', { cwd: '/' }).toString(); } catch (e) { ffout = 'FAILED ' + e.stdout; }
  // second run: files already there are kept, not remade
  const again = execSync('bash /tmp/km_run.sh 2>&1', { cwd: '/' }).toString();
  check('running the script again keeps existing files', (again.match(/already there, kept/g) || []).length === 6, again.trim().split('\n').slice(-2).join(' / '));
  // an ffmpeg without libass (Homebrew's plain ffmpeg): videos get a subtitle track instead of failing
  fs.mkdirSync('/tmp/kmfake', { recursive: true });
  fs.writeFileSync('/tmp/kmfake/ffmpeg', '#!/bin/bash\nif [ "$*" = "-hide_banner -filters" ]; then ' + execSync('command -v ffmpeg', { shell: '/bin/bash' }).toString().trim() + ' "$@" | grep -v " ass "; else exec ' + execSync('command -v ffmpeg', { shell: '/bin/bash' }).toString().trim() + ' "$@"; fi\n', { mode: 0o755 });
  fs.rmSync(tmp + '/clips/clips Clip 01.mp4');
  const noass = execSync('bash /tmp/km_run.sh 2>&1', { cwd: '/', env: { ...process.env, PATH: '/tmp/kmfake:' + process.env.PATH } }).toString();
  const st1 = execSync(`ffprobe -v error -show_entries stream=codec_type -of csv=p=0 "${tmp}/clips/clips Clip 01.mp4"`).toString().trim().replace(/\n/g, ' ');
  check('no libass: clear message + video made with a subtitle track', /cannot burn subtitles/.test(noass) && /ffmpeg-full/.test(noass) && /subtitle/.test(st1), st1);
  const made = fs.existsSync(tmp + '/clips') ? fs.readdirSync(tmp + '/clips').sort() : [];
  console.log('  ffmpeg says:', ffout.trim().split('\n').slice(-2).join(' / '), '| made:', made.join(', '));
  check('script makes 3 mp3 + 3 mp4 + 3 srt, no temp files', made.filter(f => /\.mp3$/.test(f)).length === 3 && made.filter(f => /\.mp4$/.test(f)).length === 3 && made.filter(f => /\.ja\.srt$/.test(f)).length === 3 && !made.some(f => /^km_clip/.test(f)));
  if (made.length) { const d = +execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${tmp}/clips/clips Clip 02.mp4"`).toString(); check('clip 2 video length ≈ clip', Math.abs(d - 12.2) < 0.6, d.toFixed(2));
    const st = execSync(`ffprobe -v error -show_entries stream=codec_type,codec_name -of csv=p=0 "${tmp}/clips/clips Clip 02.mp4"`).toString().trim().replace(/\n/g, ' ');
    check('mp4 has video, audio and a Japanese subtitle track', /video/.test(st) && /audio/.test(st) && /mov_text,subtitle/.test(st), st);
    execSync(`ffmpeg -v error -y -ss 1.8 -i "${tmp}/clips/clips Clip 01.mp4" -frames:v 1 -vf scale=960:-2 "${out}shot_clip_furigana_ffmpeg.png"`); }
  // card template preview (back)
  const back = model.cardTemplates[0].Back.replace(/\{\{#(\w+)\}\}|\{\{\/(\w+)\}\}/g, '').replace(/\{\{(\w+)\}\}/g, (_, f) => n0[f] || '');
  const pv = await ctx.newPage(); await pv.setViewportSize({ width: 800, height: 900 });
  await pv.setContent(`<style>${model.css}</style><div class="card nightMode">${back}</div>`);
  await pv.screenshot({ path: out + 'shot_clip_card.png', fullPage: true });
  console.log('ERR', errors); await ctx.close(); process.exit(0);
})();
