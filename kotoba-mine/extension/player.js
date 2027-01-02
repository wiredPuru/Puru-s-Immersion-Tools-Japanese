'use strict';
/* Kotoba Mine player: local video + Japanese subtitles, hover dictionary with
   pitch accent, sentence breakdown, and one-key Anki cards. */

const $ = s => document.querySelector(s);
const esc = JP.esc;

const DEFAULTS = {
  ankiUrl: 'http://127.0.0.1:8765', deck: 'Kotoba Mine', tags: 'kotoba-mine',
  ctxBefore: 0, ctxAfter: 0, chooseCtx: false, stopPad: 0, startPad: 0, enMix: 'off', enMixFuri: 'on', ctxBeforeExt: 1, ctxAfterExt: 1, padBefore: 0.15, padAfter: 0.35,
  clozeHint: 'english', colorCards: true, aiOnCards: true, meaningSource: 'en', cardExamples: '2', openAfterAdd: false,
  aiMode: 'companion', useHelper: true, aiSpeed: 'balanced', companionUrl: '', trackMode: 'active', resume: true, autoNext: 'auto', apiKey: '', apiModel: 'claude-opus-5-5', apiEffort: 'low',
  autoBreakdownAI: true, showTranscript: true, subSize: 34, pitchColors: 'all', furigana: 'on', furiganaCards: true, wordAudio: true, pitchAudio: 'voicevox', voicevoxUrl: 'http://127.0.0.1:50021', voicevoxSpeaker: 2, pauseOnHover: true, popupDelay: 1, popupClose: 'away', popupAway: 1.5, autoTr: false, barShow: 'move', stopDot: true, runGap: 1, runRepeat: 1, runLoop: false, wordAudioHover: false, hkv: 2, wav: 2, autoPause: false, markStatus: true, mineLength: 'auto', mineLearning: true, transcriptClick: 'once', sideWidth: 380, ankiCheck: true, dupCheck: true, ankiSync: true, ankiKnownQuery: 'deck:*', ankiWordFields: 'Word, Expression, Vocab, VocabKanji, Vocabulary-Kanji, Target Word, 単語, Front, Key', markDue: true, shadowRecord: true, shadowStart: 'press', shadowWave: true, shadowWaveMode: 'both', speakerTags: 'hide', speakerSplit: 'stack', speakerAI: true, syncEvery: 10, ankiMatureFromMigaku: 'ask', shadowPitch: true, pqAudio: 'voice', pqWords: 'ep', pqPos: 'all', shadowPause: 1.3, shadowAdvance: 'manual', subBottom: 7, subEnSize: 24, subJa: 'show', subEn: 'show', subEnPos: 'below', enOffset: 0, subShadow: 4, subBox: 0, hideBar: false, clipLines: 10, clipDeck: '', clipCards: true, clipBreakdown: true, clipWords: false, clipWordType: 'word', clipAudio: true, clipVideo: false, clipBurn: 'furi', clipSize: '0', clipSoft: false, clipSrt: false, clipSrtEn: true, immRange: '1', immRepeat: 2, immGap: 1, immPad: 0.5, immContext: true, skipNoise: true, immSrc: 'mined', immShuffle: false, immMp4: true, immMp3: true, immSize: '720', immOut: '~/Movies/Kotoba Mine/Immersion', clipFiles: 'ffmpeg', listenMode: 'normal', primeSec: 1, primeBy: 'en', primeEnWpm: 200, primeJaWpm: 120, primeRecent: 40, wordFrontSentence: 'blur', autoFixReadings: true, bdDisplay: 'modal', setupDismissed: false, primeHideJa: false, skipSilence: false, skipSilenceSec: 3, minePause: false,
  hotkeys: { card: 'q', breakdown: 'ArrowUp', quickTr: 'v', autoTr: 'V', transcript: 't', prevLine: 'ArrowLeft', nextLine: 'ArrowRight', replay: 'ArrowDown',
    playPause: ' ', back5: 'a', fwd5: 'd', offMinus: ',', offPlus: '.', autoPause: 'p', mine: 'm', level: 'l', english: 'e', chooseCard: 'c', undoCard: 'u', markKnown: 'k', markIgnore: 'i', queue: 'w', shadow: 'h', help: '?', playWord: 'r', sceneStart: '[', sceneEnd: ']', toggleBar: 'x', listenMode: 'n', fullscreen: 'f', japanese: 'j', stopAtEnd: 's', skipSilence: 'z', minePause: 'M' }
};
for (const id of Object.keys(Anki.TYPES).filter(t => !Anki.TYPES[t].hidden)) { DEFAULTS['ct_' + id] = id === 'cloze' || id === 'listenCloze'; DEFAULTS['ctDeck_' + id] = ''; }
const HOTKEY_LABELS = {
  pitchQuiz: 'Pitch quiz: hear the pattern', toggleBar: 'Show / hide the top bar', fullscreen: 'Full screen video (Esc to leave)', japanese: 'Japanese subtitles: show → blur → hide', listenMode: 'Listening mode: normal → prime → prime + i+1', skipSilence: 'Skip silence: jump over parts with no talking (on / off)', minePause: 'Pause on lines that match the Mine filters (on / off)',
  sceneStart: 'Scene: mark the first line', sceneEnd: 'Scene: mark the last line (then name it)',
  card: 'Make card from hovered word (types + context from the Make card window / Settings → Cards)',
  breakdown: 'Toggle sentence breakdown', quickTr: 'Quick translation of the line you point at (no breakdown)', autoTr: 'Auto translation: the line\'s English by itself whenever you hover it (on / off)', transcript: 'Show / hide transcript', prevLine: 'Previous line', nextLine: 'Next line', replay: 'Replay line', stopAtEnd: 'Stop at the end of every line: on / off',
  playPause: 'Play / pause', back5: 'Back 5 s', fwd5: 'Forward 5 s', offMinus: 'Subtitles earlier', offPlus: 'Subtitles later',
  autoPause: 'Toggle auto-pause', mine: 'Show the Mine list (words to mine)', level: 'Show your level and what to learn next', english: 'English subtitles: show / blur / hide', chooseCard: 'Make card, choosing types and decks', undoCard: 'Undo the last card', markKnown: 'Mark hovered word known (again: unmark)', markIgnore: 'Ignore hovered word (names, filler)', queue: 'Add hovered word to the mining queue', shadow: 'Shadowing mode on / off', help: 'Show this hotkey list', playWord: 'Hear the hovered word on its own'
};
const HOTKEY_GROUPS = [
  ['Cards', ['card', 'chooseCard', 'queue', 'undoCard']],
  ['Words', ['playWord', 'markKnown', 'markIgnore', 'quickTr', 'autoTr', 'breakdown']],
  ['Playback', ['playPause', 'prevLine', 'nextLine', 'replay', 'stopAtEnd', 'back5', 'fwd5', 'autoPause', 'shadow', 'listenMode', 'skipSilence', 'minePause']],
  ['Subtitles', ['japanese', 'english', 'offMinus', 'offPlus']],
  ['Scenes', ['sceneStart', 'sceneEnd']],
  ['Panels', ['fullscreen', 'toggleBar', 'transcript', 'mine', 'level', 'help']]];

const S = {
  settings: null, cues: [], words: new Map(), videoUrl: null, videoName: '', subName: '', offset: 0,
  hover: null, hoverTimer: 0, resumeOnLeave: false, lastActive: -2, tokenizer: null, pitchReady: false,
  bdCue: -1, hlTick: 0, queue: [], aiCache: new Map(), popupWord: null, frameVideo: null, autoPauseAt: null
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const video = $('#video');

// ---------- settings ----------
async function loadSettings() {
  const st = await chrome.storage.local.get('settings');
  S.settings = { ...DEFAULTS, ...(st.settings || {}), hotkeys: { ...DEFAULTS.hotkeys, ...((st.settings || {}).hotkeys || {}) } };
  { const own = (st.settings || {}).hotkeys || {}; if (!('quickTr' in own) && Object.values(own).includes('v')) S.settings.hotkeys.quickTr = ''; if (!('autoTr' in own) && Object.values(own).includes('V')) S.settings.hotkeys.autoTr = ''; } // 0.66.0: V is yours already: pick a key for it in the list
  delete S.settings.hotkeys.cardContext; // 0.32.3: Shift+Q removed (context lines are a saved default now)
  // v0.9.1: arrows move between lines (← →), ↓ replays, ↑ opens the breakdown. Keys you set yourself are kept.
  if (((st.settings || {}).hkv || 1) < 2) {
    const OLD = { breakdown: 'b', prevLine: 'a', nextLine: 'd', replay: 's', back5: 'ArrowLeft', fwd5: 'ArrowRight' };
    const hk = S.settings.hotkeys;
    for (const [k, v] of Object.entries(OLD)) if (hk[k] === v) hk[k] = DEFAULTS.hotkeys[k];
    S.settings.hkv = 2; chrome.storage.local.set({ settings: S.settings });
  }
  // v0.9.3: the word is said only when you click 🔊 (or press R), not when the pop-up opens
  if (((st.settings || {}).wav || 1) < 2) { S.settings.wordAudioHover = false; S.settings.wav = 2; chrome.storage.local.set({ settings: S.settings }); }
  if (!S.settings.companionUrl) {
    const { defaultCompanion } = await fetch(chrome.runtime.getURL('data/config.json')).then(r => r.json()).catch(() => ({}));
    if (defaultCompanion) S.settings.companionUrl = defaultCompanion;
  }
  applySettings();
}
// Subtitle outline/shadow strength (0–10) and an optional dark box behind the lines (0–90 %)
function subShadowVars() {
  const L = Math.max(0, Math.min(10, +S.settings.subShadow || 0)), box = Math.max(0, Math.min(90, +S.settings.subBox || 0));
  const a = Math.min(1, 0.55 + L * 0.05), blur = (1.5 + L * 0.7).toFixed(1);
  const layers = L === 0 ? 'none' : [...Array(1 + Math.ceil(L / 2))].map(() => `0 0 ${blur}px rgba(0,0,0,${a})`).concat(`0 ${Math.round(1 + L / 3)}px ${Math.round(2 + L / 2)}px rgba(0,0,0,${a})`).join(',');
  const root = document.documentElement.style;
  root.setProperty('--sub-shadow', layers);
  root.setProperty('--sub-stroke', (L <= 3 ? 0 : (L - 3) * 0.55 * (S.settings.subSize / 34)).toFixed(2) + 'px');
  root.setProperty('--sub-en-stroke', (L <= 3 ? 0 : (L - 3) * 0.4 * (S.settings.subEnSize / 24)).toFixed(2) + 'px');
  root.setProperty('--sub-box', `rgba(0,0,0,${box / 100})`);
}
async function saveSettings() { await chrome.storage.local.set({ settings: S.settings }); applySettings(); }
function applySettings() {
  if ($('#skipNoiseTx')) $('#skipNoiseTx').checked = !!S.settings.skipNoise;
  S.lastEn = -2; queueMicrotask(() => { try { renderEnglish(true); } catch {} }); // mixed English follows its settings
  if ($("#stopDot")) showStopDot();
  if (S.settings.minePause || S.mineStop) mineStopRefresh();
  document.documentElement.style.setProperty('--sub-size', S.settings.subSize + 'px');
  document.documentElement.style.setProperty('--sub-en-size', S.settings.subEnSize + 'px');
  document.documentElement.style.setProperty('--sub-bottom', S.settings.subBottom + '%');
  subShadowVars();
  document.body.classList.toggle('bar-hidden', !!S.settings.hideBar);
  $('#modeBadge').hidden = S.settings.listenMode === 'normal'; $('#modeBadge').textContent = ({ prime: 'Prime listening', primePlus: 'Prime listening + i+1' })[S.settings.listenMode] || '';
  document.body.classList.toggle('prime-hide-ja', S.settings.listenMode !== 'normal' && !!S.settings.primeHideJa);
  const sl = $('#subLayer');
  sl.classList.toggle('en-above', S.settings.subEnPos === 'above');
  sl.classList.toggle('ja-blur', S.settings.subJa === 'blur');
  sl.classList.toggle('ja-hide', S.settings.subJa === 'hide');
  if ($('#vJa')) { $('#vJa').textContent = { show: 'あ', blur: 'あ̴', hide: 'あ̸' }[S.settings.subJa] || 'あ'; $('#vJa').classList.toggle('off', S.settings.subJa !== 'show'); $('#vJa').title = 'Japanese subtitles: ' + S.settings.subJa + ' (J to change)'; }
  sl.classList.toggle('en-blur', S.settings.subEn === 'blur');
  sl.classList.toggle('en-hide', S.settings.subEn === 'hide');
  document.documentElement.style.setProperty('--side-w', clampSide(S.settings.sideWidth) + 'px');
  document.body.classList.toggle('furi-hover', S.settings.furigana === 'hover');
  document.body.classList.toggle('no-transcript', !S.settings.showTranscript);
  document.body.classList.toggle('mark-status', !!S.settings.markStatus);
  $('#btnTranscript').classList.toggle('on', !!S.settings.showTranscript);
  Anki.setUrl(S.settings.ankiUrl);
  Anki.setWordFront(S.settings.wordFrontSentence);
  if (typeof placeBreakdown === 'function' && document.getElementById('bdBackdrop')) placeBreakdown();
  AI.configure(S.settings);
  renderSubtitle(true);
}

// ---------- resizable side panel ----------
function clampSide(w) { return Math.round(Math.max(260, Math.min(+w || 380, Math.min(1000, window.innerWidth * 0.7)))); }
(() => {
  const grip = $('#sideGrip');
  let drag = false;
  grip.addEventListener('mousedown', e => { drag = true; grip.classList.add('drag'); document.body.classList.add('resizing'); e.preventDefault(); });
  window.addEventListener('mousemove', e => {
    if (!drag) return;
    document.documentElement.style.setProperty('--side-w', clampSide(window.innerWidth - e.clientX) + 'px');
  });
  window.addEventListener('mouseup', e => {
    if (!drag) return;
    drag = false; grip.classList.remove('drag'); document.body.classList.remove('resizing');
    S.settings.sideWidth = clampSide(window.innerWidth - e.clientX); saveSettings();
  });
  grip.addEventListener('dblclick', () => { S.settings.sideWidth = 380; saveSettings(); });
  window.addEventListener('resize', () => S.settings && document.documentElement.style.setProperty('--side-w', clampSide(S.settings.sideWidth) + 'px'));
})();

// ---------- subtitle position (drag) + quick menu (right-click) ----------
(() => {
  let drag = null;
  const start = e => { if (e.button !== 0) return; drag = { y: e.clientY, b: S.settings.subBottom }; document.body.classList.add('sub-drag'); $('#subGrip').classList.add('drag'); e.preventDefault(); };
  $('#subGrip').addEventListener('mousedown', start);
  $('#subEn').addEventListener('mousedown', start);
  window.addEventListener('mousemove', e => {
    if (!drag) return;
    const h = $('#stage').clientHeight || 1;
    S.settings.subBottom = Math.round(Math.max(0, Math.min(85, drag.b + (drag.y - e.clientY) / h * 100)) * 2) / 2;
    document.documentElement.style.setProperty('--sub-bottom', S.settings.subBottom + '%');
  });
  window.addEventListener('mouseup', () => { if (!drag) return; drag = null; document.body.classList.remove('sub-drag'); $('#subGrip').classList.remove('drag'); saveSettings(); });
})();
function subMenuHTML() {
  const s = S.settings;
  const seg = (key, opts) => `<span class="seg">${opts.map(([v, l]) => `<button type="button" data-set="${key}" data-val="${v}" class="${String(s[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</span>`;
  const sgn = v => (v >= 0 ? '+' : '') + (+v).toFixed(1);
  const step = (key, unit, delta) => `<span class="step"><button type="button" data-step="${key}" data-d="${-delta}">−</button><b>${key === 'jpOff' ? sgn(S.offset) : key === 'enOff' ? sgn(enShift()) : s[key]}${unit}</b><button type="button" data-step="${key}" data-d="${delta}">+</button></span>`;
  const range = (key, lo, hi, unit) => `<span class="rng"><input type="range" data-range="${key}" min="${lo}" max="${hi}" value="${+s[key] || 0}"><b>${+s[key] || 0}${unit}</b></span>`;
  return subSourcesHTML() + `<div class="mi"><span>Japanese size</span>${step('subSize', 'px', 2)}</div>
    <div class="mi"><span>English size</span>${step('subEnSize', 'px', 2)}</div>
    <div class="mi"><span>Height on screen</span>${step('subBottom', '%', 2)}</div>
    <div class="mi"><span>Shadow / outline</span>${range('subShadow', 0, 10, '')}</div>
    <div class="mi"><span>Dark box behind</span>${range('subBox', 0, 90, '%')}</div>
    <hr>
    <div class="mi"><span>Japanese timing</span>${step('jpOff', 's', 0.1)}</div>
    <div class="mi"><span>English timing</span>${step('enOff', 's', 0.1)}</div>
    ${S.enCues && S.enCues.length ? `<div class="mi"><span>Match timings</span><span class="seg"><button type="button" data-act="matchEn" title="Move the English so its lines start with the Japanese ones">English → Japanese</button><button type="button" data-act="matchJa" title="Move the Japanese so its lines start with the English ones">Japanese → English</button></span></div>` : ''}
    <div class="mi"><span>Listening mode</span>${seg('listenMode', [['normal', 'Normal'], ['prime', 'Prime'], ['primePlus', 'Prime + i+1']])}</div>
    <div class="mi"><span>Skip silence</span>${seg('skipSilence', [['false', 'Off'], ['true', 'On']])}</div>
    <div class="mi"><span title="Stops at the end of each line that matches the filters in the Mine tab, and shows it">Pause on Mine filters</span>${seg('minePause', [['false', 'Off'], ['true', 'On']])}</div>
    <div class="mi"><span title="The line's English shows by itself while you hover it">Translate on hover</span>${seg('autoTr', [['false', 'Off'], ['true', 'On']])}</div>
    <hr>
    <div class="mi"><span>Speaker names</span><span class="seg">${[['hide', 'Hide'], ['screen', 'Cards only'], ['show', 'Show']].map(([v, l]) => `<button type="button" data-spk="${v}" class="${speakerPref() === v ? 'on' : ''}">${l}</button>`).join('')}</span></div>
    <div class="mi"><span title="${esc((S.speakerNames || []).join(', ') || 'none found yet')}">Names found: ${S.speakerNames && S.speakerNames.length ? esc(S.speakerNames.slice(0, 4).join('、') + (S.speakerNames.length > 4 ? ' …' : '')) : 'none'}</span><span class="seg"><button type="button" data-act="spkAI" title="Ask AI again which bracketed texts are speaker names">Find with AI</button></span></div>
    <div class="mi"><span>Two speakers in one line</span><span class="seg">${[['stack', 'Stack'], ['join', 'One line']].map(([v, l]) => `<button type="button" data-spsplit="${v}" class="${(S.settings.speakerSplit || 'stack') === v ? 'on' : ''}" title="${v === 'stack' ? 'Each speaker on their own line' : 'Keep it on one line, names removed'}">${l}</button>`).join('')}</span></div>
    <div class="mi"><span>Japanese</span>${seg('subJa', [['show', 'Show'], ['blur', 'Blur'], ['hide', 'Hide']])}</div>
    <div class="mi"><span>English</span>${seg('subEn', [['show', 'Show'], ['blur', 'Blur'], ['hide', 'Hide']])}</div>
    <div class="mi"><span>English goes</span>${seg('subEnPos', [['below', 'Below'], ['above', 'Above']])}</div>
    <div class="mi"><span>Known words in English</span>${seg('enMix', [['off', 'Off'], ['known', 'Known'], ['learning', '+ Learning']])}</div>
    ${S.settings.enMix !== 'off' ? `<div class="mi"><span>Their furigana</span>${seg('enMixFuri', [['on', 'On'], ['hover', 'Hover'], ['off', 'Off']])}</div>` : ''}
    <hr>
    <div class="mi"><span>Furigana</span>${seg('furigana', [['on', 'On'], ['hover', 'Hover'], ['off', 'Off']])}</div>
    <div class="mi"><span>Pitch colours</span>${seg('pitchColors', [['all', 'On'], ['off', 'Off']])}</div>
    <hr>
    <button class="act" type="button" data-act="reset">Reset size and position</button>`;
}
function subSourcesHTML() {
  const src = S.subSrc || { jp: [], en: [] };
  const item = (kind, v, label, on) => `<button type="button" class="src${on ? ' on' : ''}" data-src="${kind}" data-v="${esc(v)}" title="${esc(label)}"><i>${on ? '●' : '○'}</i>${esc(label)}</button>`;
  const emb = (S.embedded || []);
  const embLabel = t => 'Embedded: ' + trackLabel(t) + (MKV.isTextSub(t) ? '' : ' (picture subs)');
  const jpEmbName = t => `${S.videoName} [${[t.language, t.name].filter(Boolean).join(' ') || 'track ' + t.number}]`;
  const jp = [...emb.filter(MKV.isTextSub).map(t => item('jp-emb', t.number, embLabel(t), S.subName === jpEmbName(t))),
    ...src.jp.filter(n => !emb.some(t => jpEmbName(t) === n)).map(n => item('jp-lib', n, n, S.subName === n))];
  const en = [item('en-off', '', 'Off', !S.enCues),
    ...emb.filter(MKV.isTextSub).map(t => item('en-emb', t.number, embLabel(t), S.enName === jpEmbName(t))),
    ...src.en.filter(n => !emb.some(t => jpEmbName(t) === n)).map(n => item('en-lib', n, n, S.enName === n))];
  return `<div class="mh">Japanese subtitles</div>${jp.join('') || '<div class="mi hint">None yet</div>'}
    <label class="act imp">＋ Import Japanese file…<input type="file" id="menuJp" accept=".srt,.ass,.ssa,.vtt,text/plain" hidden></label>
    <div class="mh">English subtitles</div>${en.join('')}
    <label class="act imp">＋ Import English file…<input type="file" id="menuEn" accept=".srt,.ass,.ssa,.vtt,text/plain" hidden></label>
    ${S.cues.length ? '<button class="act" type="button" data-act="fixes" title="Names and readings the tokenizer gets wrong (like 唯 → ゆい)">✎ Fix readings and names…</button>' : ''}
    <button class="act" type="button" data-act="subSearch" title="Search Jimaku or OpenSubtitles and load the subtitles straight in">🔎 Find subtitles online…</button>
    ${S.cues.length ? `<button class="act" type="button" data-act="genEn" title="Claude translates the Japanese lines into natural English that keeps the meaning and nuance. Saved for this episode.">✨ ${S.genEn ? 'Generating English…' : S.enName === genEnName() ? 'Regenerate English from the Japanese (AI)' : 'Generate English from the Japanese (AI)'}</button>` : ''}<hr>`;
}
// Files you used before that look like this episode (or your recent ones if no video)
async function refreshSubSources() {
  const key = S.videoName ? baseName(S.videoName) : null;
  const eps = (await Library.all()).filter(e => !e.en).sort((a, b) => (b.opened || 0) - (a.opened || 0));
  const enList = (await chrome.storage.local.get('enList')).enList || [];
  const fit = n => !key || baseName(n) === key || (S.videoName && n.startsWith(S.videoName + ' ['));
  const jp = eps.map(e => e.name).filter(fit).slice(0, 6), en = enList.map(x => x.name).filter(fit).slice(0, 6);
  if (S.subName && !jp.includes(S.subName)) jp.unshift(S.subName);
  if (S.enName && !en.includes(S.enName)) en.unshift(S.enName);
  S.subSrc = { jp, en };
}
async function openSubMenuAsync(x, y) { await refreshSubSources(); openSubMenu(x, y); }
function openSubMenu(x, y) {
  const m = $('#subMenu');
  m.innerHTML = subMenuHTML(); m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, window.innerWidth - r.width - 8) + 'px';
  m.style.top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) + 'px';
  $('#menuEn').onchange = e => { e.target.files[0] && openSubs(e.target.files[0], true); m.hidden = true; };
  $('#menuJp').onchange = e => { e.target.files[0] && openSubs(e.target.files[0], false, true); m.hidden = true; };
}
for (const n of [$('#subLayer'), $('#subGrip')]) n.addEventListener('contextmenu', e => { e.preventDefault(); hidePopup(); openSubMenuAsync(e.clientX, e.clientY); });
$('#stage').addEventListener('contextmenu', e => { if (e.target.closest('#subLayer,#popup')) return; e.preventDefault(); hidePopup(); openSubMenuAsync(e.clientX, e.clientY); });
$('#btnSubs').onclick = e => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); openSubMenuAsync(r.left, r.bottom + 6); };
$('#btnSubs').addEventListener('mousedown', e => e.stopPropagation());
$('#subMenu').addEventListener('click', e => {
  const s = S.settings, b = e.target.closest('button'); if (!b) return;
  if (b.dataset.src) { pickSource(b.dataset.src, b.dataset.v); return; }
  if (b.dataset.act === 'spkAI') { $('#subMenu').hidden = true; if (!S.cues.length) { toast('Load Japanese subtitles first.'); return; } toast('Asking AI for speaker names…', '', 2500); speakerSetup(S.cues, true, true); return; }
  if (b.dataset.spsplit) { setSpeakerMode(b.dataset.spsplit, 'split').then(() => { const r = $('#subMenu').getBoundingClientRect(); openSubMenu(r.left, r.top); }); return; }
  if (b.dataset.spk) { setSpeakerMode(b.dataset.spk, true).then(() => { const r = $('#subMenu').getBoundingClientRect(); openSubMenu(r.left, r.top); }); return; }
  if (b.dataset.act === 'fixes') { $('#subMenu').hidden = true; openFixDialog(null); return; }
  if (b.dataset.act === 'subSearch') { $('#subMenu').hidden = true; openSubSearch(); return; }
  if (b.dataset.act === 'matchEn' || b.dataset.act === 'matchJa') { matchTimings(b.dataset.act === 'matchEn' ? 'en' : 'ja').then(() => { const r = $('#subMenu').getBoundingClientRect(); if (!$('#subMenu').hidden) openSubMenu(r.left, r.top); }); return; }
  if (b.dataset.act === 'genEn') { $('#subMenu').hidden = true; generateEnglish(S.enName === genEnName() && S.enCues && S.enCues.length >= S.cues.filter(c => JP.hasJapanese(c.text)).length); return; }
  const lim = { subSize: [16, 90], subEnSize: [12, 70], subBottom: [0, 85], enOffset: [-10, 10] };
  if (b.dataset.step === 'jpOff') { nudge(+b.dataset.d, true).then(() => { const r = $('#subMenu').getBoundingClientRect(); openSubMenu(r.left, r.top); }); return; }
  if (b.dataset.step === 'enOff') { setEnShift(enShift() + +b.dataset.d).then(() => { const r = $('#subMenu').getBoundingClientRect(); openSubMenu(r.left, r.top); }); return; }
  if (b.dataset.set === 'skipSilence') { setSkipSilence(b.dataset.val === 'true', true); const r = $('#subMenu').getBoundingClientRect(); openSubMenu(r.left, r.top); return; }
  if (b.dataset.set === 'minePause') { setMinePause(b.dataset.val === 'true', true); const r = $('#subMenu').getBoundingClientRect(); openSubMenu(r.left, r.top); return; }
  if (b.dataset.set === 'autoTr') { setAutoTr(b.dataset.val === 'true'); const r = $('#subMenu').getBoundingClientRect(); openSubMenu(r.left, r.top); return; }
  if (b.dataset.set === 'listenMode') { setListenMode(b.dataset.val, true); const r = $('#subMenu').getBoundingClientRect(); openSubMenu(r.left, r.top); return; }
  if (b.dataset.set) s[b.dataset.set] = b.dataset.val;
  else if (b.dataset.step) { const k = b.dataset.step, [lo, hi] = lim[k]; s[k] = Math.round(Math.max(lo, Math.min(hi, (+s[k] || 0) + +b.dataset.d)) * 10) / 10; }
  else if (b.dataset.act === 'reset') Object.assign(s, { subSize: DEFAULTS.subSize, subEnSize: DEFAULTS.subEnSize, subBottom: DEFAULTS.subBottom, subShadow: DEFAULTS.subShadow, subBox: DEFAULTS.subBox });
  else return;
  saveSettings(); S.lastEn = -2; renderEnglish(true);
  const r = $('#subMenu').getBoundingClientRect(); openSubMenu(r.left, r.top);
});
$('#subMenu').addEventListener('input', e => {
  const r = e.target.closest('[data-range]'); if (!r) return;
  S.settings[r.dataset.range] = +r.value; r.nextElementSibling.textContent = r.value + (r.dataset.range === 'subBox' ? '%' : '');
  subShadowVars(); clearTimeout(S.rangeT); S.rangeT = setTimeout(() => chrome.storage.local.set({ settings: S.settings }), 300);
});
document.addEventListener('mousedown', e => { if (!e.target.closest('#subMenu')) $('#subMenu').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#subMenu').hidden = true; });

async function pickSource(kind, v) {
  const m = $('#subMenu'); m.hidden = true;
  if (kind === 'jp-emb' && S.videoFile) await loadEmbedded(S.videoFile, +v);
  else if (kind === 'en-emb' && S.videoFile) await loadEmbedded(S.videoFile, +v, true);
  else if (kind === 'jp-lib') { const ep = await Library.get(v); if (ep) loadCues(Library.toCues(ep), ep.name); else toast('That file is no longer saved. Import it again.', 'err'); }
  else if (kind === 'en-lib') { const c = await enGet(v); if (c) loadEnglish(c, v); else toast('That file is no longer saved. Import it again.', 'err'); }
  else if (kind === 'en-off') { englishOff(); toast('English subtitles off', '', 1500); }
}

// ---------- toasts ----------
// Toasts: one stack at the top middle of the video (0.60.2, his ask: the corner was easy to miss), at most 3, no repeats, success fades fast
function toast(msg, kind = '', ms, actions) {
  if (ms === undefined) ms = kind === 'ok' ? 2200 : kind === 'err' ? 7000 : 3500;
  const box = $('#toasts');
  const same = [...box.children].find(t => t.dataset.msg === msg && !actions);
  if (same) { clearTimeout(same._t); if (ms) same._t = setTimeout(() => same.remove(), ms); return same; }
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.dataset.msg = msg;
  t.textContent = msg;
  if (actions) for (const [label, fn] of actions) {
    const a = document.createElement('a'); a.textContent = ' ' + label; a.onclick = () => { fn(); t.remove(); }; t.append(' ', a);
  }
  const x = document.createElement('button'); x.className = 'tx'; x.type = 'button'; x.textContent = '×'; x.onclick = () => t.remove(); t.append(x);
  box.appendChild(t);
  const quiet = [...box.children].filter(c => !c.querySelector('a'));
  while (box.children.length > 3 && quiet.length) quiet.shift().remove();
  if (ms) t._t = setTimeout(() => t.remove(), ms);
  return t;
}

// ---------- tokenizer ----------
function buildTokenizer() {
  return new Promise((res, rej) => kuromoji.builder({ dicPath: 'dict/' }).build((err, tk) => err ? rej(err) : res(tk)));
}
function wordsFor(i) {
  if (S.words.has(i)) return S.words.get(i);
  if (!S.tokenizer) return null;
  const w = applyFixes(JP.groupTokens(S.tokenizer.tokenize(S.cues[i].text)), S.cues[i].text);
  for (const x of w) {
    if (x.isContent && !x.fix) {
      const p = JP.pitchFor(x.base, x.baseReading || (x.tokens.length === 1 ? x.reading : null), x.pos);
      x.pitch = p;
    }
  }
  S.words.set(i, w);
  return w;
}
function wordSpans(i, colored) {
  const words = wordsFor(i);
  if (!words) return esc(S.cues[i].text);
  return words.map((w, k) => {
    if (!w.isJapanese) return esc(w.surface);
    const pa = colored && w.pitch && w.pitch.pattern ? ' pa-' + w.pitch.pattern : '';
    const inner = S.settings.furigana !== 'off' ? JP.furiganaHTML(w) : esc(w.surface);
    let st = statusClass(wordStatus(i, k));
    if (S.settings.markDue && w.isContent) { const a = Migaku.ankiInfo(wordKey(w)); if (a && a.due) st += ' st-due'; }
    return `<span class="w ${w.isContent ? 'content' : 'fn'}${pa}${st ? ' ' + st : ''}" data-c="${i}" data-w="${k}">${inner}</span>`;
  }).join('');
}

// ---------- files ----------
function openVideo(file) {
  savePos(); // where you stopped in the video you're leaving
  if (S.videoUrl) URL.revokeObjectURL(S.videoUrl);
  S.videoFile = file; S.mediaBlob = file; S.audioPick = null;
  $('#audioTrack').hidden = true;
  S.mkvBadCodec = false;
  S.mkvProbe = (/\.(mkv|mka|webm)$/i.test(file.name) || file.type === 'video/x-matroska') ? inspectMkv(file) : Promise.resolve();
  S.videoUrl = URL.createObjectURL(file);
  S.videoName = file.name;
  S.posReady = false; // don't save a position for this video until we've jumped to where you stopped
  video.addEventListener('loadedmetadata', () => resumeAt(file.name), { once: true });
  video.src = S.videoUrl;
  S.embedded = [];
  $('#stage').classList.add('has-video');
  autoSubs(file).catch(e => console.warn('autoSubs', e));
  updateNames();
  if (S.folder) renderEpPick();
  clipsFollow();
  S.enOffset = null;
  chrome.storage.local.get(['offsets', 'enOffsets']).then(o => {
    S.offset = (o.offsets || {})[file.name] || 0; showOffset();
    const e = (o.enOffsets || {})[file.name];
    S.enOffset = e != null ? e : S.offset + (S.settings.enOffset || 0); S.lastEn = -2;
  });
  video.play().catch(() => {});
}
async function readSubFile(file) {
  const buf = await file.arrayBuffer();
  let txt = new TextDecoder('utf-8').decode(buf);
  if (txt.includes('\uFFFD')) { try { txt = new TextDecoder('shift_jis').decode(buf); } catch {} }
  return txt;
}
// A dropped subtitle file with (almost) no Japanese in it is taken as the English track
async function openSubs(file, forceEn, forceJp) {
  const txt = await readSubFile(file);
  const cues = Subs.parse(txt, file.name);
  const all = cues.map(c => c.text).join('');
  const jp = (all.match(/[\u3040-\u30ff\u4e00-\u9fff]/g) || []).length;
  if (forceEn || (!forceJp && cues.length && jp / Math.max(1, all.length) < 0.05)) return loadEnglish(cues, file.name);
  loadSubText(txt, file.name);
}
function loadEnglish(cues, name, quiet) {
  if (!cues.length) { toast('No subtitle lines found in ' + name, 'err'); return; }
  S.enCues = cues; S.enName = name; S.lastEn = -2; S.enFor = S.videoName || null;
  speakerStrip(cues, S.speakerMode || 'show');
  if (S.settings.subEn === 'hide') { S.settings.subEn = 'show'; saveSettings(); }
  updateNames(); renderEnglish(true);
  enStore(name, cues);
  if (S.videoName) subMemSet({ en: name });
  if (!quiet) toast(`English subtitles loaded (${cues.length} lines). Right-click the subtitles to change how they show.`, 'ok', 4000);
}
function englishOff() { S.enCues = null; S.enName = ''; S.lastEn = -2; renderEnglish(true); updateNames(); if (S.videoName) subMemSet({ en: '' }); }

// ---------- subtitle sources: remembered per video, embedded tracks, files you opened before ----------
const baseName = n => String(n || '').replace(/\s*\[[^\]]*\]\s*$/, '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[._ -](ja|jp|jpn|japanese|en|eng|english)$/i, '').toLowerCase().replace(/[\s._\-\[\]()]+/g, ' ').trim();
async function subMemGet(v) { return ((await chrome.storage.local.get('subMemory')).subMemory || {})[v] || null; }
// one write at a time: Japanese and English are often saved together and must not overwrite each other
let subMemQ = Promise.resolve();
function subMemSet(patch) { const v = S.videoName; if (!v) return Promise.resolve(); return (subMemQ = subMemQ.then(() => subMemSet1(v, patch)).catch(e => console.warn('subMemory', e))); }
let libRefresh = 0;
async function subMemSet1(v, patch) {
  clearTimeout(libRefresh); libRefresh = setTimeout(() => { if (S.tab === 'library' && S.folder) renderLibrary(); }, 300); // 0.32.6: Subs ▾ picks show in the Library table
  const all = (await chrome.storage.local.get('subMemory')).subMemory || {};
  all[v] = { ...(all[v] || {}), ...patch };
  // what you attach now beats an earlier pick in the folder table
  const o = S.folder && S.folder.over[v];
  if (o) { let ch = false; for (const [k, lang] of [['jp', 'ja'], ['en', 'en']]) if (k in patch && lang in o) { delete o[lang]; ch = true; } if (ch) chrome.storage.local.set({ folderOver: S.folder.over }); }
  const keys = Object.keys(all); if (keys.length > 500) delete all[keys[0]];
  await chrome.storage.local.set({ subMemory: all });
}
async function enStore(name, cues) {
  const list = (await chrome.storage.local.get('enList')).enList || [];
  const next = [{ name, at: Date.now() }, ...list.filter(x => x.name !== name)];
  const drop = next.splice(80);
  await chrome.storage.local.set({ enList: next, ['en:' + name]: cues.map(c => [c.start, c.end, c.text]) });
  if (drop.length) chrome.storage.local.remove(drop.map(x => 'en:' + x.name));
}
async function enGet(name) { const r = (await chrome.storage.local.get('en:' + name))['en:' + name]; return r ? r.map(([start, end, text]) => ({ start, end, text })) : null; }
const isEnglishTrack = t => /^(eng|en|en-.*)$/i.test(t.language) || /english|英語/i.test(t.name);
// Pick Japanese + English subtitles for a newly opened video, without asking
async function autoSubs(file) {
  const skip = S.skipAuto; S.skipAuto = false;
  await S.mkvProbe;
  if (S.videoFile !== file || skip) return;
  const mem = await subMemGet(file.name) || {};
  const key = baseName(file.name);
  const emb = (S.embedded || []).filter(MKV.isTextSub);
  const stale = n => !!(n && S.subFor && S.subFor !== file.name);
  const loaded = [];
  // Japanese
  let jpDone = false;
  if (mem.jp) {
    if (mem.jp === S.subName) jpDone = true;
    else { const ep = await Library.get(mem.jp); if (ep) { loadCues(Library.toCues(ep), ep.name, true); jpDone = true; loaded.push('Japanese: ' + ep.name); } }
  }
  if (!jpDone && (!S.subName || stale(S.subName))) {
    const t = emb.find(MKV.isJapanese) || (emb.length === 1 && !isEnglishTrack(emb[0]) ? emb[0] : null);
    if (t) { await loadEmbedded(file, t.number, false, true); jpDone = true; loaded.push('Japanese: embedded ' + trackLabel(t)); }
    else {
      const ep = (await Library.all()).filter(e => !e.en && baseName(e.name) === key).sort((a, b) => (b.opened || 0) - (a.opened || 0))[0];
      if (ep) { loadCues(Library.toCues(ep), ep.name, true); jpDone = true; loaded.push('Japanese: ' + ep.name); }
    }
  }
  if (!jpDone && S.subName && stale(S.subName)) { clearJa(); toast('No Japanese subtitles found for this video. Pick them in Subs ▾ (or Find subtitles online).', '', 6000); }
  if (!jpDone && !S.subName && emb.length) toast('This video has embedded subtitles. Right-click the subtitle area or use Subs ▾ to pick them.', '', 6000);
  // English
  if (mem.en === '') { if (S.enCues) englishOff(); }
  else if (mem.en && mem.en !== S.enName) {
    const c = await enGet(mem.en);
    if (c) { loadEnglish(c, mem.en, true); loaded.push('English: ' + mem.en); }
  } else if (!mem.en && (!S.enCues || (S.enFor && S.enFor !== file.name))) {
    const t = emb.find(isEnglishTrack);
    if (t) { await loadEmbedded(file, t.number, true, true); loaded.push('English: embedded ' + trackLabel(t)); }
    else {
      const list = (await chrome.storage.local.get('enList')).enList || [];
      const m = list.find(x => baseName(x.name) === key);
      if (m) { const c = await enGet(m.name); if (c) { loadEnglish(c, m.name, true); loaded.push('English: ' + m.name); } }
      else if (S.enCues && S.enFor && S.enFor !== file.name) { S.enCues = null; S.enName = ''; renderEnglish(true); updateNames(); }
    }
  }
  if (loaded.length) toast('Subtitles picked for you · ' + loaded.join(' · ') + '. Change them in Subs ▾.', 'ok', 5000);
}
const trackLabel = t => [...new Set([langName(t.language), t.name].filter(Boolean))].join(' · ') || 'track ' + t.number;
function renderEnglish(force) {
  const el = $('#subEn');
  if (!S.enCues || !S.enCues.length) { if (el.textContent) el.textContent = ''; return; }
  if (S.prime && !S.prime.plus) { const tx = enTextFor(S.prime.i); if (el.textContent !== tx) el.textContent = tx; S.lastEn = -3; return; }
  const t = video.currentTime - enShift();
  let i = Subs.activeIndex(S.enCues, t);
  if (i >= 0 && t > S.enCues[i].end) i = -1;
  if (!force && i === S.lastEn) return;
  S.lastEn = i;
  if (i >= 0 && S.settings.enMix !== 'off') {
    const h = enMixGet(i);
    if (h != null) { el.innerHTML = h; return; }
    enMixLine(i).then(() => { if (S.lastEn === i) renderEnglish(true); }).catch(e => console.warn('enMix', e));
  }
  el.textContent = i >= 0 ? S.enCues[i].text : '';
}
// ---------- mixed English (0.33.0, his ask): English subtitles with the Japanese words you know swapped in ----------
// Only words that are in the matching Japanese line(s) are used, so a swap follows what was actually said:
// each known word's English glosses (your English dictionary) are found in the English line (EN lemmatizer, from
// Kotoba Everywhere) and replaced by the word as it was said (行った for "went"), with furigana on / hover / off.
const enMix = { cache: new Map(), gloss: new Map(), key: '' };
function enMixKey() { return [S.settings.enMix, S.settings.enMixFuri, S.enName, S.subName, S.offset, enShift(), S.stVer || 0, S.words.size ? 1 : 0].join('|'); }
function enMixGet(i) { const k = enMixKey(); if (k !== enMix.key) { enMix.key = k; enMix.cache.clear(); } return enMix.cache.has(i) ? enMix.cache.get(i) : null; }
function enMixReset() { enMix.key = ''; enMix.cache.clear(); S.lastEn = -2; renderEnglish(true); }
// grammar words are never swapped; everyday verbs/nouns that Kotoba Everywhere skips (go, want, thing...) are fine here,
// because the Japanese line tells us the word was really said
const ENMIX_OK = new Set('want wants wanted need needs needed try tries tried help helps helped seem seems seemed get got gets getting make made makes making go goes went gone going thing things way ways lot lots one two three four five six seven eight nine ten first second last next like'.split(' '));
const enMixStop = w => EN.STOP.has(w) && !ENMIX_OK.has(w);
const enMixWant = st => st === 'KNOWN' || (S.settings.enMix === 'learning' && st === 'LEARNING');
async function enMixGlosses(w) {
  const k = wordKey(w);
  if (enMix.gloss.has(k)) return enMix.gloss.get(k);
  const p = lookupWord(w).then(info => {
    const out = new Set();
    for (const r of (info.en || []).slice(0, 3)) for (const line of DictDB.toText(r.g).split('\n'))
      for (let g of line.split(/[;；,]/)) {
        g = g.replace(/\(.*?\)|\[.*?\]/g, '').replace(/^\s*\d+[.)]\s*/, '').replace(/^(to|a|an|the)\s+/i, '').trim().toLowerCase();
        if (g && /^[a-z' -]+$/.test(g) && g.split(/\s+/).length <= 3 && !(g.split(/\s+/).length === 1 && enMixStop(g))) out.add(g);
      }
    return [...out].sort((a, b) => b.split(' ').length - a.split(' ').length);
  }).catch(() => []);
  enMix.gloss.set(k, p);
  return p;
}
async function enMixLine(i) {
  const key = enMixKey(), c = S.enCues[i];
  const a = c.start + enShift() - 0.3, b = c.end + enShift() + 0.3;
  const words = [];
  S.cues.forEach((jc, j) => {
    if (jc.end + S.offset < a || jc.start + S.offset > b || !JP.hasJapanese(jc.text)) return;
    const ws = wordsFor(j) || [], st = cueStatus(j);
    ws.forEach((w, k) => { if (isMineable(w) && st && enMixWant(st[k]) && !words.some(x => wordKey(x) === wordKey(w))) words.push(w); });
  });
  // English line as tokens: words and the text between them
  const toks = c.text.split(/([A-Za-z][A-Za-z']*)/);
  const used = new Map(); // token index → html
  for (const w of words) {
    const gl = await enMixGlosses(w);
    hit: for (const g of gl) {
      const parts = g.split(/\s+/);
      for (let t = 1; t < toks.length; t += 2) {
        if (used.has(t)) continue;
        // match the gloss word by word (the last word may be inflected: "went" = go, "cats" = cat)
        let ok = true, end = t;
        for (let q = 0; q < parts.length; q++) {
          const ti = t + q * 2; if (ti >= toks.length || used.has(ti) || (q && toks[ti - 1].trim())) { ok = false; break; }
          const lw = toks[ti].toLowerCase();
          const same = lw === parts[q] || (q === parts.length - 1 && EN.analyze(lw).some(x => x.lemma === parts[q]));
          if (!same || (parts.length === 1 && enMixStop(lw))) { ok = false; break; }
          end = ti;
        }
        if (!ok) continue;
        const furi = S.settings.enMixFuri, ja = furi === 'off' || !JP.hasKanji(w.surface) ? esc(w.surface) : JP.furiganaHTML(w);
        const orig = toks.slice(t, end + 1).join('');
        used.set(t, `<span class="en-ja${furi === 'hover' ? ' furi-hover' : ''}" title="${esc(orig)}">${ja}</span>`);
        for (let ti = t + 2; ti <= end; ti += 2) { used.set(ti, ''); toks[ti - 1] = ''; }
        break hit;
      }
    }
  }
  if (key !== enMixKey()) return;
  enMix.cache.set(i, toks.map((x, t) => used.has(t) ? used.get(t) : esc(x)).join(''));
}
// English timing is its own (per video); the top-bar offset only moves the Japanese
// Match timings: find the shift that lines up the English line starts with the Japanese ones.
// Returns { d, hits, n }: move the English by -d (or the Japanese by +d), seconds.
function timingDelta(jo = S.offset, eo = enShift()) {
  const ja = S.cues.filter(c => JP.hasJapanese(c.text)).map(c => c.start + jo);
  const en = (S.enCues || []).map(c => c.start + eo).sort((a, b) => a - b);
  if (ja.length < 3 || en.length < 3) return null;
  const near = t => { let lo = 0, hi = en.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; en[m] < t ? lo = m + 1 : hi = m; } let b = en[lo]; if (lo > 0 && Math.abs(en[lo - 1] - t) < Math.abs(b - t)) b = en[lo - 1]; return b; };
  let best = 0, bestHits = -1;
  for (let k = -300; k <= 300; k++) { const sft = k / 10; let h = 0; for (const t of ja) if (Math.abs(near(t + sft) - (t + sft)) < 0.35) h++; if (h > bestHits || (h === bestHits && Math.abs(sft) < Math.abs(best))) { bestHits = h; best = sft; } }
  const diffs = ja.map(t => near(t + best) - t).filter(x => Math.abs(x - best) < 0.6).sort((a, b) => a - b);
  const d = diffs.length ? diffs[diffs.length >> 1] : best;
  return { d: Math.round(d * 100) / 100, hits: bestHits, n: ja.length };
}
async function matchTimings(dir) {
  const r = timingDelta();
  if (!r) { toast('Load both Japanese and English subtitles first.', 'warn'); return; }
  if (r.hits < r.n * 0.3) { toast(`Couldn't find a clear match: only ${r.hits} of ${r.n} lines line up at best. They may be different cuts.`, 'warn', 6000); return; }
  if (Math.abs(r.d) < 0.05) { toast(`Already in step (${r.hits} of ${r.n} lines line up).`, 'ok'); return; }
  if (dir === 'en') await setEnShift(Math.round((enShift() - r.d) * 100) / 100);
  else { await setEnShift(enShift()); await nudge(Math.round(r.d * 100) / 100, true); }
  const sec = (dir === 'en' ? -r.d : r.d), txt = (sec > 0 ? '+' : '−') + Math.abs(sec).toFixed(2) + ' s';
  toast(`${dir === 'en' ? 'English' : 'Japanese'} moved ${txt} to match the ${dir === 'en' ? 'Japanese' : 'English'} (${r.hits} of ${r.n} lines line up).`, 'ok', 4000);
}
function enShift() { return S.enOffset != null ? S.enOffset : S.offset + (S.settings.enOffset || 0); }
async function setEnShift(v) {
  S.enOffset = Math.round(Math.max(-60, Math.min(60, v)) * 10) / 10; S.lastEn = -2; renderEnglish(true);
  if (S.videoName) { const o = (await chrome.storage.local.get('enOffsets')).enOffsets || {}; o[S.videoName] = S.enOffset; chrome.storage.local.set({ enOffsets: o }); }
}
// the English that goes with Japanese line i (any English line overlapping it in time)
function enTextFor(i) {
  const c = S.cues[i]; if (!c || !S.enCues) return '';
  const a = c.start + S.offset - enShift(), b = c.end + S.offset - enShift();
  const ov = e => Math.min(b, e.end) - Math.max(a, e.start);
  let list = S.enCues.filter(e => ov(e) > 0 && (ov(e) >= 0.35 * (e.end - e.start) || ov(e) >= 0.5 * (b - a)));
  if (!list.length) { // nothing overlaps well: the nearest English line that starts within a second
    const near = S.enCues.filter(e => Math.abs(e.start - a) < 1).sort((x, y) => Math.abs(x.start - a) - Math.abs(y.start - a))[0];
    list = near ? [near] : [];
  }
  return list.map(e => e.text).join('\n');
}
function loadSubText(txt, name) {
  loadCues(Subs.parse(txt, name), name);
}
// ---------- speaker names at the start of lines: （桐乃）…, (京介)…, 桐乃：…, ＜あやせ＞… (his ask, 0.30.4) ----------
// Found by themselves (no AI needed): a short tag at the start of a line that comes back on several lines.
// Per show: 'hide' (subtitles + cards), 'screen' (hidden on screen, kept on cards), 'show'. Settings → Subtitles sets
// what happens for a new show: ask, or always one of the three.
const SPK_RE = /^\s*(?:[（(]([^）)\n]{1,12})[）)]|[＜<]([^＞>\n]{1,12})[＞>]|【([^】\n]{1,12})】|[\[［]([^\]］\n]{1,12})[\]］]|([^\s：:「」（）()、。!?！？]{1,10})[：:]|〈([^〉\n]{1,12})〉|《([^》\n]{1,12})》|〔([^〕\n]{1,12})〕)\s*/;
const spkName = m => (m.slice(1).find(x => x != null) || '').trim();
function speakerOf(line) { const m = line.match(SPK_RE); return m ? { tag: m[0], name: spkName(m) } : null; }
// a bracketed tag anywhere in a line: （桐乃）で？ — a second speaker on the same line, or a name on its own line
const SPK_MID = /\s*(?:[（(]([^）)\n]{1,12})[）)]|[＜<]([^＞>\n]{1,12})[＞>]|【([^】\n]{1,12})】|[\[［]([^\]］\n]{1,12})[\]］]|〈([^〉\n]{1,12})〉|《([^》\n]{1,12})》|〔([^〕\n]{1,12})〕)\s*/g;
const SPK_G = 7; // capture groups in SPK_MID
const SPK_WRAP = ['（）', '＜＞', '【】', '［］', '〈〉', '《》', '〔〕'];
const lineTexts = cues => cues.flatMap(c => String(c.raw ?? c.text).split('\n'));
// every bracketed tag (and 名前： at a line start) with how often it comes and one example line
function speakerCandidates(cues) {
  const m = new Map();
  for (const l of lineTexts(cues)) {
    const add = n => { if (!n || /^[\d\s.,:：-]+$/.test(n)) return; const x = m.get(n) || { n: 0, ex: l }; x.n++; m.set(n, x); };
    const sp = speakerOf(l); if (sp && !/^[（(＜<【\[［〈《〔]/.test(sp.tag.trim())) add(sp.name);
    for (const t of l.matchAll(SPK_MID)) add(spkName(t));
  }
  return m;
}
// quick guess without AI: a tag that starts a line (or is a whole line) and comes back
function speakerScan(cues) {
  const lead = new Map(); let lines = 0;
  for (const l of lineTexts(cues)) {
    const sp = speakerOf(l); if (!sp) continue;
    lines++; lead.set(sp.name, (lead.get(sp.name) || 0) + 1);
  }
  const all = speakerCandidates(cues);
  const names = [...lead.keys()].filter(n => lead.get(n) >= 2 || (all.get(n) || { n: 0 }).n >= 2).sort((a, b) => lead.get(b) - lead.get(a));
  return lines >= 2 && names.length ? names : [];
}
function speakerStrip(cues, mode, names) {
  names = names || S.speakerNames || [];
  const join = S.settings.speakerSplit === 'join';
  for (const c of cues) {
    if (c.raw == null) c.raw = c.text;
    const sp = [], out = [];
    for (let l of String(c.raw).split('\n')) {
      const m = speakerOf(l);
      if (m && names.includes(m.name)) { sp.push(m.tag.trim()); l = l.slice(m.tag.length); }
      // names later in the line: split there, so each speaker gets their own line (or keep one line)
      const parts = l.split(SPK_MID), keep = [];
      let cur = parts[0];
      for (let k = 1; k < parts.length; k += SPK_G + 1) {
        const g = parts.slice(k, k + SPK_G), gi = g.findIndex(x => x != null), name = (g[gi] || '').trim(), next = parts[k + SPK_G] ?? '';
        if (names.includes(name)) { sp.push(SPK_WRAP[gi][0] + name + SPK_WRAP[gi][1]); if (cur.trim()) keep.push(cur.trim()); cur = next; }
        else cur += SPK_WRAP[gi][0] + g[gi] + SPK_WRAP[gi][1] + next;
      }
      if (cur.trim()) keep.push(cur.trim());
      if (mode !== 'show') for (let q = 0; q < keep.length; q++) keep[q] = dropOrphanBrackets(keep[q]);
      for (let q = keep.length - 1; q >= 0; q--) if (!keep[q]) keep.splice(q, 1);
      if (join) { if (keep.length) out.push(keep.join(' ')); } else out.push(...keep);
    }
    c.speaker = sp.length ? sp : null;
    const cleaned = out.join('\n');
    c.text = mode === 'show' || (!sp.length && cleaned === String(c.raw)) ? c.raw : cleaned;
  }
}
// a ）at the start or （ at the end with no partner: what's left of a name the subtitles split oddly (his screenshot: ）京ちゃんに…)
const BR_PAIRS = { '（': '）', '(': ')', '＜': '＞', '<': '>', '【': '】', '［': '］', '[': ']', '〈': '〉', '《': '》', '〔': '〕' };
const BR_CLOSE = Object.fromEntries(Object.entries(BR_PAIRS).map(([a, b]) => [b, a]));
function dropOrphanBrackets(l) {
  let t = String(l).trim();
  for (;;) { // leading closer whose opener is not before it
    const c = t[0]; if (!(c in BR_CLOSE)) break; t = t.slice(1).trim();
  }
  for (;;) { // trailing opener never closed
    const c = t[t.length - 1]; if (!(c in BR_PAIRS)) break; t = t.slice(0, -1).trim();
  }
  // an opener with a short name and no closer at the end of the line: 「…（麻奈実」
  t = t.replace(/[（(＜【［〈《〔][^）)＞】］〉》〕\s]{1,12}$/, m => (S.speakerNames || []).includes(m.slice(1)) ? '' : m).trim();
  t = t.replace(/^[^（(＜【［〈《〔\s]{1,12}[）)＞】］〉》〕]\s*/, m => (S.speakerNames || []).includes(m.replace(/[）)＞】］〉》〕\s]+$/, '')) ? '' : m);
  return t;
}
// AI: which of the bracketed tags are people's names (who's talking)? Asked once per show, only for tags not asked before.
async function speakerAI(cues, force) {
  if (S.settings.aiMode === 'off' || S.settings.speakerAI === false && !force) return null;
  const cand = speakerCandidates(cues); if (!cand.size) return null;
  const key = showKey(), all = (await chrome.storage.local.get('speakerAI')).speakerAI || {}, mem = all[key] || { asked: [], names: [] };
  const ask = [...cand.keys()].filter(n => force || !mem.asked.includes(n)).slice(0, 150);
  if (ask.length) {
    const list = ask.map((n, i) => `${i + 1}. ${n}　(e.g. ${cand.get(n).ex.slice(0, 40)})`).join('\n');
    const r = await AI.ask(`These are short texts in brackets (or before a colon) from Japanese subtitles of one show ("${key}"). Some are the NAME of who is speaking (a character's name, nickname or role like 母, 店員, 男子生徒A); others are sound effects, notes, readings or parts of the dialogue. Pick only the ones that tell who is speaking.\n\n${list}\n\nReply with JSON only: {"speakers":[<numbers>]}`, { json: true });
    const picked = ((r && r.speakers) || []).map(x => ask[+x - 1]).filter(Boolean);
    mem.asked = [...new Set([...mem.asked, ...ask])].slice(-1000);
    mem.names = [...new Set([...(force ? mem.names.filter(n => !ask.includes(n)) : mem.names), ...picked])];
    all[key] = mem; await chrome.storage.local.set({ speakerAI: all });
  }
  return mem.names.filter(n => cand.has(n));
}
// one setting for every show (his choice, 0.30.5: no question): Settings → Subtitles and Subs ▾
function speakerPref() { return ['hide', 'screen', 'show'].includes(S.settings.speakerTags) ? S.settings.speakerTags : 'hide'; }
async function speakerSetup(cues, quiet, force) {
  S.speakerNames = speakerScan(cues);
  S.speakerMode = S.speakerNames.length ? speakerPref() : null;
  if (S.speakerMode) setSpeakerMode(S.speakerMode, false);
  // then ask AI which bracketed tags are names (cached per show), and hide those too
  try {
    const ai = await speakerAI(cues, force);
    if (S.cues !== cues) return;
    if (ai && ai.length) {
      const names = [...new Set([...S.speakerNames, ...ai])];
      if (names.length !== S.speakerNames.length || force) { S.speakerNames = names; S.speakerMode = speakerPref(); await setSpeakerMode(S.speakerMode, false); }
    }
    if (force) toast(S.speakerNames.length ? `Speaker names: ${S.speakerNames.join(', ')}` : 'No speaker names found in these subtitles.', 'ok', 5000);
  } catch (e) { console.warn('speaker AI', e); if (force) toast('Could not ask AI: ' + e.message, 'err'); }
}
async function setSpeakerMode(mode, remember) {
  S.speakerMode = mode;
  if (remember === 'split') { S.settings.speakerSplit = mode; saveSettings(); mode = S.speakerMode || speakerPref(); S.speakerMode = mode; }
  else if (remember) { S.settings.speakerTags = mode; saveSettings(); }
  const before = S.cues.map(c => c.text).join('\u0001');
  speakerStrip(S.cues, mode); if (S.enCues) speakerStrip(S.enCues, mode);
  S.lastEn = -2; renderEnglish(true);
  if (S.cues.map(c => c.text).join('\u0001') === before) return;
  S.words.clear(); S.lastActive = -2; S.mine = null;
  analyzeEpisode(); renderTranscript(); renderSubtitle(true);
  if (S.tab && S.tab !== 'transcript') PANELS[S.tab]();
}
// the Japanese subtitles belonged to another video: clear them
function clearJa() {
  if (S.scene) exitScene();
  S.cues = []; S.words.clear(); S.subName = ''; S.subFor = null; S.mine = null; S.lastActive = -2;
  updateNames(); updateCompChip(); renderTranscript(); renderSubtitle(true);
  if (S.tab && S.tab !== 'transcript') PANELS[S.tab]();
  clipsFollow();
}
function loadCues(cues, name, quiet) {
  if (!cues.length) { toast('No subtitle lines found in ' + name, 'err'); return; }
  if (S.scene) { S.scene = null; renderSceneBar(); document.body.classList.remove('subs-hidden'); }
  S.cues = cues; S.words.clear(); S.subName = name; S.lastActive = -2; S.primeMax = -1; S.primeBack = null; S.mineSeen = null;
  speakerSetup(cues, quiet);
  updateNames();
  analyzeEpisode();
  renderTranscript();
  renderSubtitle(true);
  loadQueue().then(() => S.tab === 'queue' && renderQueue());
  Library.remember(S.subName, S.cues).catch(() => {});
  S.subFor = S.videoName || null;
  if (S.videoName) subMemSet({ jp: name });
  if (S.tab && S.tab !== 'transcript') PANELS[S.tab]();
  clipsFollow();
  if (!quiet) toast(`Loaded ${cues.length} subtitle lines`, 'ok', 2500);
}
// ---------- MKV: embedded subtitles + codec check ----------
const AUDIO_OK = /^A_(AAC|OPUS|VORBIS|FLAC|MPEG\/L3|MPEG\/L2|PCM)/;
const VIDEO_OK = /^V_(MPEG4\/ISO\/AVC|VP8|VP9|AV1|MPEGH\/ISO\/HEVC)/;
function ffmpegCmd(name, fixVideo, fixAudio) {
  return `ffmpeg -i "${name}" -map 0 -c:v ${fixVideo ? 'libx264 -crf 20' : 'copy'} -c:a ${fixAudio ? 'aac -b:a 192k' : 'copy'} -c:s copy "${name.replace(/\.[^.]+$/, '')}.fixed.mkv"`;
}
function codecToast(msg, cmd) {
  toast(msg, 'err', 0, [['Copy ffmpeg command', () => navigator.clipboard.writeText(cmd).then(() => toast('Command copied. Run it in Terminal, then open the .fixed.mkv', 'ok', 4000))], ['Dismiss', () => {}]]);
}
async function inspectMkv(file) {
  let info;
  try { info = await MKV.probe(file); } catch (e) { return; }
  const v = info.tracks.find(t => t.kind === 'video'), a = info.tracks.filter(t => t.kind === 'audio');
  const audioPick = a.length > 1 ? await setupAudioTracks(file, a) : a[0];
  const badAudio = !!audioPick && !AUDIO_OK.test(audioPick.codec);
  const badVideo = !!v && !VIDEO_OK.test(v.codec);
  S.mkvBadCodec = badAudio || badVideo;
  if (S.mkvBadCodec) {
    const what = [badVideo && `video (${v.codec.replace(/^V_/, '')})`, badAudio && `audio (${audioPick.codec.replace(/^A_/, '')})`].filter(Boolean).join(' and ');
    codecToast(`Chrome can't play this file's ${what}.${badAudio && !badVideo ? ' The video would play silently and cards would have no audio.' : ''} Convert it once with ffmpeg (copies everything else as is).`, ffmpegCmd(file.name, badVideo, badAudio));
  }
  S.embedded = info.tracks.filter(t => t.kind === 'subtitle');
}
async function loadEmbedded(file, num, asEnglish, quiet) {
  const t = toast('Reading embedded subtitles… 0%', '', 0);
  try {
    const { track, cues } = await MKV.extractSubs(file, num, f => t.textContent = `Reading embedded subtitles… ${Math.round(f * 100)}%`);
    t.remove();
    if (!cues.length) { toast('That subtitle track is empty.', 'err'); return; }
    const nm = `${file.name} [${[track.language, track.name].filter(Boolean).join(' ') || 'track ' + num}]`;
    if (asEnglish) return loadEnglish(Subs.parse(MKV.toSRT(cues), 'x.srt'), nm, quiet);
    loadCues(Subs.parse(MKV.toSRT(cues), 'x.srt'), nm, quiet);
  } catch (e) { t.remove(); toast('Could not read embedded subtitles: ' + e.message, 'err', 8000); }
}
// ---------- MKV: choose the audio track ----------
const langName = l => ({ jpn: 'Japanese', ja: 'Japanese', eng: 'English', en: 'English', und: '' })[String(l).toLowerCase()] ?? l;
async function setupAudioTracks(file, tracks) {
  const sel = $('#audioTrack');
  const saved = (await chrome.storage.local.get('audioPicks')).audioPicks || {};
  const ok = t => AUDIO_OK.test(t.codec);
  const pick = tracks.find(t => t.number === saved[file.name]) ||
    tracks.find(t => MKV.isJapanese(t) && ok(t)) || tracks.find(t => t.isDefault && ok(t)) || tracks.find(ok) || tracks[0];
  sel.innerHTML = tracks.map((t, k) => `<option value="${t.number}"${ok(t) ? '' : ' disabled'}>🔊 ${esc([langName(t.language), t.name].filter(Boolean).join(' · ') || 'Audio ' + (k + 1))}${ok(t) ? '' : ` (${t.codec.replace(/^A_/, '')}: Chrome can't play)`}</option>`).join('');
  sel.value = pick.number; sel.hidden = false;
  await useAudioTrack(file, pick.number, true);
  return pick;
}
async function useAudioTrack(file, num, first) {
  const blob = await MKV.onlyAudio(file, num).catch(() => file);
  if (S.videoFile !== file) return;
  S.mediaBlob = blob; S.audioPick = num;
  if (blob === file && first) return;
  const t = video.currentTime, paused = video.paused;
  if (S.videoUrl) URL.revokeObjectURL(S.videoUrl);
  S.videoUrl = URL.createObjectURL(blob);
  video.src = S.videoUrl;
  await new Promise(r => video.addEventListener('loadedmetadata', r, { once: true }));
  video.currentTime = t;
  if (!paused) video.play().catch(() => {});
}
$('#audioTrack').onchange = async e => {
  if (!S.videoFile) return;
  const num = +e.target.value;
  await useAudioTrack(S.videoFile, num);
  const o = (await chrome.storage.local.get('audioPicks')).audioPicks || {}; o[S.videoFile.name] = num;
  const keys = Object.keys(o); if (keys.length > 300) delete o[keys[0]];
  chrome.storage.local.set({ audioPicks: o });
  toast('Audio: ' + e.target.selectedOptions[0].textContent.replace('🔊 ', ''), 'ok', 2000);
};
video.addEventListener('error', async () => {
  await S.mkvProbe;
  if (S.mkvBadCodec) return; // already explained
  const m = (video.error && video.error.message) || 'unsupported format';
  codecToast(`Chrome can't play this video (${m}). Convert it once with ffmpeg:`, ffmpegCmd(S.videoName, true, true));
});

function updateNames() {
  $('#names').textContent = [S.videoName, S.subName, S.enName && 'EN: ' + S.enName].filter(Boolean).join('  ·  ');
}
// Video and subtitle files can be opened together (pick several, or drop them); Japanese vs English is detected
async function handleFiles(files) {
  const vids = files.filter(f => f.type.startsWith('video/') || /\.(mkv|mp4|webm|mov|m4v)$/i.test(f.name));
  const subs = files.filter(f => /\.(srt|ass|ssa|vtt|txt)$/i.test(f.name));
  if (vids.length) { const v = vids.find(v => subs.some(s => baseName(s.name) === baseName(v.name))) || vids[0]; S.skipAuto = subs.length > 0; openVideo(v); if (subs.length) await S.mkvProbe; }
  for (const f of subs) await openSubs(f);
}
$('#pickVideo').onchange = e => { handleFiles([...e.target.files]); e.target.value = ''; };
$('#pickSubs').onchange = e => e.target.files[0] && openSubs(e.target.files[0]);
$('#pickSubsEn').onchange = e => { e.target.files[0] && openSubs(e.target.files[0], true); e.target.value = ''; };
const stage = $('#stage');
['dragenter', 'dragover'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); stage.classList.add('drag'); }));
['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop' || !e.relatedTarget) stage.classList.remove('drag'); }));
document.addEventListener('drop', e => handleFiles([...e.dataTransfer.files]));

// ---------- offset ----------
function showOffset() { S.lastActive = -2; renderSubtitle(true); }
async function nudge(d, quiet) {
  S.offset = Math.round((S.offset + d) * 10) / 10; showOffset();
  if (!quiet) toast('Japanese timing ' + (S.offset >= 0 ? '+' : '') + S.offset.toFixed(1) + ' s', 'info', 1200);
  if (S.videoName) { const o = (await chrome.storage.local.get('offsets')).offsets || {}; o[S.videoName] = S.offset; chrome.storage.local.set({ offsets: o }); }
}
$('#barShow').onclick = () => { S.settings.hideBar = false; saveSettings(); };
const subTime = () => video.currentTime - S.offset;
const cueStartVideo = c => c.start + S.offset;
// Play one line, then pause on it so the subtitle stays on screen.
function playLineOnce(i) {
  if (i < 0 || i >= S.cues.length) return;
  seekCue(i);
  S.stopAt = stopPoint(i);
}
// 0.33.2 (his ask): stopping at a line's end can let the audio run on a little (Settings → Player, "stopPad" ms, default 0)
// so it doesn't cut off abruptly; never into the next line. The subtitle stays up meanwhile, and after the pause the
// video steps back onto the line so it's still on screen.
function stopPoint(i, extra) {
  const c = S.cues[i], end = c.end + S.offset - 0.04, next = S.cues[i + 1];
  let t = end + Math.max(0, +S.settings.stopPad || 0) / 1000;
  if (next) t = Math.min(t, next.start + S.offset - 0.05);
  return { i, t: Math.max(end, t), back: end, ...(extra || {}) };
}

// ---------- subtitle + transcript ----------
function activeCue() {
  const t = subTime();
  // while a stop lets the audio run past the line's end, its subtitle stays up
  if (S.stopAt && S.stopAt.back != null && t + S.offset > S.stopAt.back - 0.5 && t + S.offset < S.stopAt.t + 0.5) return S.stopAt.i;
  const i = Subs.activeIndex(S.cues, t);
  if (i < 0) return -1;
  return t <= S.cues[i].end ? i : -1;
}
function renderSubtitle(force) {
  if (!S.cues.length) { $('#subLine').innerHTML = ''; return; }
  const i = activeCue();
  if (!force && i === S.lastActive) return;
  if (S.hover && !force && i !== S.lastActive && $('#subLine').matches(':hover')) return; // keep line while hovering
  S.lastActive = i;
  $('#subLine').innerHTML = i >= 0 ? wordSpans(i, S.settings.pitchColors === 'all') : '';
  highlightTranscript(i);
}
// top bar: share of this video's words you know, and lines you should be able to read
function updateCompChip() {
  const el = $('#compChip'); if (!el) return;
  const m = S.mine;
  if (!m || !m.total) { el.hidden = true; return; }
  const pct = Math.round(100 * (m.known + m.learning) / m.total);
  const kp = Math.round(100 * m.known / m.total);
  el.hidden = false;
  el.className = 'comp ' + (pct >= 90 ? 'g' : pct >= 80 ? 'y' : 'r');
  el.innerHTML = `<b>${pct}%</b><span class="cw"> words</span> · <b>${m.knownLines.size}</b>/${m.spoken}<span class="cw"> lines</span>`;
  el.title = `Words in this video (counting each time it's said, particles left out):\n` +
    `  known ${kp}%, learning ${pct - kp}%, new ${100 - pct}%\n` +
    `Lines where every word is known or learning: ${m.knownLines.size} of ${m.spoken}\n` +
    `i+1 lines (one new word): ${m.i1.size}\nClick to list the lines you should know and test yourself.`;
}
function lineFilter() { return S.settings.lineFilter || 'all'; }
// transcript search: the Japanese, its reading in kana, or the English line
function lineMatches(i, q) {
  if (!q) return true;
  const c = S.cues[i]; if (!c) return false;
  if (c.text.includes(q)) return true;
  const h = JP.kataToHira(q);
  const ws = wordsFor(i); if (ws && ws.map(w => JP.kataToHira(w.reading || w.surface)).join('').includes(h)) return true;
  const en = enTextFor(i); return !!en && en.toLowerCase().includes(q.toLowerCase());
}
function lineKept(i) {
  const f = lineFilter(), m = S.mine, q = (S.txQuery || '').trim();
  const ok = f === 'all' || (m && (f === 'known' ? m.knownLines : f === 'learning' ? m.learnLines : f === 'anki' ? m.ankiLines : m.i1).has(i));
  return !!ok && lineMatches(i, q);
}
function applyLineFilter() {
  const f = lineFilter(), box = $('#transcript'), m = S.mine, q = (S.txQuery || '').trim();
  $('#lineFilter').value = f;
  box.classList.toggle('filtered', f !== 'all' || !!q);
  box.classList.toggle('testing', f === 'known' && !!S.settings.lineTest);
  $('#lineTestWrap').hidden = f !== 'known';
  $('#runWrap').hidden = f === 'all' && !q;
  if (S.run && (S.run.filter !== f || S.run.q !== q)) endRun();
  $('#lineTest').checked = !!S.settings.lineTest;
  box.querySelectorAll('.cue').forEach(el => {
    el.classList.toggle('keep', lineKept(+el.dataset.i));
  });
  let note = box.querySelector('.filter-note');
  if (f === 'all' && !q) { note?.remove(); return; }
  if (!note) { note = document.createElement('div'); note.className = 'filter-note'; box.prepend(note); }
  const hits = q ? box.querySelectorAll('.cue.keep').length : 0;
  const pl = n => `${n} line${n === 1 ? '' : 's'}`;
  note.textContent = q ? `${pl(hits)} with “${q}”${({ known: ' (known lines)', i1: ' (i+1 lines)', learning: ' (learning words)', anki: ' (words in Anki)' })[f] || ''}.`
    : !m ? 'Sync Migaku (or Anki) first so I know which words you know.'
    : f === 'known' ? `${m.knownLines.size} lines where you know every word.${S.settings.lineTest ? ' Read each one, then click Check to see the English.' : ''}`
    : f === 'learning' ? `${pl(m.learnLines.size)} with a word you're learning (blue underline).`
    : f === 'anki' ? (Migaku.ankiMeta ? `${pl(m.ankiLines.size)} with a word that has an Anki card.` : 'Sync Anki first (Settings → Migaku / Anki) so I know which words have cards.')
    : `${m.i1.size} lines with exactly one new word.`;
}
// ---------- play in a row: the known / i+1 lines of the transcript, one after another ----------
// Each line plays once (or runRepeat times), pauses runGap s on its subtitle, then the next starts.
// Jumping anywhere yourself (click a line, arrows, scrub bar) or changing the filter stops it.
function runList() {
  const f = lineFilter(), q = (S.txQuery || '').trim();
  if (f === 'all' && !q) return [];
  return S.cues.map((c, i) => i).filter(lineKept);
}
function startRun() {
  const list = runList();
  if (!list.length) { toast(S.mine ? 'No lines in this list' : 'Sync Migaku (or Anki) first', 'info'); return; }
  // start at the picked line if it's in the list, else at the first line from where the video is
  const t = subTime(), pick = S.pick && S.pick.cue;
  let k = pick != null ? list.indexOf(pick) : -1;
  if (k < 0) k = list.findIndex(i => S.cues[i].end > t + 0.1);
  if (k < 0) k = 0;
  S.run = { list, k, rep: 0, filter: lineFilter(), q: (S.txQuery || '').trim(), timer: null, waiting: false };
  runPlay();
}
function runPlay() {
  const r = S.run; if (!r) return;
  const i = r.list[r.k];
  r.waiting = false; S.runSeekAt = performance.now();
  playLineOnce(i);
  if (S.stopAt) S.stopAt.run = true;
  runShow();
}
// called by loop() when a line played by the run reaches its end
function runLineDone() {
  const r = S.run; if (!r) return;
  r.last = r.list[r.k];
  if (++r.rep >= Math.max(1, +S.settings.runRepeat || 1)) {
    r.rep = 0;
    if (++r.k >= r.list.length) {
      if (!S.settings.runLoop) { toast(`Played ${r.list.length} line${r.list.length > 1 ? 's' : ''}`, 'info'); endRun(); return; }
      r.list = runList(); r.k = 0;
      if (!r.list.length) { endRun(); return; }
    }
  }
  r.waiting = true; runShow();
  r.timer = setTimeout(() => { if (S.run === r && r.waiting) runPlay(); }, Math.max(0, +S.settings.runGap || 0) * 1000);
}
function endRun() {
  if (!S.run) return;
  clearTimeout(S.run.timer);
  if (S.stopAt && S.stopAt.run) S.stopAt.run = false; // the line playing now still stops at its end
  S.run = null; runShow();
}
function runShow() {
  const b = $('#runBtn'), r = S.run;
  b.classList.toggle('on', !!r);
  b.textContent = r ? `■ Stop · ${r.k + 1}/${r.list.length}` : '▶ Play in a row';
}
$('#runBtn').onclick = () => S.run ? endRun() : startRun();
// the same options sit in Settings → Player
function fillRunOpts() {
  document.querySelectorAll('[data-run]').forEach(el => {
    const v = S.settings[el.dataset.run];
    el.type === 'checkbox' ? el.checked = !!v : el.value = v;
  });
}
$('#runOpts').addEventListener('toggle', () => { if ($('#runOpts').open) fillRunOpts(); });
document.querySelectorAll('[data-run]').forEach(el => el.addEventListener('change', () => {
  S.settings[el.dataset.run] = el.type === 'checkbox' ? el.checked : +el.value; saveSettings();
}));
document.addEventListener('click', e => { if ($('#runOpts').open && !e.target.closest('#runOpts')) $('#runOpts').open = false; });
// you pressed play (Space) during the pause between lines: go on to the next line now
video.addEventListener('play', () => { if (S.run && S.run.waiting) { clearTimeout(S.run.timer); runPlay(); } });
// you jumped somewhere yourself: stop
video.addEventListener('seeking', () => {
  const r = S.run; if (!r) return;
  const t = subTime(), near = i => { const c = S.cues[i]; return c && t >= c.start - 0.4 && t <= c.end + 0.4; };
  if (near(r.list[r.k]) || near(r.last)) return; // our own seek to the run's line, or the step back onto the line just played
  endRun();
});
function setLineFilter(f) {
  S.settings.lineFilter = f; saveSettings();
  if (S.tab !== 'transcript') showTab('transcript');
  if (!S.settings.showTranscript) toggleTranscript();
  applyLineFilter();
}
function lineCheck(i, el) {
  const en = enTextFor(i) || (S.aiCache.get(S.cues[i].text) || {}).translation || '';
  let box = el.querySelector('.check-en');
  if (box) { box.remove(); return; }
  box = document.createElement('div'); box.className = 'check-en';
  box.innerHTML = en ? esc(en).replace(/\n/g, '<br>')
    : 'No English for this line. <button type="button" class="linkish" data-bd>Break it down (B)</button>';
  el.querySelector('.tx').after(box);
}
function renderTranscript() {
  const box = $('#transcript');
  box.innerHTML = S.cues.map((c, i) =>
    `<div class="cue${S.mine && S.mine.i1.has(i) ? ' i1' : ''}${S.mine && S.mine.knownLines.has(i) ? ' kn' : ''}${S.aiCache.has(c.text) ? ' has-bd' : ''}" data-i="${i}"><time>${fmt(c.start)}</time><div class="tx" data-i="${i}">${esc(c.text)}</div><button type="button" class="check-btn" title="Show the English for this line">Check</button></div>`).join('');
  // tokenise lazily as rows scroll into view
  const io = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const tx = en.target.querySelector('.tx');
      if (tx && !tx.dataset.tok && S.tokenizer) { tx.innerHTML = wordSpans(+tx.dataset.i, S.settings.pitchColors === 'all'); tx.dataset.tok = 1; }
    }
  }, { root: box, rootMargin: '200px' });
  box.querySelectorAll('.cue').forEach(el => io.observe(el));
  S.transcriptIO = io;
  applySceneToTranscript();
  applyLineFilter();
}
// Always highlight something: the line being said, or between lines the one just said. When that line isn't in the list
// (a filter, a search, a scene), the nearest line shown before it, else the first one after (0.62.1, his ask)
function rowShown(el) {
  const b = $('#transcript').classList;
  return !(b.contains('filtered') && !el.classList.contains('keep')) && !(b.contains('scene-only') && el.classList.contains('out'));
}
function highlightTranscript(i) {
  const box = $('#transcript');
  const said = i;
  if (i < 0) i = S.cues.length ? Math.max(0, Subs.activeIndex(S.cues, subTime())) : -1;
  const at = i >= 0 && box.querySelector(`.cue[data-i="${i}"]`);
  if (at && !rowShown(at)) {
    let t = at; while (t && !(t.classList.contains('cue') && rowShown(t))) t = t.previousElementSibling;
    if (!t) { t = at; while (t && !(t.classList.contains('cue') && rowShown(t))) t = t.nextElementSibling; }
    i = t ? +t.dataset.i : -1;
  }
  const gap = said !== i; // gap = shown as "you are here", not being said right now
  const old = box.querySelector('.cue.active');
  if (old && +old.dataset.i === i) { old.classList.toggle('gap', gap); return; }
  old?.classList.remove('active', 'gap');
  if (i < 0) return;
  const el = box.querySelector(`.cue[data-i="${i}"]`);
  if (!el) return;
  el.classList.add('active'); el.classList.toggle('gap', gap);
  if (S.sync !== false) syncScroll(el);
}
$('#lineFilter').onchange = e => setLineFilter(e.target.value);
// search as you type (all local, nothing is sent anywhere); Esc clears
$('#txSearch').addEventListener('input', e => { clearTimeout(S.txT); S.txT = setTimeout(() => { S.txQuery = e.target.value; applyLineFilter(); }, 120); });
$('#txSearch').addEventListener('keydown', e => {
  e.stopPropagation(); // typing here never fires hotkeys
  if (e.key === 'Escape') { e.target.value = ''; S.txQuery = ''; applyLineFilter(); e.target.blur(); }
  if (e.key === 'Enter') { const el = $('#transcript .cue.keep'); if (el) { el.scrollIntoView({ block: 'center' }); playLineOnce(+el.dataset.i); } }
});
$('#lineTest').onchange = e => { S.settings.lineTest = e.target.checked; saveSettings(); applyLineFilter(); };
$('#compChip').onclick = () => setLineFilter(lineFilter() === 'known' ? 'all' : 'known');
$('#transcript').addEventListener('click', e => {
  const chk = e.target.closest('.check-btn');
  if (chk) { e.stopPropagation(); const c = chk.closest('.cue'); lineCheck(+c.dataset.i, c); return; }
  if (e.target.closest('[data-bd]')) { e.stopPropagation(); openBreakdown(+e.target.closest('.cue').dataset.i); return; }
  if (e.target.closest('.check-en')) return;
  if (e.target.closest('.w')) return;
  const c = e.target.closest('.cue'); if (!c || S.dragJustMade) return;
  S.settings.transcriptClick === 'continue' ? seekCue(+c.dataset.i) : playLineOnce(+c.dataset.i);
});
function fmt(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${m}:${String(s).padStart(2, '0')}`; }
function seekCue(i, play = true) {
  if (i < 0 || i >= S.cues.length) return;
  S.stopAt = null;
  // start padding (his ask, 0.33.2): begin a little before the line; never before the previous line ends
  const prev = S.cues[i - 1], pad = Math.max(0.05, (+S.settings.startPad || 0) / 1000);
  video.currentTime = Math.max(0, cueStartVideo(S.cues[i]) - pad, prev ? Math.min(cueStartVideo(S.cues[i]) - 0.05, prev.end + S.offset + 0.02) : 0);
  if (play) video.play().catch(() => {});
}

// pause at S.stopAt (end of a line). Checked every frame and also on a 40 ms timer, so a slow frame can't run past it.
function checkStopAt() {
  if (!S.stopAt || video.paused || video.currentTime < S.stopAt.t) return;
  if (S.stopAt.user && video.seeking) return; // you're jumping: the seeking listener below decides
  const run = S.stopAt.run;
  if (run) S.runSeekAt = performance.now();
  video.pause();
  video.currentTime = Math.max(cueStartVideo(S.cues[S.stopAt.i]), S.stopAt.back ?? S.stopAt.t);
  if (S.stopAt.user) S.stopDone = S.stopAt.i;
  if (!run && mineStops(S.stopAt.i)) { holdLine(S.stopAt.i); (S.mineSeen = S.mineSeen || new Set()).add(S.stopAt.i); if (S.stopAt.user) minePopup(S.stopAt.i); }
  S.stopAt = null;
  if (run) runLineDone();
}
setInterval(() => { if (S.cues.length) { stopModeArm(); checkStopAt(); skipTick(); mineBack(); } }, 40);
function loop() {
  if (S.cues.length) {
    if (S.stopAt && video.currentTime < cueStartVideo(S.cues[S.stopAt.i]) - 0.5) S.stopAt = null; // user jumped away
    checkStopAt();
    stopModeArm();
    sceneTick();
    skipTick();
    primeTick();
    renderSubtitle(false);
    renderEnglish(false);
    if (++S.hlTick % 10 === 0) highlightTranscript(activeCue()); // also catches seeks between lines
    const now = performance.now();
    if (!video.paused && S.lastTick) { S.watchAcc = (S.watchAcc || 0) + (now - S.lastTick) / 1000; if (S.watchAcc > 30) { logStat('watchSec', Math.round(S.watchAcc)); S.watchAcc = 0; saveProgress(); } }
    S.lastTick = now;
    if (!video.paused && now - (S.posAt || 0) > 5000) { S.posAt = now; savePos(); }
    if (S.shadow && !video.paused && !S.shadowBusy) {
      // stop right at the end of the line, while its subtitle is still on screen
      // (if a frame was missed and the line already ended, step back into it)
      const a = activeCue(), last = S.shadowLast;
      if (a >= 0 && a !== S.shadowDone && video.currentTime >= S.cues[a].end + S.offset - 0.08) { S.shadowDone = a; shadowTurn(a); }
      else if (last != null && last !== a && last !== S.shadowDone && video.currentTime > S.cues[last].end + S.offset && video.currentTime - (S.cues[last].end + S.offset) < 1.5) { S.shadowDone = last; shadowTurn(last); }
      if (!S.shadowBusy) S.shadowLast = a >= 0 ? a : S.shadowLast;
    }
    if (S.settings.autoPause && !video.paused) {
      const i = activeCue();
      if (i >= 0) S.autoPauseAt = i;
      else if (S.autoPauseAt != null) { video.pause(); S.autoPauseAt = null; }
    }
  }
  requestAnimationFrame(loop);
}

// ---------- hover + popup ----------
function wordAt(el) {
  const c = +el.dataset.c, k = +el.dataset.w;
  const w = (wordsFor(c) || [])[k];
  return w ? { cue: c, idx: k, w, el } : null;
}
document.addEventListener('mouseover', e => {
  const el = e.target.closest('.w');
  if (!el) return;
  const h = wordAt(el);
  if (!h) return;
  document.querySelectorAll('.w.hover').forEach(x => x.classList.remove('hover'));
  el.classList.add('hover');
  S.hover = h;
  if (QT.open && QT.word === h.cue + ':' + h.idx) return; // reading its quick translation: a small move on the same word doesn't bring the pop-up back
  if (S.settings.pauseOnHover && el.closest('#subLine') && !video.paused) { video.pause(); S.resumeOnLeave = true; $('#subLine').classList.add('paused-hover'); }
  clearTimeout(S.hoverTimer);
  // the pop-up waits until you've stayed on the word (Settings → Player: pop-up delay); once it's open, moving to another word switches quickly
  const wait = popupOpen() ? 110 : Math.max(0, +S.settings.popupDelay || 0) * 1000 || 110;
  if (h.w.isContent) S.hoverTimer = setTimeout(() => { if (S.hover === h && (h.el.matches(':hover') || popupOpen())) { S.popupWait = false; showPopup(h); } }, wait);
  // Shift+V: a word with no pop-up (は, だ…) shows the line's English in the small box
  else if (S.settings.autoTr && el.closest('#subLine, #transcript')) S.hoverTimer = setTimeout(() => { if (S.hover === h && h.el.matches(':hover') && !popupOpen() && !QT.open) quickLine(h, true); }, wait);
});
document.addEventListener('mouseout', e => {
  const el = e.target.closest('.w');
  if (el && !el.contains(e.relatedTarget)) clearTimeout(S.hoverTimer);
});
// The pop-up stays open when the mouse leaves the word, so you can reach 🔊 and the buttons.
// It closes when you click the word again, click the video (or anywhere else), or press Esc, and (0.67.0, his ask)
// by itself once the mouse has been off both the word and the pop-up for popupAway seconds (popupClose 'click' = never by itself).
const popupOpen = () => !$('#popup').hidden;
function mouseOnPopup() {
  if ($('#popup').matches(':hover')) return true;
  const w = document.querySelector('.w:hover'), p = S.popupWord;
  return !!(w && p && +w.dataset.c === p.cue && +w.dataset.w === p.idx);
}
let popupAwayAt = 0; // when the mouse left; 0 = it's on the word or the pop-up
setInterval(() => {
  if (!popupOpen() || S.settings.popupClose === 'click' || document.querySelector('dialog[open]')) { popupAwayAt = 0; return; }
  if (mouseOnPopup()) { popupAwayAt = 0; S.popupWait = false; return; }
  if (S.popupWait) return; // opened by itself (prime + i+1): stays until the mouse has been on it
  const now = performance.now();
  if (!popupAwayAt) popupAwayAt = now;
  else if (now - popupAwayAt >= Math.max(0, +S.settings.popupAway || 0) * 1000) closePopup(document.hasFocus() && !S.modeStop); // the video stays paused when you're in another window (Anki), or when a mode (Shift+M, prime + i+1) stopped it: you press play
}, 100);
$('#subLine').addEventListener('mouseleave', e => {
  if (popupOpen() || $('#popup').contains(e.relatedTarget)) return; // keep the video paused while the pop-up is up
  leaveSubs();
});
function leaveSubs() {
  $('#subLine').classList.remove('paused-hover');
  if (S.resumeOnLeave && !popupOpen() && !S.modeStop) { S.resumeOnLeave = false; video.play().catch(() => {}); }
}
function closePopup(resume) {
  hidePopup();
  clearTimeout(S.hoverTimer);
  $('#subLine').classList.remove('paused-hover');
  if (resume && S.resumeOnLeave && !$('#subLine').matches(':hover')) { S.resumeOnLeave = false; video.play().catch(() => {}); }
  else if (!resume) S.resumeOnLeave = false;
}
document.addEventListener('mousedown', e => {
  if (!popupOpen() || e.button !== 0) return;
  if (e.target.closest('#popup')) return;
  const w = e.target.closest('.w');
  if (w) {
    const p = S.popupWord;
    if (p && +w.dataset.c === p.cue && +w.dataset.w === p.idx) { closePopup(true); S.swallowClick = true; } // same word again: close
    return; // another word: its pop-up opens on hover
  }
  const onStage = !!e.target.closest('#stage');
  closePopup(onStage);
  if (onStage) S.swallowClick = true; // this click only closes the pop-up
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && popupOpen()) closePopup(true); });
function hidePopup() { $('#popup').hidden = true; popupAwayAt = 0; S.popupWait = false; S.popupWord = null; S.hover = null; document.querySelectorAll('.w.hover').forEach(x => x.classList.remove('hover')); }

function candidates(w) {
  const c = [w.base, w.surface];
  if (w.tokens.length > 1) c.push(w.tokens[0].surface_form);
  c.push(JP.kataToHira(w.reading));
  return [...new Set(c.filter(Boolean))];
}

async function lookupWord(w) {
  if (w.fix) { // your own fix: show it first, plus any dictionary entries for the same spelling
    const rows = w.fix.kind === 'name' ? [] : await DictDB.lookup([...new Set([w.fix.base || w.surface, w.surface])]).catch(() => []);
    return { word: w.surface, reading: w.fix.reading, ja: rows.filter(r => r.kind === 'ja'), en: rows.filter(r => r.kind !== 'ja'), pitch: w.pitch || null, rows, fix: w.fix };
  }
  const rows = await DictDB.lookup(candidates(w)).catch(() => []);
  const ja = rows.filter(r => r.kind === 'ja');
  const en = rows.filter(r => r.kind !== 'ja');
  // reading: prefer dictionary entries matching the head expression
  const tokR = JP.kataToHira(tokBaseReading(w) || '');
  const head = (tokR && rows.find(r => r.e === w.base && JP.kataToHira(r.r || '') === tokR)) || rows.find(r => r.e === w.base) || rows[0];
  let reading = head ? head.r : JP.kataToHira(w.tokens.length === 1 ? w.reading : (w.baseReading || w.tokens[0].reading));
  if (!reading || reading === '*') reading = JP.kataToHira(w.reading);
  const word = head ? head.e : w.base;
  const pitch = JP.pitchFor(word, reading, w.pos) || w.pitch || null;
  return { word, reading: JP.kataToHira(reading), ja, en, pitch, rows };
}

function shortEnglish(en) { return firstGloss(en).split(/\s+/).slice(0, 4).join(' '); } // lists: 4 words at most
function firstGloss(en) {
  if (!en.length) return '';
  const txt = DictDB.toText(en[0].g).split('\n').map(s => s.trim()).filter(Boolean);
  let first = txt.find(s => /[a-z]/i.test(s) && !/^[\[(（]/.test(s)) || txt[0] || '';
  first = first.replace(/^\d+[.)]\s*/, '').split(/[;；]/)[0].replace(/\(.*?\)/g, '').trim();
  return first;
}

async function showPopup(h) {
  const pop = $('#popup');
  const info = await lookupWord(h.w);
  if (S.hover !== h) return;
  S.popupWord = { ...h, info };
  trackLookup(info.word || h.w.base);
  wordStatusLine(h, info).then(x => { const el = $('#ppStatus'); if (el && S.popupWord && S.popupWord.info === info) el.innerHTML = x; });
  freqHTML(info.word, info.reading).then(f => { const el = $('#ppFreq'); if (el && S.popupWord && S.popupWord.info === info) el.innerHTML = f; });
  const pat = info.pitch && info.pitch.pattern;
  const conj = h.w.tokens.length > 1 || h.w.surface !== h.w.base
    ? `<div class="pp-form">${esc(h.w.surface)} → ${esc(h.w.base)}${h.w.tokens.length > 1 ? ' · ' + esc(h.w.tokens.slice(1).map(t => t.basic_form).join(' + ')) : ''}</div>` : '';
  let html = `<div class="pp-head"><span class="pp-word ${pat ? 'pa-' + pat : ''}">${esc(info.word)}</span>`;
  if (info.pitch) html += `<span class="pp-read ${pat ? 'pa-' + pat : ''}">${JP.pitchGraphHTML(info.pitch.reading, info.pitch.accent)}</span>`;
  else if (info.reading && info.reading !== info.word) html += `<span class="pp-read">${esc(info.reading)}</span>`;
  if (pat) html += `<span class="pp-pat pa-${pat}">${esc(JP.PATTERN_LABEL[pat])} [${info.pitch.accent}]</span>`;
  if (info.word) html += `<button type="button" class="pp-say" id="ppSay" title="Hear the word on its own (${keyName(S.settings.hotkeys.playWord)})">🔊</button>`;
  html += `</div><div class="pp-line" id="ppLine" hidden></div><div class="pp-freq" id="ppFreq"></div><div class="pp-status" id="ppStatus"></div>${h.w.isContent ? markRowHTML(h) : ''}${conj}`;
  if (info.fix) html += `<div class="pp-sec pp-fix"><b>${info.fix.kind === 'name' ? 'Name' : 'Your reading'}</b> ${esc(info.reading)}${info.fix.meaning ? ' · ' + esc(info.fix.meaning) : ''}</div>`;
  if (!info.rows.length && !info.fix) {
    const none = !(await DictDB.listDicts()).length;
    html += `<div class="pp-sec hint">${none ? 'No dictionaries installed yet. Open <b>Dictionaries</b> to download them.' : 'Not found in your dictionaries.'}</div>`;
  }
  const fromJa = jaFirst(info), aiOn = S.settings.aiMode !== 'off';
  if (fromJa) { // English of the 国語 entry on top, the entry under it, the English dictionary folded
    html += `<div id="ppJaEn"></div><div class="pp-sec" id="ppJa"><h4><span>国語辞典</span></h4></div>`;
    if (info.en.length) html += `<details class="pp-sec pp-more" id="ppEn"${aiOn ? '' : ' open'}><summary>English dictionary</summary></details>`;
  } else if (S.settings.meaningSource === 'cards' && info.ja.length && info.en.length) { // English dictionary on top, the 国語 entry folded
    html += `<div class="pp-sec" id="ppEn"><h4><span>ENGLISH</span></h4></div>
      <details class="pp-sec pp-more" id="ppJa"><summary>国語辞典</summary><button class="btn small ghost" id="ppTranslate" type="button">English</button><div id="ppJaEn"></div></details>`;
  } else {
    if (info.ja.length) html += `<div class="pp-sec" id="ppJa"><h4><span>国語辞典</span><button class="btn small ghost" id="ppTranslate" type="button">English</button></h4></div><div id="ppJaEn"></div>`;
    if (info.en.length) html += `<div class="pp-sec" id="ppEn"><h4><span>ENGLISH${S.settings.meaningSource === 'ja' ? ' (no Japanese entry)' : ''}</span></h4></div>`;
  }
  html += `<div class="pp-actions"><button class="btn small" id="ppCard" type="button">Add card (${keyName(S.settings.hotkeys.card)})</button>
    <button class="btn small ghost" id="ppQueue" type="button">Queue (${keyName(S.settings.hotkeys.queue)})</button>
    <button class="btn small ghost" id="ppChoose" type="button">Choose type (${keyName(S.settings.hotkeys.chooseCard)})</button>
    <button class="btn small ghost" id="ppTr" type="button"${S.settings.autoTr ? ' hidden' : ''} title="Only the English of this line">Translate (${keyName(S.settings.hotkeys.quickTr)})</button>
    <button class="btn small ghost" id="ppBd" type="button">Break down (${keyName(S.settings.hotkeys.breakdown)})</button>
    <button class="btn small ghost" id="ppFix" type="button" title="Wrong reading, or a name read as a word? Fix it for this show">✎ Fix reading</button></div>`;
  pop.innerHTML = html;
  const addEntries = (sec, list, max) => {
    for (const r of list.slice(0, max)) {
      const d = document.createElement('div'); d.className = 'pp-entry';
      const hw = document.createElement('div');
      hw.innerHTML = `<span class="hw">${esc(r.e)}</span>${r.r && r.r !== r.e ? '【' + esc(r.r) + '】' : ''} <span class="src">${esc(r.d)}</span>`;
      d.appendChild(hw); d.appendChild(DictDB.renderGlossary(r.g)); sec.appendChild(d);
    }
  };
  if (info.ja.length) addEntries($('#ppJa'), info.ja, fromJa ? 2 : 3);
  if (info.en.length) addEntries($('#ppEn'), info.en, 3);
  $('#ppCard').onclick = () => makeCard(h, !!S.settings.chooseCtx);
  $('#ppSay') && ($('#ppSay').onclick = () => playWordAudio(info, true));
  // the word is only said when you click 🔊 (or press R)
  $('#ppChoose').onclick = () => openCardChooser(h);
  $('#ppQueue').onclick = () => queueAdd(h);
  $('#ppTr').onclick = () => quickLine(h);
  $('#ppBd').onclick = () => { holdAtLineEnd(h.cue); openBreakdown(h.cue); };
  $('#ppFix').onclick = () => { closePopup(false); openFixDialog(h.w); };
  const tr = $('#ppTranslate');
  if (tr) tr.onclick = () => translateDef(info);
  popupLine();
  QT.close('popup'); // one at a time: the word's pop-up takes the quick translation's place
  pop.hidden = false;
  placePopup(h.el);
  if (fromJa && aiOn) translateDef(info, true);
}
// ---------- auto translation (Shift+V, 0.68.0, his ask) ----------
// While it's on, the word's pop-up has the line's English on top. The same quick question as V, once per line, and only
// for a line you stay on; `light`, so hovering never reloads or opens the companion by itself.
async function popupLine() {
  const box = $('#ppLine'), p = S.popupWord; if (!box || !p) return;
  const cue = S.cues[p.cue];
  if (!S.settings.autoTr || !cue || (!$('#breakdown').hidden && S.bdCue === p.cue)) { box.hidden = true; return; } // (an open breakdown has it already)
  const key = cue.text, bd = S.aiCache.get(key), here = () => box.isConnected && popupOpen() && S.popupWord && S.popupWord.cue === p.cue && S.settings.autoTr;
  const known = (bd && bd.translation) || quickCache.get(key);
  box.hidden = false;
  if (known) { box.textContent = known; return; }
  box.innerHTML = '<span class="spin"></span>Translating…';
  await sleep(300); if (!here()) return;
  try { const t = await getQuick(p.cue); if (here()) box.textContent = t; }
  catch (e) { if (here()) aiError(e, box); }
}
function setAutoTr(on) {
  S.settings.autoTr = !!on; saveSettings();
  if ($('#ppTr')) $('#ppTr').hidden = !!on;
  popupLine();
  if (on && !popupOpen() && !QT.open && S.hover && S.hover.el.matches(':hover')) S.hover.w.isContent ? showPopup(S.hover) : quickLine(S.hover, true);
  toast(on ? 'Translate on hover: on' : 'Translate on hover: off', 'info', 1500);
}
// The pop-up sits fully ABOVE the subtitles (both lines) so the sentence stays visible and you
// can keep hovering other words. It is anchored by its bottom edge, so when the definitions
// finish loading it grows upward, never down over the line; if it's taller than the space, it scrolls.
function placePopup(el) {
  const pop = $('#popup'); const r = el.getBoundingClientRect();
  let top = r.top, bottom = r.bottom;
  if (el.closest('#subLayer')) {
    for (const id of ['#subLine', '#subEn']) {
      const e = $(id); if (!e || !e.textContent.trim() || e.offsetParent === null) continue;
      const b = e.getBoundingClientRect(); top = Math.min(top, b.top); bottom = Math.max(bottom, b.bottom);
    }
  }
  const above = top - 16, below = innerHeight - bottom - 16;
  const w = pop.getBoundingClientRect().width;
  pop.style.left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8) + 'px';
  if (above >= 220 || above >= below) {
    pop.style.top = 'auto'; pop.style.bottom = (innerHeight - top + 8) + 'px';
    pop.style.maxHeight = Math.max(120, Math.min(560, above)) + 'px';
  } else {
    pop.style.bottom = 'auto'; pop.style.top = (bottom + 8) + 'px';
    pop.style.maxHeight = Math.max(120, Math.min(560, below)) + 'px';
  }
}
function jaDefText(info, n = 2) { return info.ja.slice(0, n).map(r => DictDB.toDef(r.g)).join('\n\n'); }
// ---------- meanings from the Japanese dictionary (0.61.0, his ask) ----------
// Settings › Dictionaries › Meanings from = 'ja': the 国語 entry is the source, Claude puts it into English (kept in
// storage `defEN`, so each entry is asked once), and the English dictionary is folded away. Without a 国語 entry, or
// when Claude can't answer, the English dictionary shows as before.
const defEN = new Map(), defInflight = new Map();
let defSaveTimer = 0;
const jaFirst = info => S.settings.meaningSource === 'ja' && !!info.ja.length;
const defKey = info => info.word + '\n' + jaDefText(info);
// 0.62.0 (his ask): 'cards' = look words up in the English dictionary (fast), take the Japanese definition for cards only
const jaCard = info => S.settings.meaningSource !== 'en' && !!info.ja.length;
const defCached = info => jaFirst(info) ? defEN.get(defKey(info)) || null : null;
const defSaved = info => jaCard(info) ? defEN.get(defKey(info)) || null : null;
async function loadDefCache() { for (const [k, v] of (await chrome.storage.local.get('defEN')).defEN || []) defEN.set(k, v); }
function defInEnglish(info, light) {
  const key = defKey(info);
  if (defEN.has(key)) return Promise.resolve(defEN.get(key));
  if (defInflight.has(key)) return defInflight.get(key);
  const p = AI.translateDef(info.word, jaDefText(info), light).then(d => {
    defEN.set(key, d);
    clearTimeout(defSaveTimer);
    defSaveTimer = setTimeout(() => chrome.storage.local.set({ defEN: [...defEN.entries()].slice(-4000) }), 800);
    return d;
  }).finally(() => defInflight.delete(key));
  defInflight.set(key, p);
  return p;
}
// a word list's short meaning: the Japanese dictionary's once it has been translated, else the English dictionary's
// (never asks Claude: a list can hold hundreds of words)
function listMeaning(info) { const d = defCached(info); return d && d.core ? d.core : shortEnglish(info.en); }
function defHTML(d) { return `<div class="pp-en">${d.core ? `<b>${esc(d.core)}</b>` : ''}${d.text && d.text !== d.core ? (d.core ? '\n' : '') + esc(d.text) : ''}</div>`; }
async function translateDef(info, auto) {
  const box = $('#ppJaEn'), here = () => S.popupWord && S.popupWord.info === info && box.isConnected;
  const hit = defEN.get(defKey(info));
  if (hit) { box.innerHTML = defHTML(hit); return; }
  box.innerHTML = '<div class="pp-en"><span class="spin"></span>Translating with Claude…</div>';
  if (auto) { await sleep(400); if (!here()) return; } // only for a word you stay on
  try {
    const d = await defInEnglish(info, auto);
    if (here()) box.innerHTML = defHTML(d);
  } catch (e) {
    if (!here()) return;
    aiError(e, box);
    if ($('#ppEn')) $('#ppEn').open = true;
  }
}
function aiError(e, box) {
  box.innerHTML = '';
  const d = document.createElement('div'); d.className = 'pp-en'; d.textContent = e.message; box.appendChild(d);
  if (e.needsConnect) {
    const b = document.createElement('button'); b.className = 'btn small'; b.type = 'button'; b.textContent = 'Open companion tab';
    b.onclick = () => AI.focusCompanion().catch(err => toast(err.message, 'err'));
    box.appendChild(b);
  } else if (e.needsReconnect) {
    const b = document.createElement('button'); b.className = 'btn small'; b.type = 'button'; b.textContent = 'Reconnect';
    b.onclick = () => { b.disabled = true; AI.reconnect().then(st => { toast(st.connected ? (st.viaHelper ? 'Claude Code answered. Try again.' : 'Companion reconnected. Try again.') : reconnectHelp(st), st.connected ? 'ok' : 'err', st.connected ? 3000 : 8000); checkAI(); }).catch(err => toast(err.message, 'err')).finally(() => { b.disabled = false; }); };
    box.appendChild(b);
  }
  checkAI();
}

// ---------- breakdown ----------
function toggleBreakdown() {
  if (!$('#breakdown').hidden) { setBd(false); return; }
  const i = S.hover ? S.hover.cue : (activeCue() >= 0 ? activeCue() : S.lastActive >= 0 ? S.lastActive : Subs.activeIndex(S.cues, subTime()));
  if (i < 0) { toast('No subtitle line to break down yet.'); return; }
  holdAtLineEnd(i);
  openBreakdown(i);
}
// Let the line finish, then pause on it so the subtitle stays up while you read the breakdown.
// S: a toggle. While it's on, every line that plays stops at its end with the subtitle still up; press play for the next.
// A small blinking dot shows it's on (Settings → Player can hide the dot).
function stopAtLineEnd() {
  S.stopMode = !S.stopMode;
  if (S.stopMode) { endRun(); S.stopDone = null; if (!video.paused) stopModeArm(); }
  else if (S.stopAt && S.stopAt.user && !mineStops(S.stopAt.i)) S.stopAt = null;
  showStopDot();
  toast(S.stopMode ? 'Stops at the end of every line' : 'Plays straight through', 'info', 1200);
}
function showStopDot() { $('#stopDot').hidden = !S.stopMode || S.settings.stopDot === false; }
// called from loop(): arm the line that's playing, unless it's the one we just stopped on (play = go on from there)
function stopModeArm() {
  if (!(S.stopMode || S.settings.minePause) || video.paused || S.stopAt || S.run || S.imm || S.shadow || S.recording) return;
  const i = activeCue(); if (i < 0 || !(S.stopMode || mineStops(i))) return;
  const end = S.cues[i].end + S.offset - 0.04;
  if (S.stopDone === i && video.currentTime >= end - 0.3) return;
  S.stopAt = stopPoint(i, { user: true });
  if (S.settings.autoTr && S.settings.aiMode !== 'off' && mineStops(i)) getQuick(i).catch(() => {}); // its English is ready when it stops
}
// you jumped off the line (D, scrub bar, next line): don't pull the video back to its end
video.addEventListener('seeking', () => {
  const a = S.stopAt; if (!a || !a.user) return;
  const c = S.cues[a.i], t = subTime();
  if (!c || t < c.start - 0.5 || t > c.end + 0.05) S.stopAt = null;
});

// ---------- pause on Mine filters (0.58.0, his ask): stop at the end of each line the Mine tab's filters keep ----------
// S.mineStop = those lines (every line, not only each word's best one). While it's stopped on one, a hidden or blurred
// Japanese line is shown (#subLayer.line-hold); play or a jump hides it again.
const mineStops = i => !!(S.settings.minePause && S.mineStop && S.mineStop.has(i));
async function mineStopRefresh() {
  const m = S.mine, run = S.mineStopRun = (S.mineStopRun || 0) + 1;
  if (!S.settings.minePause || !m) { S.mineStop = null; return 0; }
  const F = { ...MF_DEFAULT, ...(S.settings.mineFilters || {}) }; // a copy: the open Mine tab edits the real one
  const { ranks } = await mineRankList(F);
  if (run !== S.mineStopRun) return 0; // a newer call has the answer
  const lines = new Set(), words = new Map(); // words: line → its matching words (Shift+M opens the first one's pop-up)
  for (const e of m.list) if (mineWordOk(e, F, ranks)) for (const i of e.cues) if (mineLineOk(i, F, m)) { lines.add(i); if (!words.has(i)) words.set(i, new Set()); words.get(i).add(e.key); }
  S.mineStop = lines; S.mineStopWords = words;
  return lines.size;
}
async function setMinePause(on, announce) {
  S.settings.minePause = !!on;
  if (on) { endRun(); S.stopDone = null; }
  else { if (S.stopAt && S.stopAt.user && !S.stopMode) S.stopAt = null; holdLine(-1); }
  if ($('#mfPause')) $('#mfPause').checked = !!on;
  await saveSettings();
  if (!announce) return;
  if (!on) { toast('Pause on Mine filters: off', 'info', 1500); return; }
  if (S.cues.length && !S.mine) { toast(Migaku.has() ? 'Pause on Mine filters: on (still reading the subtitles)' : 'Pause on Mine filters needs your known words: press Sync first.', 'info', 3500); return; }
  const n = await mineStopRefresh();
  toast('Pause on Mine filters: on' + (S.cues.length ? ` (${n} line${n === 1 ? '' : 's'})` : ''), 'info', 2200);
}
// stopped on a line you're meant to read: hidden or blurred Japanese shows until play or a jump, then your setting is back
function holdLine(i) { S.heldLine = i; $('#subLayer').classList.toggle('line-hold', i >= 0); }
video.addEventListener('play', () => { if (S.modeStop) { S.modeStop = false; S.resumeOnLeave = false; clearTimeout(S.hoverTimer); hidePopup(); } holdLine(-1); mineBack(); });
// 0.68.0 (his ask): like prime + i+1, the word it stopped for opens its pop-up by itself
function minePopup(i) {
  S.modeStop = true;
  const keys = S.mineStopWords && S.mineStopWords.get(i), ws = wordsFor(i) || [], sts = cueStatus(i) || [];
  if (!keys || popupOpen() || QT.open || !$('#breakdown').hidden || document.querySelector('dialog[open]')) return;
  const k = ws.findIndex((w, k) => keys.has(ws.keys[k]) && (sts[k] === 'NEW' || sts[k] === 'UNKNOWN' || sts[k] === 'LEARNING'));
  if (k >= 0) { if (S.lastActive !== i) renderSubtitle(); autoPopup(i, k); }
}
// 0.67.1 (his ask): going back to a line Shift+M already stopped on (play pressed too early) shows it right away, playing or
// paused, until it's over. S.mineSeen = the lines it stopped on in this video.
function mineBack() {
  const i = activeCue(), playing = !video.paused;
  if (S.heldLine >= 0 && playing && (i !== S.heldLine || !mineStops(i))) holdLine(-1); // the line is over
  if (i < 0 || i === S.heldLine || !S.mineSeen || !S.mineSeen.has(i) || !mineStops(i) || S.prime || S.run || S.imm || S.shadow || S.recording) return;
  if (playing && subTime() > S.cues[i].end - 0.3) return; // play was just pressed at its end: go on, hidden
  holdLine(i);
}
video.addEventListener('seeking', () => {
  const c = S.heldLine >= 0 && S.cues[S.heldLine], t = subTime();
  if (S.heldLine >= 0 && (!c || t < c.start - 0.1 || t > c.end + 0.05)) { holdLine(-1); if (S.popupWait) hidePopup(); }
});
function holdAtLineEnd(i) {
  const c = S.cues[i];
  if (!c || video.paused) return;
  const end = c.end + S.offset - 0.04;
  if (video.currentTime >= end) { video.pause(); video.currentTime = Math.max(cueStartVideo(c), end); }
  else S.stopAt = stopPoint(i);
}
$('#btnBreakdown').onclick = toggleBreakdown;
$('#bdClose').onclick = () => setBd(false);
function setBd(on) { $('#breakdown').hidden = !on; document.body.classList.toggle('bd-open', on); }
function toggleTranscript() { S.settings.showTranscript = !S.settings.showTranscript; saveSettings(); }
$('#btnTranscript').onclick = toggleTranscript;

function ctxLines(i, before, after) {
  const b = [], a = [];
  for (let k = Math.max(0, i - before); k < i; k++) b.push(S.cues[k].text);
  for (let k = i + 1; k <= Math.min(S.cues.length - 1, i + after); k++) a.push(S.cues[k].text);
  return { b, a };
}
function openBreakdown(i) {
  QT.close('breakdown');
  hidePopup();
  S.bdCue = i;
  setBd(true);
  $('#bdBody').innerHTML = `<div class="bd-sentence">${wordSpans(i, true)}</div>
    <div class="bd-actions">
      <button class="btn small" id="bdCardLine" type="button">Card for the whole line</button>
      <button class="btn small ghost" id="bdAsk" type="button">Ask again</button>
      <button class="btn small ghost" id="bdPlay" type="button">Play line</button>
      <button class="btn small ghost" id="bdCopy" type="button">Copy line</button>
      <button class="btn small ghost" id="bdEdit" type="button" title="Fix a typo or wrong kanji in this line">✎ Edit line</button>
      <button class="btn small ghost" id="bdFix" type="button" title="Names and readings the tokenizer gets wrong">✎ Fix readings</button></div>
    <div class="bd-ahead"><span>Break down ahead</span>
      <select id="bdAheadN"><option value="10">next 10 lines</option><option value="30">next 30 lines</option><option value="100">next 100 lines</option><option value="all">the whole episode</option></select>
      <button class="btn small ghost" id="bdAheadGo" type="button">${S.ahead ? 'Stop' : 'Start'}</button>
      <span class="hint" id="bdAheadMsg">${S.ahead ? esc(S.ahead.msg || '') : ''}</span></div>
    <div id="bdAI"></div>`;
  $('#bdAsk').onclick = () => explain(i, true);
  $('#bdCopy').onclick = () => navigator.clipboard.writeText(S.cues[i].text).then(() => toast('Copied', 'ok', 1500));
  $('#bdPlay').onclick = () => playLineOnce(i);
  $('#bdEdit').onclick = () => openLineEdit(i);
  $('#bdFix').onclick = () => openFixDialog(null);
  $('#bdAheadN').value = S.settings.aheadN || '10';
  $('#bdAheadN').onchange = e => { S.settings.aheadN = e.target.value; saveSettings(); };
  $('#bdAheadGo').onclick = () => S.ahead ? (S.ahead.stop = true) : breakdownAhead(i, $('#bdAheadN').value);
  $('#bdCardLine').onclick = () => makeCard({ cue: i, chunk: null, line: true }, false);
  if (S.aiCache.has(S.cues[i].text)) renderAI(i, S.aiCache.get(S.cues[i].text));
  else if (S.settings.autoBreakdownAI && S.settings.aiMode !== 'off') explain(i, false);
  else $('#bdAI').innerHTML = '<div class="bd-ai hint">Press "Ask again" to break this line down with Claude.</div>';
}

// One breakdown request per line, shared by the panel and card making.
const bdInflight = new Map();
function getBreakdown(i) {
  const key = S.cues[i].text;
  if (S.aiCache.has(key)) return Promise.resolve(S.aiCache.get(key));
  if (bdInflight.has(key)) return bdInflight.get(key);
  const { b, a } = ctxLines(i, 2, 1);
  const p = AI.ask(AI.breakdownPrompt(key, b, a), { tier: AI.tiers()[1] }).then(txt => {
    const bd = AI.parseBreakdown(txt);
    if (!bd.chunks.length && !bd.translation) throw new Error('Claude answered in an unexpected format. Press "Ask again".');
    S.aiCache.set(key, bd);
    saveBdCache();
    return bd;
  }).finally(() => bdInflight.delete(key));
  bdInflight.set(key, p);
  return p;
}
// Saved breakdowns, keyed by line text, so they survive reloads and re-opening an episode
let bdSaveTimer = 0;
function saveBdCache() {
  clearTimeout(bdSaveTimer);
  bdSaveTimer = setTimeout(() => {
    const entries = [...S.aiCache.entries()].slice(-8000);
    chrome.storage.local.set({ bdCache: entries });
  }, 800);
}
async function loadBdCache() {
  const st = await chrome.storage.local.get('bdCache');
  for (const [k, v] of st.bdCache || []) S.aiCache.set(k, v);
}
function aheadMsg(m, f) { if (S.ahead) { S.ahead.msg = m; if (S.ahead.job) S.ahead.job.update(m, f); } const el = $('#bdAheadMsg'); if (el) el.textContent = m; }
async function breakdownAhead(from, n) {
  if (S.settings.aiMode === 'off') { toast('Turn on AI in Settings first.', 'err'); return; }
  const end = n === 'all' ? S.cues.length : Math.min(S.cues.length, from + 1 + +n);
  const todo = [];
  for (let i = n === 'all' ? 0 : from + 1; i < end; i++) if (JP.hasJapanese(S.cues[i].text) && !S.aiCache.has(S.cues[i].text)) todo.push(i);
  if (!todo.length) { toast('Those lines are already broken down.', 'ok', 2500); return; }
  S.ahead = { stop: false, msg: '' };
  const job = S.ahead.job = Jobs.start('Breakdowns ahead (AI)', { stop: () => { if (S.ahead) S.ahead.stop = true; } });
  const btn = () => $('#bdAheadGo');
  if (btn()) btn().textContent = 'Stop';
  let done = 0, failed = 0, next = 0;
  aheadMsg(`0 / ${todo.length}`);
  const worker = async () => {
    while (!S.ahead.stop && next < todo.length) {
      const i = todo[next++];
      try { await Promise.race([getBreakdown(i), new Promise((_, rej) => setTimeout(() => rej(new Error('timed out')), 90000))]); done++; }
      catch (e) { failed++; if (e.needsConnect || (failed >= 4 && !done)) { S.ahead.stop = true; aiError(e, $('#bdAI') || document.createElement('div')); } }
      aheadMsg(`${done} / ${todo.length}${failed ? ` (${failed} failed)` : ''}`, (done + failed) / todo.length);
      markTranscriptBd(i);
    }
  };
  await Promise.all([worker(), worker()]);
  const stopped = S.ahead.stop;
  S.ahead = null;
  if (btn()) btn().textContent = 'Start';
  aheadMsg(stopped ? `Stopped after ${done}` : `Done: ${done} lines ready${failed ? `, ${failed} failed` : ''}`);
  job.done(stopped ? `Stopped. ${done} lines broken down.` : `Breakdowns ready for ${done} lines${failed ? `, ${failed} failed` : ''}.`, stopped || failed ? 'warn' : 'ok');
}
function markTranscriptBd(i) {
  const el = document.querySelector(`#transcript .cue[data-i="${i}"]`);
  if (el) el.classList.toggle('has-bd', S.aiCache.has(S.cues[i].text));
}
// 0.42 (his ask: breakdowns felt slow): a quick model answers with just the translation first, shown in a second or
// two, while the full breakdown (Settings › AI › Speed picks its model) is asked at the same time and replaces it.
const quickCache = new Map(), quickInflight = new Map();
function getQuick(i, solo) {
  const key = S.cues[i].text;
  if (quickCache.has(key)) return Promise.resolve(quickCache.get(key));
  if (quickInflight.has(key)) return quickInflight.get(key).catch(e => { if (solo) return getQuick(i, true); throw e; }); // the light one failed: V may still reconnect
  const { b, a } = ctxLines(i, 2, 1);
  const p = AI.quick(key, b, a, undefined, solo).then(r => { quickCache.set(key, r.translation); if (quickCache.size > 500) quickCache.delete(quickCache.keys().next().value); return r.translation; })
    .finally(() => quickInflight.delete(key));
  quickInflight.set(key, p);
  return p;
}
// ---------- quick translation (V, 0.66.0, his ask) ----------
// Only the English of the line you point at (subtitle, transcript, lists), else the line playing. js/quicktr.js draws the
// box. The video stops at the line's end like it does for the breakdown and goes on when the box closes.
const QT = (() => {
  let held = false; // we stopped the video (or took over the hover's pause): closing goes on
  const box = KMQuick.create({
    parent: document.body, onError: aiError,
    onClose(why, e) {
      const go = held; held = false; box.word = null; box.cue = -1;
      const onStage = why === 'click' && e.button === 0 && !!e.target.closest('#stage') && !e.target.closest('#vctl');
      if (onStage && !e.target.closest('.w')) S.swallowClick = true; // this click only closes the box
      if (!go) return;
      if (S.stopAt && !S.stopAt.user) S.stopAt = null; // closed before the line ended: no stop
      if (why === 'video' || why === 'breakdown') return; // you moved on yourself, or the breakdown keeps it paused
      if (!video.paused) return;
      if (why === 'popup' || (S.settings.pauseOnHover && $('#subLine').matches(':hover'))) S.resumeOnLeave = true; // still on the line: leaving it goes on
      else video.play().catch(() => {});
    }
  });
  return Object.defineProperties({
    hold(i) {
      const was = !video.paused;
      if (was && i === activeCue()) { holdAtLineEnd(i); held = true; }
      else if (!was && S.resumeOnLeave && !S.modeStop) { S.resumeOnLeave = false; held = true; }
    },
    toggle: q => box.toggle(q), close: (why, e) => box.close(why, e)
  }, { open: { get: () => box.open }, key: { get: () => box.key }, word: { get: () => box.word, set: v => { box.word = v; } }, cue: { get: () => box.cue, set: v => { box.cue = v; } } });
})();
function quickLine(h, auto) {
  // the transcript row under the mouse counts too, between its words
  const m = KMQuick.mouse(), under = h ? h.el : document.elementFromPoint(m.x, m.y), row = under && under.closest('#transcript .cue');
  const i = h ? h.cue : row ? +row.dataset.i : activeCue() >= 0 ? activeCue() : S.lastActive >= 0 ? S.lastActive : Subs.activeIndex(S.cues, subTime());
  if (!(i >= 0) || !S.cues[i]) { toast('No subtitle line to translate yet.'); return; }
  const key = S.cues[i].text;
  if (QT.open && QT.key === key) { QT.close('key'); return; }
  if (!$('#breakdown').hidden && S.bdCue === i) return; // its breakdown is open: the translation is right there
  clearTimeout(S.hoverTimer); hidePopup(); $('#subLine').classList.remove('paused-hover');
  if (h) S.hover = { ...h }; // the word keys (card, queue…) still work on it; a copy, so a pop-up on its way doesn't open
  const near = h && !h.el.closest('#subLayer') ? h.el.closest('.cue, .mr-line, .bd-sentence') || h.el : null;
  const rowAt = () => (near && near.isConnected ? near : row || (near && near.classList.contains('cue')) ? document.querySelector(`#transcript .cue[data-i="${i}"]`) : null);
  QT.hold(i);
  const p = QT.toggle({
    key,
    anchor: () => {
      if (near || row) { const r = rowAt(); return r ? r.getBoundingClientRect() : null; }
      const rs = [$('#subLine'), $('#subEn')].filter(x => x.textContent.trim() && x.offsetParent !== null).map(x => x.getBoundingClientRect()).filter(r => r.width);
      if (!rs.length) { const s = $('#stage').getBoundingClientRect(); return { left: s.left, right: s.right, top: s.bottom - 90, bottom: s.bottom - 80 }; } // hidden subtitles: where they'd be
      return { left: Math.min(...rs.map(r => r.left)), top: Math.min(...rs.map(r => r.top)), right: Math.max(...rs.map(r => r.right)), bottom: Math.max(...rs.map(r => r.bottom)) };
    },
    ask: () => { const bd = S.aiCache.get(key); return bd && bd.translation ? Promise.resolve(bd.translation) : getQuick(i, !auto); }
  });
  QT.cue = i; QT.word = h ? h.cue + ':' + h.idx : null;
  return p;
}
// you went on yourself: another line, or play
video.addEventListener('play', () => QT.close('video'));
video.addEventListener('seeking', () => { const c = QT.open && S.cues[QT.cue], t = subTime(); if (c && (t < c.start - 0.1 || t > c.end + 0.1)) QT.close('video'); });
function quickHTML(tr) {
  return `<div class="bd-ai bd-quick"><h4>TRANSLATION</h4><div class="tr">${esc(tr)}</div><div class="hint bd-more"><span class="spin"></span>Adding the word by word…</div></div>`;
}
async function explain(i, force) {
  const key = S.cues[i].text;
  const box = $('#bdAI');
  if (force) { S.aiCache.delete(key); quickCache.delete(key); }
  if (S.aiCache.has(key)) return renderAI(i, S.aiCache.get(key));
  const tok = S.bdTok = {};
  let quickTr = '';
  box.innerHTML = quickCache.has(key) ? quickHTML(quickCache.get(key)) : '<div class="bd-ai"><span class="spin"></span>Asking Claude…</div>';
  const full = getBreakdown(i);
  getQuick(i).then(tr => { quickTr = tr; if (S.bdTok === tok && S.bdCue === i && !tok.done) box.innerHTML = quickHTML(tr); }).catch(() => {});
  try {
    const chunks = await full;
    tok.done = true;
    if (S.bdCue === i && S.bdTok === tok) renderAI(i, chunks);
  } catch (e) {
    tok.done = true;
    if (S.bdCue === i && S.bdTok === tok) {
      box.innerHTML = quickTr ? quickHTML(quickTr) : '<div class="bd-ai"></div>';
      box.querySelector('.bd-more')?.remove();
      const err = document.createElement('div'); box.firstChild.appendChild(err); aiError(e, err);
    }
  }
}
function renderAI(i, bd) {
  const box = $('#bdAI');
  const d = document.createElement('div'); d.className = 'bd-ai';
  const add = (parent, tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; parent.appendChild(e); return e; };
  // Japanese in the panel follows the subtitle furigana setting (on / hover / off)
  const furi = S.settings.furigana !== 'off';
  const addJ = (parent, tag, cls, text) => { const e = add(parent, tag, cls, ''); e.innerHTML = furiText(text, furi); return e; };
  if (bd.translation) { add(d, 'h4', '', 'TRANSLATION'); add(d, 'div', 'tr', bd.translation); }
  if (bd.literal) { add(d, 'h4', '', 'LITERAL'); addJ(d, 'div', 'bd-lit', bd.literal); }
  if (bd.chunks.length) add(d, 'h4', '', 'WORD BY WORD');
  bd.chunks.forEach(c => {
    const row = add(d, 'div', 'bd-chunk', '');
    const top = add(row, 'div', 'bd-ctop', '');
    const left = add(top, 'div', '', '');
    addJ(left, 'span', 'bd-cjp', c.chunk);
    add(left, 'span', 'bd-cmean', c.meaning);
    const btn = add(top, 'button', 'btn small ghost', 'Make card');
    btn.type = 'button'; btn.title = 'Cloze this chunk, with its English meaning in the brackets';
    btn.onclick = () => makeCard({ cue: i, chunk: c }, false);
    if (c.explanation) addJ(row, 'div', 'bd-cex', c.explanation);
    { const fh = Forms.deep(c, t => furiText(t, furi), 'bd-form'); if (fh) row.insertAdjacentHTML('beforeend', fh); } // 0.32.0 named forms; 0.43 the AI's Parts + Pattern (closed toggles)
    Forms.lazy(row, c, async c => { const x = await AI.deep(c.chunk, S.cues[i].text, c.gram); Object.assign(c, x); saveBdCache(); return x; }, t => furiText(t, furi), 'bd-form'); // 0.44: loaded when opened
  });
  { const gb = Forms.grammarButton(d, 'btn small ghost bd-gram-all'); if (gb) d.appendChild(gb); } // 0.45.5: Explain grammar (all at once)
  if (bd.nuance) { add(d, 'h4', '', 'NUANCE'); addJ(d, 'div', 'bd-nu', bd.nuance); }
  box.innerHTML = '';
  const wrong = readingMismatches(i, bd);
  for (const m of chunkMismatches(i, bd)) if (!wrong.some(r => r.surface === m.surface)) wrong.push(m);
  if (wrong.length) {
    const bar = add(box, 'div', 'bd-fixbar', '');
    bar.innerHTML = `<b>The subtitle reads this differently</b>` + wrong.map((r, k) => `<div class="bd-fixrow"><span><b>${esc(r.surface)}</b> is read <b>${esc(r.reading)}</b>${r.name ? ' (a name)' : ''}, the subtitle shows ${esc(r.have || '?')}</span>
      <button class="btn small" type="button" data-fx="${k}" data-sc="line">Fix this line</button><button class="btn small ghost" type="button" data-fx="${k}" data-sc="show">This show</button><button class="btn small ghost" type="button" data-fx="${k}" data-sc="global">Everywhere</button></div>`).join('');
    bar.onclick = async e => {
      const b = e.target.closest('[data-fx]'); if (!b) return;
      const r = wrong[+b.dataset.fx], sc = b.dataset.sc;
      const fix = { reading: r.reading, kind: r.name ? 'name' : 'word', meaning: r.name ? (r.meaning || '') : '' };
      if (r.base) Object.assign(fix, { base: r.base, baseReading: r.baseReading, pos: r.pos });
      if (sc === 'global') S.fixes.global[r.surface] = fix;
      else if (sc === 'line') { const L = S.fixes.lines = S.fixes.lines || {}; (L[S.cues[i].text] = L[S.cues[i].text] || {})[r.surface] = fix; }
      else (S.fixes.shows[showKey()] = S.fixes.shows[showKey()] || {})[r.surface] = fix;
      await saveFixes();
      toast(`Fixed: ${r.surface} → ${r.reading} (${sc === 'global' ? 'everywhere' : sc === 'line' ? 'this line' : 'this show'})`, 'ok');
    };
  }
  box.appendChild(d);
}
// The breakdown reads its chunks on their own, which can pick another reading than the whole line got
// (あたしも行った: the line got 行う おこなった, the chunk 行った alone gets 行く いった). Offer the chunk's reading.
function chunkMismatches(i, bd) {
  const out = [], words = wordsFor(i) || [], text = words.map(w => w.surface).join('');
  if (!S.tokenizer) return out;
  for (const c of bd.chunks || []) {
    const at = text.indexOf(c.chunk); if (at < 0) continue;
    let off = 0;
    for (const x of JP.groupTokens(S.tokenizer.tokenize(c.chunk))) {
      const a = at + off, len = x.surface.length; off += len;
      if (!x.isContent || !JP.hasKanji(x.surface)) continue;
      let pos = 0, cover = [];
      for (const w of words) { const s0 = pos, e0 = pos + w.surface.length; pos = e0; if (e0 > a && s0 < a + len) cover.push([s0, e0, w]); }
      if (!cover.length || cover[0][0] !== a || cover[cover.length - 1][1] !== a + len || cover.some(([, , w]) => w.fix)) continue;
      const have = cover.map(([, , w]) => JP.kataToHira(w.reading || '')).join(''), want = JP.kataToHira(x.reading || '');
      if (!want || have === want || out.some(o => o.surface === x.surface)) continue;
      let baseReading = x.baseReading || null;
      if (!baseReading && x.base && x.base !== x.surface) { const b = S.tokenizer.tokenize(x.base); if (b.length === 1 && b[0].reading && b[0].reading !== '*') baseReading = b[0].reading; }
      out.push({ surface: x.surface, reading: want, have, base: x.base, baseReading, pos: x.pos });
    }
  }
  return out;
}
// The tokenizer's reading of a word's dictionary form (行った → いく)
function tokBaseReading(w) {
  if (w.surface === w.base && w.tokens.length === 1) return w.reading;
  if (w.baseReading) return w.baseReading;
  if (!S.tokenizer || !w.base) return null;
  const b = S.tokenizer.tokenize(w.base);
  return b.length === 1 && b[0].reading && b[0].reading !== '*' ? b[0].reading : null;
}
// Swap a reading between a word's surface and its dictionary form, keeping the kanji's part (行く いく ↔ 行った いった)
function shiftReading(from, to, reading) {
  let p = 0; while (p < from.length && p < to.length && from[p] === to[p]) p++;
  const a = JP.kataToHira(from.slice(p)), b = JP.kataToHira(to.slice(p));
  if (JP.hasKanji(a) || JP.hasKanji(b) || !reading.endsWith(a)) return null;
  return reading.slice(0, reading.length - a.length) + b;
}
// The dictionary knows the word only with another reading than the subtitle line got (台詞: line だいし, dictionary せりふ)
function dictReadingFix(w, info) {
  if (!w || w.fix || !w.isContent || !JP.hasKanji(w.surface) || !info || !info.rows || !info.reading || info.word !== w.base) return null;
  // one-kanji words (何 なに/なん, 方 かた/ほう) depend on context, and a dictionary may list only one reading: leave those to the breakdown
  if ((w.base.match(/[\u4e00-\u9fff\u3400-\u4dbf々]/g) || []).length < 2) return null;
  const rows = info.rows.filter(r => r.e === w.base && r.r);
  const have = JP.kataToHira(tokBaseReading(w) || '');
  if (!rows.length || !have || rows.some(r => JP.kataToHira(r.r) === have)) return null;
  const want = JP.kataToHira(info.reading);
  const reading = want && want !== have ? shiftReading(w.base, w.surface, want) : null;
  if (!reading || !/^[ぁ-ゟー]+$/.test(reading)) return null;
  return { surface: w.surface, have: JP.kataToHira(w.reading), fix: { reading, kind: 'word', meaning: '', base: w.base, baseReading: JP.hiraToKata(want), pos: w.pos, auto: 'dict' } };
}
// Readings to fix on line i before its card goes to Anki (his ask, 0.29.6): what the breakdown reads differently
// (R: line, or a chunk read on its own), and the card word's dictionary reading. Only fixes that cover exactly one
// word of the line, so word positions never shift.
function cardReadingFixes(i, bd, w, info) {
  const out = [], words = wordsFor(i) || [];
  if (bd) for (const r of [...readingMismatches(i, bd), ...chunkMismatches(i, bd)]) {
    const x = words.find(x => x.surface === r.surface);
    if (!x || x.fix || out.some(o => o.surface === r.surface) || !/^[ぁ-ゟー]+$/.test(r.reading || '')) continue;
    const fix = { reading: r.reading, kind: r.name ? 'name' : 'word', meaning: r.name ? (r.meaning || '') : '', auto: 'ai' };
    if (r.base) Object.assign(fix, { base: r.base, baseReading: r.baseReading, pos: r.pos });
    else if (!r.name && x.isContent) {
      const br = x.surface === x.base ? r.reading : shiftReading(x.surface, x.base, r.reading);
      if (br) Object.assign(fix, { base: x.base, baseReading: JP.hiraToKata(br), pos: x.pos });
    }
    out.push({ surface: r.surface, have: JP.kataToHira(x.reading), fix });
  }
  const d = dictReadingFix(w, info);
  // the breakdown has the last word: it saw the whole line
  if (d && !out.some(o => o.surface === d.surface) && !(bd && (bd.readings || []).some(r => r.surface === d.surface))) out.push(d);
  return out;
}
async function saveLineFixes(i, list) {
  if (!list.length) return;
  const L = S.fixes.lines = S.fixes.lines || {}, own = L[S.cues[i].text] = L[S.cues[i].text] || {};
  for (const f of list) own[f.surface] = f.fix;
  await saveFixes();
}
// 0.49.6: the AI's kana for the card's lines (AI.kana) → a line fix for every word the tokenizer read differently,
// saved per line so the player shows it too. The card's own word keeps its dictionary form (info.word: 生 → 生む).
// Returns {notes, keys}: keys give the same furigana to the same words elsewhere on the card (S.cardRuby, furiText).
async function kanaLineFixes(idx, kana, ci, headWord, info) {
  const keys = [], notes = []; let headOut = null;
  for (let j = 0; j < idx.length; j++) {
    const i = idx[j], words = wordsFor(i) || [];
    const fx = kana[j] ? JP.kanaFix(words, kana[j]) : null;
    if (!fx || !fx.length) continue;
    const list = []; let skipTo = -1;
    for (const { k, reading } of fx) {
      if (k <= skipTo) continue;
      const w = words[k];
      const fix = { reading, kind: 'word', meaning: '', auto: 'kana' };
      const head = i === ci && headWord && w === headWord && info && info.word;
      let base = head ? info.word : w.base, br = w.isContent && base ? JP.shiftReading(w.surface, base, reading) : null, pos = w.pos;
      let surface = w.surface, rd = reading;
      // the parser cut a verb in two (生 + ん + で + ない): find the verb whose reading the kana starts with (生む うむ,
      // not 生る なる) and make the pieces one word again, so the sentence splits like the breakdown (his ask)
      const vb = w.isContent ? await verbFromSplit(w.surface, reading, (words[k + 1] || {}).surface) : null;
      if (vb) {
        const e = JP.splitVerbEnd(words, k);
        surface = words.slice(k, e + 1).map(x => x.surface).join('');
        rd = reading + words.slice(k + 1, e + 1).map(x => JP.kataToHira(x.reading)).join('');
        base = vb.word; br = vb.reading; pos = '動詞'; skipTo = e;
        if (head) headOut = vb;
      }
      keys.push(...JP.rubyKeys(surface, rd, (words[(vb ? skipTo : k) + 1] || {}).surface));
      if (list.some(o => o.surface === surface)) continue;
      fix.reading = rd;
      if (br && (head || vb || JP.pitchEntries(base, br).some(e => e.reading === br))) Object.assign(fix, { base, baseReading: JP.hiraToKata(br), pos });
      list.push({ surface, have: words.slice(k, (vb ? skipTo : k) + 1).map(x => JP.kataToHira(x.reading)).join(''), fix });
      notes.push(`${surface} ${list[list.length - 1].have} → ${rd}`);
    }
    await saveLineFixes(i, list);
  }
  return { keys, notes, head: headOut };
}
// 生 (kanji only) read う, followed by ん: a godan verb's stem → 生む / 生ぶ / 生ぬ in the dictionary, reading starting with う
async function verbFromSplit(surface, reading, next) {
  const ENDS = { ん: 'むぶぬ', っ: 'うつる', い: 'くぐ', し: 'す' }, ends = ENDS[(next || '').charAt(0)];
  if (!ends || !/^[\u4e00-\u9fff\u3400-\u4dbf々]+$/.test(surface)) return null;
  const cands = [...ends].map(e => surface + e);
  const rows = await DictDB.lookup(cands).catch(() => []);
  for (const c of cands) {
    const r = rows.find(r => r.e === c && r.r && JP.kataToHira(r.r).startsWith(reading) && JP.kataToHira(r.r).length === reading.length + 1);
    if (r) return { word: c, reading: JP.kataToHira(r.r), rows: rows.filter(x => x.e === c) };
  }
  return null;
}
// Readings Claude gave (R: line) that differ from what the subtitles show
function readingMismatches(i, bd) {
  const out = [];
  const words = wordsFor(i) || [];
  for (const r of bd.readings || []) {
    const text = words.map(w => w.surface).join('');
    const at = text.indexOf(r.surface); if (at < 0) continue;
    let pos = 0, have = '';
    for (const w of words) {
      const a = pos, b = pos + w.surface.length; pos = b;
      if (b <= at || a >= at + r.surface.length) continue;
      if (w.fix) { have = null; break; }
      have += JP.kataToHira(w.reading);
    }
    if (have === null) continue; // already fixed
    const hk = JP.kataToHira(r.reading);
    if (!have.startsWith(hk) && have !== hk) out.push({ ...r, reading: hk, have });
  }
  return out;
}
// Furigana for any Japanese inside a piece of text (English with Japanese mixed in is fine).
function furiText(str, on = S.settings.furiganaCards) {
  str = String(str || '');
  if (!on || !S.tokenizer) return esc(str);
  const h = str.split(/([\u3040-\u30ff\u4e00-\u9fff\u3400-\u4dbf々〆ヶー]+)/).map((part, k) => {
    if (k % 2 === 0 || !JP.hasKanji(part)) return esc(part);
    return applyFixes(JP.groupTokens(S.tokenizer.tokenize(part))).map(w => JP.furiganaHTML(w)).join('');
  }).join('');
  return S.cardRuby ? JP.patchRuby(h, S.cardRuby) : h; // while a card is made: the same readings as its fixed sentence (0.49.6)
}
// Same for rendered HTML (dictionary definitions): walks text nodes.
function furiHTML(html) {
  if (!S.settings.furiganaCards || !S.tokenizer) return html;
  const box = document.createElement('div'); box.innerHTML = html;
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    if (!JP.hasKanji(n.nodeValue) || n.parentElement.closest('ruby')) continue;
    const span = document.createElement('span'); span.innerHTML = furiText(n.nodeValue);
    n.replaceWith(...span.childNodes);
  }
  return box.innerHTML;
}
function audioButton(file, label, cls = '') {
  return `<span class="km-pa"><audio src="${file}" preload="none"></audio><button class="km-btn ${cls}" onclick="var a=this.previousElementSibling;a.currentTime=0;a.play();return false;">▶ ${label}</button></span>`;
}

function breakdownHTML(bd, highlight) {
  if (!bd) return '';
  let h = '';
  if (bd.literal) h += `<div class="km-bd-lit">${esc(bd.literal)}</div>`;
  if (bd.chunks.length) h += '<ol class="km-bd">' + bd.chunks.map(c =>
    `<li${highlight && c.chunk === highlight.chunk ? ' class="km-bd-target"' : ''}><b>${furiText(c.chunk)}</b> <span class="km-bd-m">${furiText(c.meaning)}</span>${c.explanation ? `<div class="km-bd-x">${furiText(c.explanation)}</div>` : ''}${Forms.deep(c, t => furiText(t), 'km-form', true)}</li>`).join('') + '</ol>';
  if (bd.nuance) h += `<div class="km-bd-nu">${furiText(bd.nuance)}</div>`;
  return h;
}

// ---------- cards ----------
// Are the audio + pictures of Kotoba Mine cards really in Anki's media folder on this computer? (his phone showed none, 0.31.6)
async function checkCardMedia() {
  const ids = (await Anki.invoke('findNotes', { query: '"note:Kotoba Mine*"' })).slice(-400);
  const refs = new Set();
  for (let k = 0; k < ids.length; k += 100) {
    for (const n of await Anki.invoke('notesInfo', { notes: ids.slice(k, k + 100) }))
      for (const f of Object.values(n.fields || {})) for (const m of String(f.value || '').matchAll(/\[sound:([^\]]+)\]|src="([^"]+)"/g)) { const x = m[1] || m[2]; if (!/^(https?:|data:)/.test(x)) refs.add(x); }
  }
  const have = new Set(await Anki.invoke('getMediaFilesNames', { pattern: 'kotobamine_*' }));
  const ours = [...refs].filter(x => x.startsWith('kotobamine_')), missing = ours.filter(x => !have.has(x)), odd = [...refs].filter(x => !x.startsWith('kotobamine_'));
  return { notes: ids.length, files: ours.length, missing, odd };
}
const MEDIA_SYNC_HELP = 'On the computer: Anki → Settings (Preferences) → Syncing → tick "Synchronize audio and images too", press Sync and leave Anki open until the media sync at the bottom finishes. On the phone: AnkiMobile → Settings → Syncing → media on; AnkiDroid → Settings → Sync → "Fetch media on sync" on. Then sync the phone again.';
$('#setCheckMedia') && ($('#setCheckMedia').onclick = async () => {
  const out = $('#setCheckMediaMsg'); out.textContent = 'Checking…';
  try {
    const r = await checkCardMedia();
    out.textContent = !r.notes ? 'No Kotoba Mine cards in Anki yet.'
      : r.missing.length ? `${r.missing.length} of ${r.files} audio/picture files of your last ${r.notes} Kotoba Mine notes are missing from Anki on this computer (e.g. ${r.missing.slice(0, 3).join(', ')}). In Anki run Tools → Check Media, then make those cards again.`
      : `All ${r.files} audio and picture files of your last ${r.notes} Kotoba Mine notes are in Anki on this computer, so the cards are fine. If your phone doesn't show them, it's Anki's media sync: ${MEDIA_SYNC_HELP}`;
  } catch (e) { out.textContent = 'Anki: ' + e.message; }
});
function blobToB64(blob) {
  return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(blob); });
}
async function frameAt(t, maxW) {
  if (!S.frameVideo) { S.frameVideo = document.createElement('video'); S.frameVideo.muted = true; S.frameVideo.preload = 'auto'; }
  const v = S.frameVideo;
  const wait = (setup, ms) => new Promise(r => { const to = setTimeout(() => r(false), ms); setup(() => { clearTimeout(to); r(true); }); });
  if (v.dataset.url !== S.videoUrl) { v.src = S.videoUrl; v.dataset.url = S.videoUrl; if (!await wait(done => v.onloadeddata = done, 15000)) { v.dataset.url = ''; return null; } }
  if (!await wait(done => { v.onseeked = done; v.currentTime = t; }, 10000)) return null; // no picture rather than a stuck job
  return Clipper.frameFromVideo(v, maxW);
}
// Character ranges of each word in a line.
function wordRanges(words) { let p = 0; return words.map(w => { const r = [p, p + w.surface.length]; p += w.surface.length; return r; }); }
// Indices of words covered by a chunk of text in line i.
function chunkIndices(i, chunkText) {
  const words = wordsFor(i) || [];
  const text = words.map(w => w.surface).join('');
  const clean = s => s.replace(/[\s、。！？!?,.…「」『』]/g, '');
  let at = text.indexOf(chunkText);
  let len = chunkText.length;
  if (at < 0) { const c = clean(chunkText); at = text.indexOf(c); len = c.length; }
  if (at < 0 || !len) return new Set();
  const set = new Set();
  wordRanges(words).forEach(([a, b], k) => { if (a < at + len && b > at) set.add(k); });
  return set;
}
// the hidden text around word k (or the first hidden word): 並べたくて
function clozeRun(words, set, k) {
  if (!set || !set.size) return '';
  if (!set.has(k)) k = Math.min(...set);
  let a = k, b = k;
  while (set.has(a - 1)) a--;
  while (set.has(b + 1)) b++;
  return words.slice(a, b + 1).map(w => w.surface).join('');
}
// hintFor(hidden text) → what the blank shows ('' = no hint)
function cardLineHTML(i, targetSet, hintFor) {
  const words = wordsFor(i) || [];
  const color = S.settings.colorCards;
  let html = S.speakerMode === 'screen' && S.cues[i].speaker ? `<span class="km-speaker">${esc(S.cues[i].speaker[0])}</span>` : '';
  words.forEach((w, k) => {
    const pat = w.pitch && w.pitch.pattern;
    const txt = S.settings.furiganaCards ? JP.furiganaHTML(w) : esc(w.surface);
    const span = color && pat && w.isContent ? `<span class="pa-${pat}">${txt}</span>` : txt;
    const inT = targetSet && targetSet.has(k);
    const open = inT && !targetSet.has(k - 1), close = inT && !targetSet.has(k + 1);
    const hint = close && hintFor ? hintFor(clozeRun(words, targetSet, k)) : '';
    html += (open ? '{{c1::' : '') + span + (close ? (hint ? '::' + hint.replace(/[:{}]/g, '') : '') + '}}' : '');
  });
  return html;
}
// 0.50.0: where Claude's surface (放っておけ) sits in the line, around word k → [start, end] in characters, or null
function spanOf(words, k, surface) {
  if (k < 0 || !surface) return null;
  const text = words.map(w => w.surface).join(''), hs = words.slice(0, k).map(w => w.surface).join('').length, he = hs + words[k].surface.length;
  for (let a = text.indexOf(surface); a >= 0; a = text.indexOf(surface, a + 1)) if (a < he && a + surface.length > hs) return [a, a + surface.length];
  return null;
}
// the words of a line that overlap a character span
function spanSet(words, [a, b]) {
  const out = new Set(); let p = 0;
  words.forEach((w, k) => { const e = p + w.surface.length; if (e > a && p < b) out.add(k); p = e; });
  return out;
}
function withTimeout(p, ms) { return Promise.race([p.catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]); }
let cardBusy = false;
// target: a hover {cue, idx, w}, or {cue, chunk} from the breakdown, or {cue, line:true}
async function makeCard(target, withContext, pick, opt = {}) {
  if (!target) { toast('Hover over a word first, then press the card key.'); return; }
  if (cardBusy) { toast('Still making the previous card…'); return; }
  cardBusy = true;
  const s = S.settings;
  const ci = target.cue, cue = S.cues[ci];
  let words = wordsFor(ci) || [];
  const working = toast('Making card…', '', 0);
  try {
    // what is being clozed
    let headWord = target.w, chunk = target.chunk || null, targetSet = null;
    if (chunk) {
      targetSet = chunkIndices(ci, chunk.chunk);
      headWord = words.find((w, k) => targetSet.has(k) && w.isContent) || words.find((w, k) => targetSet.has(k));
    } else if (target.line) {
      headWord = words.find(w => w.isContent);
    }
    let info = headWord ? ((S.popupWord && S.popupWord.cue === ci && S.popupWord.idx === target.idx) ? S.popupWord.info : await lookupWord(headWord)) : { word: '', reading: '', ja: [], en: [], pitch: null };
    if (!chunk && !target.line) targetSet = new Set(words.map((w, k) => (w.base === headWord.base && w.pos === headWord.pos && w.isContent) ? k : -1).filter(k => k >= 0));

    // already have a card for this word? ask first
    if (!opt.force && !target.line && info.word && s.dupCheck !== false) {
      const r = await Anki.findWord(info.word).catch(() => null);
      if (r && r.mine) {
        working.remove();
        if (opt.batch) return { dup: true, word: info.word };
        toast(`You already have ${r.mine} Kotoba Mine card${r.mine > 1 ? 's' : ''} for ${info.word}.`, 'warn', 0, [
          ['Make anyway', () => makeCard(target, withContext, pick, { ...opt, force: true })],
          ['Add this sentence to it', () => addExample(target, info, r.mineQuery)],
          ['Show in Anki', () => Anki.guiBrowse(r.mineQuery)],
          ['Cancel', () => {}]]);
        return { dup: true, word: info.word };
      }
    }

    const before = withContext ? +s.ctxBeforeExt : +s.ctxBefore;
    const after = withContext ? +s.ctxAfterExt : +s.ctxAfter;
    const lineIdx = [];
    for (let k = Math.max(0, ci - before); k <= Math.min(S.cues.length - 1, ci + after); k++) lineIdx.push(k);
    // AI: the line's breakdown + card details + every card line in kana (0.49.6), in parallel
    let ai = null, bd = null, kana = null, wc = null, wcSpan = null, exP = null;
    if (s.aiMode !== 'off') {
      working.textContent = 'Making card… asking Claude for the breakdown and English';
      const wordForPrompt = chunk ? chunk.chunk : info.word;
      [bd, ai, kana] = await Promise.all([
        withTimeout(getBreakdown(ci), 60000),
        s.aiOnCards && !target.line ? withTimeout(AI.ask(AI.cardPrompt(wordForPrompt, cue.text, jaDefText(info), chunk ? chunk.chunk : headWord && headWord.surface, jaCard(info)), { json: true }), 60000) : null,
        s.autoFixReadings !== false && S.tokenizer ? withTimeout(AI.kana(lineIdx.map(k => S.cues[k].text)), 60000) : null
      ]);
      // 0.50.0 (his ask): Claude says which word this really is (放っておけ → 放っておく, そこに立て → 立つ, おっと);
      // when it differs from the splitter's pick, the card teaches Claude's word and hides all of it in the sentence
      wc = !chunk && !target.line && headWord ? AI.wordCheck(ai, info.word) : null;
      if (wc) {
        const rows = (await DictDB.lookup([wc.word, wc.reading].filter(Boolean)).catch(() => [])).filter(r => r.e === wc.word);
        const reading = wc.reading || (rows[0] && rows[0].r ? JP.kataToHira(rows[0].r) : '');
        const pos = /[うくすつぬむるぐぶ]$/.test(wc.word) && headWord.pos === '動詞' ? '動詞' : headWord.pos;
        info = { ...info, word: wc.word, reading, rows, ja: rows.filter(r => r.kind === 'ja'), en: rows.filter(r => r.kind !== 'ja'), pitch: JP.pitchFor(wc.word, reading, pos) || null, fix: null, wasWord: info.word };
        if (ai) delete ai.definition_en; // it translated the wrong word's dictionary entry
        if (ai && jaCard(info)) { const d = await withTimeout(defInEnglish(info), 20000); if (d) { ai.definition_en = d.text; if (d.core) ai.meaning_core = d.core; } }
        wcSpan = spanOf(words, words.indexOf(headWord), wc.surface);
        if (wcSpan) targetSet = spanSet(words, wcSpan);
      }
      // every card explains its grammar points (Parts + Pattern), not just names them (0.45.5, his ask)
      // 0.56.0: simple example sentences for the bottom of the card, written while the rest of the card is made
      if (!target.line && !target.scene && +s.cardExamples > 0) {
        const exWord = target.chunk ? target.chunk.chunk : info.word;
        exP = withTimeout(cardExamples(exWord, target.chunk ? '' : info.reading, (target.chunk && target.chunk.meaning) || AI.meanings(ai).core || firstGloss(info.en) || (ai && ai.meaning_here) || '', cue.text), 60000);
      }
      if (bd && bd.chunks.some(c => c.gram && !(c.pattern && c.pattern.name))) { working.textContent = 'Making card… explaining the grammar'; await withTimeout(AI.fillGrammar(bd, cue.text), 60000); saveBdCache(); }
    }
    // the breakdown or the dictionary reads a word differently than the line: fix the line first, so the card's furigana match
    let fixedNote = '';
    S.cardRuby = null;
    if (s.autoFixReadings !== false && S.tokenizer) {
      const fx = cardReadingFixes(ci, bd, target.line || target.chunk ? null : headWord, info);
      const notes = fx.map(f => `${f.surface} ${f.have} → ${f.fix.reading}`);
      let hk = words.indexOf(headWord);
      if (fx.length) {
        await saveLineFixes(ci, fx);
        words = wordsFor(ci) || [];
        if (hk >= 0) headWord = words[hk];
      }
      // 0.49.6: then the AI's kana of every card line has the last word, so the sentence, its furigana, the reading
      // and the explanation all agree (his ask: 生んでない showed な over 生 while the note said 生む うむ)
      if (kana) {
        hk = words.indexOf(headWord);
        const kx = await kanaLineFixes(lineIdx, kana, ci, target.line || target.chunk ? null : headWord, info);
        if (kx.notes.length) {
          notes.push(...kx.notes.filter(n => !notes.includes(n)));
          words = wordsFor(ci) || [];
          if (hk >= 0) headWord = words[hk];
        }
        S.cardRuby = kx.keys.length ? kx.keys : null;
        if (kx.head && !wc) info = { ...info, word: kx.head.word, reading: kx.head.reading, rows: kx.head.rows, ja: kx.head.rows.filter(r => r.kind === 'ja'), en: kx.head.rows.filter(r => r.kind !== 'ja') };
      }
      if (headWord && headWord.fix && !target.line && !target.chunk && !wc) {
        const r = JP.kataToHira(headWord.baseReading || headWord.reading);
        info = { ...info, reading: r, pitch: JP.pitchFor(info.word, r, headWord.pos) || headWord.pitch || null };
      }
      if (notes.length) {
        fixedNote = notes.join(', ');
        if (!opt.batch) toast(`Fixed the reading on this card: ${fixedNote}`, 'ok', 5000);
      }
    }
    // a fix can join words (生 + ん + で + ない → 生んでない): mark the card's word again on the fixed line
    if (wcSpan) targetSet = spanSet(words, wcSpan);
    else if (fixedNote && !target.chunk && !target.line && headWord) targetSet = new Set(words.map((w, k) => (w === headWord || (w.base === headWord.base && w.pos === headWord.pos && w.isContent)) ? k : -1).filter(k => k >= 0));
    if (!chunk && bd && headWord) chunk = bd.chunks.find(c => c.chunk.includes(headWord.surface)) || null;

    // English meaning for the cloze brackets
    let hint = '', otherHint = '';
    const hiddenAt = words.indexOf(headWord), hidden = target.line ? '' : clozeRun(words, targetSet, hiddenAt);
    if (s.clozeHint === 'english') {
      // 0.49.9: only the hidden word's meaning, as a whole phrase; the fuller meaning is on the back (WordMeaning, AIExplanation)
      // 0.59.0 (his ask): in the form it is hidden in (並べたくて → "wanting to line up (and so…)", not "to line up")
      const name = !target.chunk && info.fix && info.fix.meaning;
      hint = (!name && AI.formHint(ai && ai.hint)) || AI.shortHint(name, AI.chunkHint(bd, hidden), target.chunk && target.chunk.meaning, ai && ai.meaning_here, firstGloss(info.en), chunk && chunk.meaning);
      if (target.scene) hint = (bd && bd.translation) || hint; // scene line cards: the whole line's English
      // the same word in another form (a context line's 並べた): its plain meaning, not this form's
      otherHint = name ? hint : AI.shortHint(AI.meanings(ai).core, firstGloss(info.en)) || hint;
    } else if (s.clozeHint === 'reading') hint = otherHint = info.reading;

    const lines = [];
    for (const k of lineIdx) {
      let set = null;
      if (k === ci) set = target.line ? null : targetSet;
      else if (!target.chunk && !target.line && headWord) set = new Set((wordsFor(k) || []).map((w, j) => (w.base === headWord.base && w.pos === headWord.pos && w.isContent) ? j : -1).filter(j => j >= 0));
      const html = cardLineHTML(k, set, t => !hidden || t === hidden ? hint : otherHint);
      lines.push(k === ci ? html : `<span class="km-ctx">${html}</span>`);
    }
    let text = lines.join('<br>');
    if (!text.includes('{{c1::')) text = `{{c1::${lines.join('<br>')}}}`; // whole-line card

    working.textContent = 'Making card… capturing picture and audio';
    const stamp = Date.now();
    const base = `kotobamine_${stamp}`;
    const startV = cueStartVideo(cue), endV = cue.end + S.offset;
    const inLine = video.currentTime >= startV - 0.5 && video.currentTime <= endV + 0.5;
    const pic = inLine ? await Clipper.frameFromVideo(video) : await frameAt((startV + endV) / 2);
    const mp3 = await Clipper.record(S.videoUrl, startV - (+s.padBefore), endV + (+s.padAfter));

    working.textContent = 'Making card… sending to Anki';

    if (pic) await Anki.storeMedia(base + '.jpg', await blobToB64(pic));
    await Anki.storeMedia(base + '.mp3', await blobToB64(mp3));

    // word recording + every pitch pattern, hidden behind a toggle on the card
    let wordAudioHTML = '', pitchAudioHTML = '', wordSound = '';
    const audioWord = !target.line && headWord ? info.word : '';
    const audioReading = info.pitch ? info.pitch.reading : info.reading;
    if (audioWord && s.wordAudio) {
      working.textContent = 'Making card… fetching word audio';
      const wr = await WordAudio.get(audioWord, audioReading, info.pitch ? info.pitch.accent : null, { voicevoxUrl: s.pitchAudio === 'voicevox' ? s.voicevoxUrl : null, speaker: +s.voicevoxSpeaker });
      const wb = wr && wr.blob;
      if (wb) { await Anki.storeMedia(base + '_word.mp3', await blobToB64(wb)); wordSound = `[sound:${base}_word.mp3]`; wordAudioHTML = audioButton(base + '_word.mp3', esc(audioWord) + '（' + esc(audioReading) + '）'); }
    }
    if (audioWord && audioReading && s.pitchAudio !== 'off') {
      working.textContent = 'Making card… voicing the pitch patterns';
      const set = await WordAudio.pitchSet({ reading: audioReading, correct: info.pitch ? info.pitch.accents : [], isVerbOrAdj: ['動詞', '形容詞'].includes(headWord.pos),
        mode: s.pitchAudio, voicevoxUrl: s.voicevoxUrl, speaker: +s.voicevoxSpeaker }).catch(() => []);
      const btns = [];
      for (const p of set) {
        const f = `${base}_pa${p.accent}.mp3`;
        await Anki.storeMedia(f, await blobToB64(p.blob));
        if (p.isCorrect && !wordSound) wordSound = `[sound:${f}]`;
        const name = JP.PATTERN_LABEL[p.pattern].split(' ')[0];
        btns.push(audioButton(f, `<span class="pa-${p.pattern}">${name} [${p.accent}]</span>${p.isCorrect ? ' ✓' : ''}`, p.isCorrect ? 'km-correct' : ''));
      }
      if (btns.length) pitchAudioHTML = `<div class="km-pa-list">${btns.join('')}</div><div class="km-pa-note">${set[0].voice ? 'Voiced by VOICEVOX' : 'Melody only'}, said with が after the word. ✓ is this word's pitch.</div>`;
    }

    const pat = info.pitch && info.pitch.pattern;
    const singleWord = !target.chunk || (targetSet && targetSet.size === 1);
    const chunkReading = targetSet ? words.filter((w, k) => targetSet.has(k)).map(w => JP.kataToHira(w.reading)).join('') : '';
    const freqTxt = !target.line ? (await DictDB.freqOf(target.chunk ? target.chunk.chunk : info.word, target.chunk ? null : info.reading).catch(() => []))
      .filter(f => f.rank != null).map(f => `${freqName(f.dict)} ${f.mode === 'occurrence-based' ? '' : '#'}${Math.round(f.rank).toLocaleString()}`).join(' · ') : '';
    // the sentence without cloze markup, target highlighted (front version: no furigana on the target)
    const unCloze = (html, front) => html.replace(/\{\{c1::([\s\S]*?)(?:::([^}]*))?\}\}/g, (_, t) =>
      `<span class="km-target">${front ? t.replace(/<rt>[\s\S]*?<\/rt>/g, '') : t}</span>`);
    const mn = AI.meanings(ai);
    const fields = {
      Sentence: target.line ? lines.join('<br>') : unCloze(text, false),
      SentenceFront: target.line ? lines.join('<br>') : unCloze(text, true),
      Hint: esc(hint || ''),
      // 0.56.0 (his ask, 並べる showed "to sit side by side (at desks)"): the word's general meaning on top, then HERE:
      // its meaning in this line, naming the set phrase that makes it (机を並べる (set phrase) = sit side by side at desks)
      WordMeaning: esc(target.line ? '' : ((target.chunk && target.chunk.meaning) || (info.fix && info.fix.meaning) || mn.core || (defSaved(info) || {}).core || firstGloss(info.en) || (ai && ai.meaning_here) || (chunk && chunk.meaning) || '')),
      MeaningHere: target.line || target.chunk ? '' : mn.phrase ? `<span class="km-here-ph">${furiText(mn.phrase)}</span> <span class="km-here-k">set phrase</span>= ${furiText(mn.phraseMeaning)}` : mn.here && mn.here.toLowerCase() !== String(mn.core || firstGloss(info.en)).toLowerCase() ? furiText(mn.here) : '',
      WordSound: wordSound,
      Frequency: freqTxt,
      Text: text,
      Word: target.chunk ? target.chunk.chunk : target.line ? '' : info.word,
      Reading: target.chunk ? chunkReading : target.line ? '' : info.reading,
      PitchPattern: singleWord && pat ? `${JP.PATTERN_LABEL[pat]} [${info.pitch.accent}]` : '',
      PitchGraph: singleWord && info.pitch ? `<span class="pa-${pat}">${JP.pitchGraphHTML(info.pitch.reading, info.pitch.accent)}</span>` : esc(target.chunk ? target.chunk.chunk : info.word),
      MeaningJA: furiHTML(info.ja.slice(0, 2).map(r => DictDB.toHTML(r.g)).join('<hr>')),
      MeaningEN: (ai && ai.definition_en ? `<div>${furiText(ai.definition_en).replace(/\n/g, '<br>')}</div>` : '') +
        (info.en.length && !(jaCard(info) && ai && ai.definition_en) ? `<div class="km-jmdict">${info.en.slice(0, 2).map(r => DictDB.toHTML(r.g)).join('')}</div>` : ''),
      SentenceEN: bd && bd.translation ? esc(bd.translation) : ai && ai.sentence_en ? esc(ai.sentence_en) : '',
      AIExplanation: target.chunk ? furiText(target.chunk.meaning + (target.chunk.explanation ? ' — ' + target.chunk.explanation : '')) : ai ? furiText([ai.meaning_here, ai.note].filter(Boolean).join(' — ')) : '',
      WordAudio: wordAudioHTML,
      PitchAudio: pitchAudioHTML,
      Breakdown: breakdownHTML(bd, target.chunk || chunk),
      Picture: pic ? `<img src="${base}.jpg">` : '',
      Audio: `[sound:${base}.mp3]`,
      Source: esc(S.videoName.replace(/\.[^.]+$/, '')),
      Timestamp: fmt(cue.start)
    };
    if (exP) { working.textContent = 'Making card… writing example sentences'; fields.Examples = (await exP) || ''; }
    if (opt.extra) Object.assign(fields, opt.extra); // e.g. the clip around the line (episode clips)
    const tags = [...(s.tags || '').split(/\s+/).filter(Boolean), ...(opt.tags || [])];
    // every card type you turned on in Settings, if this mine has what it needs
    const can = {
      cloze: () => true,
      listenCloze: () => !target.line || !!target.scene,
      listen: () => true,
      word: () => !target.line && !!fields.Word,
      production: () => !!fields.SentenceEN,
      pitch: () => !target.line && !!fields.PitchPattern && !!wordSound,
      wordListen: () => !target.line && !!fields.Word && !!wordSound
    };
    let types = pick ? pick.types : Object.keys(Anki.TYPES).filter(t => !Anki.TYPES[t].hidden && s['ct_' + t]);
    if (!types.length) types = ['cloze'];
    const made = [], skipped = [], failed = [];
    let id = null; const ids = [];
    for (const t of types) {
      if (!can[t]()) { skipped.push(t); continue; }
      const T = Anki.TYPES[t];
      const deck = (pick && pick.decks[t] || '').trim() || (s['ctDeck_' + t] || '').trim() || (T.deck ? `${s.deck}::${T.deck}` : s.deck);
      working.textContent = 'Making card… sending to Anki (' + T.label.split(' (')[0] + ')';
      try {
        await Anki.ensureModel(t);
        await Anki.ensureDeck(deck);
        const nid = await Anki.addNote(deck, Anki.fieldsFor(t, fields), [...tags, 'km-' + t], t);
        id = id || nid; ids.push(nid); made.push(T.label.split(' (')[0]);
      } catch (e) {
        // one type failing must not stop the others
        failed.push(T.label.split(' (')[0] + ': ' + Anki.explainError(e.message));
        console.error('Card type', t, e);
      }
    }
    working.remove();
    if (!made.length && failed.length) throw new Error(failed.join(' · '));
    if (!made.length) throw new Error('None of your card types fit this mine (' + skipped.map(t => Anki.TYPES[t].label.split(' (')[0]).join(', ') + ' need a word, an English line or pitch audio).');
    if (failed.length) toast('Some card types failed: ' + failed.join(' · '), 'err', 9000);
    ankiFindCache.clear();
    const minedKey = headWord && headWord.isContent ? wordKey(headWord) : '';
    if (minedKey) await Migaku.markMined(minedKey).then(refreshStatus).catch(() => {});
    S.lastMade = { ids, word: fields.Word || 'whole line', minedKey, files: [base + '.jpg', base + '.mp3'] };
    logStat('cards', ids.length);
    if (!opt.extra) mineLog(ci, fields.Word || '').catch(e => console.warn('mine log', e));
    if (opt.batch) return { ok: true, ids, word: fields.Word };
    toast(`${made.length > 1 ? made.length + ' cards' : 'Card'} added: ${fields.Word || 'whole line'}${hint ? ' [' + hint + ']' : ''}${made.length > 1 || types.length > 1 ? ' · ' + made.join(', ') : ''}${skipped.length ? ` (skipped ${skipped.map(t => Anki.TYPES[t].label.split(' (')[0]).join(', ')})` : ''}`, 'ok', 6000, [['Open in Anki', () => Anki.guiBrowseNote(id)], [`Undo (${keyName(S.settings.hotkeys.undoCard)})`, () => undoLastCard()]]);
    if (s.openAfterAdd) Anki.guiBrowseNote(id).catch(() => {});
    return { ok: true, ids };
  } catch (e) {
    working.remove();
    if (opt.batch) return { err: e.message };
    toast('Card failed: ' + e.message, 'err', 8000);
    if (/reach Anki|HTTP 403/.test(e.message)) checkAnki();
    console.error(e);
  } finally { cardBusy = false; S.cardRuby = null; }
}
// Undo: delete the notes the last mine made (and forget it as mined)
async function undoLastCard() {
  const L = S.lastMade;
  if (!L) { toast('Nothing to undo.'); return; }
  try {
    await Anki.deleteNotes(L.ids);
    if (L.minedKey) await Migaku.unmarkMined(L.minedKey).then(refreshStatus).catch(() => {});
    ankiFindCache.clear(); logStat('cards', -L.ids.length);
    S.lastMade = null;
    toast(`Removed ${L.ids.length} card${L.ids.length > 1 ? 's' : ''} for ${L.word}.`, 'ok', 3000);
  } catch (e) { toast('Undo failed: ' + e.message, 'err'); }
}
// 0.56.0 (his ask): 1–2 extra simple sentences at the bottom of the card that use the word in other situations, made of
// words he already knows. Claude writes 4; each is split here, the words he doesn't know yet (apart from the card's
// word) are counted, and the simplest ones go on the card. Readings come from Claude's kana of each sentence.
async function cardExamples(word, reading, meaning, sentence) {
  const n = Math.min(2, Math.max(0, +S.settings.cardExamples || 0));
  if (!n || !word || !S.tokenizer || S.settings.aiMode === 'off') return '';
  const a = await AI.ask(AI.examplesPrompt(word, reading, meaning, sentence, Migaku.knownSample(300), 4), { json: true, tier: AI.tiers()[1] }).catch(() => null);
  const list = AI.parseExamples(a);
  if (!list.length) return '';
  const parsed = list.map(x => applyFixes(JP.groupTokens(S.tokenizer.tokenize(x.ja))));
  const unknown = parsed.map((ws, i) => {
    const x = list[i], text = ws.map(w => w.surface).join(''), pa = text.indexOf(x.part), pb = pa + x.part.length;
    let p = 0, u = 0;
    for (const w of ws) {
      const e = p + w.surface.length, inPart = pa >= 0 && e > pa && p < pb; p = e;
      if (inPart || !isMineable(w)) continue;
      const st = Migaku.status(wordKey(w), w.surface);
      if (st !== 'KNOWN' && st !== 'IGNORED') u++;
    }
    return u;
  });
  const furi = S.settings.furiganaCards;
  return AI.pickExamples(list, unknown, n).map(x => {
    const ws = parsed[list.findIndex(y => y.ja === x.ja)];
    const { html } = JP.exampleHTML(ws, furi ? x.kana : null, x.part, w => furi ? JP.furiganaHTML(w) : esc(w.surface));
    return `<div class="km-ex km-gex km-aex"><div>${html}</div><div class="km-gex-en">${esc(x.en)}</div>${x.use ? `<div class="km-aex-use">${esc(x.use)}</div>` : ''}</div>`;
  }).join('');
}
// Add the current line as another example on the existing card(s)
async function addExample(target, info, query) {
  const t = toast('Adding this sentence to your card…', '', 0);
  try {
    const ci = target.cue, cue = S.cues[ci];
    // same reading fixes as a new card: the breakdown's, and the dictionary's for this word
    if (S.settings.autoFixReadings !== false && S.tokenizer) {
      const bd = S.settings.aiMode !== 'off' ? await withTimeout(getBreakdown(ci), 60000) : null;
      const w0 = (wordsFor(ci) || []).find(w => w.surface === target.w.surface) || target.w;
      await saveLineFixes(ci, cardReadingFixes(ci, bd, w0, info));
    }
    const words = wordsFor(ci) || [];
    const set = new Set(words.map((w, k) => (w.base === target.w.base && w.isContent) ? k : -1).filter(k => k >= 0));
    const line = cardLineHTML(ci, set, '').replace(/\{\{c1::([\s\S]*?)(?:::[^}]*)?\}\}/g, '<span class="km-target">$1</span>');
    const base = `kotobamine_${Date.now()}_ex`;
    const mp3 = await Clipper.record(S.videoUrl, cueStartVideo(cue) - (+S.settings.padBefore), cue.end + S.offset + (+S.settings.padAfter));
    await Anki.storeMedia(base + '.mp3', await blobToB64(mp3));
    const ex = `<div class="km-ex">${line} [sound:${base}.mp3] <span class="km-src">${esc(S.videoName.replace(/\.[^.]+$/, ''))} · ${fmt(cue.start)}</span></div>`;
    const ids = await Anki.invoke('findNotes', { query });
    const notes = await Anki.invoke('notesInfo', { notes: ids });
    for (const n of notes) {
      for (const f of ['Examples']) if (!n.fields[f]) { /* older note type: field gets added below */ }
      await Anki.ensureModel(Object.keys(Anki.TYPES).find(k => Anki.TYPES[k].model === n.modelName) || 'cloze');
      const cur = (n.fields.Examples && n.fields.Examples.value) || '';
      await Anki.invoke('updateNoteFields', { note: { id: n.noteId, fields: { Examples: cur + ex } } });
    }
    t.remove(); toast(`Added the sentence to ${notes.length} card${notes.length > 1 ? 's' : ''} for ${info.word}.`, 'ok', 3500);
  } catch (e) { t.remove(); toast('Could not add the sentence: ' + e.message, 'err'); }
}


// ---------- Migaku: word status + what to mine ----------
// Content words worth tracking: no names, numbers, pronouns or grammar nouns.
function isMineable(w) {
  if (!w.isContent) return false;
  if (w.fix && w.fix.kind === 'name') return false; // names you fixed never count as new / i+1 (0.35.1)
  if (S.settings.skipNoise && S.noise && S.noise.skip[wordKey(w)]) return false; // names / sound effects / cries the AI found
  const t = w.tokens[0];
  if (t.pos === '名詞' && /^(固有名詞|数|代名詞|非自立|接尾)$/.test(t.pos_detail_1)) return false;
  if (/^(感動詞|フィラー|接頭詞)$/.test(t.pos)) return false;
  if (/^[぀-ヿー]$/.test(wordKey(w))) return false;
  return true;
}
function wordKey(w) { return w.base && w.base !== '*' ? w.base : w.surface; }
// Per-line statuses. NEW = not in Migaku at all, otherwise Migaku's own status.
// Adjacent words that Migaku knows as one word (気持ち+悪い → 気持ち悪い) share it.
function cueStatus(i) {
  const ws = wordsFor(i);
  if (!ws || !Migaku.has()) return null;
  if (ws.st) return ws.st;
  const st = ws.map(() => null), keys = ws.map(w => wordKey(w));
  for (let k = 0; k < ws.length; k++) {
    if (!ws[k].isJapanese) continue;
    for (let n = 3; n >= 2; n--) {
      const span = ws.slice(k, k + n);
      if (span.length < n || !span.every(w => w.isJapanese) || !span.some(isMineable)) continue;
      const form = span.slice(0, -1).map(w => w.surface).join('') + wordKey(span[n - 1]);
      const hit = Migaku.status(form, span.map(w => w.surface).join(''));
      if (hit && JP.hasKanji(form)) { for (let j = k; j < k + n; j++) { st[j] = hit; keys[j] = form; } k += n - 1; break; }
    }
  }
  ws.forEach((w, k) => { if (!st[k] && isMineable(w)) st[k] = Migaku.status(wordKey(w), w.surface) || 'NEW'; });
  ws.st = st; ws.keys = keys;
  return st;
}
function wordStatus(i, k) { const st = cueStatus(i); return st ? st[k] : null; }
function statusClass(st) {
  return st === 'NEW' || st === 'UNKNOWN' ? 'st-new' : st === 'LEARNING' ? 'st-learning' : '';
}
function targetLength() {
  const m = S.settings.mineLength;
  if (m === 'short') return 10; if (m === 'medium') return 18; if (m === 'long') return 28;
  const known = (Migaku.meta && Migaku.meta.counts && Migaku.meta.counts.KNOWN) || 0;
  return known < 1500 ? 12 : known < 5000 ? 18 : 26;
}
// Score every line: which words are new, how hard it is, and pick the best
// sentence for each new word (i+1 first, then fewest new words, then length).
function analyzeEpisode() {
  S.mine = null; S.mineStop = null;
  if (!S.tokenizer || !S.cues.length || !Migaku.has()) { updateCompChip(); return null; }
  const countLearning = S.settings.mineLearning;
  const want = targetLength();
  let known = 0, learning = 0, total = 0;
  const words = new Map(), lines = [], learnLines = new Set(), ankiLines = new Set();
  S.cues.forEach((c, i) => {
    const ws = wordsFor(i) || [];
    const sts = cueStatus(i) || [];
    const unk = new Map();
    let content = 0, solid = true;
    ws.forEach((w, k) => {
      const st = sts[k];
      if (!st) return;
      if (k > 0 && ws.keys[k] === ws.keys[k - 1] && sts[k - 1] === st) return; // rest of a compound
      content++; total++;
      // 0.40.2 (his ask): lines to review the words you study: a word you're learning / a word with an Anki card
      if (st === 'LEARNING') learnLines.add(i);
      if (st !== 'IGNORED' && (Migaku.ankiInfo(ws.keys[k]) || Migaku.ankiInfo(wordKey(w)))) ankiLines.add(i);
      if (st === 'KNOWN' || st === 'IGNORED') { known++; return; }
      if (st === 'LEARNING') { learning++; if (countLearning) return; }
      solid = false;
      const key = ws.keys[k];
      if (!unk.has(key)) unk.set(key, k);
      let e = words.get(key);
      if (!e) words.set(key, e = { key, w, status: st, count: 0, cues: new Set() });
      e.count++; e.cues.add(i);
    });
    const len = c.text.replace(/\s/g, '').length;
    // 1 at the preferred length, falling off either side
    const fit = Math.max(0, 1 - Math.abs(len - want) / want);
    lines.push({ i, unk, content, len, fit, solid: solid && content > 0 });
  });
  // lines where every word is known or being learned: ones you should be able to read
  const knownLines = new Set(lines.filter(l => l.solid).map(l => l.i));
  const spoken = lines.filter(l => l.content > 0).length;
  const i1 = new Set(lines.filter(l => l.unk.size === 1).map(l => l.i));
  const list = [];
  for (const e of words.values()) {
    if (e.status === 'LEARNING') continue; // already being studied
    let best = null;
    for (const i of e.cues) {
      const l = lines[i];
      const score = (l.unk.size === 1 ? 100 : l.unk.size === 2 ? 40 : 0) - l.unk.size * 5 + l.fit * 20;
      if (!best || score > best.score) best = { i, k: l.unk.get(e.key), n: l.unk.size, score };
    }
    if (best) list.push({ ...e, best });
  }
  list.sort((a, b) => (a.best.n === 1 ? 0 : 1) - (b.best.n === 1 ? 0 : 1) || b.count - a.count || b.best.score - a.best.score);
  S.mine = { list, i1, known, learning, total, want, knownLines, spoken, lines, learnLines, ankiLines };
  S.mineRanks = null;
  if (S.settings.minePause) mineStopRefresh().catch(e => console.warn('minePause', e));
  updateCompChip();
  if (S.settings.skipNoise) noiseAuto();
  return S.mine;
}
$('#btnSync').onclick = async () => {
  const b = $('#btnSync'); b.disabled = true;
  const t = toast('Syncing…', '', 0);
  const msgs = [];
  try {
    try {
      const meta = await Migaku.sync(m => t.textContent = m);
      msgs.push(`Migaku ${(meta.counts.KNOWN || 0).toLocaleString()} known, ${(meta.counts.LEARNING || 0).toLocaleString()} learning`);
    } catch (e) {
      toast('Migaku sync failed: ' + e.message, 'err', 10000, [['Open Migaku', () => chrome.tabs.create({ url: 'https://study.migaku.com/' })]]);
    }
    if (S.settings.ankiSync) {
      try {
        const am = await Migaku.syncAnki(S.settings.ankiKnownQuery, S.settings.ankiWordFields, m => t.textContent = m);
        msgs.push(`Anki ${am.counts.KNOWN.toLocaleString()} mature, ${am.counts.LEARNING.toLocaleString()} learning, ${am.counts.DUE.toLocaleString()} due today`);
      } catch (e) { toast('Anki sync failed: ' + e.message, 'err', 8000); }
    }
    t.remove();
    if (msgs.length) {
      const c = Migaku.combined();
      toast(`Synced: ${msgs.join(' · ')}. Combined: ${c.known.toLocaleString()} known words.`, 'ok', 7000);
    }
    S.level = null; showSyncState(); refreshStatus(); if (S.tab === 'level') renderLevel();
    if (msgs.length) { await chrome.storage.local.set({ cardsSinceSync: 0 }); S.syncAsked = 0; }
    if (Migaku.meta && S.settings.ankiMatureFromMigaku !== 'off') ankiMatureFromMigaku().catch(e => console.warn('mature', e));
  } finally { b.disabled = false; }
};
// Kotoba Mine cards in Anki whose word Migaku says you know, but that aren't mature yet (interval under 21 days):
// offer to make them mature (next review in 21 days, interval 21). Asks first unless set to do it by itself.
async function ankiMatureFromMigaku() {
  const ids = await Anki.invoke('findCards', { query: '"note:Kotoba Mine*" prop:ivl<21 -is:suspended' });
  if (!ids || !ids.length) return 0;
  const todo = [], words = new Set();
  for (let i = 0; i < ids.length; i += 400) for (const c of await Anki.invoke('cardsInfo', { cards: ids.slice(i, i + 400) })) {
    const w = ((c.fields.Word && c.fields.Word.value) || '').replace(/<[^>]*>/g, '').trim();
    if (w && Migaku.migakuStatus(w) === 'KNOWN' && c.interval < 21) { todo.push(c.cardId); words.add(w); }
  }
  if (!todo.length) return 0;
  const go = async () => {
    await Anki.invoke('setDueDate', { cards: todo, days: '21!' });
    toast(`Made ${todo.length} Anki card${todo.length > 1 ? 's' : ''} mature (${words.size} word${words.size > 1 ? 's' : ''} Migaku says you know).`, 'ok', 5000);
  };
  if (S.settings.ankiMatureFromMigaku === 'auto') { await go(); return todo.length; }
  const list = [...words].slice(0, 6).join('、') + (words.size > 6 ? '…' : '');
  toast(`Migaku says you know ${words.size} word${words.size > 1 ? 's' : ''} whose Kotoba Mine card${todo.length > 1 ? 's are' : ' is'} still young in Anki (${list}). Make ${todo.length > 1 ? 'them' : 'it'} mature (next review in 21 days)?`, '', 0,
    [['Make mature', () => go().catch(e => toast('Anki: ' + e.message, 'err'))], ['Show in Anki', () => Anki.guiBrowse('cid:' + todo.join(','))], ['Not now', () => {}]]);
  return todo.length;
}
function showSyncState() {
  const b = $('#btnSync');
  if (Migaku.has()) Library.setStat('known', Migaku.combined().known).catch(() => {});
  if (!Migaku.has()) { b.textContent = 'Sync'; b.title = 'Read your known and learning words from Migaku (open study.migaku.com in this browser) and Anki'; return; }
  const c = Migaku.combined(), m = Migaku.meta, a = Migaku.ankiMeta;
  b.textContent = `Known ✓ ${c.known.toLocaleString()}`;
  b.title = `Combined known words: ${c.known.toLocaleString()} (learning ${c.learning.toLocaleString()})\n` +
    `Migaku: ${c.migakuKnown.toLocaleString()} known${m ? ', synced ' + new Date(m.at).toLocaleString() : ', not synced'}\n` +
    `Anki: ${c.ankiKnown.toLocaleString()} mature${a ? `, ${a.counts.DUE} due today, synced ${new Date(a.at).toLocaleString()}` : ', not synced'}\n` +
    `Marked known here: ${c.marked.toLocaleString()}\nClick to sync again.`;
  if (typeof checkMigaku === 'function' && typeof STATUS !== 'undefined') checkMigaku();
}
function refreshStatus() {
  for (const ws of S.words.values()) delete ws.st; S.stVer = (S.stVer || 0) + 1;
  analyzeEpisode();
  S.lastActive = -2; renderSubtitle(true);
  if (S.cues.length) renderTranscript();
  if (S.tab === 'mine') renderMine();
}
const PANELS = { transcript: () => {}, mine: () => renderMine(), queue: () => renderQueue(), level: () => renderLevel(), library: () => renderLibrary(), clips: () => renderClipsTab(), stats: () => renderStats() };
$('#transcriptHead .tabs').addEventListener('wheel', e => { const t = e.currentTarget; if (t.scrollWidth > t.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { t.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
function showTab(tab) {
  S.tab = tab;
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const onTab = document.querySelector(`#transcriptHead .tab[data-tab="${tab}"]`); if (onTab) onTab.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // tab row may scroll when narrow
  for (const p of Object.keys(PANELS)) $('#' + p).hidden = p !== tab;
  $('#followWrap').hidden = tab !== 'transcript';
  $('#lineFilterWrap').hidden = tab !== 'transcript';
  if (tab !== 'transcript' && !S.settings.showTranscript) { S.settings.showTranscript = true; saveSettings(); }
  PANELS[tab]();
  // the line / word you picked in another tab is picked here too
  const pn = $(tab === 'mine' ? '#mineList' : '#' + tab);
  setTimeout(() => applyPick(pn, true), 60); setTimeout(() => applyPick(pn, true), 400);
}
document.querySelectorAll('.tab').forEach(b => b.onclick = () => showTab(b.dataset.tab));
function levelNote(pct) {
  if (pct >= 95) return 'Easy for you. Good for relaxed watching; few new words.';
  if (pct >= 85) return 'A great fit for mining: most lines are i+1 or close.';
  if (pct >= 70) return 'Challenging. Mine the i+1 lines and skip the rest.';
  return 'Hard at your level. Expect lots of lines with several new words.';
}
function renderMine() {
  const head = $('#mineHead'), box = $('#mineList');
  if (!Migaku.has()) {
    head.innerHTML = '<b>Sync Migaku first.</b><p class="hint">Sign in at study.migaku.com in this browser, then press <b>Sync Migaku</b> at the top. Kotoba Mine reads your known and learning words from there.</p>';
    box.innerHTML = ''; return;
  }
  if (!S.cues.length) { head.innerHTML = '<p class="hint">Open subtitles to see which words to mine.</p>'; box.innerHTML = ''; return; }
  if (!S.mine) analyzeEpisode();
  const m = S.mine;
  if (!m) { head.innerHTML = '<p class="hint">Still loading the tokenizer…</p>'; return; }
  const pct = m.total ? Math.round(100 * m.known / m.total) : 0;
  const pctL = m.total ? Math.round(100 * (m.known + m.learning) / m.total) : 0;
  const n1 = m.list.filter(e => e.best.n === 1).length;
  head.innerHTML = `<div><span class="big">${pct}%</span> of words known <span class="hint">(${pctL}% with learning)</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div>${esc(levelNote(pct))}</div>
    <div class="hint">${m.list.length} new words · ${n1} with an i+1 line · ${m.i1.size} i+1 lines · aiming for ~${m.want}-character sentences</div>`;
  const view = S.mineView === 'grammar' ? 'grammar' : 'words';
  head.insertAdjacentHTML('beforeend', `<div class="mine-views">${[['words', 'Words & sentences'], ['grammar', 'Grammar']].map(([v, l]) => `<button type="button" data-view="${v}" class="${v === view ? 'on' : ''}">${l}</button>`).join('')}</div>`);
  head.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { S.mineView = b.dataset.view; renderMine(); });
  if (view === 'grammar') return renderMineGrammar(head, box);
  return renderMineFiltered(head, box);
  box.innerHTML = m.list.slice(0, 150).map((e, n) => {
    const w = wordsFor(e.best.i)[e.best.k];
    const badge = e.best.n === 1 ? '<span class="badge">i+1</span>' : `<span class="badge i2">i+${e.best.n}</span>`;
    const line = wordSpans(e.best.i, S.settings.pitchColors === 'all').replace(`data-w="${e.best.k}"`, `data-w="${e.best.k}" data-t="1"`);
    return `<div class="mine-row" data-n="${n}"><div class="mr-top"><span class="mr-word">${esc(e.key)}</span>${badge}${e.count > 1 ? (e.cues ? xnBadge(e.cues, e.best.i, `×${e.count}`) : `<span class="badge n">×${e.count}</span>`) : ''}<span class="mr-mean" data-mean="${n}"></span><button class="btn small ghost" type="button" data-q="${n}" title="Add to the mining queue">+ Queue</button><button class="btn small" type="button" data-card="${n}" title="Make a card for this word from this line">Card</button></div><div class="mr-line">${line}</div></div>`;
  }).join('') || '<p class="hint" style="padding:12px">No new words in this episode. Nice!</p>';
  box.querySelectorAll('[data-t]').forEach(el => el.classList.add('target'));
  // short English glosses, filled in as they come
  m.list.slice(0, 150).forEach(async (e, n) => {
    const info = await lookupWord(e.w).catch(() => null);
    const el = box.querySelector(`[data-mean="${n}"]`);
    if (el && info) el.textContent = listMeaning(info);
  });
}
// ---------- Mine filters: one panel for sentence type, word type, level and frequency ----------
const MF_DEFAULT = { rec: true, newN: [1], pos: [], posX: [], lv: [], lvX: [], kata: 0, top: 0, sort: 'best', dict: '' };
const isKataWord = w => /^[\u30a0-\u30ffー・]+$/.test(w.surface) || /^[\u30a0-\u30ffー・]+$/.test(w.base || '');
const MF_POS = [['noun', 'Nouns'], ['verb', 'Verbs'], ['adj', 'Adjectives'], ['adv', 'Adverbs'], ['other', 'Other']];
const MF_LV = ['N5', 'N4', 'N3', 'N2', 'N1', 'rare'];
function mf() { return S.settings.mineFilters = { ...MF_DEFAULT, ...(S.settings.mineFilters || {}) }; }
function posGroup(w) {
  const t = w.tokens && w.tokens[0];
  if (t && t.pos === '名詞' && t.pos_detail_1 === '形容動詞語幹') return 'adj';
  return w.pos === '名詞' ? 'noun' : w.pos === '動詞' ? 'verb' : w.pos === '形容詞' || w.pos === '形容動詞' ? 'adj' : w.pos === '副詞' ? 'adv' : 'other';
}
function lvOf(rank) {
  if (rank == null) return 'rare';
  for (const [l, n] of JLPT_VOCAB) if (rank <= n) return l;
  return 'rare';
}
// a line is a "recommended sentence": 3–8 words, no filler, names in brackets or sound effects
function recLine(i) {
  const c = S.cues[i], ws = wordsFor(i);
  if (!ws || /[\[\(（【♪〈《]/.test(c.text) || hasFiller(ws)) return 0;
  const n = lineUnits(ws).length;
  return n >= 3 && n <= 8 ? n : 0;
}
async function mineRanks(dict) {
  if (!dict) return new Map();
  const m = S.mine;
  if (S.mineRanks && S.mineRanks.dict === dict && S.mineRanks.m === m) return S.mineRanks.map;
  const map = await DictDB.freqRanks(dict, m.list.map(e => e.key)).catch(() => new Map());
  S.mineRanks = { dict, map, m };
  return map;
}
// frequency list the filters use, and the rank of each new word in it
async function mineRankList(F) {
  const dicts = (await DictDB.freqDicts().catch(() => [])).filter(d => d.mode !== 'occurrence-based');
  const dict = (dicts.some(d => d.title === F.dict) && F.dict) || (dicts[0] && dicts[0].title) || '';
  return { dicts, dict, ranks: await mineRanks(dict) };
}
// the filters, shared by the Mine list and "pause on Mine filters": does this word pass, does this line pass
function mineWordOk(e, F, ranks) {
  const pos = posGroup(e.w), rank = ranks.get(e.key), lv = lvOf(rank);
  if (F.pos.length && !F.pos.includes(pos)) return false;
  if (F.posX.includes(pos)) return false;
  if (F.kata && (F.kata > 0) !== isKataWord(e.w)) return false;
  if (F.lv.length && !F.lv.includes(lv)) return false;
  if (F.lvX.includes(lv)) return false;
  return !F.top || (rank != null && rank <= F.top);
}
function mineLineOk(i, F, m) {
  if (F.newN.length && !F.newN.includes(Math.min(m.lines[i].unk.size, 3))) return false;
  return !F.rec || !!recLine(i);
}
async function renderMineFiltered(head, box) {
  const F = mf(), m = S.mine;
  const { dicts, dict, ranks } = await mineRankList(F);
  if (F.dict && F.dict !== dict) F.dict = '';
  const chip = (grp, val, label, on, tip) => `<button type="button" class="mf-chip${on === -1 ? ' off' : on ? ' on' : ''}" data-mf="${grp}" data-v="${val}"${tip ? ` title="${esc(tip)}"` : ''}>${label}</button>`;
  // word type / katakana / level: click = only these (green), again = hide these (red), again = no filter
  const tri = (inc, exc, v) => inc.includes(v) ? 1 : exc.includes(v) ? -1 : 0;
  // pick each word's best line under the current filters
  const shown = [];
  for (const e of m.list) {
    if (!mineWordOk(e, F, ranks)) continue;
    const rank = ranks.get(e.key);
    let best = null;
    for (const i of e.cues) {
      if (!mineLineOk(i, F, m)) continue;
      const l = m.lines[i], unk = l.unk.size, rn = recLine(i);
      const score = -unk * 50 + (rn ? (rn <= 6 ? 30 : 15) : 0) + l.fit * 20;
      if (!best || score > best.score) best = { i, k: l.unk.get(e.key), unk, score, n: rn || lineUnits(wordsFor(i) || []).length };
    }
    if (!best) continue;
    shown.push({ ent: e, ...best, rank, pos: posGroup(e.w), lv: lvOf(rank) });
  }
  const by = { best: (a, b) => a.unk - b.unk || b.score - a.score || b.ent.count - a.ent.count,
    common: (a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9), count: (a, b) => b.ent.cues.size - a.ent.cues.size || (a.rank ?? 1e9) - (b.rank ?? 1e9),
    time: (a, b) => a.i - b.i };
  shown.sort(by[F.sort] || by.best);
  S.mineShown = shown;
  const active = (F.rec ? 1 : 0) + F.newN.length + F.pos.length + F.posX.length + F.lv.length + F.lvX.length + (F.kata ? 1 : 0) + (F.top ? 1 : 0);
  head.insertAdjacentHTML('beforeend', `<div class="mf">
    <div class="mf-row"><span class="mf-lab">Sentences</span>${chip('rec', 1, '★ Recommended', F.rec, 'Lines of 3–8 words with no filler, names in brackets or sound effects')}${chip('newN', 1, 'i+1', F.newN.includes(1), 'Lines with exactly one new word')}${chip('newN', 2, 'i+2', F.newN.includes(2), 'Lines with two new words')}${chip('newN', 3, 'i+3+', F.newN.includes(3), 'Lines with three or more new words')}</div>
    <div class="mf-row"><span class="mf-lab">Word type</span>${MF_POS.map(([v, l]) => chip('pos', v, l, tri(F.pos, F.posX, v))).join('')}${chip('kata', 1, 'Katakana', F.kata, 'Words written only in katakana (mostly loanwords)')}</div>
    <div class="mf-row"><span class="mf-lab">Level</span>${dict ? MF_LV.map(v => chip('lv', v, v === 'rare' ? 'Rarer' : v, tri(F.lv, F.lvX, v), v === 'rare' ? `Ranked past ${JLPT_VOCAB[4][1].toLocaleString()} (or not in the list)` : `About ${v}, by ${freqName(dict)} rank`)).join('') : '<span class="hint">Download a frequency list in Dictionaries to filter by level.</span>'}</div>
    ${dict ? `<div class="mf-row"><span class="mf-lab">Most common</span><select id="mfTop">${[[0, 'Any'], [1000, 'Top 1,000'], [2000, 'Top 2,000'], [5000, 'Top 5,000'], [10000, 'Top 10,000'], [20000, 'Top 20,000']].map(([v, l]) => `<option value="${v}"${F.top === v ? ' selected' : ''}>${l}</option>`).join('')}</select>${dicts.length > 1 ? `<select id="mfDict" title="Frequency list used for level and rank">${dicts.map(d => `<option value="${esc(d.title)}"${d.title === dict ? ' selected' : ''}>${esc(freqName(d.title))}</option>`).join('')}</select>` : `<span class="hint">${esc(freqName(dict))}</span>`}</div>` : ''}
    <div class="mf-row"><span class="mf-lab">Sort</span><select id="mfSort">${[['best', 'Best sentence first'], ['common', 'Most common word first'], ['count', 'Most times in episode'], ['time', 'Order in episode']].map(([v, l]) => `<option value="${v}"${F.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
      ${active ? '<button type="button" class="linkish" id="mfClear">Clear filters</button>' : ''}<button type="button" class="linkish" id="mfReset" title="Recommended + i+1">Recommended preset</button></div>
    <div class="mf-count"><b>${shown.length}</b> of ${m.list.length} new words${shown.length ? ` <button class="btn small" type="button" id="mfQueue">Queue ${Math.min(shown.length, 50)}</button>` : ''}</div>
    <label class="chk mf-pause"><input type="checkbox" id="mfPause"${S.settings.minePause ? ' checked' : ''}> Pause the video on these lines</label>
  </div>`);
  $('#mfPause').onchange = e => setMinePause(e.target.checked, true);
  const save = () => { saveSettings(); renderMine(); };
  head.querySelectorAll('[data-mf]').forEach(b => b.onclick = () => {
    const g = b.dataset.mf, v = /^\d+$/.test(b.dataset.v) ? +b.dataset.v : b.dataset.v;
    if (g === 'rec') F.rec = !F.rec;
    else if (g === 'kata') F.kata = F.kata === 0 ? 1 : F.kata === 1 ? -1 : 0;
    else if (g === 'pos' || g === 'lv') {
      const inc = F[g], exc = F[g + 'X'], i = inc.indexOf(v), x = exc.indexOf(v);
      if (i >= 0) { inc.splice(i, 1); exc.push(v); } else if (x >= 0) exc.splice(x, 1); else inc.push(v);
    } else { const a = F[g], j = a.indexOf(v); j >= 0 ? a.splice(j, 1) : a.push(v); }
    save();
  });
  $('#mfTop') && ($('#mfTop').onchange = e => { F.top = +e.target.value; save(); });
  $('#mfDict') && ($('#mfDict').onchange = e => { F.dict = e.target.value; save(); });
  $('#mfSort').onchange = e => { F.sort = e.target.value; save(); };
  $('#mfClear') && ($('#mfClear').onclick = () => { Object.assign(F, { rec: false, newN: [], pos: [], posX: [], lv: [], lvX: [], kata: 0, top: 0 }); save(); });
  $('#mfReset').onclick = () => { Object.assign(F, { rec: true, newN: [1], pos: [], posX: [], lv: [], lvX: [], kata: 0, top: 0, sort: 'best' }); save(); };
  $('#mfQueue') && ($('#mfQueue').onclick = () => {
    let n = 0;
    for (const x of shown.slice(0, 50)) { if (S.queue.some(q => q.key === x.ent.key)) continue; S.queue.push({ key: x.ent.key, cue: x.i, idx: x.k }); n++; }
    saveQueue(); toast(`Queued ${n} word${n === 1 ? '' : 's'}.`, 'ok', 2500, [['Open Queue', () => showTab('queue')]]);
  });
  const LIMIT = 150;
  box.innerHTML = shown.slice(0, LIMIT).map((x, n) => {
    const line = wordSpans(x.i, S.settings.pitchColors === 'all').replace(`data-w="${x.k}"`, `data-w="${x.k}" data-t="1"`);
    return `<div class="mine-row mf-item" data-mn="${n}"><div class="mr-top"><span class="mr-word">${esc(x.ent.key)}</span><span class="badge${x.unk === 1 ? '' : ' i2'}">i+${x.unk}</span><span class="badge n">${({ noun: 'noun', verb: 'verb', adj: 'adj', adv: 'adverb', other: 'other' })[x.pos]}</span>${dict ? `<span class="badge n" title="${esc(freqName(dict))} rank">${x.rank != null ? '#' + x.rank.toLocaleString() : 'rare'}${x.lv !== 'rare' ? ' · ' + x.lv : ''}</span>` : ''}${x.ent.cues.size > 1 ? xnBadge(x.ent.cues, x.i, `×${x.ent.cues.size}`) : ''}<span class="mr-mean" data-mfmean="${n}"></span><button class="btn small ghost" type="button" data-mfq="${n}" title="Add to the mining queue">+ Queue</button><button class="btn small" type="button" data-mfcard="${n}">Card</button></div><div class="mr-line">${line}</div></div>`;
  }).join('') || `<p class="hint" style="padding:12px">No words match these filters.${active ? ' Try turning some off.' : ''}</p>`;
  if (shown.length > LIMIT) box.insertAdjacentHTML('beforeend', `<p class="hint" style="padding:8px 12px">Showing the first ${LIMIT}. Narrow the filters to see the rest.</p>`);
  box.querySelectorAll('[data-t]').forEach(el => el.classList.add('target'));
  shown.slice(0, LIMIT).forEach(async (x, n) => {
    const info = await lookupWord(wordsFor(x.i)[x.k]).catch(() => null);
    const el = box.querySelector(`[data-mfmean="${n}"]`); if (el && info) el.textContent = listMeaning(info);
  });
}
$('#mineList').addEventListener('click', e => {
  const row = e.target.closest('.mf-item'); if (!row) return;
  e.stopImmediatePropagation();
  const x = S.mineShown[+row.dataset.mn];
  if (e.target.closest('[data-mfq]')) { if (!S.queue.some(q => q.key === x.ent.key)) { S.queue.push({ key: x.ent.key, cue: x.i, idx: x.k }); saveQueue(); toast('Queued ' + x.ent.key, 'ok', 1500); } return; }
  if (e.target.closest('[data-mfcard]')) { makeCard({ cue: x.i, idx: x.k, w: wordsFor(x.i)[x.k] }, false); return; }
  playLineOnce(x.i);
}, true);
// ---------- recommended sentences: short (3–6 words), one new noun or verb, no filler ----------
const TARGET_WEIGHT = { '名詞': 1, '動詞': 1, '形容詞': 0.7, '形容動詞': 0.7, '副詞': 0.4 };
function lineUnits(ws) { return ws.filter(w => JP.hasJapanese(w.surface) && w.pos !== '記号'); }
function hasFiller(ws) { return ws.some(w => w.tokens.some(t => t.pos === 'フィラー' || t.pos === '感動詞')); }
function recommendSentences() {
  const best = new Map(); // word -> best line for it
  S.cues.forEach((c, i) => {
    const ws = wordsFor(i); if (!ws || !ws.length) return;
    if (/[\[\(（【♪〈《]/.test(c.text) || hasFiller(ws)) return;
    const n = lineUnits(ws).length;
    if (n < 3 || n > 9) return;
    const sts = cueStatus(i) || [];
    const unk = []; const seen = new Set();
    ws.forEach((w, k) => { if ((sts[k] === 'NEW' || sts[k] === 'UNKNOWN') && isMineable(w)) { const key = wordKey(w); if (!seen.has(key)) { seen.add(key); unk.push(k); } } });
    if (unk.length !== 1) return;
    const k = unk[0], w = ws[k], t = w.tokens[0];
    const pos = t.pos === '名詞' && t.pos_detail_1 === '形容動詞語幹' ? '形容動詞' : w.pos;
    const wt = TARGET_WEIGHT[pos] || 0;
    if (wt < 0.4) return;
    const nv = ws.filter(x => x.isContent && (x.pos === '名詞' || x.pos === '動詞')).length;
    const prev = S.cues[i - 1], next = S.cues[i + 1], dur = c.end - c.start;
    const clean = (!prev || c.start - prev.end >= 0.2) && (!next || next.start - c.end >= 0.2);
    const ent = S.mine && S.mine.list.find(e => e.key === wordKey(w));
    const score = (n <= 6 ? 30 : n === 7 ? 18 : n === 8 ? 10 : 4) + wt * 30 + Math.min(3, nv) * 4 + (clean ? 8 : 0) + (dur >= 0.8 && dur <= 5 ? 4 : 0) + Math.min(9, ((ent && ent.count) || 1) * 3 - 3);
    const key = wordKey(w);
    if (!best.has(key) || best.get(key).score < score) best.set(key, { i, k, key, n, pos, score, clean });
  });
  return [...best.values()].sort((a, b) => b.score - a.score);
}
const POS_EN = { '名詞': 'noun', '動詞': 'verb', '形容詞': 'adjective', '形容動詞': 'na-adjective', '副詞': 'adverb' };
function renderMineSentences(head, box) {
  const recs = S.mineRecs = recommendSentences();
  const top = Math.min(20, recs.length);
  head.insertAdjacentHTML('beforeend', `<div class="hint">Lines of 3–6 words with exactly one new noun or verb (adjectives and adverbs rank lower), no filler, names or sound effects. Best first.</div>
    ${top ? `<div class="mine-acts"><button class="btn small" type="button" id="queueRecs">Queue the top ${top} sentences</button></div>` : ''}`);
  $('#queueRecs') && ($('#queueRecs').onclick = () => {
    let n = 0;
    for (const r of recs.slice(0, top)) { if (S.queue.some(q => q.key === r.key)) continue; S.queue.push({ key: r.key, cue: r.i, idx: r.k }); n++; }
    saveQueue(); toast(`Queued ${n} sentence${n === 1 ? '' : 's'}.`, 'ok', 2500, [['Open Queue', () => showTab('queue')]]);
  });
  box.innerHTML = recs.slice(0, 80).map((r, n) => {
    const line = wordSpans(r.i, S.settings.pitchColors === 'all').replace(`data-w="${r.k}"`, `data-w="${r.k}" data-t="1"`);
    return `<div class="mine-row rec-row" data-r="${n}"><div class="mr-top"><span class="mr-word">${esc(r.key)}</span><span class="badge">${POS_EN[r.pos] || r.pos}</span><span class="badge n">${r.n} words</span>${r.clean ? '<span class="badge n">clean</span>' : ''}<span class="mr-mean" data-rmean="${n}"></span><button class="btn small ghost" type="button" data-rq="${n}">+ Queue</button><button class="btn small" type="button" data-rcard="${n}">Card</button></div><div class="mr-line">${line}</div></div>`;
  }).join('') || '<p class="hint" style="padding:12px">No short i+1 sentences with a new noun or verb in this episode. Try "All new words".</p>';
  box.querySelectorAll('[data-t]').forEach(el => el.classList.add('target'));
  recs.slice(0, 80).forEach(async (r, n) => {
    const info = await lookupWord(wordsFor(r.i)[r.k]).catch(() => null);
    const el = box.querySelector(`[data-rmean="${n}"]`); if (el && info) el.textContent = listMeaning(info);
  });
}
// ---------- ×N badges: hover (or click) lists every line the word / grammar point is in; click a line to play it ----------
function xnBadge(lines, best, label, cls = 'badge n') {
  return `<button type="button" class="${cls} xn" data-xl="${[...lines].sort((a, b) => a - b).join(',')}" data-xb="${best == null ? '' : best}">${label} ▾</button>`;
}
const xnPop = document.createElement('div'); xnPop.id = 'xnPop'; xnPop.hidden = true; document.body.appendChild(xnPop);
let xnTimer = 0, xnFor = null;
function xnShow(b, pin) {
  clearTimeout(xnTimer); xnTimer = 0;
  if (xnFor === b && !xnPop.hidden) { if (pin) xnPop.classList.add('pinned'); return; }
  const lines = b.dataset.xl.split(',').filter(Boolean).map(Number).filter(i => S.cues[i]), best = b.dataset.xb === '' ? -1 : +b.dataset.xb;
  const i1 = S.mine ? S.mine.i1 : new Set();
  xnPop.innerHTML = `<div class="xn-h">${lines.length} line${lines.length === 1 ? '' : 's'} · click one to play it</div>` + lines.map(i => `<div class="lw-line${i === best ? ' best' : ''}${i === S.xnOn ? ' on' : ''}" data-xc="${i}"><time>${fmt(S.cues[i].start)}</time>${i1.has(i) ? '<span class="badge i1">i+1</span>' : ''}<span class="lw-tx">${esc(S.cues[i].text)}</span></div>`).join('');
  xnPop.classList.toggle('pinned', !!pin);
  xnPop.hidden = false; xnFor = b;
  const r = b.getBoundingClientRect(), w = Math.min(420, innerWidth - 16);
  xnPop.style.width = w + 'px';
  xnPop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
  const h = xnPop.offsetHeight, below = innerHeight - r.bottom - 8;
  xnPop.style.top = (below >= Math.min(h, 200) || below > r.top ? r.bottom + 4 : Math.max(8, r.top - h - 4)) + 'px';
  xnPop.style.maxHeight = Math.max(120, below >= Math.min(h, 200) || below > r.top ? below - 4 : r.top - 12) + 'px';
}
function xnHide(now) { clearTimeout(xnTimer); if (xnPop.classList.contains('pinned') && !now) return; xnTimer = setTimeout(() => { xnTimer = 0; xnPop.hidden = true; xnFor = null; xnPop.classList.remove('pinned'); }, now ? 0 : 250); }
document.addEventListener('mouseover', e => {
  const b = e.target.closest && e.target.closest('.xn[data-xl]');
  if (b) { clearTimeout(xnTimer); xnTimer = setTimeout(() => xnShow(b), xnFor && !xnPop.hidden ? 0 : 200); return; }
  if (e.target.closest && e.target.closest('#xnPop')) { clearTimeout(xnTimer); return; }
  if (!xnPop.hidden || xnTimer) xnHide();
});
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('.xn[data-xl]');
  if (b && b.classList.contains('lw-more')) { xnHide(true); return; }
  if (b) { e.stopPropagation(); e.preventDefault(); xnPop.classList.contains('pinned') && xnFor === b ? xnHide(true) : xnShow(b, true); return; }
  if (!xnPop.hidden && !(e.target.closest && e.target.closest('#xnPop')) && !b) xnHide(true);
}, true);
xnPop.addEventListener('click', e => {
  const l = e.target.closest('[data-xc]'); if (!l) return;
  xnPop.querySelectorAll('.on').forEach(x => x.classList.remove('on')); l.classList.add('on');
  S.xnOn = +l.dataset.xc; playLineOnce(S.xnOn);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !xnPop.hidden) xnHide(true); }, true);

// ---------- pitch quiz (0.30.0): hear a word from the episode, pick its pitch pattern ----------
const PITCH_TRAINING = false; // 0.30.3: he asked to remove the pitch quiz + shadowing pitch curves for now
const PQ_NOUN = ['heiban', 'atamadaka', 'nakadaka', 'odaka'], PQ_VA = ['heiban', 'kifuku'];
async function pqStats() { return (await chrome.storage.local.get('pitchQuiz')).pitchQuiz || { pat: {}, words: {} }; }
function pitchPool() {
  const s = S.settings, map = new Map();
  S.cues.forEach((c, i) => (wordsFor(i) || []).forEach((w, k) => {
    if (!w.isContent || !w.pitch || w.pitch.accents.length !== 1 || w.pitch.accent == null || !w.pitch.pattern) return;
    if (w.pos === '感動詞' || w.pos === 'フィラー' || ['接尾', '非自立', '固有名詞', '数'].includes(w.head && w.head.pos_detail_1) || (w.fix && w.fix.kind === 'name')) return;
    const va = w.pos === '動詞' || w.pos === '形容詞';
    if (s.pqPos === 'noun' && w.pos !== '名詞') return;
    if (!['名詞', '動詞', '形容詞', '副詞'].includes(w.pos)) return;
    if (s.pqWords === 'known') { const st = wordStatus(i, k); if (st !== 'KNOWN' && st !== 'LEARNING') return; }
    const key = w.base + '|' + w.pitch.reading;
    const e = map.get(key) || { key, base: w.base, reading: JP.kataToHira(w.pitch.reading), accent: w.pitch.accent, pattern: w.pitch.pattern, va, lines: [], k };
    if (!e.lines.includes(i)) e.lines.push(i);
    map.set(key, e);
  }));
  return [...map.values()];
}
async function openPitchQuiz() {
  if (!S.cues.length || !S.tokenizer) { toast('Open an episode with Japanese subtitles first.'); return; }
  const d = $('#dlgPitch');
  for (const id of ['pqAudio', 'pqWords', 'pqPos']) $('#' + id).value = S.settings[id];
  S.pq = { n: 0, ok: 0, recent: [], retry: [], stats: await pqStats() };
  if (!d.open) d.showModal();
  pqNext();
}
function pqPick() {
  const q = S.pq;
  const due = q.retry.findIndex(r => r.at <= q.n);
  if (due >= 0) { const key = q.retry.splice(due, 1)[0].key, e = q.pool.find(x => x.key === key); if (e) return e; }
  const cand = q.pool.filter(e => !q.recent.includes(e.key));
  const list = cand.length ? cand : q.pool;
  const wt = e => { const st = q.stats.words[e.key] || {}; return Math.max(0.3, 1 + 2 * (st.miss || 0) - 0.5 * (st.ok || 0)); };
  let r = Math.random() * list.reduce((a, e) => a + wt(e), 0);
  for (const e of list) { r -= wt(e); if (r <= 0) return e; }
  return list[list.length - 1];
}
async function pqNext(force) {
  const q = S.pq; if (!q || (q.cur && !q.answered && !force)) return; // Space and the button's own click: move on once
  q.pool = pitchPool();
  if (!q.pool.length) { $('#pqWord').innerHTML = ''; $('#pqLine').textContent = ''; $('#pqBtns').innerHTML = ''; $('#pqResult').innerHTML = '<p class="hint">No words with a known pitch pattern match these choices in this episode.</p>'; return; }
  const e = q.cur = pqPick(); q.answered = false;
  q.recent = [e.key, ...q.recent.filter(k => k !== e.key)].slice(0, Math.min(6, q.pool.length - 1));
  e.line = e.lines[Math.floor(Math.random() * e.lines.length)];
  const lineMode = S.settings.pqAudio === 'line';
  $('#pqWord').innerHTML = JP.rubyFor(e.base, e.reading);
  const ws = wordsFor(e.line) || [];
  $('#pqLine').innerHTML = lineMode ? ws.map(w => w.base + '|' + (w.pitch && w.pitch.reading) === e.key ? `<u>${esc(w.surface)}</u>` : esc(w.surface)).join('') : '';
  const opts = e.va ? PQ_VA : PQ_NOUN;
  $('#pqBtns').innerHTML = opts.map((p, k) => `<button type="button" class="btn ghost pq-b" data-p="${p}"><kbd>${k + 1}</kbd> ${esc(JP.PATTERN_LABEL[p])}</button>`).join('');
  $('#pqResult').innerHTML = ''; $('#pqNext').disabled = true;
  pqScore();
  await pqPlay();
}
async function pqSound(e) {
  const s = S.settings, opt = { voicevoxUrl: s.voicevoxUrl, speaker: +s.voicevoxSpeaker };
  if (e.sound) return e.sound;
  let blob = await WordAudio.withGa(e.reading, e.accent, opt), particle = true, src = 'VOICEVOX';
  if (!blob) { const r = await WordAudio.get(e.base, e.reading, e.accent, opt).catch(() => null); if (r) { blob = r.blob; particle = false; src = r.source; } }
  if (!blob) { blob = WordAudio.melody(e.reading, e.accent); src = 'melody'; }
  return (e.sound = { url: URL.createObjectURL(blob), particle, src });
}
async function pqPlay() {
  const e = S.pq && S.pq.cur; if (!e) return;
  if (S.settings.pqAudio === 'line') { playLineOnce(e.line); return; }
  const snd = await pqSound(e);
  if (S.pq.cur !== e) return;
  S.pq.noParticle = !snd.particle;
  if (S.pqAudioEl) S.pqAudioEl.pause();
  S.pqAudioEl = new Audio(snd.url); S.pqAudioEl.play().catch(() => {});
  $('#pqSrc').textContent = snd.src === 'melody' ? 'A hummed melody (start VOICEVOX for a voice)' : snd.particle ? '' : 'The word alone, no が after it: heiban and odaka sound the same here, so either counts';
}
async function pqAnswer(p) {
  const q = S.pq, e = q && q.cur; if (!e || q.answered) return;
  q.answered = true; q.n++;
  const same = (q.noParticle && S.settings.pqAudio !== 'line') && ['heiban', 'odaka'].includes(p) && ['heiban', 'odaka'].includes(e.pattern);
  const right = p === e.pattern || same;
  if (right) q.ok++; else q.retry.push({ key: e.key, at: q.n + 3 });
  const st = q.stats, ps = st.pat[e.pattern] = st.pat[e.pattern] || { n: 0, ok: 0 }, ws = st.words[e.key] = st.words[e.key] || { n: 0, ok: 0, miss: 0 };
  ps.n++; ws.n++; if (right) { ps.ok++; ws.ok++; ws.miss = Math.max(0, ws.miss - 1); } else ws.miss++;
  const keys = Object.keys(st.words); if (keys.length > 3000) for (const k of keys.slice(0, keys.length - 3000)) delete st.words[k];
  chrome.storage.local.set({ pitchQuiz: st });
  $('#pqBtns').querySelectorAll('[data-p]').forEach(b => { b.disabled = true; b.classList.toggle('right', b.dataset.p === e.pattern); b.classList.toggle('wrong', b.dataset.p === p && !right); });
  $('#pqResult').innerHTML = `<div class="pq-verdict ${right ? 'ok' : 'no'}">${right ? '✓ Right' : '✗ It’s ' + esc(JP.PATTERN_LABEL[e.pattern])}</div>
    <div class="pq-graph pa-${e.pattern}">${JP.pitchGraphHTML(e.reading, e.accent)}</div><span class="pq-acc">[${e.accent}]</span>
    <button type="button" class="btn small ghost" id="pqLineBtn">▶ Hear it in its line</button>`;
  $('#pqLineBtn').onclick = () => playLineOnce(e.line);
  $('#pqNext').disabled = false; $('#pqNext').focus();
  pqScore();
}
function pqScore() {
  const q = S.pq; if (!q) return;
  $('#pqScore').textContent = q.n ? `This round: ${q.ok} / ${q.n}` : '';
  $('#pqStats').innerHTML = pqStatsHTML(q.stats);
}
function pqStatsHTML(st) {
  const row = ['heiban', 'atamadaka', 'nakadaka', 'odaka', 'kifuku'].filter(p => st.pat[p] && st.pat[p].n).map(p => {
    const x = st.pat[p], pc = Math.round(100 * x.ok / x.n);
    return `<span class="pq-st"><span class="pa-${p}">${esc(JP.PATTERN_LABEL[p].split(' ')[1])}</span> <b>${pc}%</b> <span class="hint">(${x.ok}/${x.n})</span></span>`;
  });
  return row.length ? row.join('') : '<span class="hint">No answers yet.</span>';
}
async function renderPitchSec(box) {
  if (!box) return;
  const st = await pqStats();
  box.innerHTML = `<h4>Pitch accent</h4><p class="hint">Hear a word from this episode and pick its pattern (${esc(keyName(S.settings.hotkeys.pitchQuiz))}). Misses come back more often. Shadowing (${esc(keyName(S.settings.hotkeys.shadow))}) shows your pitch curve against the line's.</p>
    <div class="pq-stats">${pqStatsHTML(st)}</div><button class="btn small" type="button" id="lvPitchGo">Start pitch quiz</button>`;
  $('#lvPitchGo').onclick = openPitchQuiz;
}
$('#pqBtns').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) pqAnswer(b.dataset.p); });
$('#pqPlay').onclick = () => pqPlay();
$('#pqNext').onclick = () => pqNext();
['pqAudio', 'pqWords', 'pqPos'].forEach(id => $('#' + id).onchange = e => { S.settings[id] = e.target.value; saveSettings(); pqNext(true); });
// on the whole page while the quiz is open: focus may sit on a button that just got disabled
document.addEventListener('keydown', e => {
  if (!$('#dlgPitch').open || e.target.closest('select,input') || e.metaKey || e.ctrlKey || e.altKey) return;
  const q = S.pq; if (!q || !q.cur) return;
  if (e.key !== 'Escape') e.stopPropagation();
  const opts = q.cur.va ? PQ_VA : PQ_NOUN;
  if (/^[1-4]$/.test(e.key) && opts[+e.key - 1]) { e.preventDefault(); pqAnswer(opts[+e.key - 1]); }
  else if (e.key.toLowerCase() === 'r') { e.preventDefault(); pqPlay(); }
  else if ((e.key === ' ' || e.key === 'Enter') && q.answered) { e.preventDefault(); pqNext(); }
  else if (e.key === ' ' || e.key === 'Enter') e.preventDefault();
}, true);
$('#dlgPitch').addEventListener('close', () => { if (S.pqAudioEl) S.pqAudioEl.pause(); if ($('#lvPitch')) renderPitchSec($('#lvPitch')); S.pq = null; });

// ---------- Stats tab (0.31.0): streak, time watched, cards, known words over time, activity calendar ----------
const dayKey = t => new Date(t).toLocaleDateString('en-CA');
const isActive = v => !!v && ((v.watchSec || 0) >= 60 || (v.cards || 0) > 0 || (v.shadow || 0) > 0);
function streaks(st) {
  let cur = 0, best = 0, run = 0;
  const days = Object.keys(st).filter(d => isActive(st[d])).sort();
  if (!days.length) return { cur: 0, best: 0 };
  for (let t = new Date(days[0] + 'T12:00').getTime(), end = Date.now(); t <= end + 1; t += 864e5) {
    if (isActive(st[dayKey(t)])) { run++; best = Math.max(best, run); } else run = 0;
  }
  // today not done yet doesn't break the streak
  for (let k = isActive(st[dayKey(Date.now())]) ? 0 : 1; isActive(st[dayKey(Date.now() - k * 864e5)]); k++) cur++;
  return { cur, best };
}
// one series of bars, one hue; hover a bar for its value
function barChart(rows, fmtV, unit) {
  const W = 340, H = 120, L = 30, B = 18, T = 8, n = rows.length, max = Math.max(1, ...rows.map(r => r.v));
  const nice = (() => { const raw = max / 3, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; })(), top = Math.ceil(max / nice) * nice;
  const bw = (W - L) / n, gap = Math.min(2, bw * 0.25), y = v => T + (H - T - B) * (1 - v / top);
  let g = '';
  for (let v = 0; v <= top; v += nice) g += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="st-grid"/><text x="${L - 4}" y="${y(v) + 3}" class="st-ax" text-anchor="end">${fmtV(v)}</text>`;
  const bars = rows.map((r, k) => {
    const x = L + k * bw + gap / 2, w = Math.max(1, bw - gap), h = y(0) - y(r.v), rr = Math.min(4, w / 2, h);
    const d = h <= 0 ? '' : `M${x},${y(0)}V${y(r.v) + rr}Q${x},${y(r.v)} ${x + rr},${y(r.v)}H${x + w - rr}Q${x + w},${y(r.v)} ${x + w},${y(r.v) + rr}V${y(0)}Z`;
    return `<g class="st-hit" data-tip="${esc(r.label)}: ${esc(fmtV(r.v))}${unit}"><rect x="${L + k * bw}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"/>${d ? `<path d="${d}" class="st-bar"/>` : ''}</g>`;
  }).join('');
  const lab = rows.map((r, k) => (k === 0 || k === n - 1 || (n <= 14) || k % Math.ceil(n / 6) === 0) ? `<text x="${L + k * bw + bw / 2}" y="${H - 4}" class="st-ax" text-anchor="middle">${esc(r.short)}</text>` : '').join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="st-svg">${g}${bars}${lab}</svg>`;
}
function lineChart(pts) {
  const W = 340, H = 120, L = 40, B = 18, T = 10;
  const t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, t0 + 864e5), lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
  const pad = Math.max(5, (hi - lo) * 0.15), a = Math.max(0, lo - pad), b = hi + pad;
  const x = t => L + (W - L - 8) * (t - t0) / (t1 - t0), y = v => T + (H - T - B) * (1 - (v - a) / (b - a));
  const ticks = [a, (a + b) / 2, b].map(v => Math.round(v));
  const g = ticks.map(v => `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="st-grid"/><text x="${L - 4}" y="${y(v) + 3}" class="st-ax" text-anchor="end">${v.toLocaleString()}</text>`).join('');
  const path = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const dots = pts.map(p => `<g class="st-hit" data-tip="${esc(p.label)}: ${p.v.toLocaleString()} known"><circle cx="${x(p.t)}" cy="${y(p.v)}" r="9" fill="transparent"/><circle cx="${x(p.t)}" cy="${y(p.v)}" r="4" class="st-dot"/></g>`).join('');
  const lab = [pts[0], pts[pts.length - 1]].map((p, k) => `<text x="${x(p.t)}" y="${H - 4}" class="st-ax" text-anchor="${k ? 'end' : 'start'}">${esc(p.short)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="st-svg">${g}<path d="${path}" class="st-line"/>${dots}${lab}</svg>`;
}
// last 18 weeks, a square per day, darker = more minutes
function calendar(st) {
  const weeks = 18, cell = 15, gap = 3, L = 22, T = 14;
  const end = new Date(); end.setHours(12, 0, 0, 0);
  const start = new Date(end.getTime() - ((weeks - 1) * 7 + end.getDay()) * 864e5);
  const lvl = m => m <= 0 ? 0 : m < 10 ? 1 : m < 30 ? 2 : m < 60 ? 3 : 4;
  let cells = '', months = '';
  for (let k = 0, t = start.getTime(); t <= end.getTime(); k++, t += 864e5) {
    const d = new Date(t), w = Math.floor(k / 7), v = st[dayKey(t)] || {}, m = Math.round((v.watchSec || 0) / 60);
    cells += `<g class="st-hit" data-tip="${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}: ${m} min, ${v.cards || 0} cards"><rect x="${L + w * (cell + gap)}" y="${T + d.getDay() * (cell + gap)}" width="${cell}" height="${cell}" rx="3" class="st-c${lvl(m)}${!isActive(v) && v.cards ? '' : ''}"/></g>`;
    if (d.getDate() <= 7 && d.getDay() === 0) months += `<text x="${L + w * (cell + gap)}" y="10" class="st-ax">${d.toLocaleDateString(undefined, { month: 'short' })}</text>`;
  }
  const wd = ['', 'M', '', 'W', '', 'F', ''].map((l, i) => l ? `<text x="0" y="${T + i * (cell + gap) + 11}" class="st-ax">${l}</text>` : '').join('');
  const W = L + weeks * (cell + gap), H = T + 7 * (cell + gap);
  const key = `<div class="st-key">Less ${[0, 1, 2, 3, 4].map(i => `<svg width="11" height="11"><rect width="11" height="11" rx="2" class="st-c${i}"/></svg>`).join('')} More <span class="hint">(minutes watched)</span></div>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="st-svg">${months}${wd}${cells}</svg>${key}`;
}
async function renderStats() {
  const box = $('#stats'), st = await Library.stats();
  const range = S.statsRange || 30, today = dayKey(Date.now());
  const days = Object.keys(st).sort(), first = days[0] || today;
  const span = range === 'all' ? Math.max(7, Math.round((Date.now() - new Date(first + 'T12:00')) / 864e5) + 1) : range;
  const rows = [...Array(span)].map((_, k) => { const t = Date.now() - (span - 1 - k) * 864e5, d = dayKey(t), v = st[d] || {};
    return { d, t, v, label: new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }), short: span <= 14 ? String(new Date(t).getDate()) : new Date(t).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) }; });
  const sum = (k, list = rows) => list.reduce((a, r) => a + (r.v[k] || 0), 0);
  const { cur, best } = streaks(st), td = st[today] || {};
  const allRows = days.map(d => ({ v: st[d] }));
  const known = days.filter(d => st[d].known).map(d => ({ t: new Date(d + 'T12:00').getTime(), v: st[d].known, label: new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), short: new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) }));
  const inRange = known.filter(p => p.t >= rows[0].t - 864e5);
  const kNow = known.length ? known[known.length - 1].v : null, kThen = inRange.length ? inRange[0].v : null;
  const active = rows.filter(r => isActive(r.v)).length;
  const tile = (big, lbl, sub = '') => `<div class="st-tile"><b>${big}</b><span>${lbl}</span>${sub ? `<i>${sub}</i>` : ''}</div>`;
  const hm = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
  const rangeLbl = range === 'all' ? 'all time' : `the last ${range} days`;
  box.innerHTML = `<div class="lv-sec st-top">
      <div class="st-range">${[[7, '7 days'], [30, '30 days'], [90, '90 days'], ['all', 'All']].map(([v, l]) => `<button type="button" data-sr="${v}" class="${String(range) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="st-tiles">
        ${tile(`${cur}`, `day streak`, best > cur ? `best ${best}` : cur ? 'your best' : 'watch 1 min or make a card')}
        ${tile(hm(td.watchSec || 0), 'watched today', `${td.cards || 0} card${td.cards === 1 ? '' : 's'}`)}
        ${tile(kNow != null ? kNow.toLocaleString() : '–', 'words known', kNow != null && kThen != null && kNow !== kThen ? `${kNow - kThen >= 0 ? '+' : ''}${(kNow - kThen).toLocaleString()} in ${rangeLbl.replace('the last ', '')}` : 'from Sync')}
      </div></div>
    <div class="lv-sec"><h4>Minutes watched per day</h4><p class="hint">${hm(sum('watchSec'))} in ${rangeLbl} · ${active} active day${active === 1 ? '' : 's'}</p>${barChart(rows.map(r => ({ ...r, v: Math.round((r.v.watchSec || 0) / 60) })), v => String(v), ' min')}</div>
    <div class="lv-sec"><h4>Cards made per day</h4><p class="hint">${sum('cards').toLocaleString()} in ${rangeLbl}</p>${barChart(rows.map(r => ({ ...r, v: r.v.cards || 0 })), v => String(v), ' cards')}</div>
    <div class="lv-sec"><h4>Words known</h4>${inRange.length >= 2 ? lineChart(inRange) : `<p class="hint">${known.length ? 'One point so far.' : 'No data yet.'} Each Sync records how many words you know; sync on a few different days to see the line.</p>`}</div>
    <div class="lv-sec"><h4>Activity, last 18 weeks</h4>${calendar(st)}</div>
    <div class="lv-sec"><h4>All time</h4><table class="st-tbl">
      <tr><td>Time watched</td><td>${hm(sum('watchSec', allRows))}</td></tr>
      <tr><td>Cards made</td><td>${sum('cards', allRows).toLocaleString()}</td></tr>
      <tr><td>Lines shadowed</td><td>${sum('shadow', allRows).toLocaleString()}</td></tr>
      <tr><td>Active days</td><td>${days.filter(d => isActive(st[d])).length}</td></tr>
      <tr><td>Longest streak</td><td>${best} day${best === 1 ? '' : 's'}</td></tr>
      <tr><td>Average on an active day</td><td>${(() => { const a = days.filter(d => isActive(st[d])); return a.length ? hm(sum('watchSec', a.map(d => ({ v: st[d] }))) / a.length) + ', ' + (sum('cards', a.map(d => ({ v: st[d] }))) / a.length).toFixed(1) + ' cards' : '–'; })()}</td></tr>
    </table></div>`;
  box.querySelectorAll('[data-sr]').forEach(b => b.onclick = () => { S.statsRange = b.dataset.sr === 'all' ? 'all' : +b.dataset.sr; renderStats(); });
}
// hover tooltip for every chart mark
const stTip = document.createElement('div'); stTip.id = 'stTip'; stTip.hidden = true; document.body.appendChild(stTip);
document.addEventListener('mouseover', e => {
  const g = e.target.closest && e.target.closest('#stats .st-hit');
  document.querySelectorAll('#stats .st-hit.hov').forEach(x => x !== g && x.classList.remove('hov'));
  if (!g) { stTip.hidden = true; return; }
  g.classList.add('hov'); stTip.textContent = g.dataset.tip; stTip.hidden = false;
  const r = g.getBoundingClientRect(), w = stTip.offsetWidth;
  stTip.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
  stTip.style.top = Math.max(6, r.top - stTip.offsetHeight - 6) + 'px';
});

// ---------- grammar to learn from this episode, each with its best example line ----------
async function renderMineGrammar(head, box) {
  const known = new Set((await chrome.storage.local.get('grammarKnown')).grammarKnown || []);
  const hits = Grammar.spot(S.cues);
  const target = S.level && !S.level.err ? grammarLevelTarget(S.level) : null, ti = target ? Grammar.LEVELS.indexOf(target) : 0;
  const lineScore = i => { const ws = wordsFor(i) || [], n = lineUnits(ws).length, sts = cueStatus(i) || [];
    const unk = ws.filter((w, k) => (sts[k] === 'NEW' || sts[k] === 'UNKNOWN') && isMineable(w)).length;
    return (n >= 3 && n <= 6 ? 20 : n <= 9 ? 8 : 0) - unk * 10 - (hasFiller(ws) ? 15 : 0) - (/[\[\(（【♪]/.test(S.cues[i].text) ? 10 : 0); };
  const gs = Grammar.list.filter(g => !known.has(g.id) && (hits.get(g.id) || []).length).map(g => {
    const ex = (hits.get(g.id) || []).map(i => ({ i, s: lineScore(i) })).sort((a, b) => b.s - a.s)[0];
    const li = Grammar.LEVELS.indexOf(g.level);
    return { g, n: hits.get(g.id).length, lines: hits.get(g.id), ex, li, d: Math.abs(li - ti) + (li < ti ? 0.5 : 0) };
  }).sort((a, b) => a.d - b.d || b.n - a.n || b.ex.s - a.ex.s);
  S.mineGrammar = gs;
  head.insertAdjacentHTML('beforeend', `<div class="hint">Grammar points in this episode you haven't marked as known${target ? `, closest to your level (${target}) first` : ', easiest first'}. Each shows its clearest example line.</div>`);
  box.innerHTML = gs.map((x, n) => `<div class="mine-row gr-rec" data-gr="${n}"><div class="mr-top"><span class="mr-word" style="font-size:16px">${esc(x.g.name)}</span><span class="badge n">${x.g.level}</span>${x.n > 1 ? xnBadge(x.lines, x.ex.i, `×${x.n}`) : `<span class="badge n">×${x.n}</span>`}<span class="mr-mean">${esc(x.g.meaning)}</span><button class="btn small ghost" type="button" data-gknow2="${n}">I know this</button><button class="btn small" type="button" data-gcard="${n}">Card</button></div><div class="mr-line">${wordSpans(x.ex.i, S.settings.pitchColors === 'all')}</div></div>`).join('')
    || '<p class="hint" style="padding:12px">No new grammar points spotted in this episode.</p>';
}
$('#mineList').addEventListener('click', async e => {
  const rr = e.target.closest('.rec-row');
  if (rr) {
    const r = S.mineRecs[+rr.dataset.r];
    if (e.target.closest('[data-rq]')) { if (!S.queue.some(q => q.key === r.key)) { S.queue.push({ key: r.key, cue: r.i, idx: r.k }); saveQueue(); toast('Queued ' + r.key, 'ok', 1500); } return; }
    if (e.target.closest('[data-rcard]')) { makeCard({ cue: r.i, idx: r.k, w: wordsFor(r.i)[r.k] }, false); return; }
    playLineOnce(r.i); e.stopImmediatePropagation(); return;
  }
  const gr = e.target.closest('.gr-rec');
  if (gr) {
    const x = S.mineGrammar[+gr.dataset.gr];
    e.stopImmediatePropagation();
    if (e.target.closest('[data-gknow2]')) { const st = await chrome.storage.local.get('grammarKnown'); const set = new Set(st.grammarKnown || []); set.add(x.g.id); await chrome.storage.local.set({ grammarKnown: [...set] }); renderMine(); return; }
    if (e.target.closest('[data-gcard]')) { makeCard({ cue: x.ex.i, line: true }, false); return; }
    playLineOnce(x.ex.i); return;
  }
});
$('#mineList').addEventListener('click', e => {
  if (e.target.closest('.rec-row,.gr-rec')) return;
  const cardBtn = e.target.closest('[data-card]');
  const row = e.target.closest('.mine-row');
  if (!row) return;
  const ent = S.mine.list[+row.dataset.n];
  if (e.target.closest('[data-q]')) { queueMany([ent]); return; }
  if (cardBtn) {
    const w = wordsFor(ent.best.i)[ent.best.k];
    makeCard({ cue: ent.best.i, idx: ent.best.k, w }, false);
    return;
  }
  // clicking anywhere on the row (words too) plays the line
  playLineOnce(ent.best.i);
});


// ---------- teach Kotoba Mine how Migaku saves a status change ----------
async function teachMigaku(granted) {
  const dlg = $('#dlgTeach'), msg = $('#teachMsg'), go = $('#teachGo');
  dlg.showModal();
  msg.innerHTML = 'Opening Migaku…'; go.disabled = true;
  try {
    const tab = await Migaku.findOrOpenTab(m => msg.textContent = m);
    // reload so the page hook is in place, then wait for Migaku to finish loading
    msg.textContent = 'Reloading Migaku so Kotoba Mine can watch it…';
    await chrome.tabs.reload(tab.id);
    for (let i = 0; i < 60; i++) { await sleep(500); const t = await chrome.tabs.get(tab.id); if (t.status === 'complete') break; }
    await sleep(4000);
    S.teach = { tab: tab.id, startedAt: Date.now(), granted, before: await Migaku.readRows().catch(() => null) };
    if (granted) await chrome.runtime.sendMessage({ type: 'km-cap-start', tabId: tab.id });
    try { await chrome.tabs.sendMessage(tab.id, { type: 'km-capture-clear' }); } catch {}
    await chrome.tabs.update(tab.id, { active: true });
    msg.innerHTML = '<b>Now, in the Migaku tab:</b> mark one word <b>known</b>, and set another word to <b>learning</b>. Wait about 10 seconds, then come back here and press <b>Finish</b>.' +
      (granted ? '' : '<br><span class="hint">You said no to "read all sites", so only part of the traffic can be recorded. That may not be enough.</span>');
    go.disabled = false;
  } catch (e) { msg.textContent = 'Could not start: ' + e.message; }
}
$('#btnTeach').onclick = () => {
  // must be asked right on the click
  const ask = chrome.permissions.request({ origins: ['<all_urls>'] }).catch(() => false);
  $('#dlgSettings').close('cancel');
  ask.then(g => teachMigaku(g));
};
function rowsDiff(before, after, keyLen) {
  if (!before || !after || before.error || after.error) return null;
  const key = r => r.slice(0, keyLen).join('|');
  const old = new Map((before.rows || []).map(r => [key(r), JSON.stringify(r)]));
  const out = [];
  for (const r of after.rows || []) if (old.get(key(r)) !== JSON.stringify(r)) out.push({ before: old.has(key(r)) ? JSON.parse(old.get(key(r))) : null, after: r });
  return { cols: after.cols, changed: out.slice(0, 30) };
}
$('#teachGo').onclick = async () => {
  const msg = $('#teachMsg'); $('#teachGo').disabled = true;
  try {
    for (let i = 8; i > 0; i--) { msg.textContent = `Giving Migaku a moment to send the change… ${i}`; await sleep(1000); }
    const net = S.teach.granted ? await chrome.runtime.sendMessage({ type: 'km-cap-stop' }).catch(e => ({ ok: false, error: e.message })) : null;
    let dump = null; try { dump = await chrome.tabs.sendMessage(S.teach.tab, { type: 'km-capture-dump' }); } catch (e) { dump = { ok: false, error: e.message }; }
    const after = await Migaku.readRows().catch(() => null);
    const B = S.teach.before, X = after && after.extra, BX = B && B.extra;
    const cap = { at: new Date().toISOString(), version: chrome.runtime.getManifest().version, capture: 2,
      network: net && net.ok ? net.log : [], networkError: net && !net.ok ? net.error : (S.teach.granted ? null : 'permission declined'),
      pageRequests: dump && dump.ok ? dump.log : [], hookError: dump && !dump.ok ? dump.error : null,
      table: after ? { cols: after.cols, tables: after.tables } : null,
      changedRows: B && after ? rowsDiff({ rows: B.rows }, { rows: after.rows, cols: after.cols }, 4).changed : [],
      changedHistory: BX && X ? rowsDiff(BX.wordHistory, X.wordHistory, 5) : null,
      keyValue: BX && X ? rowsDiff(BX.keyValue, X.keyValue, 1) : null,
      localSync: { before: BX && BX.LocalSync, after: X && X.LocalSync }, localData: { before: BX && BX.local_data, after: X && X.local_data },
      localKeys: X && X.localKeys, pending: { before: BX && BX.pending, after: X && X.pending } };
    await chrome.storage.local.set({ migakuCapture: cap });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(cap, null, 1)], { type: 'application/json' }));
    a.download = 'kotoba-mine-migaku-capture.json'; a.click();
    const reqs = cap.network.length + cap.pageRequests.length;
    const writes = [...cap.network, ...cap.pageRequests].filter(r => r.method !== 'GET').length;
    msg.innerHTML = `Recorded ${reqs} requests (${writes} that send data) and ${cap.changedRows.length} changed word${cap.changedRows.length === 1 ? '' : 's'} in Migaku's local list. Saved as <b>kotoba-mine-migaku-capture.json</b> in your Downloads. Your login isn't in it.<br><br>Send that file to Claude in the project thread so the write-back can be built from it.`;
  } catch (e) { msg.textContent = 'Something went wrong: ' + e.message; }
};

// ---------- send changes to Migaku (marks, Anki maturity) ----------
const MG = { opts: { useMarks: true, useAnkiKnown: true, useAnkiLearning: true, useMined: false }, list: [] };
const MG_LABEL = { mark: 'your K / I marks', anki: 'Anki', mined: 'mined here' };
async function readingOf(form) {
  if (JP.isKana(form)) return JP.kataToHira(form);
  const rows = await DictDB.lookup([form]).catch(() => []);
  const r = rows.find(x => x.e === form && x.r) || rows.find(x => x.r);
  if (r) return JP.kataToHira(r.r);
  if (S.tokenizer) { const t = S.tokenizer.tokenize(form); if (t.length && t.every(x => x.reading)) return JP.kataToHira(t.map(x => x.reading).join('')); }
  return '';
}
async function mgRender() {
  const all = await MigakuWrite.plan({ useMarks: true, useAnkiKnown: true, useAnkiLearning: true, useMined: true });
  const n = (why, st) => all.filter(c => c.why === why && (!st || c.status === st)).length;
  const box = (k, label, count) => `<label class="chk"><input type="checkbox" data-mg="${k}" ${MG.opts[k] ? 'checked' : ''}> ${label} <span class="hint">(${count})</span></label>`;
  $('#mgSources').innerHTML = box('useMarks', 'Words you marked with K / I here', n('mark')) + box('useAnkiKnown', 'Anki mature (21+ days) → known', n('anki', 'KNOWN')) +
    box('useAnkiLearning', 'Anki reviewed, not mature → learning', n('anki', 'LEARNING')) + box('useMined', 'Words you mined here → learning', n('mined'));
  MG.list = await MigakuWrite.plan(MG.opts);
  const lbl = s => ({ KNOWN: 'known', LEARNING: 'learning', IGNORED: 'ignored', UNKNOWN: 'new', '': 'not in Migaku' })[s] ?? s;
  $('#mgList').innerHTML = MG.list.length ? `<div class="hint">${MG.list.length} word${MG.list.length === 1 ? '' : 's'} will change:</div>` + MG.list.slice(0, 300).map(c => `<div class="mg-row"><b>${esc(c.form)}</b><span>${lbl(c.from)} → <i class="st-${c.status}">${lbl(c.status)}</i></span><span class="hint">${MG_LABEL[c.why]}</span></div>`).join('') + (MG.list.length > 300 ? `<div class="hint">…and ${MG.list.length - 300} more</div>` : '')
    : '<p class="hint">Nothing to send. Migaku already has all of these.</p>';
  $('#mgSend').textContent = `Send all ${MG.list.length}`; $('#mgSend').disabled = $('#mgTest').disabled = !MG.list.length;
  $('#mgSources').querySelectorAll('[data-mg]').forEach(b => b.onchange = () => { MG.opts[b.dataset.mg] = b.checked; mgRender(); });
}
async function openMigakuSend() {
  $('#dlgSettings').open && $('#dlgSettings').close('cancel');
  $('#mgMsg').innerHTML = Migaku.meta ? '' : '<span class="warn">Sync once first, so Kotoba Mine knows what Migaku already has.</span>';
  $('#dlgMigaku').showModal();
  await mgRender();
}
async function mgSend(list) {
  const msg = $('#mgMsg'); $('#mgSend').disabled = $('#mgTest').disabled = true;
  try {
    const out = await MigakuWrite.apply(list, { readingOf, onStatus: t => msg.textContent = t });
    const sk = out.skipped.length ? ` Skipped ${out.skipped.length} (${out.skipped.slice(0, 5).map(x => x.form + ': ' + x.reason).join(', ')}).` : '';
    msg.innerHTML = `Wrote ${out.done.length} change${out.done.length === 1 ? '' : 's'} into Migaku's word list (backup saved).${esc(sk)}<br><b>Now open Migaku and leave it open for about 30 seconds</b> so it sends them to your account.<br><button type="button" class="btn small" id="mgCheck">Open Migaku and check</button>`;
    $('#mgCheck').onclick = () => mgCheck(out.done.map(c => c.form));
    MG.lastSent = out.done.map(c => c.form);
  } catch (e) {
    if (e.code === 'tabs') {
      msg.innerHTML = `${esc(e.message)} <button type="button" class="btn small" id="mgCloseTabs">Close ${e.tabs.length} Migaku tab${e.tabs.length === 1 ? '' : 's'}</button>`;
      $('#mgCloseTabs').onclick = async () => { await chrome.tabs.remove(e.tabs.map(t => t.id)); msg.textContent = 'Closed. Press the button again.'; $('#mgSend').disabled = $('#mgTest').disabled = false; };
    } else msg.textContent = 'Nothing was sent: ' + e.message;
  } finally { if (!$('#mgCloseTabs')) { $('#mgSend').disabled = $('#mgTest').disabled = !MG.list.length; } }
}
async function mgCheck(forms) {
  const msg = $('#mgMsg');
  const tab = await chrome.tabs.create({ url: 'https://study.migaku.com/', active: false });
  for (let i = 30; i > 0; i--) { msg.textContent = `Migaku is open in a background tab. Checking in ${i}s…`; await sleep(1000); }
  const v = await MigakuWrite.verify(forms).catch(() => null);
  if (!v) { msg.textContent = 'Could not read Migaku to check. Open Migaku yourself and look up one of the words.'; return; }
  const rows = Object.entries(v);
  const ok = rows.filter(([, r]) => r.length && r.every(x => x.synced)).length, missing = rows.filter(([, r]) => !r.length).map(([f]) => f);
  msg.innerHTML = ok === rows.length ? `✓ Migaku sent all ${ok} to your account.` :
    `${ok} of ${rows.length} sent so far.${missing.length ? ' Migaku dropped: ' + esc(missing.slice(0, 10).join('、')) + ' (restore the backup if anything looks wrong).' : ' Leave Migaku open a little longer and check again.'} <button type="button" class="btn small ghost" id="mgAgain">Check again</button>`;
  $('#mgAgain') && ($('#mgAgain').onclick = () => { chrome.tabs.remove(tab.id).catch(() => {}); mgCheck(forms); });
  try { await Migaku.sync(); showSyncState(); refreshStatus(); mgRender(); } catch {}
}
$('#btnMigakuSend').onclick = () => openMigakuSend();
$('#mgSend').onclick = () => mgSend(MG.list);
$('#mgTest').onclick = () => mgSend(MG.list.slice(0, 1));
$('#mgRestore').onclick = async () => {
  const b = await MigakuWrite.backups(); const msg = $('#mgMsg');
  if (!b.length) { msg.textContent = 'No backups yet.'; return; }
  msg.innerHTML = 'Put Migaku\'s word list back as it was before:<br>' + b.map(x => `<button type="button" class="btn small ghost" data-at="${x.at}">${new Date(x.at).toLocaleString()}</button>`).join(' ');
  msg.querySelectorAll('[data-at]').forEach(btn => btn.onclick = async () => {
    try { await MigakuWrite.restore(+btn.dataset.at); msg.textContent = 'Restored. Open Migaku; if it still shows the change, its server already has it, so change it back there.'; }
    catch (e) { msg.textContent = 'Restore failed: ' + e.message; }
  });
};
$('#dlgMigaku').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });

// ---------- stats + progress ----------
function logStat(k, n) { Library.stat(k, n); if (k === 'cards') { cardsSinceSync(n); Tracker.add('km.cards', n); } if (k === 'shadow') Tracker.add('km.shadow', n); }
// every N new cards (Settings → Migaku / Anki, 0 = never): offer a sync
async function cardsSinceSync(n) {
  const every = +S.settings.syncEvery || 0;
  const c = Math.max(0, ((await chrome.storage.local.get('cardsSinceSync')).cardsSinceSync || 0) + n);
  await chrome.storage.local.set({ cardsSinceSync: c });
  if (!every || n <= 0 || c < every || S.clipRun || S.syncAsked === Math.floor(c / every)) return;
  S.syncAsked = Math.floor(c / every);
  toast(`${c} new cards since your last sync. Sync Migaku and Anki now?`, '', 0, [['Sync now', () => $('#btnSync').click()], ['Later', () => {}]]);
}
function saveProgress() { if (S.subName && video.duration) Library.update(S.subName, { pos: video.currentTime, dur: video.duration }).catch(() => {}); }

// ---------- shadowing: line plays, it pauses for you to repeat (and records you) ----------
function toggleShadow() {
  S.shadow = !S.shadow; S.shadowCue = null; S.shadowLast = null; S.shadowDone = null;
  $('#shadowBadge').hidden = !S.shadow; setShBadge('Shadowing');
  if (!S.shadow) { shadowCut(true); hidePitchPanel(); waveClose(); } // turning it off ends any wait / recording / playback right away
  toast(S.shadow ? 'Shadowing on' : 'Shadowing off', '', 1500);
}
async function shadowTurn(i) {
  S.shadowBusy = true; logStat('shadow', 1);
  const c = S.cues[i], dur = Math.max(1.2, (c.end - c.start) * (+S.settings.shadowPause || 1.3) + 0.4);
  const manual = S.settings.shadowAdvance !== 'auto';
  video.pause();
  video.currentTime = Math.max(cueStartVideo(c), c.end + S.offset - 0.04); // keep the line on screen
  S.lastActive = -2; renderSubtitle(true);
  const badge = $('#shadowBadge');
  let rec = null, chunks = [];
  // pitch curves (0.30.0): the native line's, read while you speak; yours is added after
  let natC = null;
  const natP = PITCH_TRAINING && S.settings.shadowPitch && !S.clipRun ? Clipper.recordPCM(S.videoUrl, cueStartVideo(c), c.end + S.offset, 2)
    .then(r => { natC = Pitch.contour(Pitch.track(r.pcm, r.rate)); if (natC && S.shadow && S.shadowDone === i) showPitchPanel(i, natC, null); return natC; }).catch(e => { console.warn('pitch', e); return null; }) : null;
  // waveforms (0.45.0): the line's audio, read while you speak; yours is drawn under it after
  const waveP = !natP && S.settings.shadowRecord && S.settings.shadowWave && !S.clipRun ? Clipper.recordPCM(S.videoUrl, cueStartVideo(c), c.end + S.offset, 2)
    .then(r => { const w = Wave.analyse(r.pcm, r.rate); if (S.shadow && S.shadowDone === i && S.wave && S.wave.i === i) { S.wave.nat = w; waveDraw(); } return w; })
    .catch(e => { console.warn('wave', e); if (S.wave && S.wave.i === i) { S.wave.natFail = true; waveDraw(); } return null; }) : null;
  if (waveP) waveOpen(i);
  const press = S.settings.shadowRecord && S.settings.shadowStart !== 'now';
  let skip = false, again = true, redo = false;
  while (again) {
    again = false; chunks = []; rec = null;
    if (S.settings.shadowRecord) {
      try {
        S.mic = S.mic || await navigator.mediaDevices.getUserMedia({ audio: true });
        // 0.63.0 (his ask: time to read the line first): nothing is recorded until you press Space; Space again stops it.
        // ↻ Again is a press too, so it records at once
        if (press && !redo) { await shadowReady(i); if (S.shadowSkip || !S.shadow) { skip = true; break; } }
        if (!video.paused) video.pause(); // you were replaying the line (↓)
        S.stopAt = null;
        rec = new MediaRecorder(S.mic); rec.ondataavailable = e => chunks.push(e.data); rec.start(); badge.classList.add('rec');
        if (S.wave && S.wave.i === i) { S.wave.recording = true; S.wave.you = null; waveDraw(); }
      } catch (e) { toast('Microphone not available, shadowing without recording.', '', 3000); S.settings.shadowRecord = false; waveClose(); }
    }
    const t0 = Date.now();
    const go = keyName(S.settings.hotkeys.playPause);
    await new Promise(res => {
      S.shadowWait = () => { S.shadowWait = null; res(); };
      const tick = () => {
        if (!S.shadow || !S.shadowWait) { S.shadowWait = null; return res(); }
        if (rec && press) { setShBadge(`● Recording · <b>${esc(go)}</b> ■`); setTimeout(tick, 250); return; } // until you stop it
        if (manual) { setShBadge(`Your turn${rec ? ' ● rec' : ''} · <b>${esc(go)}</b> ▸`); setTimeout(tick, 250); return; }
        const left = Math.max(0, dur - (Date.now() - t0) / 1000);
        setShBadge(`Your turn${rec ? ' (recording)' : ''}… ${left.toFixed(1)}s`);
        if (left <= 0) { S.shadowWait = null; return res(); }
        setTimeout(tick, 100);
      };
      tick();
    });
    skip = S.shadowSkip; const recSec = (Date.now() - t0) / 1000;
    if (S.wave && S.wave.i === i) S.wave.recording = false;
    if (rec && skip) { await new Promise(r => { rec.onstop = r; rec.stop(); }); badge.classList.remove('rec'); rec = null; }
    if (rec) {
      await new Promise(r => { rec.onstop = r; rec.stop(); }); badge.classList.remove('rec');
      if (natP && S.shadow && !S.shadowSkip) {
        try {
          const nat = await natP, mine = await Pitch.decode(new Blob(chunks, { type: rec.mimeType }));
          const you = Pitch.contour(Pitch.track(mine.pcm, mine.rate), 120, true);
          if (nat && S.shadowDone === i) showPitchPanel(i, nat, you ? Pitch.compare(nat, you) : null, !you);
        } catch (e) { console.warn('pitch (you)', e); }
      }
      let waved = false;
      if (waveP && S.shadow && !S.shadowSkip && S.wave && S.wave.i === i) {
        try {
          const mine = await Wave.decode(new Blob(chunks, { type: rec.mimeType }));
          S.wave.you = Wave.analyse(mine.pcm, mine.rate);
          S.wave.nat = S.wave.nat || await waveP; waveDraw();
          // manual: native and you on repeat (Settings → Player: both / only you / only native) until Space
          if (manual && S.shadow && !S.shadowSkip) {
            setShBadge(`Compare · <b>${esc(keyName(S.settings.hotkeys.playPause))}</b> ▸`);
            again = redo = await waveLoop(i); waved = true;
          }
        } catch (e) { console.warn('wave (you)', e); }
      }
      if (S.shadow && !S.shadowSkip && !waved) {
        // all of what you said: on repeat until Space (manual), or once (auto)
        setShBadge(`You${manual ? ' ⟳' : ''} · <b>${esc(keyName(S.settings.hotkeys.playPause))}</b> ▸`);
        const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })), a = new Audio(url);
        a.loop = manual;
        S.shadowAudio = a;
        await a.play().catch(() => {});
        await new Promise(r => { S.shadowAudioEnd = r; if (!manual) { a.onended = r; setTimeout(r, (recSec + 2) * 1000); } });
        a.pause(); URL.revokeObjectURL(url); S.shadowAudio = null; S.shadowAudioEnd = null;
      }
    }
  }
  const cut = S.shadowSkip;
  setShBadge('Shadowing');
  S.shadowBusy = false; S.shadowSkip = false;
  if (S.shadow && !skip && !cut) { video.currentTime = Math.max(video.currentTime, c.end + S.offset + 0.01); video.play().catch(() => {}); }
}
// the line is over: read it, look words up, replay it (↓) for as long as you like, until Space / the badge / ● Record
async function shadowReady(i) {
  if (S.shadowSkip || !S.shadow) return;
  if (S.wave && S.wave.i === i) { S.wave.ready = true; waveDraw(); }
  setShBadge(`Your turn · <b>${esc(keyName(S.settings.hotkeys.playPause))}</b> ●`);
  await new Promise(res => { S.shadowWait = () => { S.shadowWait = null; res(); }; });
  if (S.wave && S.wave.i === i) S.wave.ready = false;
}
// Space, a click on the video or ▶ during a turn goes to the turn's next step; it never plays the video under it
function shadowPress() {
  if (!S.shadow || !S.shadowBusy) return false;
  shadowCut(false); return true;
}
// jumping to another line while it waits for you (←/→, a transcript click, the scrub bar) skips this line's turn
video.addEventListener('seeking', () => {
  if (!(S.shadowWait || S.shadowAudio) || S.shadowDone == null) return;
  const t = subTime(), c = S.cues[S.shadowDone];
  if (t >= c.start - 0.3 && t <= c.end + 0.3) return; // same line (↓ replay)
  shadowCut(true);
});
// the pitch panel: native curve (gold) and yours (pink) laid onto it, with a match score
function showPitchPanel(i, nat, cmp, noVoice) {
  const p = $('#pitchPanel'); p.hidden = false; p.dataset.cue = i;
  Pitch.draw($('#pitchCanvas'), nat, cmp);
  const sc = cmp ? cmp.score : null;
  $('#pitchScore').innerHTML = cmp ? `<b class="${sc >= 75 ? 'good' : sc >= 50 ? 'ok' : 'low'}">${sc}%</b> match` : noVoice ? 'No voice heard in your recording' : 'Your turn';
  if (cmp) { (S.pitchScores = S.pitchScores || []).push(sc); const last = S.pitchScores.slice(-10); $('#pitchAvg').textContent = last.length > 1 ? `last ${last.length}: ${Math.round(last.reduce((a, b) => a + b, 0) / last.length)}%` : ''; }
  $('#pitchYou').hidden = !cmp;
}
function hidePitchPanel() { $('#pitchPanel').hidden = true; }
$('#pitchX').onclick = e => { e.stopPropagation(); hidePitchPanel(); };
['mousedown', 'click'].forEach(ev => $('#pitchPanel').addEventListener(ev, e => e.stopPropagation()));
video.addEventListener('play', () => { if (!$('#pitchPanel').hidden && !S.shadowBusy) hidePitchPanel(); });
// ---------- shadowing waveforms (0.45.0): native line vs your try, played back and forth ----------
function waveOpen(i) {
  waveStop(); S.wave = { i, nat: null, you: null, recording: false, gen: 0, cur: null, who: null };
  $('#wavePanel').hidden = false; waveDraw();
}
function waveClose() { waveStop(); S.wave = null; $('#wavePanel').hidden = true; }
function waveStop() {
  const w = S.wave; if (!w) return;
  w.gen++; if (w.cur) w.cur.stop(); w.cur = null; w.who = null;
  clearInterval(S.waveTimer); S.waveTimer = null; waveDraw();
}
function waveDraw() {
  const w = S.wave; if (!w || $('#wavePanel').hidden) return;
  Wave.draw($('#waveCanvas'), w.nat, w.you, w.cur ? { who: w.who, t: w.cur.t() } : null,
    { natEmpty: w.natFail ? 'Could not read the line’s audio' : 'Reading the line…', youEmpty: w.recording ? '● Recording you…' : w.ready ? 'Your turn' : '' });
  const mode = S.settings.shadowWaveMode || 'both', busy = w.recording || !w.you;
  $('#wavePanel').querySelectorAll('[data-wv]').forEach(b => {
    const k = b.dataset.wv;
    b.classList.toggle('on', !busy && (k === w.who || (k === 'both' && mode === 'both' && w.cur)));
    if (k === 'again') { const t = w.ready ? '● Record' : w.recording && S.settings.shadowStart !== 'now' ? '■ Stop' : '↻ Again'; if (b.textContent !== t) { b.textContent = t; b.title = w.ready ? 'Start recording' : w.recording ? 'Stop recording' : 'Record another try'; } }
    b.disabled = k === 'again' ? w.recording && S.settings.shadowStart === 'now' : busy || (k === 'nat' || k === 'both') && !w.nat;
  });
  $('#waveLen').textContent = w.you && w.nat && w.nat.voiced && w.you.voiced ? waveLenText(w.nat.sec, w.you.sec) : w.you && !w.you.voiced ? 'No voice heard' : '';
}
function waveLenText(n, y) {
  const d = y - n; return `${n.toFixed(1)} s vs ${y.toFixed(1)} s` + (Math.abs(d) >= 0.15 ? ` · you ${d > 0 ? 'slower' : 'faster'}` : '');
}
// plays native / you / both in turn, again and again, until Space (resolves false) or ↻ Again (resolves true)
function waveLoop(i) {
  const w = S.wave;
  return new Promise(res => {
    w.again = false;
    // stands in for the <audio> the plain playback uses, so Space / seeking / H stop it the same way
    S.shadowAudio = { loop: true, paused: false, get currentTime() { return w.cur ? w.cur.t() : 0; }, pause() { waveStop(); } };
    S.shadowAudioEnd = () => { waveStop(); S.shadowAudio = null; S.shadowAudioEnd = null; res(w.again); };
    wavePlay(S.settings.shadowWaveMode || 'both');
  });
}
async function wavePlay(mode) {
  const w = S.wave; if (!w || !w.you) return;
  waveStop(); const gen = w.gen;
  clearInterval(S.waveTimer); S.waveTimer = setInterval(waveDraw, 40);
  const order = mode === 'both' ? ['nat', 'you'] : [mode];
  for (let n = 0; w.gen === gen && n < 500; n++) {
    for (const who of order) {
      const src = who === 'nat' ? w.nat : w.you;
      if (!src || w.gen !== gen) continue;
      w.who = who; w.cur = Wave.play(src); waveDraw();
      await w.cur.done;
      if (w.gen !== gen) return;
      w.cur = null; w.who = null; waveDraw();
      await new Promise(r => setTimeout(r, 450));
    }
  }
}
$('#wavePanel').addEventListener('click', e => {
  e.stopPropagation();
  const b = e.target.closest('[data-wv]'), w = S.wave; if (!b || !w) return;
  const k = b.dataset.wv;
  if (k === 'x') { $('#wavePanel').hidden = true; return; } // hides it; what's playing goes on until Space
  if (k === 'again') { if (S.shadowWait) { shadowCut(false); return; } if (S.shadowAudioEnd) { w.again = true; S.shadowAudioEnd(); } return; }
  if (k === 'both' || k === 'nat' || k === 'you') {
    // ▶ Native / ▶ You play that one (again and again); ⇄ alternates. The pick is kept (Settings → Player)
    if (S.settings.shadowWaveMode !== k) { S.settings.shadowWaveMode = k; chrome.storage.local.set({ settings: S.settings }); }
    wavePlay(k);
  }
});
$('#wavePanel').addEventListener('mousedown', e => e.stopPropagation());
video.addEventListener('play', () => { if (!$('#wavePanel').hidden && !S.shadowBusy) waveClose(); });
function setShBadge(html) { $('#shTxt').innerHTML = html; }
// skip whatever shadowing is doing (waiting for you, or playing you back); cancel = don't resume either
function shadowCut(cancel) {
  if (cancel) S.shadowSkip = true;
  if (S.shadowWait) S.shadowWait();
  if (S.shadowAudio) { S.shadowAudio.pause(); S.shadowAudioEnd && S.shadowAudioEnd(); }
}
$('#shadowBadge').addEventListener('click', e => {
  e.stopPropagation();
  if (e.target.closest('.sh-x')) { if (S.shadow) toggleShadow(); return; }
  shadowCut(false);
});
$('#shadowBadge').addEventListener('mousedown', e => e.stopPropagation());

// ---------- library: episodes, comprehension, search, stats ----------
function episodeComprehension(cues) {
  let known = 0, total = 0, i1 = 0; const fresh = new Set();
  for (const c of cues) {
    const ws = JP.groupTokens(S.tokenizer.tokenize(c.text));
    let unk = 0;
    for (const w of ws) {
      if (!isMineable(w)) continue;
      const st = Migaku.status(wordKey(w), w.surface);
      total++;
      if (st === 'KNOWN' || st === 'IGNORED' || st === 'LEARNING') known++; else { unk++; fresh.add(wordKey(w)); }
    }
    if (unk === 1) i1++;
  }
  return { pct: total ? Math.round(100 * known / total) : 0, i1, fresh: fresh.size, at: Date.now() };
}
async function renderLibrary() {
  const box = $('#library');
  const [eps, stats] = await Promise.all([Library.all(), Library.stats()]);
  const days = [...Array(14)].map((_, k) => { const d = new Date(Date.now() - (13 - k) * 864e5).toLocaleDateString('en-CA'); return [d, stats[d] || {}]; });
  const maxC = Math.max(1, ...days.map(([, v]) => v.cards || 0));
  const td = stats[Library.today()] || {};
  let streak = 0; for (let k = 13; k >= 0; k--) { if ((days[k][1].cards || 0) > 0 || (days[k][1].watchSec || 0) > 300) streak++; else if (k < 13) break; }
  const totalCards = Object.values(stats).reduce((a, v) => a + (v.cards || 0), 0);
  eps.sort((a, b) => (b.opened || b.added) - (a.opened || a.added));
  await loadShowTitles();
  ensureShowTitles(eps.slice(0, 60).map(e => e.name), () => S.tab === 'library' && renderLibrary());
  const thisEp = S.videoFile ? `<div class="lv-sec"><h4>This episode</h4><div class="mine-acts">
      ${S.cues.length ? '<button class="btn small" type="button" id="libClips" title="Cut this episode into clips of N lines: a deck per clip, a card per line, audio or video files">Episode → clips</button>' : ''}
      <button class="btn small ghost" type="button" id="libCondensed">Condensed audio</button><button class="btn small ghost" type="button" id="libMyClipsGo">My clips ▸</button></div><div id="libMsg" class="hint"></div></div>` : '';
  const histInner = `<p class="hint">Every subtitle file you open is kept here. Add more to check them before you watch.</p>
      <div class="mine-acts"><label class="btn small">Add subtitle files<input type="file" id="libAdd" multiple accept=".srt,.ass,.ssa,.vtt" hidden></label><label class="btn small ghost">Add a folder<input type="file" id="libAddDir" webkitdirectory hidden></label>
      ${eps.length && Migaku.has() ? '<button class="btn small ghost" type="button" id="libComp">Check comprehension</button>' : ''}</div>
      <div id="libMsgAll" class="hint"></div>
      <table class="lib-table"><tr><th>Episode</th><th title="Words you know">Known</th><th title="Lines with one new word">i+1</th><th title="New words">New</th><th>Watched</th><th></th></tr>
      ${eps.map(ep => `<tr data-ep="${esc(ep.name)}"${ep.name === S.subName ? ' class="cur"' : ''}><td title="${esc(ep.name)}">${esc(prettyName(ep.name))}</td>
        <td>${compCell(ep.comp)}</td><td>${ep.comp ? ep.comp.i1 : '–'}</td><td>${ep.comp ? ep.comp.fresh : '–'}</td>
        <td>${ep.dur ? Math.round(100 * ep.pos / ep.dur) + '%' : '–'}</td>
        <td><button class="btn small ghost" type="button" data-open>Open</button><button class="icon" type="button" data-rm title="Remove from library">×</button></td></tr>`).join('')}</table>`;
  // with a folder open, the folder's episodes are the list; the subtitle-file history folds away
  const hist = S.folder ? `<details class="lv-sec lib-hist"><summary><h4>All subtitle files you've opened (${eps.length})</h4></summary>${histInner}</details>`
    : `<div class="lv-sec"><h4>Episodes (${eps.length})</h4>${histInner}</div>`;
  // 0.52.0 (his ask): Continue watching folds to the newest one; the episode folder (saved shows included) is one fold
  const lf = S.settings.libFold || {};
  box.innerHTML = `<div class="lv-sec lib-cont${lf.cont ? ' open' : ''}" id="libCont" hidden><h4 class="lib-foldh" data-lfold="cont" role="button" tabindex="0">Continue watching <span class="hint cw-more"></span></h4><div class="cw-list"></div></div>` + thisEp +
    `<details class="lv-sec lib-hist lib-fd" data-lfold="folder"${lf.folder === false ? '' : ' open'}><summary><h4>Episode folder</h4> <span class="hint" id="libFdSum"></span></summary><div id="libFolder"></div></details>
    <div class="lv-sec"><h4>Today</h4>
      <div>${td.cards || 0} cards mined · ${Math.round((td.watchSec || 0) / 60)} min watched${streak > 1 ? ` · ${streak}-day streak` : ''} · ${totalCards.toLocaleString()} cards in total <button type="button" class="linkish" id="libStats">All stats ▸</button></div>
    </div>
    <div class="lv-sec"><h4>Search every episode</h4>
      <div class="lib-search"><input id="libQ" placeholder="A word, or part of a line"><select id="libG"><option value="">or pick a grammar point…</option>${Grammar.LEVELS.map(l => `<optgroup label="${l}">${Grammar.list.filter(g => g.level === l).map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</optgroup>`).join('')}</select></div>
      <div id="libResults"></div>
    </div>
    <div class="lv-sec"><h4>Scenes</h4><div id="libScenes"></div></div>
    ${hist}`;
  renderContinue($('#libCont'), true);
  renderLibraryScenes($('#libScenes'));
  renderFolder($('#libFolder'));
  const setFold = (k, open) => { S.settings.libFold = { ...(S.settings.libFold || {}), [k]: open }; saveSettings(); };
  box.querySelector('details.lib-fd').addEventListener('toggle', e => setFold('folder', e.target.open));
  const ch = box.querySelector('#libCont .lib-foldh');
  ch.onclick = () => { const c = $('#libCont'); c.classList.toggle('open'); setFold('cont', c.classList.contains('open')); renderContinue(c, true); };
  ch.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ch.click(); } };
  $('#libMyClipsGo') && ($('#libMyClipsGo').onclick = () => showTab('clips'));
  $('#libStats').onclick = () => showTab('stats');
  const search = () => librarySearch($('#libQ').value.trim(), $('#libG').value);
  $('#libQ').oninput = () => { clearTimeout(S.libT); S.libT = setTimeout(search, 300); };
  $('#libG').onchange = () => { $('#libQ').value = ''; search(); };
  const addFiles = async files => {
    let n = 0;
    for (const f of files) { if (!/\.(srt|ass|ssa|vtt)$/i.test(f.name)) continue; const cues = Subs.parse(await readSubFile(f), f.name); if (cues.length) { await Library.remember(f.name, cues, false); n++; } }
    toast(`Added ${n} episode${n === 1 ? '' : 's'} to your library.`, 'ok', 2500); renderLibrary();
  };
  $('#libAdd').onchange = e => addFiles([...e.target.files]);
  $('#libAddDir').onchange = e => addFiles([...e.target.files]);
  $('#libComp') && ($('#libComp').onclick = async () => {
    const list = await Library.all();
    for (let k = 0; k < list.length; k++) {
      $('#libMsgAll').textContent = `Checking ${k + 1} of ${list.length}…`;
      await new Promise(r => setTimeout(r, 0));
      const comp = episodeComprehension(Library.toCues(list[k]));
      await Library.update(list[k].name, { comp });
    }
    renderLibrary();
  });
  $('#libClips') && ($('#libClips').onclick = openClips);
  $('#libCondensed') && ($('#libCondensed').onclick = async () => {
    const msg = $('#libMsg'), job = Jobs.start('Condensed audio');
    try {
      const r = await Library.condensed(S.mediaBlob || S.videoFile, S.cues, S.offset, m => { msg.textContent = m; job.update(m, (m.match(/(\d+)%/) || [])[1] / 100); });
      const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob);
      a.download = S.videoName.replace(/\.[^.]+$/, '') + ' (condensed).mp3'; a.click();
      msg.textContent = `Saved: ${Math.round(r.seconds / 60)} min of speech from a ${Math.round(r.full / 60)} min episode.`; job.done(msg.textContent + ' (Downloads)');
    } catch (e) { msg.textContent = 'Could not make condensed audio: ' + e.message + ' (very large files, or audio codecs Chrome can\'t decode such as AC-3, won\'t work).'; job.done(msg.textContent, 'err'); }
  });
}
const compCell = c => c ? `<b class="${c.pct >= 90 ? 'g' : c.pct >= 80 ? 'y' : 'r'}">${c.pct}%</b>` : '–';
async function librarySearch(q, gid) {
  const out = $('#libResults');
  if (!q && !gid) { out.innerHTML = ''; return; }
  const g = gid ? Grammar.list.find(x => x.id === gid) : null;
  const eps = await Library.all();
  const hits = [];
  for (const ep of eps) for (let i = 0; i < ep.cues.length; i++) {
    const t = ep.cues[i][2].replace(/\s/g, '');
    const m = g ? t.match(g.re) : (t.includes(q) ? { index: t.indexOf(q), 0: q } : null);
    if (m) hits.push({ ep: ep.name, i, t, m, start: ep.cues[i][0] });
    if (hits.length >= 300) break;
  }
  hits.sort((a, b) => (b.ep === S.subName) - (a.ep === S.subName) || a.t.length - b.t.length);
  out.innerHTML = `<p class="hint">${hits.length >= 300 ? '300+' : hits.length} line${hits.length === 1 ? '' : 's'} in ${new Set(hits.map(h => h.ep)).size} episode${new Set(hits.map(h => h.ep)).size === 1 ? '' : 's'}${g ? ` · ${esc(g.meaning)}` : ''}. Shortest first; this episode on top.</p>` +
    hits.slice(0, 120).map(h => `<div class="gr-exl" data-ep="${esc(h.ep)}" data-i="${h.i}"><time>${fmt(h.start)}</time><span>${esc(h.t.slice(0, h.m.index))}<mark>${esc(h.m[0])}</mark>${esc(h.t.slice(h.m.index + h.m[0].length))}<br><span class="hint">${esc(h.ep.replace(/\.(srt|ass|ssa|vtt)$/i, ''))}</span></span></div>`).join('');
}
$('#library').addEventListener('click', async e => {
  const hit = e.target.closest('#libResults .gr-exl');
  if (hit) {
    if (hit.dataset.ep === S.subName) playLineOnce(+hit.dataset.i);
    else toast(`That line is in ${hit.dataset.ep}. Open the episode (Open below, then its video) to play it.`, '', 4000);
    return;
  }
  const row = e.target.closest('tr[data-ep]'); if (!row) return;
  if (e.target.closest('[data-rm]')) { await Library.remove(row.dataset.ep); renderLibrary(); return; }
  if (e.target.closest('[data-open]')) {
    const ep = await Library.get(row.dataset.ep);
    loadCues(Library.toCues(ep), ep.name);
    toast('Subtitles loaded. Open the matching video file to watch.', 'ok', 3500);
  }
});

// ---------- mark words known / ignored while watching ----------
// the pop-up's own status buttons: click one to mark the word that way here (again = remove your mark)
function markRowHTML(h) {
  const key = wordKey(h.w), mk = Migaku.mark(key), st = mk || wordStatus(h.cue, h.idx) || '';
  const b = (v, l) => `<button type="button" class="pp-mk${st === v ? ' on' : ''}${mk === v ? ' mine' : ''} mk-${v.toLowerCase()}" data-mk="${v}">${l}</button>`;
  return `<div class="pp-mks">${b('UNKNOWN', 'Unknown')}${b('LEARNING', 'Learning')}${b('KNOWN', 'Known')}${b('IGNORED', 'Ignore')}</div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('#popup [data-mk]'); if (!b || !S.popupWord) return;
  e.stopPropagation();
  const h = S.popupWord;
  markWord(h, b.dataset.mk).then(() => { const row = b.closest('.pp-mks'); if (row && S.popupWord === h) row.outerHTML = markRowHTML(h); });
});
async function markWord(h, status) {
  if (!h || !h.w || !h.w.isContent) { toast('Hover over a word first.'); return; }
  const key = wordKey(h.w);
  const on = await Migaku.setMark(key, status);
  for (const ws of S.words.values()) delete ws.st; S.stVer = (S.stVer || 0) + 1;
  if (!Migaku.has()) toast('Marked. Sync once so Kotoba Mine knows your other words too.', '', 3000);
  refreshStatus(); showSyncState();
  if (S.popupWord && S.popupWord.idx === h.idx && S.popupWord.cue === h.cue) showPopup(h);
  toast(on ? `${key}: marked ${({ KNOWN: 'known', IGNORED: 'ignored', LEARNING: 'learning', UNKNOWN: 'unknown' })[status]}` : `${key}: mark removed`, 'ok', 1800);
  MigakuWrite.queue(key, on ? status : null);
}

// ---------- already have it? (Migaku + Anki) ----------
const ankiFindCache = new Map();
async function wordStatusLine(h, info) {
  const parts = [];
  if (Migaku.has()) {
    const st = wordStatus(h.cue, h.idx) || Migaku.status(info.word, h.w.surface);
    const lbl = { NEW: 'not in Migaku', UNKNOWN: 'unknown', LEARNING: 'learning', KNOWN: 'known', IGNORED: 'ignored' }[st];
    const card = Migaku.hasCard(info.word) || Migaku.hasCard(wordKey(h.w));
    const ms = Migaku.migakuStatus(info.word) || Migaku.migakuStatus(wordKey(h.w));
    const mlbl = Migaku.meta ? ({ KNOWN: 'known', LEARNING: 'learning', UNKNOWN: 'unknown', IGNORED: 'ignored' }[ms] || 'not in Migaku') : null;
    if (mlbl) parts.push(`<span class="ps ${ms === 'KNOWN' || ms === 'IGNORED' ? 'ok' : ms === 'LEARNING' ? 'mid' : 'no'}">Migaku: ${mlbl}${card ? ' · has a card' : ''}</span>`);
    const mk = Migaku.mark(info.word) || Migaku.mark(wordKey(h.w));
    if (mk) parts.push(`<span class="ps ok">Marked ${({ KNOWN: 'known', IGNORED: 'ignored', LEARNING: 'learning', UNKNOWN: 'unknown' })[mk]} here</span>`);
    const ai = Migaku.ankiInfo(info.word) || Migaku.ankiInfo(wordKey(h.w));
    if (ai) parts.push(`<span class="ps ${ai.status === 'KNOWN' ? 'ok' : ai.status ? 'mid' : 'no'}">Anki card: ${ai.status === 'KNOWN' ? 'mature' : ai.status ? 'young' : 'new'}${ai.ivl > 0 ? ` (${ai.ivl} d)` : ''}${ai.due ? ' · due today' : ''}</span>`);
  }
  if (S.settings.ankiCheck && info.word) {
    let r = ankiFindCache.get(info.word);
    if (!r) { r = await Anki.findWord(info.word).catch(() => ({ err: true })); if (!r.err) ankiFindCache.set(info.word, r); }
    if (r.err) parts.push('<span class="ps dim">Anki: not reachable</span>');
    else if (r.mine || r.other) {
      const q = esc(r.mine && r.other ? `(${r.mineQuery}) OR ${r.anyQuery}` : r.mine ? r.mineQuery : r.anyQuery);
      parts.push(`<a class="ps ok" data-anki="${q}" title="Open in Anki's browser">Anki: ${r.mine ? `${r.mine} Kotoba Mine card${r.mine > 1 ? 's' : ''}` : ''}${r.mine && r.other ? ' + ' : ''}${r.other ? `${r.other} other note${r.other > 1 ? 's' : ''}` : ''}</a>`,
        `<button type="button" class="ps pp-anki" data-anki="${q}" title="Show this word's cards in Anki's browser">Open in Anki ↗</button>`,
        r.mine ? `<button type="button" class="ps pp-rm" data-rmword="${esc(info.word)}" title="Delete this word's Kotoba Mine cards from Anki (you pick the decks)">🗑 Remove</button>` : '');
    }
    else parts.push('<span class="ps no">Anki: no card yet</span>');
  }
  return parts.join('');
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-anki]'); if (!a) return;
  e.stopPropagation();
  Anki.guiBrowse(a.dataset.anki).catch(err => toast('Anki: ' + err.message, 'err'));
});

// 0.45.2 (his ask): 🗑 Remove from Anki in the pop-up: list this word's Kotoba Mine notes by deck, tick decks, delete
document.addEventListener('click', e => {
  const b = e.target.closest('.pp-rm'); if (!b) return;
  e.stopPropagation();
  const st = b.closest('.pp-status'), old = st && st.parentNode.querySelector('.pp-rmbox');
  if (old) { old.remove(); return; }
  if (st) openRemoveBox(st, b.dataset.rmword);
});
async function openRemoveBox(st, word) {
  const box = document.createElement('div'); box.className = 'pp-rmbox';
  box.innerHTML = '<div class="rm-msg">Looking in Anki…</div>';
  st.after(box);
  let r;
  try { r = await Anki.wordNotes(word); } catch (err) { box.innerHTML = `<div class="rm-msg err">Anki: ${esc(err.message)}</div>`; return; }
  if (!r.notes.length) { box.innerHTML = '<div class="rm-msg">No Kotoba Mine cards for this word.</div>'; return; }
  const decks = new Map();
  for (const n of r.notes) for (const d of (n.decks.length ? n.decks : ['(no deck)'])) { if (!decks.has(d)) decks.set(d, []); decks.get(d).push(n); }
  const one = decks.size === 1, list = [...decks];
  box.innerHTML = `<div class="rm-title">Remove ${esc(word)} from Anki</div><div class="rm-list" data-multi>${list.map(([d, ns], i) =>
    `<label class="rm-row"><input type="checkbox" data-i="${i}"${one ? ' checked' : ''}><span><b>${esc(d)}</b> · ${ns.length} card${ns.length > 1 ? 's' : ''}<small>${esc(ns[0].sentence)}</small></span></label>`).join('')}</div>` +
    (r.other ? `<div class="rm-msg">${r.other} other note${r.other > 1 ? 's' : ''} (not made by Kotoba Mine) stay.</div>` : '') +
    '<div class="rm-acts"><button type="button" class="rm-del primary">Delete</button><button type="button" class="rm-cancel">Cancel</button></div>';
  const picked = () => { const ids = new Set(); box.querySelectorAll('input:checked').forEach(c => list[+c.dataset.i][1].forEach(n => ids.add(n.id))); return [...ids]; };
  const del = box.querySelector('.rm-del');
  const upd = () => { const n = picked().length; del.disabled = !n; del.textContent = n ? `Delete ${n}` : 'Delete'; };
  box.addEventListener('change', upd); upd();
  box.querySelector('.rm-cancel').onclick = ev => { ev.stopPropagation(); box.remove(); };
  del.onclick = async ev => {
    ev.stopPropagation();
    const ids = picked(); if (!ids.length) return;
    del.disabled = true; del.textContent = 'Deleting…';
    try {
      const res = await Anki.deleteWordNotes(word, ids);
      ankiFindCache.delete(word);
      if (res.deleted && !res.left) await Migaku.unmarkMined(word).catch(() => {});
      box.innerHTML = `<div class="rm-msg ok">✓ Deleted ${res.deleted} card${res.deleted === 1 ? '' : 's'} from Anki${res.left ? ` · ${res.left} left` : ''}</div>`;
      const h = S.popupWord;
      if (h && h.info && h.info.word === word) wordStatusLine(h, h.info).then(x => { if (S.popupWord === h) st.innerHTML = x; });
    } catch (err) { box.innerHTML = `<div class="rm-msg err">Anki: ${esc(err.message)}</div>`; }
  };
}

// ---------- frequency + level ----------
function freqName(title) { return title.replace(/[_\s]?v?\d.*$/i, '').replace(/㋕/g, '') || title; }
function freqBand(rank) {
  return rank <= 1500 ? ['f1', 'very common'] : rank <= 5000 ? ['f2', 'common'] : rank <= 15000 ? ['f3', 'less common'] : rank <= 40000 ? ['f4', 'uncommon'] : ['f5', 'rare'];
}
async function freqHTML(word, reading) {
  const fs = await DictDB.freqOf(word, reading).catch(() => []);
  return fs.filter(f => f.rank != null).map(f => {
    if (f.mode === 'occurrence-based') return `<span class="fq" title="${esc(f.dict)}: occurrences">${esc(freqName(f.dict))} ${Math.round(f.rank).toLocaleString()}</span>`;
    const [cls, lbl] = freqBand(f.rank);
    const kana = f.kanaRank != null ? ` · in kana #${Math.round(f.kanaRank).toLocaleString()}` : '';
    return `<span class="fq ${cls}" title="${esc(f.dict)}: ${lbl}${kana}">${esc(freqName(f.dict))} #${Math.round(f.rank).toLocaleString()}</span>`;
  }).join('');
}
const JLPT_VOCAB = [['N5', 800], ['N4', 1500], ['N3', 3750], ['N2', 6000], ['N1', 10000]];
function isGrammarWord(term) {
  if (!S.tokenizer) return false;
  const toks = S.tokenizer.tokenize(term);
  if (!toks.length) return true;
  if (toks.every(t => /^(助詞|助動詞|記号|フィラー|感動詞)$/.test(t.pos) || (t.pos === '名詞' && t.pos_detail_1 === '非自立'))) return true;
  if (toks.length === 1 && t0(toks).pos === '名詞' && /^(固有名詞|数|代名詞|非自立|接尾)$/.test(t0(toks).pos_detail_1)) return true;
  if (!/[぀-ヿ一-鿿]/.test(term)) return true;
  if (/^[぀-ヿー]$/.test(term)) return true;
  return false;
}
function t0(a) { return a[0]; }
async function computeLevel() {
  if (!Migaku.has()) return { err: 'nosync' };
  const dicts = (await DictDB.freqDicts()).filter(d => d.mode !== 'occurrence-based');
  if (!dicts.length) return { err: 'nofreq' };
  if (!S.tokenizer) return { err: 'tok' };
  const d = dicts[0];
  const top = await DictDB.freqTop(d.title, 30000);
  const byE = new Map(), byR = new Map();
  for (const x of top) {
    byE.set(x.e, x);
    const r = JP.kataToHira(x.r || '');
    if (r) { if (!byR.has(r)) byR.set(r, []); byR.get(r).push(x); }
  }
  const grammarCache = new Map();
  const isGram = t => { if (!grammarCache.has(t)) grammarCache.set(t, isGrammarWord(t)); return grammarCache.get(t); };
  // 1) map each Migaku word onto a frequency-list entry
  const RANK = { KNOWN: 3, IGNORED: 3, LEARNING: 2, UNKNOWN: 1 };
  const entryStatus = new Map();
  const known = { total: 0, matched: 0, viaReading: 0, rarer: 0, skipped: 0, missing: [] , rarerList: [] };
  const unmatched = [];
  for (const [form, status, sec] of Migaku.entries()) {
    let x = byE.get(form), how = 'form';
    const hira = JP.kataToHira(form);
    if (!x && JP.isKana(form)) { x = (byR.get(hira) || [])[0]; how = 'reading'; }
    if (!x && sec) {
      const kanji = [...form].filter(ch => JP.hasKanji(ch));
      x = (byR.get(sec) || []).find(c => kanji.length && kanji.some(k => c.e.includes(k)));
      how = 'reading';
    }
    if (status === 'KNOWN') known.total++;
    if (x) {
      if (isGram(x.e)) { if (status === 'KNOWN') known.skipped++; continue; }
      if ((RANK[status] || 0) > (RANK[entryStatus.get(x.e)] || 0)) entryStatus.set(x.e, status);
      if (status === 'KNOWN') { known.matched++; if (how === 'reading') known.viaReading++; }
    } else if (status === 'KNOWN') unmatched.push(form);
  }
  // 2) the rest: rarer than the top 30k, grammar/names, or not in the list at all
  const ranks = await DictDB.freqRanks(d.title, unmatched);
  for (const f of unmatched) {
    if (isGram(f)) known.skipped++;
    else if (ranks.has(f)) { known.rarer++; if (known.rarerList.length < 40) known.rarerList.push([f, ranks.get(f)]); }
    else known.missing.push(f);
  }
  // 3) walk the list from most common down
  const bands = Array.from({ length: 20 }, () => ({ known: 0, total: 0 }));
  let est = 0, covKnown = 0, covAll = 0, knownCount = 0;
  const toLearn = [];
  for (const x of top) {
    if (isGram(x.e)) continue;
    const st = entryStatus.get(x.e) || Migaku.exact(x.e); // exact only, so nothing is counted twice
    const k = st === 'KNOWN' || st === 'IGNORED' ? 1 : st === 'LEARNING' ? 0.5 : 0;
    const w = 1 / Math.max(1, x.v);
    covAll += w; covKnown += w * k; est += k; if (k === 1) knownCount++;
    const b = Math.floor((x.v - 1) / 1000);
    if (b < 20) { bands[b].total++; bands[b].known += k; }
    if (!st || st === 'UNKNOWN') if (toLearn.length < 300) toLearn.push(x);
  }
  const frontier = bands.findIndex(b => b.total && b.known / b.total < 0.8);
  let passed = null, next = 'N5';
  for (const [lvl, n] of JLPT_VOCAB) { if (est >= n) { passed = lvl; next = null; } else { next = lvl; break; } }
  return { dict: d.title, bands, est: Math.round(est), knownCount, coverage: covAll ? covKnown / covAll : 0, frontier, passed, next, toLearn, known };
}
function grammarLevelTarget(L) { return L.next || 'N1'; }
async function renderLevel() {
  const box = $('#level');
  if (!S.level) { box.innerHTML = '<p class="hint" style="padding:12px">Working out your level…</p>'; S.level = await computeLevel().catch(e => ({ err: e.message })); }
  const L = S.level;
  if (L.err === 'nosync') { box.innerHTML = '<div class="lv-sec"><b>Sync Migaku first.</b><p class="hint">Press <b>Sync Migaku</b> at the top so Kotoba Mine knows which words you know.</p></div>'; return; }
  if (L.err === 'nofreq') { box.innerHTML = '<div class="lv-sec"><b>Download a frequency list.</b><p class="hint">Open <b>Dictionaries</b> and download the JPDB frequency list. Your level is worked out by checking your Migaku words against it.</p><button class="btn small" type="button" id="lvDicts">Open Dictionaries</button></div>'; $('#lvDicts').onclick = () => $('#btnDicts').click(); box.insertAdjacentHTML('beforeend', '<div class="lv-sec" id="lvCalc"></div>'); renderCalc($('#lvCalc')); return; }
  if (L.err) { box.innerHTML = `<p class="hint" style="padding:12px">${esc(L.err === 'tok' ? 'Still loading the tokenizer…' : L.err)}</p>`; if (L.err === 'tok') S.level = null; return; }
  const levelTxt = L.passed ? `Around ${L.passed}${L.next ? `, working toward ${L.next}` : ' or above'}` : 'Beginner, working toward N5';
  const bars = L.bands.slice(0, 15).map((b, i) => {
    const p = b.total ? Math.round(100 * b.known / b.total) : 0;
    return `<div class="lv-bar" title="Words ${i * 1000 + 1}–${(i + 1) * 1000}: you know ${p}%"><i style="height:${p}%"></i><span>${i + 1}k</span></div>`;
  }).join('');
  // words to learn: new words in this episode, most common first
  if (!S.mine) analyzeEpisode();
  const epList = S.mine ? S.mine.list : [];
  const ranks = epList.length ? await DictDB.freqRanks(L.dict, epList.map(e => e.key)).catch(() => new Map()) : new Map();
  const words = epList.map(e => ({ e: e.key, r: '', v: ranks.get(e.key), ent: e }))
    .sort((a, b) => (a.v ?? 1e9) - (b.v ?? 1e9) || b.ent.count - a.ent.count);
  // grammar
  const known = new Set((await chrome.storage.local.get('grammarKnown')).grammarKnown || []);
  const hits = S.cues.length ? Grammar.spot(S.cues) : new Map();
  const target = grammarLevelTarget(L), ti = Grammar.LEVELS.indexOf(target);
  const gs = Grammar.list.filter(g => !known.has(g.id)).map(g => ({ g, hits: hits.get(g.id) || [], li: Grammar.LEVELS.indexOf(g.level) }));
  const nextUp = gs.filter(x => x.li === ti && x.hits.length).sort((a, b) => b.hits.length - a.hits.length || a.g.order - b.g.order);
  const review = gs.filter(x => x.li < ti && x.hits.length).sort((a, b) => b.li - a.li || b.hits.length - a.hits.length);
  const later = gs.filter(x => x.li > ti && x.hits.length).sort((a, b) => a.li - b.li || b.hits.length - a.hits.length);
  const fo = k => (S.settings.levelFold || {})[k] === false ? '' : ' open';
  const gRow = x => `<div class="gr-row" data-g="${esc(x.g.id)}"><div class="gr-top"><b>${esc(x.g.name)}</b><span class="badge n">${x.g.level}</span>${x.hits.length ? xnBadge(x.hits, null, `×${x.hits.length} here`, 'badge') : ''}<span class="mr-mean">${esc(x.g.meaning)}</span></div>
    <div class="gr-act">${x.hits.length ? `<button class="btn small ghost" type="button" data-gex>Examples (${x.hits.length}) ▾</button>` : ''}<button class="btn small ghost" type="button" data-gai>Explain</button><button class="btn small ghost" type="button" data-gknow>I know this</button></div>${CureDolly.linkHTML(x.g.name, 'cd-link', 2)}<div class="gr-ex" hidden></div><div class="gr-ai"></div></div>`;
  box.innerHTML = `<div class="lv-sec">
      <div class="lv-big">${esc(levelTxt)}</div>
      <div><b>${L.knownCount.toLocaleString()}</b> of ${esc(freqName(L.dict))}'s 30,000 most common words are known in Migaku${L.est !== L.knownCount ? ` (score ${L.est.toLocaleString()}, with learning words counted as half)` : ''}.</div>
      <div>Weighted by how often words come up, you know about <b>${Math.round(L.coverage * 100)}%</b> of the content words (not particles) in typical ${esc(freqName(L.dict))}-style content.</div>
      ${(() => { const K = L.known; const pct = n => K.total ? ' (' + Math.round(100 * n / K.total) + '%)' : '';
        return `<details class="lv-recon"><summary>Where your ${K.total.toLocaleString()} known Migaku words went</summary>
        <table>
          <tr><td>Found in the top 30,000</td><td>${K.matched.toLocaleString()}${pct(K.matched)}</td></tr>
          ${K.viaReading ? `<tr><td class="sub">of which matched by reading (different spelling)</td><td>${K.viaReading.toLocaleString()}</td></tr>` : ''}
          <tr><td>Rarer than the top 30,000</td><td>${K.rarer.toLocaleString()}${pct(K.rarer)}</td></tr>
          <tr><td>Particles, grammar words, names (not counted)</td><td>${K.skipped.toLocaleString()}${pct(K.skipped)}</td></tr>
          <tr><td>Not in the frequency list at all</td><td>${K.missing.length.toLocaleString()}${pct(K.missing.length)}</td></tr>
        </table>
        <p class="hint">The found count can be a little higher than the known count above when two Migaku spellings land on the same word.</p>
        ${K.missing.length ? `<p class="hint">Not in the list (first 60): ${K.missing.slice(0, 60).map(esc).join('、')}</p><button class="btn small ghost" type="button" id="lvCopyMissing">Copy all ${K.missing.length.toLocaleString()} unmatched words</button>` : ''}
        </details>`; })()}
      <div class="lv-bars">${bars}</div>
      <div class="hint">Each bar is a band of 1,000 words by frequency, from most common. ${L.frontier >= 0 ? `Your learning edge is around words ${(L.frontier * 1000 + 1).toLocaleString()}–${((L.frontier + 1) * 1000).toLocaleString()}.` : ''} Level is a rough guide from vocabulary size (${JLPT_VOCAB.map(([l, n]) => l + ' ≈ ' + n.toLocaleString()).join(', ')}).</div>
    </div>
    <details class="lv-sec lv-fold" data-fold="words"${fo('words')}><summary><h4>Words to learn from this episode${words.length ? ` (${words.length})` : ''}</h4></summary><p class="hint">New words in these subtitles, most common first (${esc(freqName(L.dict))} rank). Click one to play its best line. <span class="badge i1">i+1</span> = that line has only this one new word. ×N ▾ lists every line with the word.</p>
      <label class="chk lw-i1only"><input type="checkbox" id="lwI1Only"${S.settings.levelI1Only ? ' checked' : ''}> Only words with an i+1 line (${words.filter(x => x.ent.best.n === 1).length})</label>
      <div id="lvWords">${!S.cues.length ? '<p class="hint">Open subtitles to see words from the episode.</p>' : words.map((x, n) => `<div class="lw-row${x.ent.best.n === 1 ? ' is-i1' : ''}" data-n="${n}" data-cue="${x.ent.best.i}"><span class="lw-rank">${x.v != null ? '#' + Math.round(x.v).toLocaleString() : 'rare'}</span><span class="lw-word">${JP.furiganaHTML(x.ent.w)}</span>${x.ent.best.n === 1 ? `<span class="badge i1" title="Its best line has only this one new word. Click the row to play that line.">i+1</span>` : ''}${x.ent.cues.size > 1 ? `<button type="button" class="badge n lw-more xn" data-xl="${[...x.ent.cues].sort((a, b) => a - b).join(',')}" data-xb="${x.ent.best.i}" data-lwmore="${n}">×${x.ent.cues.size} ▾</button>` : ''}<span class="mr-mean" data-lwm="${n}"></span><button class="btn small ghost" type="button" data-lwcard="${n}">Card</button></div><div class="lw-lines" data-lwl="${n}" hidden></div>`).join('') || '<p class="hint">No new words in this episode.</p>'}</div>
    </details>
    ${S.cues.length && !nextUp.length && !review.length && !later.length ? '<div class="lv-sec"><p class="hint">No grammar points spotted in this episode (or you marked them all as known).</p></div>' : ''}
    ${nextUp.length ? `<details class="lv-sec lv-fold" data-fold="gNext"${fo('gNext')}><summary><h4>Grammar in this episode at your next level: ${target} (${nextUp.length})</h4></summary><p class="hint">Mark the ones you know to hide them.</p>${nextUp.map(gRow).join('')}</details>` : ''}
    ${review.length ? `<details class="lv-sec lv-fold" data-fold="gEasy"${fo('gEasy')}><summary><h4>Easier grammar in this episode (${review.length})</h4></summary>${review.map(gRow).join('')}</details>` : ''}
    ${later.length ? `<details class="lv-sec lv-fold" data-fold="gHard"${fo('gHard')}><summary><h4>Harder grammar in this episode (${later.length})</h4></summary>${later.map(gRow).join('')}</details>` : ''}`;
  // each section folds open / closed; remembered
  box.querySelectorAll('details.lv-fold').forEach(d => d.addEventListener('toggle', () => { S.settings.levelFold = { ...(S.settings.levelFold || {}), [d.dataset.fold]: d.open }; saveSettings(); }));
  S.levelWords = words;
  box.firstElementChild.insertAdjacentHTML('afterend', '<div class="lv-sec" id="lvCalc"></div>'); renderCalc($('#lvCalc')); if (PITCH_TRAINING) renderPitchSec($('#lvPitch'));
  $('#lvWords')?.classList.toggle('i1only', !!S.settings.levelI1Only);
  const i1c = $('#lwI1Only'); if (i1c) i1c.onchange = () => { S.settings.levelI1Only = i1c.checked; saveSettings(); $('#lvWords').classList.toggle('i1only', i1c.checked); };
  words.forEach(async (x, n) => {
    const rows = await DictDB.lookup([x.e]).catch(() => []);
    const el = box.querySelector(`[data-lwm="${n}"]`);
    if (el) el.textContent = listMeaning({ word: x.e, ja: rows.filter(r => r.kind === 'ja'), en: rows.filter(r => r.kind !== 'ja') });
  });
}
function box_on(el) { el.parentNode.querySelectorAll('.lw-line.on').forEach(x => x.classList.remove('on')); el.classList.add('on'); }
$('#level').addEventListener('click', async e => {
  if (e.target.id === 'lvCopyMissing') { navigator.clipboard.writeText(S.level.known.missing.join('\n')).then(() => toast('Copied', 'ok', 1500)); return; }
  const lwc = e.target.closest('[data-lwcard]');
  if (lwc) { const x = S.levelWords[+lwc.dataset.lwcard]; makeCard({ cue: x.ent.best.i, idx: x.ent.best.k, w: wordsFor(x.ent.best.i)[x.ent.best.k] }, false); return; }
  const more = e.target.closest('[data-lwmore]');
  if (more) {
    const n = +more.dataset.lwmore, x = S.levelWords[n], box = $(`#level [data-lwl="${n}"]`);
    if (!box.hidden) { box.hidden = true; more.textContent = more.textContent.replace('▴', '▾'); return; }
    const i1 = S.mine ? S.mine.i1 : new Set();
    box.innerHTML = [...x.ent.cues].sort((a, b) => a - b).map(i => `<div class="lw-line${i === x.ent.best.i ? ' best' : ''}" data-cue="${i}"><time>${fmt(S.cues[i].start)}</time>${i1.has(i) ? '<span class="badge i1">i+1</span>' : ''}<span class="lw-tx">${esc(S.cues[i].text)}</span></div>`).join('');
    box.hidden = false; more.textContent = more.textContent.replace('▾', '▴'); return;
  }
  const ll = e.target.closest('.lw-line[data-cue]');
  if (ll) { box_on(ll); playLineOnce(+ll.dataset.cue); return; }
  const lw = e.target.closest('.lw-row[data-cue]');
  if (lw) { playLineOnce(+lw.dataset.cue); return; }
  const row = e.target.closest('.gr-row'); if (!row) return;
  const g = Grammar.list.find(x => x.id === row.dataset.g);
  const exLine = e.target.closest('.gr-exl');
  if (exLine) {
    row.querySelectorAll('.gr-exl.on').forEach(x => x.classList.remove('on'));
    exLine.classList.add('on'); playLineOnce(+exLine.dataset.cue); return;
  }
  const exBtn = e.target.closest('[data-gex]');
  if (exBtn) {
    const list = row.querySelector('.gr-ex');
    if (!list.hidden) { list.hidden = true; exBtn.textContent = exBtn.textContent.replace('▴', '▾'); return; }
    const hits = Grammar.spot(S.cues).get(g.id) || [];
    list.innerHTML = hits.map(i => {
      const t = S.cues[i].text.replace(/\s/g, ''), m = t.match(g.re);
      const line = m ? esc(t.slice(0, m.index)) + '<mark>' + esc(m[0]) + '</mark>' + esc(t.slice(m.index + m[0].length)) : esc(t);
      return `<div class="gr-exl" data-cue="${i}" title="Jump to this line"><time>${fmt(S.cues[i].start)}</time><span>${line}</span></div>`;
    }).join('');
    list.hidden = false; exBtn.textContent = exBtn.textContent.replace('▾', '▴');
    return;
  }
  if (e.target.closest('[data-gknow]')) {
    const st = await chrome.storage.local.get('grammarKnown');
    const set = new Set(st.grammarKnown || []); set.add(g.id);
    await chrome.storage.local.set({ grammarKnown: [...set] });
    row.remove(); toast(`Marked ${g.name} as known`, 'ok', 2000); return;
  }
  if (e.target.closest('[data-gai]')) {
    const out = row.querySelector('.gr-ai'); const ex = (Grammar.spot(S.cues).get(g.id) || [])[0];
    out.textContent = 'Asking Claude…';
    const prompt = `Explain the Japanese grammar point 「${g.name}」 (${g.meaning}, JLPT ${g.level}) for a learner around ${S.level && S.level.passed || 'N5'}. ` +
      `Plain text, English, at most 4 short lines: what it means, how to form it, one simple example sentence with its English.` +
      (ex != null ? ` Then one line on how it is used in this line from the show: ${S.cues[ex].text}` : '') + ' No romaji, no markdown.\n\n' + CureDolly.STYLE;
    try { const t = await AI.ask(prompt); out.innerHTML = furiText(String(t).trim()).replace(/\n/g, '<br>'); }
    catch (err) { out.textContent = 'Could not ask Claude: ' + err.message; }
  }
});

// ---------- sentence picker: best lines for a word ----------
// Short, i+1, and "clean" (no other line overlapping or right next to it, so less crosstalk)
function linesFor(key) {
  const out = [];
  const want = Math.min(16, targetLength());
  S.cues.forEach((c, i) => {
    const ws = wordsFor(i) || [];
    const k = ws.findIndex(w => w.isContent && wordKey(w) === key);
    if (k < 0) return;
    const sts = cueStatus(i) || [];
    const unk = new Set(ws.map((w, j) => (sts[j] === 'NEW' || sts[j] === 'UNKNOWN') ? (ws.keys ? ws.keys[j] : wordKey(w)) : null).filter(Boolean));
    unk.delete(key);
    const len = c.text.replace(/\s/g, '').length, dur = c.end - c.start;
    const prev = S.cues[i - 1], next = S.cues[i + 1];
    const clean = (!prev || c.start - prev.end >= 0.2) && (!next || next.start - c.end >= 0.2) && !/[\[\(（【♪]/.test(c.text);
    const score = (unk.size === 0 ? 50 : unk.size === 1 ? 20 : 0) - unk.size * 6 + Math.max(0, 20 - Math.abs(len - want) * 1.5) + (clean ? 12 : 0) + (dur >= 0.8 && dur <= 5 ? 6 : 0);
    out.push({ i, k, n: unk.size + 1, len, clean, score });
  });
  return out.sort((a, b) => b.score - a.score);
}
function lineBadges(l) {
  return `${l.n === 1 ? '<span class="badge">i+1</span>' : `<span class="badge i2">i+${l.n}</span>`}${l.len <= 14 ? '<span class="badge n">short</span>' : ''}${l.clean ? '<span class="badge n">clean</span>' : ''}`;
}

// ---------- mining queue (batch) ----------
async function loadQueue() { S.queue = ((await chrome.storage.local.get('mineQueue')).mineQueue || {})[S.subName] || []; updateQueueCount(); }
async function saveQueue() {
  const st = (await chrome.storage.local.get('mineQueue')).mineQueue || {};
  if (S.queue.length) st[S.subName] = S.queue; else delete st[S.subName];
  await chrome.storage.local.set({ mineQueue: st }); updateQueueCount();
}
function updateQueueCount() { $('#queueCount').textContent = S.queue && S.queue.length ? `(${S.queue.length})` : ''; }
function queueAdd(h) {
  if (!h || !h.w || !h.w.isContent) { toast('Hover over a word first.'); return; }
  const key = wordKey(h.w);
  if (S.queue.some(q => q.key === key)) { toast(`${key} is already queued.`, '', 1500); return; }
  const best = linesFor(key)[0];
  // keep the line you were on unless a clearly better one exists
  const here = linesFor(key).find(l => l.i === h.cue);
  const pick = best && here && best.score - here.score > 15 ? best : (here || best);
  S.queue.push({ key, cue: pick ? pick.i : h.cue, idx: pick ? pick.k : h.idx });
  saveQueue(); toast(`Queued ${key}${pick && pick.i !== h.cue ? ' (picked a shorter, cleaner line)' : ''}`, 'ok', 1800);
  if (S.tab === 'queue') renderQueue();
}
function queueMany(entries) {
  let n = 0;
  for (const e of entries) {
    if (S.queue.some(q => q.key === e.key)) continue;
    const best = linesFor(e.key)[0] || { i: e.best.i, k: e.best.k };
    S.queue.push({ key: e.key, cue: best.i, idx: best.k }); n++;
  }
  saveQueue(); toast(`Queued ${n} word${n === 1 ? '' : 's'}. Review them in the Queue tab.`, 'ok', 2500, [['Open Queue', () => showTab('queue')]]);
}
const qTypes = () => Object.entries(Anki.TYPES).filter(([, T]) => !T.hidden);
function qCardSetText() {
  const on = qTypes().filter(([id]) => S.settings['ct_' + id]).map(([, T]) => T.label.replace(/\s*\(.*$/, ''));
  return (on.length ? on.join(' + ') : 'no card type ticked') + (S.settings.chooseCtx ? ' · with context lines' : '');
}
function qCardSetSummary() { const el = $('#qCardSetSum'); if (el) el.textContent = qCardSetText(); }
function qCardSetHTML() {
  return `<details class="q-cardset" id="qCardSet"${S.qSetOpen ? ' open' : ''}><summary>Cards: <span id="qCardSetSum">${esc(qCardSetText())}</span></summary>
    ${qTypes().map(([id, T]) => `<div class="ct-row"><label class="chk" title="${esc(T.label)}"><input type="checkbox" data-qct="${id}"${S.settings['ct_' + id] ? ' checked' : ''}> ${esc(T.label.replace(/\s*\(.*$/, ''))}</label><input data-qdeck="${id}" list="deckNames" value="${esc(defaultDeck(id))}"></div>`).join('')}
    <label class="chk"><input type="checkbox" id="qCtx"${S.settings.chooseCtx ? ' checked' : ''}> Include the extra context lines</label></details>`;
}
async function renderQHist() {
  const box = $('#qHistList'); if (!box) return;
  const list = (await chrome.storage.local.get('queueHist')).queueHist || [];
  const here = list.filter(h => h.sub === S.subName && S.cues[h.cue] && S.cues[h.cue].text === h.line);
  const other = list.length - here.length;
  box.innerHTML = (here.length ? `<div class="q-hist-acts"><button class="btn small ghost" type="button" data-qh="all">Queue all ${here.length} again</button>` : '<div class="q-hist-acts">') +
    `<button class="btn small ghost" type="button" data-qh="types">Add card types to cards already in Anki…</button><button class="btn small ghost" type="button" data-qh="imm">Immersion video…</button></div>` +
    here.slice(0, 60).map((h, n) => `<div class="q-hist-row"><b>${esc(h.key)}</b> <span>${esc(h.line.slice(0, 40))}</span> <span class="hint">${new Date(h.at).toLocaleDateString()}</span><button class="btn small ghost" type="button" data-qh="${n}">Queue again</button></div>`).join('') +
    (other ? `<p class="hint">${other} more from other episodes: open that episode to queue them, or add card types in Anki.</p>` : '') + (list.length ? '' : '<p class="hint">Nothing made from the queue yet.</p>');
  box.onclick = e => {
    const b = e.target.closest('[data-qh]'); if (!b) return;
    if (b.dataset.qh === 'types') { openAddTypes(); return; }
    if (b.dataset.qh === 'imm') { openImm(); return; }
    const add = b.dataset.qh === 'all' ? here : [here[+b.dataset.qh]];
    let n = 0; for (const h of add) if (!S.queue.some(q => q.cue === h.cue && q.idx === h.idx)) { S.queue.push({ key: h.key, cue: h.cue, idx: h.idx }); n++; }
    saveQueue(); renderQueue(); toast(n ? `Queued ${n} again. Pick the card types under "Cards".` : 'Already in the queue.', 'ok', 2500);
  };
}
function renderQueue() {
  const head = $('#queueHead'), box = $('#queueList');
  if (!S.cues.length) { head.innerHTML = '<p class="hint" style="padding:12px">Open subtitles first.</p>'; box.innerHTML = ''; return; }
  const q = S.queue || [];
  head.innerHTML = `<div class="q-head"><b>${q.length} word${q.length === 1 ? '' : 's'} queued</b>
    ${q.length ? `<button class="btn small" type="button" id="qMake" ${S.batchRun ? 'disabled' : ''}>Make all cards</button><button class="btn small ghost" type="button" id="qClear">Clear</button><button class="btn small ghost" type="button" id="qImm" title="Hear the queued lines back to back, with the lines around them">▶ Listen…</button>` : ''}
    ${S.batchRun ? '<button class="btn small ghost" type="button" id="qStop">Stop</button>' : ''}</div>
    <p class="hint">Press ${keyName(S.settings.hotkeys.queue)} on a word while watching, or queue i+1 words from the Mine tab. Pick a different line with "Lines".</p>
    ${qCardSetHTML()}
    <details class="q-hist" id="qHist"${S.qHistOpen ? ' open' : ''}><summary>Recently made</summary><div id="qHistList" class="hint">…</div></details>
    <div class="hint" id="qMsg">${esc(S.batchMsg || '')}</div>`;
  box.innerHTML = q.map((it, n) => {
    const ws = wordsFor(it.cue) || []; const w = ws[it.idx];
    const alts = linesFor(it.key);
    const cur = alts.find(l => l.i === it.cue) || { n: 0 };
    const line = wordSpans(it.cue, S.settings.pitchColors === 'all').replace(`data-w="${it.idx}"`, `data-w="${it.idx}" data-t="1"`);
    return `<div class="q-row${it.state ? ' ' + it.state : ''}" data-n="${n}">
      <div class="mr-top"><span class="mr-word">${w ? JP.furiganaHTML(w) : esc(it.key)}</span>${cur.n ? lineBadges(cur) : ''}${it.state === 'dup' ? '<span class="badge i2">already has a card</span>' : it.state === 'err' ? `<span class="badge i2" title="${esc(it.err || '')}">failed</span>` : ''}
      <span class="mr-mean" data-qm="${n}"></span>
      ${alts.length > 1 ? `<button class="btn small ghost" type="button" data-alt="${n}">Lines (${alts.length}) ${S.qOpen && S.qOpen.has(it.key) ? '▴' : '▾'}</button>` : ''}
      ${it.state === 'dup' ? `<button class="btn small ghost" type="button" data-force="${n}">Make anyway</button>` : ''}
      <button class="icon" type="button" data-del="${n}" title="Remove">×</button></div>
      <div class="mr-line">${line}</div><div class="q-alts"${S.qOpen && S.qOpen.has(it.key) && alts.length > 1 ? '' : ' hidden'}>${S.qOpen && S.qOpen.has(it.key) && alts.length > 1 ? qAltsHTML(it) : ''}</div></div>`;
  }).join('');
  box.querySelectorAll('[data-t]').forEach(el => el.classList.add('target'));
  q.forEach(async (it, n) => { const w = (wordsFor(it.cue) || [])[it.idx]; if (!w) return; const info = await lookupWord(w).catch(() => null); const el = box.querySelector(`[data-qm="${n}"]`); if (el && info) el.textContent = listMeaning(info); });
  // 0.32.4 (his ask): change card types / decks / context right here; same saved defaults as C and Settings → Cards
  head.querySelectorAll('[data-qct]').forEach(c => c.onchange = () => { S.settings['ct_' + c.dataset.qct] = c.checked; saveSettings(); qCardSetSummary(); });
  head.querySelectorAll('[data-qdeck]').forEach(i => i.onchange = () => { const t = i.dataset.qdeck, T = Anki.TYPES[t], base = T.deck ? `${S.settings.deck}::${T.deck}` : S.settings.deck, v = i.value.trim(); S.settings['ctDeck_' + t] = v && v !== base ? v : ''; i.value = defaultDeck(t); saveSettings(); });
  const qc = head.querySelector('#qCtx'); if (qc) qc.onchange = () => { S.settings.chooseCtx = qc.checked; saveSettings(); qCardSetSummary(); };
  const qd = head.querySelector('#qCardSet'); if (qd) qd.ontoggle = () => { S.qSetOpen = qd.open; };
  const qh = head.querySelector('#qHist'); if (qh) { qh.ontoggle = () => { S.qHistOpen = qh.open; if (qh.open) renderQHist(); }; if (qh.open) renderQHist(); }
  $('#qMake') && ($('#qMake').onclick = () => runQueue());
  $('#qClear') && ($('#qClear').onclick = () => { S.queue = []; saveQueue(); renderQueue(); });
  $('#qImm') && ($('#qImm').onclick = () => openImm('queue'));
  $('#qStop') && ($('#qStop').onclick = () => { S.batchStop = true; });
}
$('#queueList').addEventListener('click', async e => {
  const row = e.target.closest('.q-row'); if (!row) return;
  const n = +row.dataset.n, it = S.queue[n];
  if (e.target.closest('[data-del]')) { S.queue.splice(n, 1); saveQueue(); renderQueue(); return; }
  if (e.target.closest('[data-force]')) { const r = await makeCard({ cue: it.cue, idx: it.idx, w: wordsFor(it.cue)[it.idx] }, !!S.settings.chooseCtx, null, { batch: true, force: true }); if (r && r.ok) { S.queue.splice(n, 1); saveQueue(); } renderQueue(); return; }
  const alt = e.target.closest('[data-alt]');
  if (alt) {
    // the list stays open while you play lines; Lines ▴ closes it
    const box = row.querySelector('.q-alts'); S.qOpen = S.qOpen || new Set();
    if (!box.hidden) { box.hidden = true; S.qOpen.delete(it.key); alt.textContent = alt.textContent.replace('▴', '▾'); return; }
    box.innerHTML = qAltsHTML(it); box.hidden = false; S.qOpen.add(it.key); alt.textContent = alt.textContent.replace('▾', '▴');
    return;
  }
  const use = e.target.closest('[data-use]');
  if (use) { const l = use.closest('[data-pick]'); it.cue = +l.dataset.pick; it.idx = +l.dataset.k; it.state = ''; saveQueue(); renderQueue(); return; }
  const pick = e.target.closest('[data-pick]');
  if (pick) { playLineOnce(+pick.dataset.pick); row.querySelectorAll('.q-alts .playing').forEach(x => x.classList.remove('playing')); pick.classList.add('playing'); return; }
  if (!e.target.closest('button')) playLineOnce(it.cue);
});
// a queued word's other lines: click one to hear it (the list stays open), "Use" makes it the card's line
function qAltsHTML(it) {
  return linesFor(it.key).map(l => `<div class="gr-exl${l.i === it.cue ? ' on' : ''}" data-pick="${l.i}" data-k="${l.k}"><time>${fmt(S.cues[l.i].start)}</time><span>${esc(S.cues[l.i].text)} ${lineBadges(l)}</span>${l.i === it.cue ? '<span class="badge n q-use-on">card line</span>' : '<button class="btn small ghost" type="button" data-use title="Make the card from this line">Use</button>'}</div>`).join('');
}
// ---------- add card types to Kotoba Mine notes already in Anki (0.33.3, his ask) ----------
// Every Kotoba Mine note type has the same fields, so another type is made from the note's own fields. The cloze is rebuilt
// from the Sentence field's highlighted target (<span class="km-target">) and the Hint field. Media stay where they are.
const typeOfModel = m => Object.keys(Anki.TYPES).find(t => Anki.TYPES[t].model === m || Anki.TYPES[t].model + ' (fixed)' === m);
function clozeFromSentence(html, hint) {
  const doc = new DOMParser().parseFromString('<div>' + (html || '') + '</div>', 'text/html'), t = doc.querySelector('.km-target');
  if (!t) return null;
  const inner = t.innerHTML, mark = '\u0001KMCLOZE\u0001';
  t.replaceWith(doc.createTextNode(mark));
  const h = hint ? '::' + String(hint).replace(/<[^>]+>/g, '').replace(/[:{}]/g, '') : '';
  return doc.body.firstChild.innerHTML.replace(mark, '{{c1::' + inner + h + '}}');
}
const AT_CAN = {
  cloze: f => !!f.Sentence || !!f.Text, listenCloze: f => !!f.Audio && (!!f.Sentence || !!f.Text), listen: f => !!f.Audio,
  word: f => !!f.Word, production: f => !!f.SentenceEN, pitch: f => !!f.PitchPattern && !!f.WordSound, wordListen: f => !!f.Word && !!f.WordSound
};
function atQuery() {
  const deck = $('#atDeck').value.trim(), days = $('#atDays').value;
  const models = Object.values(Anki.TYPES).filter(T => !T.hidden).map(T => `"note:${T.model}*"`).join(' OR ');
  return `(${models})` + (deck ? ` "deck:${deck.replace(/"/g, '')}"` : '') + (days ? ` added:${days}` : '');
}
async function openAddTypes(deck) {
  const d = $('#dlgAddTypes');
  if (deck != null) $('#atDeck').value = deck; else if (!$('#atDeck').value) $('#atDeck').value = defaultDeck('wordListen');
  S.atNotes = null; $('#atFound').textContent = ''; $('#atMsg').textContent = ''; $('#atGo').disabled = true;
  $('#atTypes').innerHTML = Object.entries(Anki.TYPES).filter(([, T]) => !T.hidden).map(([id, T]) =>
    `<div class="ct-row"><label class="chk"><input type="checkbox" data-at="${id}"${id === 'cloze' ? ' checked' : ''}> ${esc(T.label)}</label><input data-atdeck="${id}" list="deckNames" value="${esc(defaultDeck(id))}"></div>`).join('');
  d.showModal();
  Anki.invoke('deckNames').then(names => { $('#deckNames').innerHTML = names.map(n => `<option value="${esc(n)}">`).join(''); }).catch(() => {});
}
$('#atFind').onclick = async () => {
  $('#atFound').textContent = 'Looking…';
  try {
    const ids = await Anki.invoke('findNotes', { query: atQuery() });
    const info = ids.length ? await Anki.invoke('notesInfo', { notes: ids }) : [];
    S.atNotes = info.map(n => ({ id: n.noteId, type: typeOfModel(n.modelName), f: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, v.value])) })).filter(n => n.type);
    const by = {}; for (const n of S.atNotes) by[n.type] = (by[n.type] || 0) + 1;
    $('#atFound').textContent = S.atNotes.length ? `${S.atNotes.length} card${S.atNotes.length === 1 ? '' : 's'} (` + Object.entries(by).map(([t, c]) => `${c} ${Anki.TYPES[t].label.split(' (')[0].toLowerCase()}`).join(', ') + ')' : 'No Kotoba Mine cards there.';
    $('#atGo').disabled = !S.atNotes.length;
  } catch (e) { $('#atFound').textContent = 'Anki: ' + e.message; }
};
$('#atGo').onclick = async () => {
  const types = [...document.querySelectorAll('#atTypes [data-at]')].filter(c => c.checked).map(c => c.dataset.at);
  if (!types.length || !S.atNotes) { toast('Tick at least one card type.'); return; }
  const decks = {}; document.querySelectorAll('#atTypes [data-atdeck]').forEach(i => decks[i.dataset.atdeck] = i.value.trim() || defaultDeck(i.dataset.atdeck));
  $('#atGo').disabled = true;
  const notes = S.atNotes, job = Jobs.start('Adding card types in Anki');
  // one entry per word + line (a word can have several notes already: one per type)
  const seen = new Map();
  for (const n of notes) { const k = [n.f.Word, n.f.Source, n.f.Timestamp, n.f.Sentence].join('|'); if (!seen.has(k)) seen.set(k, { f: n.f, has: new Set() }); seen.get(k).has.add(n.type); }
  let made = 0, had = 0, cant = 0, failed = 0, k = 0;
  for (const { f, has } of seen.values()) {
    k++; job.update(`${k} / ${seen.size}`, k / seen.size);
    for (const t of types) {
      const T = Anki.TYPES[t];
      if (has.has(t)) { had++; continue; }
      if (!AT_CAN[t](f)) { cant++; continue; }
      try {
        const q = `("note:${T.model}" OR "note:${T.model} (fixed)") "Word:${String(f.Word || '').replace(/"/g, '')}"` + (f.Timestamp ? ` "Timestamp:${f.Timestamp}"` : '') + (f.Source ? ` "Source:${String(f.Source).replace(/"/g, '').replace(/[*_]/g, '\\$&')}"` : '');
        if ((await Anki.invoke('findNotes', { query: q })).length) { had++; continue; }
        const fields = {}; for (const x of Anki.FIELDS) if (f[x] != null) fields[x] = f[x];
        if (T.cloze) {
          const hint = f.Hint ? '::' + String(f.Hint).replace(/<[^>]+>/g, '').replace(/[:{}]/g, '') : '';
          // older cards without a marked word: cloze the word where it appears, else the whole sentence
          fields.Text = clozeFromSentence(f.Sentence, f.Hint) ||
            (f.Word && f.Sentence && f.Sentence.includes(f.Word) ? f.Sentence.replace(f.Word, '{{c1::' + f.Word + hint + '}}') : '{{c1::' + (f.Sentence || fields.Text || '…') + '}}');
        }
        await Anki.ensureModel(t); await Anki.ensureDeck(decks[t]);
        await Anki.addNote(decks[t], Anki.fieldsFor(t, fields), ['kotoba-mine', 'km-' + t, 'km-added-later'], t);
        made++;
      } catch (e) { failed++; console.warn('add type', t, e); }
    }
  }
  const msg = `Made ${made} new card${made === 1 ? '' : 's'}` + (had ? `, ${had} already there` : '') + (cant ? `, ${cant} skipped (that card had nothing to make it from)` : '') + (failed ? `, ${failed} failed` : '') + '.';
  $('#atMsg').textContent = msg; job.done(msg, failed ? 'err' : 'ok'); $('#atGo').disabled = false;
};
$('#setAddTypes') && ($('#setAddTypes').onclick = () => openAddTypes());

// ---------- queue history: what the queue made lately, to queue again (e.g. with other card types) ----------
async function qHistAdd(it) {
  const st = await chrome.storage.local.get('queueHist'), list = st.queueHist || [];
  list.unshift({ key: it.key, cue: it.cue, idx: it.idx, sub: S.subName, video: S.videoName, line: S.cues[it.cue] ? S.cues[it.cue].text : '', at: Date.now() });
  await chrome.storage.local.set({ queueHist: list.slice(0, 300) });
}
async function runQueue() {
  if (S.batchRun) return;
  S.batchRun = true; S.batchStop = false;
  const items = S.queue.filter(it => it.state !== 'dup');
  let made = 0, dups = 0, errs = 0;
  for (let k = 0; k < items.length && !S.batchStop; k++) {
    const it = items[k];
    S.batchMsg = `Making ${k + 1} of ${items.length}: ${it.key}…`; renderQueue();
    while (cardBusy) await new Promise(r => setTimeout(r, 200));
    const w = (wordsFor(it.cue) || [])[it.idx];
    const r = w ? await makeCard({ cue: it.cue, idx: it.idx, w }, !!S.settings.chooseCtx, null, { batch: true }) : { err: 'line changed' };
    if (r && r.ok) { made++; S.queue.splice(S.queue.indexOf(it), 1); qHistAdd(it); }
    else if (r && r.dup) { dups++; it.state = 'dup'; }
    else { errs++; it.state = 'err'; it.err = r && r.err; }
    await saveQueue();
  }
  S.batchRun = false;
  S.batchMsg = `${S.batchStop ? 'Stopped. ' : ''}Made cards for ${made} word${made === 1 ? '' : 's'}${dups ? `, ${dups} already had cards` : ''}${errs ? `, ${errs} failed` : ''}.`;
  renderQueue(); toast(S.batchMsg, made ? 'ok' : '', 5000);
}

// ---------- choose card types + decks for one mine (C) ----------
function defaultDeck(t) { const T = Anki.TYPES[t]; return (S.settings['ctDeck_' + t] || '').trim() || (T.deck ? `${S.settings.deck}::${T.deck}` : S.settings.deck); }
async function openCardChooser(target) {
  if (!target) { toast('Hover over a word first, then press ' + keyName(S.settings.hotkeys.chooseCard) + '.'); return; }
  S.chooseTarget = target;
  const dlg = $('#dlgChoose');
  $('#chooseWord').textContent = target.w ? target.w.surface : '';
  $('#chooseList').innerHTML = Object.entries(Anki.TYPES).filter(([, T]) => !T.hidden).map(([id, T]) =>
    `<div class="ct-row"><label class="chk"><input type="checkbox" data-ct="${id}" ${S.settings['ct_' + id] ? 'checked' : ''}> ${esc(T.label)}</label>
     <input data-deck="${id}" list="deckNames" value="${esc(defaultDeck(id))}"></div>`).join('');
  $('#chooseCtx').checked = !!S.settings.chooseCtx;
  dlg.showModal();
  Anki.invoke('deckNames').then(names => { $('#deckNames').innerHTML = names.map(n => `<option value="${esc(n)}">`).join(''); }).catch(() => {});
}
$('#chooseGo').onclick = e => {
  e.preventDefault();
  const types = [...document.querySelectorAll('#chooseList [data-ct]')].filter(c => c.checked).map(c => c.dataset.ct);
  if (!types.length) { toast('Tick at least one card type.'); return; }
  const decks = {}; document.querySelectorAll('#chooseList [data-deck]').forEach(i => decks[i.dataset.deck] = i.value);
  // 0.32.2 (his ask): what you pick here becomes the default for every card (same as Settings → Cards)
  document.querySelectorAll('#chooseList [data-ct]').forEach(c => S.settings['ct_' + c.dataset.ct] = c.checked);
  for (const [t, d] of Object.entries(decks)) { const base = (Anki.TYPES[t].deck ? `${S.settings.deck}::${Anki.TYPES[t].deck}` : S.settings.deck); S.settings['ctDeck_' + t] = d.trim() && d.trim() !== base ? d.trim() : ''; }
  S.settings.chooseCtx = $('#chooseCtx').checked;
  saveSettings();
  $('#dlgChoose').close();
  makeCard(S.chooseTarget, $('#chooseCtx').checked, { types, decks });
};
$('#dlgChoose').addEventListener('mousedown', e => {
  if (e.target !== e.currentTarget) return;
  const r = e.currentTarget.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.currentTarget.close();
});
$('#dlgChoose').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('#chooseGo').click(); } });

// ---------- the word on its own (native recording, or VOICEVOX) ----------
let wordAudioEl = null;
async function playWordAudio(info, userAsked) {
  if (!info || !info.word || !userAsked) return; // only on 🔊 or R
  const btn = $('#ppSay');
  const reading = info.pitch ? info.pitch.reading : info.reading;
  if (btn) btn.classList.add('busy');
  const r = await WordAudio.get(info.word, reading, info.pitch ? info.pitch.accent : null, { voicevoxUrl: S.settings.pitchAudio === 'voicevox' ? S.settings.voicevoxUrl : null, speaker: +S.settings.voicevoxSpeaker }).catch(() => null);
  const still = S.popupWord && S.popupWord.info === info;
  if (btn) { btn.classList.remove('busy'); btn.classList.toggle('none', !r); }
  if (!r) { if (userAsked) toast(`No recording found for ${info.word}. Install VOICEVOX (free) to hear any word with its pitch accent.`, '', 4000); return; }
  if (btn) btn.title = 'Hear the word on its own · ' + r.source;
  if (!still && !userAsked) return;
  if (wordAudioEl) { wordAudioEl.pause(); URL.revokeObjectURL(wordAudioEl.src); }
  wordAudioEl = new Audio(URL.createObjectURL(r.blob));
  wordAudioEl.play().catch(() => {});
}

// ---------- your own word fixes: readings for names (唯 → ゆい) and words the tokenizer gets wrong ----------
// ---------- short names in the Library: "OreImo · S1 E04" instead of the whole file name (his ask, 0.31.4) ----------
// The show's short title comes from AI (once per show, saved in showTitles); without AI the file name is just tidied.
S.showTitles = null;
const TECH = /\b(?:netflix|amzn|cr|cc|jpn|jp|ja|eng|en|\d{3,4}p|[xh]\.?26[45]|hevc|avc|av1|10 ?bit|8 ?bit|hi10p?|web(?:-?dl|rip)?|bd(?:rip)?|blu-?ray|dvd(?:rip)?|tv|aac(?:\d\.\d)?|flac|opus|ac3|e?ac-?3|ddp?\d?(?:\.\d)?|dual[- ]?audio|multi[- ]?subs?|uncensored|remux|v\d|[0-9a-f]{8})\b/gi;
function tidyFile(n) {
  const t = String(n || '').replace(/\.(mkv|mp4|webm|m4v|avi|mov|srt|ass|ssa|vtt)$/i, '').replace(/\.(ja|jp|jpn|en|eng)$/i, m => ' ' + m.slice(1))
    .replace(/[_.]+/g, ' ').replace(/^\s*\[[^\]]*\]\s*/, '').replace(/[\[(（【][^\])）】]*[\])）】]/g, b => TECH.test(b) || /^\W*\d+\W*$/.test(b) ? (TECH.lastIndex = 0, ' ') : (TECH.lastIndex = 0, b))
    .replace(TECH, ' ').replace(/\s+-\s*$/, '').replace(/\s+/g, ' ').trim();
  return t || String(n || '');
}
function prettyName(n) {
  const name = String(n || ''), titles = S.showTitles || {};
  const t = S.settings.aiMode !== 'off' && titles[showKey(name)];
  if (!t) return tidyFile(name);
  const { season, ep } = Folders.parseEp(name);
  const clip = name.match(/\bclip\s*0*(\d{1,4})\b/i); // clips cut from one episode: "OreImo · S1 E01 · Clip 2"
  return ep == null ? tidyFile(name) : `${t} · S${season || 1} E${String(ep).padStart(2, '0')}${clip ? ' · Clip ' + clip[1] : ''}`;
}
async function loadShowTitles() { if (!S.showTitles) S.showTitles = (await chrome.storage.local.get('showTitles')).showTitles || {}; return S.showTitles; }
// ask AI for the short titles of shows it hasn't named yet; calls done() if anything new came in
async function ensureShowTitles(names, done) {
  if (S.settings.aiMode === 'off') return;
  const titles = await loadShowTitles(), groups = new Map();
  for (const n of names) { const k = showKey(n); if (k && k !== 'unknown' && !(k in titles) && !groups.has(k)) groups.set(k, n); }
  const want = [...groups.entries()].filter(([k]) => !(S.titleAsked || (S.titleAsked = new Set())).has(k)).slice(0, 40);
  if (!want.length) return;
  want.forEach(([k]) => S.titleAsked.add(k));
  try {
    const r = await AI.ask(`For each video or subtitle file name below, give the show's short, common title: the name or abbreviation fans use (for example "OreImo" for Ore no Imouto ga Konna ni Kawaii Wake ga Nai, "K-On!" for Keion). Leave out the season, episode, group, quality and language. If a name is not a show, give a short clean title.\n\n${want.map(([, n], i) => `${i + 1}. ${n}`).join('\n')}\n\nReply with JSON only: {"titles":{"1":"...","2":"..."}}`, { json: true });
    let got = 0;
    want.forEach(([k], i) => { const t = r && r.titles && String(r.titles[i + 1] || '').trim(); if (t && t.length <= 40) { titles[k] = t; got++; } });
    if (got) { await chrome.storage.local.set({ showTitles: titles }); done && done(); }
  } catch (e) { console.warn('show titles', e); }
}
function showKey(name = S.videoName || S.subName) {
  return String(name || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/\[[^\]]*\]|\([^)]*\)|【[^】]*】/g, ' ').replace(/[_.]+/g, ' ')
    .replace(/\bS\d{1,2}\s*E\d{1,4}\b.*$/i, '').replace(/\s-\s*\d{1,4}\b.*$/, '').replace(/第\s*\d+\s*[話回].*$/, '').replace(/\b(?:EP?|Episode)\s*\d{1,4}\b.*$/i, '')
    .replace(/#\d+.*$/, '').replace(/\s\d{1,4}\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase() || 'unknown';
}
async function loadFixes() { S.fixes = (await chrome.storage.local.get('wordFixes')).wordFixes || { global: {}, shows: {} }; S.fixes.lines = S.fixes.lines || {}; S.fixList = null; }
// every word fixed as a name is marked Ignored (once; unmark it yourself and it stays unmarked) and queued for Migaku
async function ignoreNames(extra = []) {
  const F = S.fixes || {}, names = new Set();
  const take = o => Object.entries(o || {}).forEach(([surf, f]) => { if (f && f.kind === 'name') names.add(f.base || surf); });
  take(F.global); Object.values(F.shows || {}).forEach(take); Object.values(F.lines || {}).forEach(take); extra.forEach(n => names.add(n));
  const st = await chrome.storage.local.get(['wordMarks', 'namesIgnored']), marks = st.wordMarks || {}, done = new Set(st.namesIgnored || []);
  const fresh = [...names].filter(n => !done.has(n));
  if (!fresh.length) return 0;
  for (const n of fresh) { if (!marks[n]) marks[n] = 'IGNORED'; done.add(n); }
  await chrome.storage.local.set({ wordMarks: marks, namesIgnored: [...done] });
  for (const n of fresh) if (marks[n] === 'IGNORED') await MigakuWrite.queue(n, 'IGNORED');
  await Migaku.load().catch(() => {});
  for (const ws of S.words.values()) delete ws.st; S.stVer = (S.stVer || 0) + 1;
  if (S.cues.length) analyzeEpisode();
  return fresh.length;
}
async function saveFixes() { await chrome.storage.local.set({ wordFixes: S.fixes }); await ignoreNames().catch(e => console.warn('ignore names', e)); S.fixList = null; S.words.clear(); renderSubtitle(true); renderTranscript(); if (S.bdCue >= 0 && !$('#breakdown').hidden) openBreakdown(S.bdCue); }
// fixes for one line only (S.fixes.lines[line text]) come first, then this show's, then everywhere
function fixList(line) {
  const own = line && S.fixes && S.fixes.lines && S.fixes.lines[line];
  if (own) {
    const mine = Object.entries(own).map(([surface, f]) => ({ surface, ...f }));
    return [...mine, ...fixList().filter(f => !own[f.surface])].sort((a, b) => b.surface.length - a.surface.length);
  }
  if (S.fixList && S.fixListKey === showKey()) return S.fixList;
  const F = S.fixes || { global: {}, shows: {} };
  const all = { ...F.global, ...(F.shows[showKey()] || {}) };
  S.fixListKey = showKey();
  return (S.fixList = Object.entries(all).map(([surface, f]) => ({ surface, ...f })).sort((a, b) => b.surface.length - a.surface.length));
}
function applyFixes(words, line) {
  const list = fixList(line); if (!list.length) return words;
  const out = [];
  for (let k = 0; k < words.length; k++) {
    let hit = null, end = k;
    for (const f of list) {
      let acc = '', m = k;
      while (m < words.length && acc.length < f.surface.length) acc += words[m++].surface;
      if (acc === f.surface) { hit = f; end = m - 1; break; }
    }
    if (!hit) { out.push(words[k]); continue; }
    const toks = words.slice(k, end + 1).flatMap(w => w.tokens);
    // a fix taken from the breakdown keeps the word's dictionary form (行った → 行く, いく), so look-ups and cards still work
    const base = hit.base || hit.surface, baseReading = hit.base ? hit.baseReading || null : JP.hiraToKata(hit.reading), pos = hit.pos || '名詞';
    out.push({ tokens: toks, head: toks[0], surface: hit.surface, reading: JP.hiraToKata(hit.reading), base, baseReading,
      pos, isContent: true, isJapanese: true, fix: hit, pitch: JP.pitchFor(base, baseReading, pos) || null });
    k = end;
  }
  return out;
}
function openFixDialog(w) {
  const f = w && w.fix;
  $('#fixWord').value = f ? f.surface : w ? w.surface : '';
  $('#fixReading').value = f ? f.reading : w ? JP.kataToHira(w.reading) : '';
  $('#fixKind').value = f ? f.kind || 'name' : 'name';
  $('#fixMeaning').value = f ? f.meaning || '' : '';
  $('#fixScope').value = f && S.fixes.global[f.surface] && !(S.fixes.shows[showKey()] || {})[f.surface] ? 'global' : 'show';
  $('#fixShow').textContent = showKey();
  $('#fixMsg').textContent = '';
  renderFixList();
  $('#dlgFix').showModal();
  $('#fixReading').focus(); $('#fixReading').select();
}
function renderFixList() {
  const mine = S.fixes.shows[showKey()] || {}, glob = S.fixes.global;
  const rows = [...Object.entries(mine).map(([s, f]) => [s, f, 'show']), ...Object.entries(glob).map(([s, f]) => [s, f, 'global'])];
  $('#fixList').innerHTML = rows.length ? rows.map(([s, f, sc]) => `<div class="fx-row"><b>${esc(s)}</b><span>${esc(f.reading)}</span><span class="hint">${f.kind === 'name' ? 'name' : 'word'}${f.meaning ? ' · ' + esc(f.meaning) : ''}${sc === 'global' ? ' · everywhere' : ''}</span><button class="icon" type="button" data-fxdel="${esc(s)}" data-sc="${sc}" title="Remove">×</button></div>`).join('') : '<p class="hint">No fixes yet.</p>';
}
$('#fixSave').onclick = async () => {
  const surface = $('#fixWord').value.trim(), reading = JP.kataToHira($('#fixReading').value.trim());
  if (!surface || !reading) { $('#fixMsg').textContent = 'Fill in the word and its reading.'; return; }
  if (!/^[぀-ゟ゠-ヿー]+$/.test(reading)) { $('#fixMsg').textContent = 'The reading must be in kana, like ゆい.'; return; }
  const fix = { reading, kind: $('#fixKind').value, meaning: $('#fixMeaning').value.trim() };
  const sk = showKey();
  delete S.fixes.global[surface]; if (S.fixes.shows[sk]) delete S.fixes.shows[sk][surface];
  if ($('#fixScope').value === 'global') S.fixes.global[surface] = fix; else (S.fixes.shows[sk] = S.fixes.shows[sk] || {})[surface] = fix;
  await saveFixes(); renderFixList();
  $('#fixMsg').textContent = `Saved: ${surface} → ${reading}`;
};
$('#fixList').onclick = async e => {
  const b = e.target.closest('[data-fxdel]'); if (!b) return;
  if (b.dataset.sc === 'global') delete S.fixes.global[b.dataset.fxdel]; else delete (S.fixes.shows[showKey()] || {})[b.dataset.fxdel];
  await saveFixes(); renderFixList();
};
// Ask Claude for the show's names and how they're read, then you tick the ones to keep
$('#fixFind').onclick = async () => {
  if (!S.cues.length) { $('#fixMsg').textContent = 'Open the subtitles first.'; return; }
  if (S.settings.aiMode === 'off') { $('#fixMsg').textContent = 'Turn on AI in Settings first.'; return; }
  const kanjiLines = S.cues.map(c => c.text.replace(/\n/g, ' ')).filter(t => /[一-鿿]/.test(t));
  const sample = kanjiLines.slice(0, 400).join('\n');
  $('#fixMsg').textContent = 'Asking Claude for the names in this episode…'; $('#fixFind').disabled = true;
  try {
    const reply = await AI.ask(`These are Japanese subtitle lines from one episode of a show (file: "${S.videoName || S.subName}"). List every person, character, pet, place or group NAME that is written with kanji in these lines, with how it is read IN THIS SHOW. Japanese tokenizers often misread names as ordinary words (for example in K-On!, 唯 is the name Yui, read ゆい, not ただ), so include those especially. Only names that actually appear in the lines. One per line, in the form: kanji|reading in hiragana|English (romaji name and who it is, very short). Nothing else.\n\n${sample}`);
    const found = [];
    for (const line of String(reply).split('\n')) {
      const m = line.replace(/^[\s\-*•\d.)]+/, '').split('|').map(x => x.trim());
      if (m.length >= 2 && /[一-鿿]/.test(m[0]) && /^[぀-ゟー]+$/.test(m[1]) && m[0].length <= 10) found.push({ surface: m[0], reading: m[1], meaning: m[2] || '' });
    }
    const have = new Set(fixList().map(f => f.surface));
    const fresh = found.filter(f => !have.has(f.surface) && S.cues.some(c => c.text.includes(f.surface)));
    if (!fresh.length) { $('#fixMsg').textContent = found.length ? 'All the names Claude found are already fixed.' : 'Claude did not find any names written in kanji.'; return; }
    $('#fixMsg').innerHTML = `<b>Names Claude found</b> (untick any that are wrong):<div class="fx-found" data-multi>${fresh.map((f, k) => `<label class="chk"><input type="checkbox" data-k="${k}" checked> <b>${esc(f.surface)}</b> ${esc(f.reading)} <span class="hint">${esc(f.meaning)}</span></label>`).join('')}</div><button class="btn small" type="button" id="fixAddFound">Add the ticked names for this show</button>`;
    $('#fixAddFound').onclick = async () => {
      const sk = showKey(); S.fixes.shows[sk] = S.fixes.shows[sk] || {};
      let n = 0;
      document.querySelectorAll('.fx-found input:checked').forEach(i => { const f = fresh[+i.dataset.k]; S.fixes.shows[sk][f.surface] = { reading: f.reading, kind: 'name', meaning: f.meaning }; n++; });
      await saveFixes(); renderFixList(); $('#fixMsg').textContent = `Added ${n} name${n === 1 ? '' : 's'}.`;
    };
  } catch (e) { $('#fixMsg').textContent = 'Could not ask Claude: ' + e.message; }
  finally { $('#fixFind').disabled = false; }
};

// ---------- edit a subtitle line's text (typos, wrong kanji) ----------
function openLineEdit(i) {
  if (!S.cues[i]) return;
  $('#lineEditText').value = S.cues[i].text;
  $('#lineEditInfo').textContent = `Line ${i + 1} · ${fmt(S.cues[i].start)}`;
  $('#lineEditSave').onclick = async () => {
    const t = $('#lineEditText').value.trim(); if (!t) return;
    S.cues[i].text = t; S.words.delete(i);
    await Library.remember(S.subName, S.cues, false).catch(() => {});
    $('#dlgLineEdit').close(); renderTranscript(); renderSubtitle(true);
    if (!$('#breakdown').hidden && S.bdCue === i) openBreakdown(i);
    toast('Line saved', 'ok');
  };
  $('#dlgLineEdit').showModal();
}

// ---------- English subtitles generated from the Japanese (AI), carrying meaning and nuance ----------
const GEN_BATCH = 20;
function genEnName() { return `${S.videoName || S.subName} [AI English]`; }
function genPrompt(lines, before) {
  return `Translate these subtitle lines from a Japanese show into English subtitles.
Carry the overall meaning, tone and nuance: who is talking to whom, politeness or rudeness, teasing, sarcasm, what is implied but not said, and set phrases rendered the way an English speaker would say them. Do not translate word for word. Keep each line short enough to read as a subtitle. Keep names in romaji. When a sentence runs across two lines, split the English so each line still reads naturally. Sound effects or bracketed notes: translate briefly, like [door slams].
${before.length ? `\nEarlier lines, for context only (do not translate these again):\n${before.map(([ja, en]) => `${ja}  →  ${en}`).join('\n')}\n` : ''}
Lines to translate:
${lines.map(([n, ja]) => `${n}: ${ja.replace(/\n/g, ' / ')}`).join('\n')}

Reply with exactly one line per number, in the form "N: English", and nothing else.`;
}
async function generateEnglish(force) {
  if (!S.cues.length) { toast('Open Japanese subtitles first.'); return; }
  if (S.settings.aiMode === 'off') { toast('Turn on AI in Settings first.', 'err'); return; }
  if (S.genEn) { toast('Already generating English…'); return; }
  const name = genEnName();
  const old = force ? null : await enGet(name);
  const done = new Map(); // start time → English
  if (old) for (const c of old) done.set(c.start.toFixed(2), c.text);
  const todo = S.cues.map((c, i) => i).filter(i => JP.hasJapanese(S.cues[i].text) && !done.has(S.cues[i].start.toFixed(2)));
  const build = () => S.cues.filter(c => done.has(c.start.toFixed(2))).map(c => ({ start: c.start, end: c.end, text: done.get(c.start.toFixed(2)) }));
  const show = () => { const cues = build(); if (!cues.length) return; S.enCues = cues; S.enName = name; S.lastEn = -2; renderEnglish(true); updateNames(); };
  await setEnShift(S.offset); // the English uses the Japanese line timings
  if (!todo.length) { loadEnglish(build(), name); toast('English for this episode is already generated. Pick "Regenerate" in the Subs menu to make it again.', 'ok', 4000); return; }
  if (S.settings.subEn === 'hide') { S.settings.subEn = 'show'; saveSettings(); }
  S.genEn = { stop: false };
  const job = Jobs.start('English subtitles (AI)', { stop: () => { S.genEn && (S.genEn.stop = true); } });
  const msg = (m, f) => job.update(m, f);
  msg(`0 / ${todo.length} lines`, 0);
  show();
  let n = 0, failed = 0, lastErr = '';
  try {
    for (let b = 0; b < todo.length && !S.genEn.stop; b += GEN_BATCH) {
      const batch = todo.slice(b, b + GEN_BATCH);
      const first = batch[0];
      const before = [];
      for (let k = Math.max(0, first - 4); k < first; k++) before.push([S.cues[k].text.replace(/\n/g, ' / '), done.get(S.cues[k].start.toFixed(2)) || '(not translated)']);
      let reply = '';
      for (let attempt = 0; attempt < 2 && !reply && !S.genEn.stop; attempt++) {
        try { reply = await Promise.race([AI.ask(genPrompt(batch.map(i => [i + 1, S.cues[i].text]), before)), new Promise((_, rej) => setTimeout(() => rej(new Error('Claude took too long')), 150000))]); }
        catch (e) { if (e.needsConnect) throw e; lastErr = e.message; console.warn('generate English batch', e); }
      }
      const got = new Map();
      const txt = typeof reply === 'string' ? reply : (reply && (reply.text || JSON.stringify(reply))) || '';
      for (const raw of txt.split('\n')) {
        const line = raw.replace(/[*_`]/g, '').replace(/^\s*(?:line\s*)?/i, '');
        const m = line.match(/^(\d+)\s*[:.)）：\-–]\s*(.+)$/);
        if (m) got.set(+m[1], m[2].replace(/^["“]|["”]$/g, '').trim());
      }
      for (const i of batch) { const en = got.get(i + 1); if (en) { done.set(S.cues[i].start.toFixed(2), en); n++; } else failed++; }
      await enStore(name, build());
      show();
      msg(`${n} / ${todo.length} lines${failed ? ` (${failed} missed${lastErr ? ': ' + lastErr : ''})` : ''}`, (n + failed) / todo.length);
    }
    const stopped = S.genEn.stop;
    if (!build().length) { job.done('Could not generate English' + (lastErr ? ': ' + lastErr : '') + '. Check the AI dot (top right).', 'err'); return; }
    loadEnglish(build(), name, true);
    job.done(stopped ? `Stopped. ${n} lines translated; run it again to finish the rest.` : `English subtitles ready (${build().length} lines)${failed ? `, ${failed} lines missed${lastErr ? ' (' + lastErr + ')' : ''}: run it again to fill them` : ''}. Saved for this episode.`, failed || stopped ? 'warn' : 'ok');
  } catch (e) {
    job.done('Could not generate English: ' + e.message, 'err');
  } finally { S.genEn = null; }
}

// ---------- listening modes: prime (English first, then the line) and prime + i+1 ----------
const MODE_NAMES = { normal: 'Normal', prime: 'Prime listening', primePlus: 'Prime listening + i+1' };
function setListenMode(m, announce) {
  S.settings.listenMode = MODE_NAMES[m] ? m : 'normal';
  if (S.prime) endPrime(false);
  S.primeDone = null;
  saveSettings();
  $('#modeBadge').hidden = S.settings.listenMode === 'normal';
  $('#modeBadge').textContent = MODE_NAMES[S.settings.listenMode];
  if (announce) toast(S.settings.listenMode === 'normal' ? 'Listening mode: normal' :
    S.settings.listenMode === 'prime' ? 'Prime listening: each line\'s English shows first, then the line plays.' :
    'Prime listening + i+1: English first; on i+1 lines it stops on the Japanese until you press play.', '', 3500);
}
function primeTick() {
  const mode = S.settings.listenMode;
  if (mode === 'normal' || S.imm || video.paused || S.recording || S.shadowBusy || !S.cues.length || S.prime || video.seeking) return;
  const t = subTime();
  const i = Subs.activeIndex(S.cues, t + 0.12);
  if (i < 0 || i === S.primeDone) return;
  const c = S.cues[i];
  // a busy page can miss the exact moment a line starts: catch it anywhere in its first part and go back to its start
  if (t > c.start + Math.min(1.5, Math.max(0.35, (c.end - c.start) * 0.4))) { S.primeDone = i; return; }
  S.primeDone = i;
  // 0.32.1 (his ask): a line you went back to gets the full prime: nothing skipped, normal reading time.
  // Every line up to the furthest one you'd reached counts as gone back to; past it the skip rules apply again.
  const full = S.primeBack != null && i <= S.primeBack;
  if (S.primeBack != null && i > S.primeBack) S.primeBack = null;
  S.primeMax = Math.max(S.primeMax ?? -1, i);
  if (!JP.hasJapanese(c.text)) return;
  const plus = mode === 'primePlus' && !!(S.mine && S.mine.i1 && S.mine.i1.has(i));
  const en = plus ? '' : enTextFor(i);
  if (!plus && !en) return; // no English for this line: just play it
  const ms = plus ? 0 : primeWait(i, en, full);
  if (!plus && !ms) return; // nothing new to read (a name just said, うん, a repeat): just play it
  video.pause();
  S.prime = { i, plus };
  S.primeOwnSeek = true;
  video.currentTime = c.start + S.offset + 0.02;
  document.body.classList.add(plus ? 'prime-ja' : 'prime-en');
  S.lastEn = -2; renderEnglish(true); renderSubtitle(true);
  if (plus) { S.modeStop = true; holdLine(i); primePopup(i); }
  if (!plus) {
    S.primeTimer = setTimeout(() => { if (S.prime && S.prime.i === i) endPrime(true); }, ms);
  }
}
// Prime: the words of line i worth pausing for. Left out (his ask, 0.29.7): words heard in the last N words
// (primeRecent), names already said earlier in the episode, interjections and fillers (うん, えっと), suffixes (さん).
function primeWords(i, full) {
  const skip = w => !w.isContent || w.pos === '感動詞' || w.pos === 'フィラー' || ['接尾', '非自立'].includes(w.head && w.head.pos_detail_1);
  const isName = w => (w.fix && w.fix.kind === 'name') || (w.head && w.head.pos_detail_1 === '固有名詞');
  const words = (wordsFor(i) || []).filter(w => !skip(w));
  if (full) return { all: words.length, count: words, full: true };
  const N = Math.max(0, +S.settings.primeRecent || 0), recent = new Set(), names = new Set();
  let n = 0;
  for (let k = i - 1; k >= 0; k--) for (const w of (wordsFor(k) || []).slice().reverse()) {
    if (skip(w)) continue;
    if (n < N) { recent.add(w.base); n++; }
    if (isName(w)) names.add(w.base);
  }
  const seen = new Set(), count = [];
  for (const w of words) {
    if (seen.has(w.base) || recent.has(w.base) || (isName(w) && names.has(w.base))) continue;
    seen.add(w.base); count.push(w);
  }
  return { all: words.length, count };
}
// How long the English shows first (ms), or 0 for nothing new: a short base pause plus reading time, by the English
// words (at your English speed, scaled to the part of the line that's new) or by the new Japanese words (your Japanese speed)
function primeWait(i, en, full) {
  const s = S.settings, { all, count } = primeWords(i, full);
  if (!count.length && !full) return 0;
  const base = (+s.primeSec || 0) * 1000;
  let read;
  if (s.primeBy === 'ja') read = (all ? count.length : 1) / Math.max(20, +s.primeJaWpm || 120) * 60000;
  else read = String(en || '').split(/\s+/).filter(Boolean).length * (all ? count.length / all : 1) / Math.max(40, +s.primeEnWpm || 200) * 60000;
  return Math.round(Math.min(10000, base + read));
}
// prime + i+1: open the pop-up for the line's one new word right away; clicking the video closes it and plays on
function primePopup(i) {
  const l = S.mine && S.mine.lines && S.mine.lines[i];
  const k = l && l.unk.size ? [...l.unk.values()][0] : -1;
  if (k >= 0) autoPopup(i, k);
}
// a mode opens word k of line i by itself (prime + i+1, Shift+M)
function autoPopup(i, k) {
  const el = $(`#subLine .w[data-c="${i}"][data-w="${k}"]`);
  if (!el) return;
  const h = wordAt(el); if (!h) return;
  document.querySelectorAll('.w.hover').forEach(x => x.classList.remove('hover'));
  el.classList.add('hover');
  S.hover = h; S.resumeOnLeave = true; S.popupWait = true;
  showPopup(h);
}
function endPrime(play) {
  clearTimeout(S.primeTimer);
  S.prime = null; holdLine(-1);
  document.body.classList.remove('prime-en', 'prime-ja');
  S.lastEn = -2; renderEnglish(true);
  if (play) video.play().catch(() => {});
}
video.addEventListener('play', () => { if (S.prime) endPrime(false); });
video.addEventListener('seeking', () => {
  if (S.primeOwnSeek) { S.primeOwnSeek = false; return; }
  S.primeDone = null; // you jumped (arrows, replay, transcript): prime that line again
  if ((S.primeMax ?? -1) >= 0) S.primeBack = Math.max(S.primeBack ?? -1, S.primeMax); // lines up to here are "gone back to"
});

// ---------- skip silence (0.51.0, his ask): parts with no talking longer than skipSilenceSec (3 s) are jumped over ----------
// With subtitles, the lines say where the talking is: as soon as the line before ends, it jumps to just before the next
// line (no waiting out the 3 s). A quiet part you go into yourself (seek, A, the scrub bar) is left alone; after the last
// line nothing is skipped. Without subtitles it listens instead: quiet for that long → 4× until there's sound again.
const SKIP_TAIL = 0.3, SKIP_LEAD = 0.5;
const skipSec = () => Math.max(1, Math.min(10, +S.settings.skipSilenceSec || 3));
// the quiet part subtitle time st is in: { from: end of the talking before, next: line after }; null while a line is on
function gapAt(st) {
  let from = 0, next = -1;
  for (let k = 0; k < S.cues.length; k++) {
    if (S.cues[k].start > st) { next = k; break; }
    from = Math.max(from, S.cues[k].end);
  }
  return st < from ? null : { from, next };
}
function skipTick() {
  if (!S.settings.skipSilence || video.paused || video.seeking || S.imm || S.stopAt || S.prime || S.run || S.recording || S.shadowBusy || S.shadowWait) return;
  const st = subTime(), n = nextSkip(st);
  if (!n || n.at > st) return;
  S.skipOwn = true; S.primeOwnSeek = true;
  S.skipSaid = { until: performance.now() + 2000, text: `${Math.round(n.to - st)} s with no talking (${fmt(video.currentTime)} → ${fmt(n.to + S.offset)})` };
  video.currentTime = Math.max(0, n.to + S.offset);
  showSkipInfo();
}
// the next jump from subtitle time st on: { at: when it jumps, to: where it lands }; null when nothing is left to skip
function nextSkip(st) {
  let from = 0;
  for (let k = 0; k < S.cues.length; k++) {
    const nx = S.cues[k].start, to = nx - SKIP_LEAD, at = Math.max(st, from + (from ? SKIP_TAIL : 0));
    if (nx > st && k !== S.skipNot && nx - from > skipSec() && to - at >= 0.5) return { at, to };
    from = Math.max(from, S.cues[k].end);
  }
  return null;
}
// #skipInfo (0.60.0, his ask): while paused it says skip silence is on and what it does next; while playing it only
// shows for 2 s after a jump, or as long as a quiet part runs at 4×
function skipInfoText() {
  if (!S.settings || !S.settings.skipSilence || S.settings.stopDot === false || !video.currentSrc) return null;
  if (S.imm || S.run || S.recording || S.shadow || (S.prime && !S.prime.plus)) return null; // it doesn't jump then, or the pause is only a moment
  if (S.skipSaid && performance.now() < S.skipSaid.until) return ['⏭ Skipped', S.skipSaid.text];
  if (Quiet.ff && !video.paused) return ['⏩ 4× speed', 'No talking here, normal speed when it starts again'];
  if (!video.paused) return null;
  const on = '⏭ Skip silence is on';
  if (!S.cues.length) return [on, `No subtitles: plays at 4× after ${skipSec()} s of quiet`];
  const st = subTime(), g = gapAt(st), n = nextSkip(st);
  if (g && g.next >= 0 && g.next === S.skipNot && S.cues[g.next].start - g.from > skipSec()) return [on, 'You jumped into this quiet part, so it plays'];
  if (!n) return [on, 'Nothing left to skip'];
  const sec = Math.round(n.to - n.at);
  return [on, n.at <= st ? `Press play: skips ${sec} s to ${fmt(n.to + S.offset)}` : `Next: at ${fmt(n.at + S.offset)}, skips ${sec} s`];
}
function showSkipInfo() {
  const el = $('#skipInfo'), x = skipInfoText();
  if (el.hidden !== !x) el.hidden = !x;
  if (x && el.dataset.t !== x.join('|')) { el.dataset.t = x.join('|'); el.innerHTML = `<b>${esc(x[0])}</b><span>${esc(x[1])}</span>`; }
}
setInterval(showSkipInfo, 200);
for (const ev of ['pause', 'play']) video.addEventListener(ev, showSkipInfo);
function setSkipSilence(on, announce) {
  S.settings.skipSilence = !!on; S.skipNot = -1; S.skipSaid = null;
  if (!on) quietStop();
  saveSettings();
  if (announce) toast(on ? `Skip silence: on (jumps over ${skipSec()} s+ with no talking)` : 'Skip silence: off', 'info', 2200);
}
video.addEventListener('seeking', () => {
  if (S.skipOwn) { S.skipOwn = false; return; }
  const g = S.cues.length ? gapAt(subTime()) : null;
  S.skipNot = g ? g.next : -1; // you went into a quiet part yourself: stay there
  if (Quiet.ff) quietStop(); Quiet.since = 0;
});
// no subtitles: listen to the video (captureStream → analyser; the sound you hear is untouched)
const Quiet = { ac: null, an: null, src: null, url: '', buf: null, since: 0, ff: false, rate: 1 };
function quietLevel() {
  try {
    if (!Quiet.ac) Quiet.ac = new AudioContext();
    if (Quiet.ac.state === 'suspended') Quiet.ac.resume().catch(() => {});
    if (!Quiet.src || Quiet.url !== video.currentSrc) {
      const stream = video.captureStream(); if (!stream.getAudioTracks().length) return null;
      if (Quiet.src) Quiet.src.disconnect();
      Quiet.src = Quiet.ac.createMediaStreamSource(stream); Quiet.url = video.currentSrc;
      if (!Quiet.an) { Quiet.an = Quiet.ac.createAnalyser(); Quiet.an.fftSize = 2048; Quiet.buf = new Float32Array(2048); const mute = Quiet.ac.createGain(); mute.gain.value = 0; Quiet.an.connect(mute); mute.connect(Quiet.ac.destination); }
      Quiet.src.connect(Quiet.an);
    }
    Quiet.an.getFloatTimeDomainData(Quiet.buf);
    let sum = 0; for (const x of Quiet.buf) sum += x * x;
    return Math.sqrt(sum / Quiet.buf.length);
  } catch (e) { return null; }
}
function quietStop() { if (!Quiet.ff) return; Quiet.ff = false; video.playbackRate = Quiet.rate; }
function quietTick() {
  const on = S.settings && S.settings.skipSilence && !S.cues.length && video.currentSrc && !video.paused && !video.seeking && !S.imm && !S.recording;
  if (!on) { if (Quiet.ff && (!S.settings.skipSilence || S.cues.length)) quietStop(); Quiet.since = 0; return; }
  const lv = quietLevel(); if (lv == null) return;
  const now = performance.now();
  if (lv < 0.006) { // about -45 dB: nothing to hear
    if (!Quiet.since) Quiet.since = now;
    if (!Quiet.ff && now - Quiet.since >= skipSec() * 1000) { Quiet.ff = true; Quiet.rate = video.playbackRate; video.playbackRate = 4; }
  } else {
    Quiet.since = 0;
    if (Quiet.ff) { quietStop(); S.skipOwn = true; video.currentTime = Math.max(0, video.currentTime - 0.6); } // sound again: back to where it starts
  }
}
setInterval(quietTick, 100);

// ---------- episode folders: open a video folder (+ subtitle folders), subtitles matched by name ----------
const canPickDir = typeof window.showDirectoryPicker === 'function';
async function scanFolders(h) {
  const vids = [], subs = [];
  if (h.video) for (const e of await Folders.walk(h.video)) (Folders.VIDEO.test(e.name) ? vids : subs).push(e);
  for (const d of h.subs || []) for (const e of await Folders.walk(d)) if (Folders.SUB.test(e.name)) subs.push(e);
  return { vids, subs };
}
async function setFolder(vids, subs, label, handle) {
  const st = await chrome.storage.local.get(['folderOver', 'folderImports']);
  S.folder = { label, vids, subs, over: st.folderOver || {}, imports: (st.folderImports || {})[label] || [], handle: handle || null, eps: await Folders.build(vids, subs) };
  if (handle) Folders.loadSaved().then(list => { const it = list.find(x => x.name === label); if (it) { it.opened = Date.now(); it.handle = handle; Folders.saveSaved(list); } }).catch(() => {});
  renderEpPick();
  if (S.tab === 'library') renderLibrary();
}
// top-bar episode switcher for the folder you opened
const folderTitle = F => (S.settings.aiMode !== 'off' && F.eps[0] && (S.showTitles || {})[showKey(F.eps[0].name)]) || F.label;
function renderEpPick() {
  const sel = $('#epPick'), F = S.folder;
  if (!F || !F.eps.length) { sel.hidden = true; sel.innerHTML = ''; return; }
  const k = curEpisodeIndex(), short = n => n.replace(/\.[a-z0-9]{2,4}$/i, '');
  sel.innerHTML = (k < 0 ? `<option value="-1">${esc(folderTitle(F))} · ${F.eps.length} episodes…</option>` : '') +
    F.eps.map((ep, i) => `<option value="${i}" title="${esc(ep.name)}">${esc(prettyName(ep.name))}</option>`).join('');
  sel.value = String(k);
  sel.hidden = false;
}
$('#epPick').onchange = e => { const k = +e.target.value; if (k >= 0) openEpisode(k); };
$('#btnFolder').onclick = async () => {
  if (canPickDir) { await pickVideoFolder(); if (S.folder) showTab('library'); return; }
  showTab('library'); await renderLibrary(); $('#folderVidIn') && $('#folderVidIn').click();
};
async function folderFromHandles(h, ask) {
  const all = [h.video, ...(h.subs || [])].filter(Boolean);
  for (const d of all) {
    let p = await d.queryPermission({ mode: 'read' });
    if (p !== 'granted' && ask) p = await d.requestPermission({ mode: 'read' });
    if (p !== 'granted') return false;
  }
  const { vids, subs } = await scanFolders(h);
  await setFolder(vids, subs, [h.video && h.video.name, ...(h.subs || []).map(d => d.name)].filter(Boolean).join(' + '), h.video);
  return true;
}
async function pickVideoFolder() {
  if (!canPickDir) { $('#folderVidIn').click(); return; }
  let d; try { d = await window.showDirectoryPicker({ id: 'km-video', mode: 'read' }); } catch { return; }
  const h = { video: d, subs: [] };
  await Folders.saveHandles(h); await folderFromHandles(h, true);
  toast(`${S.folder.eps.length} episode${S.folder.eps.length === 1 ? '' : 's'} found in ${d.name}.`, 'ok', 3000);
}
// Comprehension of every episode in the folder, from its Japanese subtitles (the ones you attached before, else the folder's match)
async function folderComprehension(box) {
  const F = S.folder; if (!F || !S.tokenizer) return;
  const all = (await chrome.storage.local.get('epComp')).epComp || {}, mem = (await chrome.storage.local.get('subMemory')).subMemory || {};
  let done = 0, none = 0;
  for (let k = 0; k < F.eps.length; k++) {
    const ep = F.eps[k];
    $('#fdMsg') && ($('#fdMsg').textContent = ` Checking ${k + 1} of ${F.eps.length}…`);
    await new Promise(r => setTimeout(r, 0));
    let cues = null;
    try {
      const m = mem[ep.name] || {}, lib = m.jp && await Library.get(m.jp);
      if (lib && !('ja' in (F.over[ep.name] || {}))) cues = Library.toCues(lib);
      else { const f = epSub(ep, 'ja'); if (f) cues = Subs.parse(await readSubFile(await Folders.fileOf(f)), f.name); }
      if (!cues && !('ja' in (F.over[ep.name] || {}))) {
        // Japanese track inside the video: read it once and keep it, so opening the episode uses it too
        const t = embPick(await epTracks(ep), 'ja');
        if (t) {
          const vf = await Folders.fileOf(ep), { track, cues: raw } = await MKV.extractSubs(vf, t.number, p => $('#fdMsg') && ($('#fdMsg').textContent = ` Checking ${k + 1} of ${F.eps.length} (reading its subtitles ${Math.round(p * 100)}%)…`));
          const nm = `${vf.name} [${[track.language, track.name].filter(Boolean).join(' ') || 'track ' + t.number}]`;
          cues = Subs.parse(MKV.toSRT(raw), 'x.srt');
          if (cues.length) { await Library.remember(nm, cues, false); await subMemPut(ep.name, { jp: nm }); }
        }
      }
    } catch (e) { console.warn('comprehension', ep.name, e); }
    if (!cues || !cues.length) { none++; continue; }
    all[ep.name] = episodeComprehension(cues); done++;
  }
  await chrome.storage.local.set({ epComp: all });
  box = box.isConnected ? box : $('#libFolder'); if (!box) return;
  renderFolder(box);
  setTimeout(() => $('#fdMsg') && ($('#fdMsg').textContent = ` ${done} checked${none ? `, ${none} without Japanese subtitles` : ''}.`), 50);
}
function epSub(ep, lang) {
  const o = (S.folder.over[ep.name] || {})[lang];
  if (o === '') return null; // you chose none
  if (o) return S.folder.subs.find(s => s.path === o.replace(/^f:/, '')) || ep[lang];
  return ep[lang];
}
// Load the Japanese or English subtitles the folder table picks for the open episode, without reopening the video
async function applyEpSubs(ep, lang) {
  const over = S.folder.over[ep.name] || {}, mem = await subMemGet(ep.name) || {};
  if (lang === 'ja') {
    const memJa = mem.jp && !('ja' in over) ? await Library.get(mem.jp) : null, ja = memJa ? null : epSub(ep, 'ja');
    if (memJa) loadCues(Library.toCues(memJa), memJa.name, true);
    else if (ja) await openSubs(await Folders.fileOf(ja), false, true);
    else if (over.ja === '') clearJa();
    else { clearJa(); S.skipAuto = false; await autoSubs(S.videoFile); } // back to the default: embedded / earlier pick
  } else {
    const memEn = !('en' in over) && mem.en !== undefined ? mem.en : null, en = memEn != null ? null : epSub(ep, 'en');
    if (memEn) { const c = await enGet(memEn); if (c) loadEnglish(c, memEn, true); }
    else if (en) await openSubs(await Folders.fileOf(en), true);
    else { S.enCues = null; S.enName = ''; S.lastEn = -2; renderEnglish(true); updateNames(); }
  }
}
async function openEpisode(k) {
  const ep = S.folder && S.folder.eps[k]; if (!ep) return;
  try {
    const vf = await Folders.fileOf(ep), over = S.folder.over[ep.name] || {};
    // subtitles you attached to this video before win over the folder's name match
    const mem = await subMemGet(ep.name) || {};
    const memJa = mem.jp && !('ja' in over) ? await Library.get(mem.jp) : null;
    const memEn = !('en' in over) && mem.en !== undefined ? mem.en : null; // '' = you turned English off
    const ja = memJa ? null : epSub(ep, 'ja'), en = memEn != null ? null : epSub(ep, 'en');
    S.skipAuto = !!(memJa || ja);
    if (S.scene) exitScene();
    S.enCues = null; S.enName = ''; S.lastEn = -2; renderEnglish(true); // this episode's English (or none)
    openVideo(vf);
    await S.mkvProbe;
    if (memJa) loadCues(Library.toCues(memJa), memJa.name, true);
    else if (ja) await openSubs(await Folders.fileOf(ja), false, true);
    if (memEn) { const c = await enGet(memEn); if (c) loadEnglish(c, memEn, true); }
    else if (en) await openSubs(await Folders.fileOf(en), true);
    S.folder.cur = k;
    renderEpPick();
    if (S.tab === 'library') renderLibrary();
  } catch (e) { toast('Could not open that episode: ' + e.message + ' (reconnect the folder in the Library tab)', 'err', 6000); }
}
function curEpisodeIndex() { return S.folder ? S.folder.eps.findIndex(e => e.name === S.videoName) : -1; }
// ---------- continue watching + next episode (0.39, his ask) ----------
// storage watchPos { videoName: { t, dur, at, show } } (show = the episode folder's label, so Continue can reopen it)
const clockOf = t => { t = Math.round(t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, x = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
let posQ = Promise.resolve();
function savePos(done) {
  if (!S.posReady || !S.videoName || !(video.duration > 0) || S.imm) return posQ;
  const name = S.videoName, t = done ? video.duration : video.currentTime, dur = video.duration, k = curEpisodeIndex(), show = k >= 0 ? S.folder.label : '';
  return (posQ = posQ.then(async () => {
    const all = (await chrome.storage.local.get('watchPos')).watchPos || {};
    all[name] = { t: Math.round(t), dur: Math.round(dur), at: Date.now(), show: show || (all[name] || {}).show || '' };
    const keys = Object.keys(all); if (keys.length > 300) keys.sort((a, b) => all[a].at - all[b].at).slice(0, keys.length - 300).forEach(x => delete all[x]);
    await chrome.storage.local.set({ watchPos: all });
  }).catch(() => {}));
}
async function resumeAt(name) {
  const p = ((await chrome.storage.local.get('watchPos')).watchPos || {})[name];
  if (name !== S.videoName) return;
  if (S.settings.resume !== false && !S.imm && p && p.t > 20 && p.t < video.duration - 45 && video.currentTime < 5) {
    video.currentTime = p.t;
    toast(`Continuing at ${clockOf(p.t)}.`, '', 6000, [['Start over', () => { video.currentTime = 0; }]]);
  }
  S.posReady = true;
  savePos(); // this one is what you're watching now (Continue watching follows it)
}
video.addEventListener('pause', () => savePos());
addEventListener('pagehide', () => savePos());
// what you were watching: newest first, one row per show
async function continueList(n = 5) {
  const all = (await chrome.storage.local.get('watchPos')).watchPos || {}, seen = new Set(), out = [];
  for (const [name, p] of Object.entries(all).sort((a, b) => b[1].at - a[1].at)) {
    // the same episode saved under two file names (two releases) shows once
    const key = p.show || name, e = Folders.parseEp(name), pk = e.ep != null ? `p:${SubSearch.guessTitle(name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')}:${e.season || 1}:${e.ep}` : 'p:' + name;
    if (seen.has(key) || seen.has(pk)) continue; seen.add(key); seen.add(pk);
    out.push({ name, ...p, done: p.dur > 0 && p.t >= p.dur - 45 });
    if (out.length >= n) break;
  }
  return out;
}
async function continueAt(x) {
  if (!S.folder || S.folder.label !== x.show) {
    const it = (await Folders.loadSaved().catch(() => [])).find(s => s.name === x.show);
    let h = it ? { video: it.handle, subs: [] } : null;
    if (!h) { const last = await Folders.loadHandles().catch(() => null); if (last && last.video && [last.video.name, ...(last.subs || []).map(d => d.name)].join(' + ') === x.show) h = last; }
    if (!h || !await folderFromHandles(h, true).catch(() => false)) { toast(`Open ${x.show} again (Library › Episode folder) to continue.`, 'err', 6000); return; }
    await Folders.saveHandles(h);
  }
  const k = S.folder.eps.findIndex(e => e.name === x.name), nk = x.done ? k + 1 : k;
  if (k < 0) { toast(`${prettyName(x.name)} isn't in ${x.show} any more.`, 'err', 5000); return; }
  if (!S.folder.eps[nk]) { toast('That was the last episode in the folder.', 'ok', 4000); return; }
  await openEpisode(nk);
}
async function renderContinue(box, fold) {
  if (!box) return;
  const list = (await continueList()).filter(x => x.show || x.name === S.videoName);
  box.hidden = !list.length;
  // Library (0.52.0, his ask): only the newest shows until you open the fold
  const open = !fold || box.classList.contains('open'), more = box.querySelector('.cw-more');
  if (more) more.textContent = list.length > 1 && !open ? `· ${list.length - 1} more` : '';
  if (fold) box.querySelector('.lib-foldh').classList.toggle('none', list.length < 2);
  const rows = (open ? list : list.slice(0, 1)).map((x, i) => {
    const left = Math.max(1, Math.round((x.dur - x.t) / 60)), pct = x.dur ? Math.min(100, Math.round(100 * x.t / x.dur)) : 0, here = x.name === S.videoName;
    return `<div class="cw-row${here ? ' cur' : ''}" data-cw="${i}"><div class="cw-main"><b title="${esc(x.name)}">${esc(prettyName(x.name))}</b>
      <span class="hint">${x.done ? 'Finished' : `${clockOf(x.t)} · ${left} min left`}</span><div class="cw-bar"><i style="width:${pct}%"></i></div></div>
      ${here && !x.done ? '' : `<button class="btn small" type="button" data-cwgo="${i}">${x.done ? 'Next episode ▶' : 'Continue ▶'}</button>`}</div>`;
  }).join('');
  box.querySelector('.cw-list').innerHTML = rows;
  box.querySelector('.cw-list').onclick = e => { const b = e.target.closest('[data-cwgo]'); if (b) continueAt(list[+b.dataset.cwgo]); };
}
// end of an episode: the next one plays after a 10 s countdown (Settings → Player: auto / ask / off)
video.addEventListener('ended', () => {
  savePos(true);
  const k = curEpisodeIndex(), next = k >= 0 && S.folder.eps[k + 1], mode = S.settings.autoNext || 'auto';
  if (!next || S.imm || mode === 'off') return;
  if (mode === 'ask') { toast('Episode finished.', 'ok', 0, [['Next episode', () => openEpisode(k + 1)], ['Stay', () => {}]]); return; }
  let n = 10; const say = () => `Next: ${prettyName(next.name)} in ${n} s`;
  const stop = () => { clearInterval(S.nextIv); video.removeEventListener('play', cancel); video.removeEventListener('seeking', cancel); };
  const cancel = () => { stop(); t.remove(); };
  const go = () => { stop(); if (curEpisodeIndex() === k) openEpisode(k + 1); };
  const t = toast(say(), 'next-ep', 0, [['Play now', () => go()], ['Cancel', () => stop()]]);
  t.querySelector('.tx').addEventListener('click', stop);
  clearInterval(S.nextIv);
  S.nextIv = setInterval(() => { if (!t.isConnected) return stop(); if (--n <= 0) { t.remove(); go(); } else t.firstChild.nodeValue = say(); }, 1000);
  video.addEventListener('play', cancel); video.addEventListener('seeking', cancel);
});
// subtitle choices for one episode: files with this episode's number first, then the rest in episode order (his ask, 0.31.5)
function subOptions(ep, list, imp) {
  const items = [...list.map(x => ({ v: 'f:' + x.path, name: x.name, imp: false, ...Folders.parseEp(x.name) })), ...imp.map(x => ({ v: 'l:' + x.name, name: x.name, imp: true, ...Folders.parseEp(x.name) }))];
  const fits = x => ep.ep != null && x.ep === ep.ep && (x.season == null || ep.season == null || x.season === ep.season);
  const order = (a, b) => (a.season ?? 1) - (b.season ?? 1) || (a.ep ?? 1e4) - (b.ep ?? 1e4) || a.name.localeCompare(b.name);
  const opt = x => `<option value="${esc(x.v)}" title="${esc(x.name)}">${esc(tidyFile(x.name))}</option>`;
  const top = items.filter(fits), rest = items.filter(x => !fits(x));
  const grp = (label, xs) => xs.length ? `<optgroup label="${esc(label)}">${xs.sort(order).map(opt).join('')}</optgroup>` : '';
  return grp(`Episode ${ep.ep}`, top) + grp('Folder', rest.filter(x => !x.imp)) + grp('Imported', rest.filter(x => x.imp));
}
// a saved show's folder name, short: "Oreimo.S01.1080p.BluRay.10-Bit…" → "Oreimo S1", "[B-Bass] Seitokai Yakuindomo S1v2" → "Seitokai Yakuindomo S1"
function savedShowTitle(name) {
  let n = String(name || '').replace(/\[[^\]]*\]|\([^)]*\)|【[^】]*】/g, ' ').replace(/[._]/g, ' ');
  const se = n.match(/\bS(\d{1,2})(?:\s*E\d+)?(?:v\d)?\b/i) || n.match(/\bSeason\s*(\d+)/i);
  n = n.replace(/\b(?:S\d{1,2}(?:\s*E\d+)?(?:v\d)?|Season\s*\d+|\d{3,4}p|Blu-?Ray|BD(?:Rip)?|WEB(?:-?DL|Rip)?|HEVC|x26[45]|10-?bit|AAC|FLAC\S*|Complete|Batch)\b.*$/i, '');
  n = n.replace(/\s+/g, ' ').replace(/[\s\-–:~]+$/, '').trim();
  return n ? n + (se ? ' S' + +se[1] : '') : name;
}
async function renderFolder(box) {
  if (!S.folder && canPickDir && !S.folderTried) {
    S.folderTried = true;
    const h = await Folders.loadHandles().catch(() => null);
    if (h && h.video && await folderFromHandles(h, false).catch(() => false)) return; // re-renders
    S.folderSaved = h && h.video ? h : null;
  }
  const F = S.folder, short = n => n.replace(/\.[a-z0-9]{2,4}$/i, '');
  const saved = canPickDir ? await Folders.loadSaved().catch(() => []) : [];
  if (!box.isConnected) return;
  const isSaved = F && saved.some(x => x.name === F.label);
  // 0.52.0 (his ask): saved shows are a row of show chips right in the Episode folder fold (no folder inside a folder); search only when there are many
  const shows = saved.length ? `<div class="fd-shows" id="fdShows">${saved.length > 8 ? `<input id="fdFind" type="search" placeholder="Search ${saved.length} saved shows" autocomplete="off">` : ''}<div id="fdShowList"></div></div>` : '';
  const sum = document.getElementById('libFdSum');
  if (sum) sum.textContent = [F ? `${folderTitle(F) === F.label ? savedShowTitle(F.label) : folderTitle(F)} · ${F.eps.length} episodes` : '', saved.length ? `${saved.length} saved show${saved.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
  const acts = `<div class="mine-acts"><button class="btn small" type="button" id="fdVid">${F ? 'Change video folder' : 'Open video folder'}</button>
    ${F ? '<label class="btn small ghost" title="Pick a folder of subtitle files: each one is matched to its episode (by its number, then by AI). Or drop files / a folder on this list.">Import subtitles<input type="file" id="fdSubIn" webkitdirectory hidden></label>' : ''}
    ${F && F.handle ? `<button class="btn small ghost" type="button" id="fdSave" title="${isSaved ? 'Saved: find it again with the search box. Click to remove it.' : 'Keep this show in your list, with its subtitles, to open it again later'}">${isSaved ? '★ Saved' : '☆ Save show'}</button>` : ''}
    ${!F && S.folderSaved ? `<button class="btn small ghost" type="button" id="fdRe">Reconnect ${esc(S.folderSaved.video.name)}</button>` : ''}
    ${F ? '<button class="btn small ghost" type="button" id="fdFindSubs" title="Search Jimaku for this show and get subtitles for the whole folder">Find subtitles online</button><button class="btn small ghost" type="button" id="fdAutoSubs" title="AI finds this show on Jimaku and fills every episode that has no Japanese subtitles">✨ Auto-fill subtitles</button>' : ''}
    ${F ? '<button class="btn small ghost" type="button" id="fdClear">Close folder</button>' : ''}
    <input type="file" id="folderVidIn" webkitdirectory hidden></div>`;
  if (!F) { box.innerHTML = shows + acts + '<p class="hint">Pick the folder with your episodes. Subtitles in it are matched to episodes by their names (S01E05, - 05, 第5話, [05] …); import others from anywhere with Import subtitles, or drop them here.</p>'; }
  else {
    const k = curEpisodeIndex();
    const comp = (await chrome.storage.local.get('epComp')).epComp || {};
    if (!box.isConnected) return; // the Library re-rendered meanwhile
    const mem = (await chrome.storage.local.get('subMemory')).subMemory || {};
    if (!box.isConnected) return;
    // the subtitles you attached to an episode before win over the folder's name match (see openEpisode)
    const remembered = (ep, lang) => { const m = mem[ep.name], key = lang === 'ja' ? 'jp' : 'en'; return m && !(lang in (F.over[ep.name] || {})) && m[key] !== undefined && !(lang === 'ja' && !m.jp) ? m[key] : null; };
    // MKV episodes: read which subtitle tracks are inside (once), so the table shows what will play
    const known = F.trackList || (F.trackList = {});
    const emb = (ep, lang) => { const t = known[ep.name]; return t ? embPick(t, lang) : null; };
    const probe = F.eps.filter(ep => /\.(mkv|webm)$/i.test(ep.name) && !known[ep.name]);
    if (probe.length && !F.probing) {
      F.probing = true;
      (async () => { for (const ep of probe) known[ep.name] = await epTracks(ep); F.probing = false; if (box.isConnected) renderFolder(box); })();
    }
    const opts = (ep, lang) => { const r = remembered(ep, lang), cur = r == null ? epSub(ep, lang) : null, et = r == null && !cur && !(lang in (F.over[ep.name] || {})) ? emb(ep, lang) : null, list = F.subs.filter(s => s.lang === lang), imp = F.imports.filter(s => s.lang === lang);
      const shortR = n => { const m = n.match(/\.(?:mkv|webm) \[([^\] ]+)\s*([^\]]*)\]$/i); return m ? 'embedded · ' + [langName(m[1]), m[2]].filter(Boolean).join(' · ') : tidyFile(n); };
      const label = r != null ? (r ? shortR(r) : 'none') : cur ? tidyFile(cur.name) : et ? 'embedded · ' + trackLabel(et) : known[ep.name] || !/\.(mkv|webm)$/i.test(ep.name) ? 'none' : '…';
      return `<select data-lang="${lang}" title="${esc(r != null ? (r ? 'You attached ' + r : 'You turned these off') : cur ? cur.path : et ? 'Subtitle track inside the video' : 'none')}"${!r && !cur && !et ? ' class="fd-none"' : ''}><option value="*">${esc(label)}</option>${list.length || imp.length ? '<option value="">— none —</option>' : ''}${subOptions(ep, list, imp)}</select>`; };
    await loadShowTitles(); if (!box.isConnected) return;
    ensureShowTitles(F.eps.slice(0, 3).map(e => e.name), () => { if (box.isConnected) renderFolder(box); renderEpPick(); });
    box.innerHTML = shows + acts + `<div class="fd-nav"><b title="${esc(F.label)}">${esc(folderTitle(F))}</b> · ${F.eps.length} episodes
        <button class="btn small ghost" type="button" id="fdPrev"${k > 0 ? '' : ' disabled'}>◀ Previous</button><button class="btn small ghost" type="button" id="fdNext"${k >= 0 && k < F.eps.length - 1 || k < 0 && F.eps.length ? '' : ' disabled'}>${k < 0 ? 'Start ▶' : 'Next ▶'}</button></div>
      ${Migaku.has() ? '<button class="btn small ghost" type="button" id="fdComp">Check comprehension</button>' : ''}<span id="fdMsg" class="hint"></span>
      <table class="lib-table fd-table"><tr><th>#</th><th>Episode · Japanese / English subtitles</th><th title="Words you know">Known</th><th title="Lines with one new word">i+1</th><th title="New words">New</th><th></th></tr>
      ${F.eps.map((ep, i) => `<tr data-k="${i}"${i === k ? ' class="cur"' : ''}><td>${ep.ep != null ? (new Set(F.eps.map(e => e.season ?? 1)).size > 1 ? (ep.season ?? 1) + '-' : '') + ep.ep : ''}</td><td><div class="fd-name" title="${esc(ep.path)}">${esc(prettyName(ep.name))}</div>
        <div class="fd-subs">${opts(ep, 'ja')}${opts(ep, 'en')}</div></td><td>${compCell(comp[ep.name])}</td><td>${comp[ep.name] ? comp[ep.name].i1 : '–'}</td><td>${comp[ep.name] ? comp[ep.name].fresh : '–'}</td><td><button class="btn small ghost" type="button" data-open>Open</button></td></tr>`).join('')}</table>`;
    box.querySelector('#fdComp') && (box.querySelector('#fdComp').onclick = () => folderComprehension(box));
    box.querySelector('.fd-table').onchange = async e => {
      const sel = e.target.closest('select'); if (!sel) return;
      const ep = F.eps[+sel.closest('tr').dataset.k], lang = sel.dataset.lang, v = sel.value;
      const o = F.over[ep.name] = F.over[ep.name] || {};
      if (v.startsWith('l:')) { delete o[lang]; await subMemPut(ep.name, { [lang === 'ja' ? 'jp' : 'en']: v.slice(2) }); }
      else if (v === '*') delete o[lang]; else o[lang] = v;
      await chrome.storage.local.set({ folderOver: F.over });
      // 0.32.6 (his ask): the episode that's open switches to the pick right away (same as Subs ▾)
      if (ep.name === S.videoName) await applyEpSubs(ep, lang).catch(e => toast('Could not load those subtitles: ' + e.message, 'err', 5000));
      renderFolder(box);
    };
    box.querySelector('.fd-table').onclick = e => { const b = e.target.closest('[data-open]'); if (b) openEpisode(+b.closest('tr').dataset.k); };
    box.querySelector('#fdPrev').onclick = () => openEpisode(k - 1);
    box.querySelector('#fdNext').onclick = () => openEpisode(k < 0 ? 0 : k + 1);
    box.querySelector('#fdClear').onclick = async () => { await Folders.saveHandles({ video: null, subs: [] }); S.folder = null; S.folderSaved = null; renderEpPick(); renderFolder(box); };
    box.querySelector('#fdSubIn').onchange = e => importSubs([...e.target.files]);
    box.querySelector('#fdFindSubs').onclick = () => openFolderSubSearch();
    box.querySelector('#fdAutoSubs').onclick = () => folderAutoSubs();
    box.querySelector('#fdSave') && (box.querySelector('#fdSave').onclick = async () => {
      const list = await Folders.loadSaved().catch(() => []), at = list.findIndex(x => x.name === F.label);
      if (at >= 0) list.splice(at, 1); else list.unshift({ name: F.label, handle: F.handle, at: Date.now(), opened: Date.now(), eps: F.eps.length });
      await Folders.saveSaved(list);
      toast(at >= 0 ? `Removed ${F.label} from your saved shows.` : `Saved ${F.label}. Find it again with the search box in the Library.`, 'ok', 3000);
      renderFolder(box);
    });
  }
  // saved shows: one chip each (newest first), the open one highlighted; search as you type (all local), click to open
  const list = box.querySelector('#fdShowList');
  if (list) {
    const find = box.querySelector('#fdFind');
    const show = () => {
      const q = find ? find.value.trim().toLowerCase() : '', hits = saved.filter(x => !q || x.name.toLowerCase().includes(q)).sort((a, b) => (b.opened || 0) - (a.opened || 0));
      list.innerHTML = hits.map(x => `<span class="fd-show${F && x.name === F.label ? ' cur' : ''}" data-show="${esc(x.name)}" role="button" tabindex="0" title="${esc(x.name)}${x.eps ? ' · ' + x.eps + ' episodes' : ''} · opened ${new Date(x.opened || x.at).toLocaleDateString()}"><b>${esc(savedShowTitle(x.name))}</b>${x.eps ? `<span class="hint">${x.eps}</span>` : ''}<button class="icon" type="button" data-unsave title="Remove from saved shows">×</button></span>`).join('') || '<p class="hint">No saved show matches.</p>';
    };
    if (find) find.oninput = show;
    show();
    list.onkeydown = e => { const r = e.target.closest('[data-show]'); if (r && e.target === r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); r.click(); } };
    list.onclick = async e => {
      const row = e.target.closest('[data-show]'); if (!row) return;
      const all = await Folders.loadSaved().catch(() => []), it = all.find(x => x.name === row.dataset.show); if (!it) return;
      if (e.target.closest('[data-unsave]')) { await Folders.saveSaved(all.filter(x => x !== it)); renderFolder(box); return; }
      const h = { video: it.handle, subs: [] };
      if (!await folderFromHandles(h, true).catch(() => false)) { toast(`Kotoba Mine can't read ${it.name} (permission not given, or the drive isn't connected).`, 'err', 5000); return; }
      await Folders.saveHandles(h);
      toast(`${it.name}: ${S.folder.eps.length} episodes.`, 'ok', 2500);
    };
  }
  box.querySelector('#fdVid').onclick = pickVideoFolder;
  box.querySelector('#fdRe') && (box.querySelector('#fdRe').onclick = async () => { if (!await folderFromHandles(S.folderSaved, true)) toast('Permission not given.', 'err'); });
  box.querySelector('#folderVidIn').onchange = async e => { const all = Folders.fromInput(e.target.files); await setFolder(all.filter(x => Folders.VIDEO.test(x.name)), all.filter(x => Folders.SUB.test(x.name)), 'Folder'); };
  // drop subtitle files or folders on the list
  if (!box.dataset.drop) {
    box.dataset.drop = '1';
    box.addEventListener('dragover', e => { if (S.folder && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); box.classList.add('drop'); } });
    box.addEventListener('dragleave', e => { if (!box.contains(e.relatedTarget)) box.classList.remove('drop'); });
    box.addEventListener('drop', async e => { if (!S.folder) return; e.preventDefault(); box.classList.remove('drop'); importSubs(await droppedFiles(e.dataTransfer)); });
  }
}
// every file in what you dropped, folders included
async function droppedFiles(dt) {
  const out = [], entries = [...dt.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  const walk = async (en, depth) => {
    if (en.isFile) { const f = await new Promise((res, rej) => en.file(res, rej)).catch(() => null); if (f) out.push(f); return; }
    if (!en.isDirectory || depth > 3) return;
    const rd = en.createReader();
    for (;;) { const batch = await new Promise((res, rej) => rd.readEntries(res, rej)).catch(() => []); if (!batch.length) break; for (const c of batch) await walk(c, depth + 1); }
  };
  if (entries.length) for (const en of entries) await walk(en, 0); else out.push(...dt.files);
  return out;
}
function subMemPut(video, patch) {
  return (subMemQ = subMemQ.then(async () => {
    const all = (await chrome.storage.local.get('subMemory')).subMemory || {};
    all[video] = { ...(all[video] || {}), ...patch };
    await chrome.storage.local.set({ subMemory: all });
  }).catch(e => console.warn('subMemory', e)));
}
// subtitle tracks inside an episode's MKV (header only, so it's quick); cached per folder
async function epTracks(ep) {
  const F = S.folder; if (!F || !/\.(mkv|webm)$/i.test(ep.name)) return [];
  F.tracks = F.tracks || {};
  if (!F.tracks[ep.name]) F.tracks[ep.name] = Folders.fileOf(ep).then(f => MKV.probe(f)).then(i => i.tracks.filter(MKV.isTextSub)).catch(() => []);
  return F.tracks[ep.name];
}
// the embedded track an episode would play with when opened (same pick as autoSubs)
function embPick(tracks, lang) {
  if (lang === 'en') return tracks.find(isEnglishTrack) || null;
  return tracks.find(MKV.isJapanese) || (tracks.length === 1 && !isEnglishTrack(tracks[0]) ? tracks[0] : null);
}
// ---------- study calculator: when would you understand this episode (or the whole show)? ----------
// Words you know = Known (and Ignored) in Migaku/Anki/your marks. "Learning" words count as learnt but not mature yet.
const CALC_DEF = { scope: 'ep', mode: 'words', perDay: 10, target: 80, metric: 'words', mature: 30 };
function calcLines(cueSets) {
  // every line as the set of content words in it, and each word's status
  const lines = [], st = new Map();
  for (const cues of cueSets) for (const c of cues) {
    if (!JP.hasJapanese(c.text)) continue;
    const ws = new Set();
    for (const w of JP.groupTokens(S.tokenizer.tokenize(c.text))) {
      if (!isMineable(w)) continue;
      const k = wordKey(w); ws.add(k);
      if (!st.has(k)) { const x = Migaku.status(k, w.surface); st.set(k, x === 'KNOWN' || x === 'IGNORED' ? 'k' : x === 'LEARNING' ? 'l' : 'u'); }
    }
    if (ws.size) lines.push([...ws]);
  }
  return { lines, st };
}
// how much you understand when you know the words in `have`: share of word occurrences, and of lines with every word known
function calcScore(lines, have) {
  let tok = 0, kt = 0, full = 0;
  for (const l of lines) { let u = 0; for (const k of l) { tok++; if (have.has(k)) kt++; else u++; } if (!u) full++; }
  return { words: tok ? kt / tok : 1, lines: lines.length ? full / lines.length : 1 };
}
// learn in the best order: words = most frequent first; sentences = the line that needs the fewest new words (i+1 first),
// whose new words come up most. Returns the card count at which each level of understanding is reached.
function calcPlan(D, c) {
  const { lines, st } = D, known = [...st].filter(([, v]) => v === 'k').map(([k]) => k);
  const learning = [...st].filter(([, v]) => v === 'l').map(([k]) => k);
  const have = new Set([...known, ...learning]);
  const freq = new Map(); for (const l of lines) for (const k of l) if (!have.has(k)) freq.set(k, (freq.get(k) || 0) + 1);
  const goals = [...new Set([50, 60, 70, 80, 90, 95, 100, +c.target])].filter(x => x > 0 && x <= 100).sort((a, b) => a - b);
  const reach = {};
  const check = n => { const sc = calcScore(lines, have)[c.metric]; for (const g of goals) if (reach[g] == null && sc * 100 >= g - 1e-9) reach[g] = n; };
  check(0);
  if (c.mode === 'words') {
    const order = [...freq].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    const every = Math.max(1, Math.round(order.length / 400));
    order.forEach((k, i) => { have.add(k); if (i < 300 || i % every === 0 || i === order.length - 1) check(i + 1); });
    return { total: order.length, reach, goals, learning: learning.length, unit: 'word' };
  }
  // sentences: each card teaches the new words in its line
  const left = lines.map(l => ({ u: l.filter(k => !have.has(k)) })).filter(x => x.u.length);
  let n = 0;
  for (;;) {
    let best = null, bs = -1;
    for (const x of left) {
      if (!x.u.length) continue;
      x.u = x.u.filter(k => !have.has(k)); if (!x.u.length) continue;
      const score = 1000 / x.u.length + x.u.reduce((a, k) => a + (freq.get(k) || 0), 0) / x.u.length;
      if (score > bs) { bs = score; best = x; }
    }
    if (!best) break;
    best.u.forEach(k => have.add(k)); best.u = []; n++;
    if (n < 300 || n % 10 === 0) check(n);
  }
  check(n);
  return { total: n, reach, goals, learning: learning.length, unit: 'sentence' };
}
async function calcCueSets(scope) {
  if (scope === 'ep' || !S.folder) return S.cues.length ? [S.cues] : [];
  const out = [], mem = (await chrome.storage.local.get('subMemory')).subMemory || {};
  for (const ep of S.folder.eps) {
    try {
      if (ep.name === S.videoName && S.cues.length) { out.push(S.cues); continue; }
      const m = mem[ep.name] || {}, lib = m.jp && !('ja' in (S.folder.over[ep.name] || {})) && await Library.get(m.jp);
      if (lib) { out.push(Library.toCues(lib)); continue; }
      const f = epSub(ep, 'ja'); if (f) out.push(Subs.parse(await readSubFile(await Folders.fileOf(f)), f.name));
    } catch (e) { console.warn('calc', ep.name, e); }
  }
  return out;
}
async function renderCalc(box) {
  if (!box) return;
  const c = { ...CALC_DEF, ...(S.settings.calc || {}) };
  if (c.scope === 'show' && !S.folder) c.scope = 'ep';
  const day = d => new Date(Date.now() + d * 864e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d > 300 ? 'numeric' : undefined });
  const fold = (S.settings.levelFold || {}).calc !== false;
  box.innerHTML = `<details class="lv-fold-in"${fold ? ' open' : ''}><summary><h4>Study calculator</h4></summary>
    <div class="calc-in">
      <label>For <select data-c="scope"><option value="ep">this episode</option>${S.folder ? `<option value="show">the whole show (${S.folder.eps.length} episodes)</option>` : ''}</select></label>
      <label>Learning <select data-c="mode"><option value="words">words</option><option value="sentences">sentences</option></select></label>
      <label><input type="number" data-c="perDay" min="1" max="500"> new cards a day</label>
      <label>Goal: understand <input type="number" data-c="target" min="10" max="100"> % of the <select data-c="metric"><option value="words">words</option><option value="lines">lines (every word known)</option></select></label>
      <label title="Days from a new card until it is mature (interval of 21 days or more). About 30 with Anki's default settings.">Days for a card to mature <input type="number" data-c="mature" min="7" max="120"></label>
    </div>
    <div id="calcOut" class="calc-out"><p class="hint">Working it out…</p></div></details>`;
  box.querySelector('details').addEventListener('toggle', e => { S.settings.levelFold = { ...(S.settings.levelFold || {}), calc: e.target.open }; saveSettings(); });
  box.querySelectorAll('[data-c]').forEach(el => { el.value = String(c[el.dataset.c]); });
  box.querySelector('.calc-in').onchange = e => {
    const el = e.target.closest('[data-c]'); if (!el) return;
    const v = el.type === 'number' ? Math.max(+el.min || 0, Math.min(+el.max || 1e9, +el.value || CALC_DEF[el.dataset.c])) : el.value;
    S.settings.calc = { ...c, [el.dataset.c]: v }; saveSettings(); setTimeout(() => renderCalc(box)); // not inside the change event: it can fire while the input is being blurred
  };
  const out = box.querySelector('#calcOut');
  if (!Migaku.has()) { out.innerHTML = '<p class="hint">Sync Migaku (or Anki) first, so it knows which words you know.</p>'; return; }
  const key = c.scope === 'show' ? 'show:' + S.folder.label : 'ep:' + S.subName;
  if (!S.calcData || S.calcData.key !== key || S.calcData.at < ((Migaku.meta && Migaku.meta.at) || 0)) {
    const sets = await calcCueSets(c.scope);
    if (!sets.length) { out.innerHTML = '<p class="hint">Open an episode with Japanese subtitles (or a folder, for the whole show).</p>'; return; }
    S.calcData = { key, at: Date.now(), eps: sets.length, ...calcLines(sets) };
  }
  if (!box.isConnected) return;
  const D = S.calcData, P = calcPlan(D, c);
  const now = calcScore(D.lines, new Set([...D.st].filter(([, v]) => v !== 'u').map(([k]) => k)));
  const matureNow = calcScore(D.lines, new Set([...D.st].filter(([, v]) => v === 'k').map(([k]) => k)));
  const unit = n => `${n.toLocaleString()} ${P.unit === 'word' ? 'new word' : 'sentence card'}${n === 1 ? '' : 's'}`;
  const when = n => { const d = Math.ceil(n / c.perDay); return { d, add: d ? day(d) : 'now', mat: day(d + +c.mature) }; };
  const goal = P.reach[+c.target], g = goal != null ? when(goal) : null;
  // where you are now, in counts: different words you know, and lines where you know every word
  const kw = [...D.st.values()].filter(x => x !== 'u').length, tw = D.st.size;
  const kl = Math.round(now.lines * D.lines.length), tl = D.lines.length, pc = (a, b) => b ? Math.round(100 * a / b) : 100;
  out.innerHTML = `<div class="calc-now">
      <div><b>${kw.toLocaleString()}</b> / ${tw.toLocaleString()}<span>different words known (${pc(kw, tw)}%)</span></div>
      <div><b>${Math.round(now.words * 100)}%</b><span>of the words said</span></div>
      <div><b>${kl.toLocaleString()}</b> / ${tl.toLocaleString()}<span>lines where you know every word (${pc(kl, tl)}%)</span></div>
    </div>
    <p>Right now you understand <b>${Math.round(now[c.metric] * 100)}%</b> of the ${c.metric === 'words' ? 'words' : 'lines'}${D.eps > 1 ? ` in ${D.eps} episodes` : ''} (${Math.round(matureNow[c.metric] * 100)}% counting only words you already know well${P.learning ? `; ${P.learning.toLocaleString()} word${P.learning === 1 ? ' is' : 's are'} still learning, mature within about ${c.mature} days` : ''}).</p>
    ${goal == null ? `<p>${c.target}% isn't reachable this way (some words never come up in a line you can learn). See the table for what is.</p>`
      : goal === 0 ? `<p class="calc-big">You're already at ${c.target}%.</p>`
      : `<p class="calc-big">${unit(goal)} → ${c.target}% in <b>${g.d} day${g.d === 1 ? '' : 's'}</b> (last new card ${g.add}); all of them mature by about <b>${g.mat}</b>.</p>`}
    <table class="lib-table calc-table"><tr><th>Understand</th><th>${P.unit === 'word' ? 'New words' : 'Sentence cards'}</th><th>Last new card</th><th>All mature</th></tr>
      ${P.goals.map(x => { const r = P.reach[x]; if (r == null) return `<tr><td>${x}%</td><td colspan="3" class="hint">not reachable</td></tr>`; const w = when(r); return `<tr${x === +c.target ? ' class="cur"' : ''}><td>${x}%</td><td>${r.toLocaleString()}</td><td>${w.add}</td><td>${r ? w.mat : 'now'}</td></tr>`; }).join('')}
    </table>
    <p class="hint">${unit(P.total)} would cover every word here. At ${c.perDay} new a day, expect roughly ${(c.perDay * 10).toLocaleString()} reviews a day once it's going (Anki rule of thumb: about 10 reviews a day per daily new card). ${c.mode === 'words' ? 'Order: the words that come up most, first.' : 'Order: lines with the fewest new words first (i+1), then the ones whose new words come up most; one card teaches every new word in its line.'} Assumes you study every day and keep what you learn.</p>`;
}

// Import subtitles into the open folder: kept in Kotoba Mine (no need to keep the files), matched to episodes by
// episode number, the rest by AI; you fix any in the table, and ones it can't place stay blank.
// ---------- subtitles for the whole folder from Jimaku (his ask, 0.31.7) ----------
// Episodes that already play with Japanese subtitles (yours, the folder's, or a track inside the video) are left alone.
async function folderEpsWithoutJa() {
  const F = S.folder; if (!F) return [];
  const mem = (await chrome.storage.local.get('subMemory')).subMemory || {};
  const out = [];
  for (const ep of F.eps) {
    const o = F.over[ep.name] || {}, m = mem[ep.name] || {};
    if (!('ja' in o) && m.jp) continue;
    if (epSub(ep, 'ja')) continue;
    if (!('ja' in o) && embPick(await epTracks(ep), 'ja')) continue;
    out.push(ep);
  }
  return out;
}
const subScore = n => (/\.srt$/i.test(n) ? 3 : /\.ass$/i.test(n) ? 2 : 1) - (/\b(cc|sdh)\b|\[cc\]/i.test(n) ? 0.5 : 0);
// files: Jimaku's file list for one show → download what the folder needs, then place them like Import subtitles
async function folderSubsOnline(entry, files, eps) {
  const F = S.folder; if (!F) { toast('Open a video folder first.'); return; }
  eps = eps || await folderEpsWithoutJa();
  if (!eps.length) { toast('Every episode in this folder already has Japanese subtitles.', 'ok', 4000); return; }
  const job = Jobs.start('Subtitles from Jimaku · ' + (entry.title || F.label), { msg: `${eps.length} episodes need Japanese subtitles` });
  try {
    files = files || await SubSearch.jimakuFiles(entry.id, null, S.ss ? S.ss.keys.jimaku : (await chrome.storage.local.get('jimakuKey')).jimakuKey);
    const single = files.filter(f => !/\.(zip|rar|7z)$/i.test(f.name)), packs = files.filter(f => /\.zip$/i.test(f.name));
    const preset = {}, want = new Map(); // file name → File object or Jimaku file
    const best = (list, ep) => list.filter(f => { const p = Folders.parseEp(f.name); return p.ep === ep.ep && (p.season == null || ep.season == null || p.season === ep.season); }).sort((a, b) => subScore(b.name) - subScore(a.name))[0];
    let open = eps.filter(ep => { const f = ep.ep != null && best(single, ep); if (f) { want.set(f.name, f); preset[f.name] = ep.name; } return !f; });
    // season packs (.zip) for the rest
    const unpacked = [];
    for (const z of packs.slice(0, 4)) {
      if (!open.length) break;
      job.update(`Opening ${z.name}…`, 0.15);
      try { unpacked.push(...await SubSearch.fetchFiles(z.url, z.name)); } catch (e) { console.warn('zip', e); }
      open = open.filter(ep => { const f = ep.ep != null && best(unpacked, ep); if (f) { want.set(f.name, f); preset[f.name] = ep.name; } return !f; });
    }
    // AI on the names for anything still open (numbering that doesn't match, specials, OVAs …)
    if (open.length && S.settings.aiMode !== 'off') {
      const pool = [...single, ...unpacked].filter(f => !want.has(f.name)).slice(0, 150);
      if (pool.length) {
        job.update('Asking AI to match the rest by name…', 0.3);
        try {
          const r = await AI.ask(`Match Japanese subtitle files to the video files of one show. Use episode numbers, titles and any other clues in the names. Skip a video if you are not sure.\n\nVideos:\n${open.map((ep, i) => `${i + 1}. ${ep.name}`).join('\n')}\n\nSubtitle files:\n${pool.map((f, i) => `${i + 1}. ${f.name}`).join('\n')}\n\nReply with JSON only: {"pairs":[{"video":<video number>,"subtitle":<subtitle number>}]}`, { json: true });
          for (const p of (r && r.pairs) || []) { const ep = open[+p.video - 1], f = pool[+p.subtitle - 1]; if (ep && f && !Object.values(preset).includes(ep.name) && !want.has(f.name)) { want.set(f.name, f); preset[f.name] = ep.name; } }
          open = open.filter(ep => !Object.values(preset).includes(ep.name));
        } catch (e) { console.warn('AI match', e); }
      }
    }
    if (!want.size) { job.done(`Jimaku has no files that fit these ${eps.length} episodes.`, 'err'); return; }
    const got = []; let k = 0;
    for (const [name, f] of want) {
      job.update(`Downloading ${++k} of ${want.size}…`, 0.35 + 0.45 * k / want.size);
      try { got.push(f instanceof File ? f : (await SubSearch.fetchFiles(f.url, f.name))[0]); } catch (e) { console.warn('download', name, e); }
    }
    job.update('Placing them in the folder…', 0.85);
    await importSubs(got, { eps, preset, job });
  } catch (e) { job.done('Could not get subtitles: ' + e.message, 'err'); }
}
// Library → folder: search Jimaku for this show, let AI pick the right entry, fill every episode that has no Japanese subtitles
async function folderAutoSubs() {
  const F = S.folder; if (!F) return;
  const key = (await chrome.storage.local.get('jimakuKey')).jimakuKey;
  if (!key) { toast('Add your Jimaku API key first (in Find subtitles online).', '', 5000); openFolderSubSearch(); return; }
  const eps = await folderEpsWithoutJa();
  if (!eps.length) { toast('Every episode in this folder already has Japanese subtitles.', 'ok', 4000); return; }
  await loadShowTitles();
  const queries = [...new Set([folderTitle(F), SubSearch.guessTitle(F.eps[0].name), SubSearch.guessTitle(F.label)].filter(q => q && q.length > 1))];
  const seen = new Map();
  for (const q of queries) { try { for (const x of await SubSearch.jimakuSearch(q, key)) if (!seen.has(x.id)) seen.set(x.id, x); } catch (e) { console.warn('jimaku', q, e); } if (seen.size >= 8) break; }
  const list = [...seen.values()].slice(0, 20);
  if (!list.length) { toast(`Jimaku found nothing for "${queries[0]}". Try another name.`, 'err', 5000); openFolderSubSearch(); return; }
  let pick = list[0];
  if (list.length > 1 && S.settings.aiMode !== 'off') {
    try {
      const r = await AI.ask(`A folder of anime video files: "${F.label}" (${F.eps.length} files, e.g. ${F.eps.slice(0, 3).map(e => e.name).join(' | ')}). Which of these Jimaku entries is the same show and season? If none is, answer 0.\n\n${list.map((x, i) => `${i + 1}. ${x.title} / ${x.ja} / ${x.romaji}`).join('\n')}\n\nReply with JSON only: {"pick":<number>}`, { json: true });
      const n = +(r && r.pick);
      if (n === 0) { toast('AI found no matching show on Jimaku. Pick one yourself.', '', 5000); openFolderSubSearch(); return; }
      if (list[n - 1]) pick = list[n - 1];
    } catch (e) { console.warn('AI pick', e); }
  }
  toast(`Getting Japanese subtitles for ${eps.length} episode${eps.length > 1 ? 's' : ''} from Jimaku: ${pick.title}`, 'ok', 4000);
  await folderSubsOnline(pick, null, eps);
}
async function openFolderSubSearch() {
  const F = S.folder; if (!F) return;
  await loadShowTitles();
  await openSubSearch(folderTitle(F) !== F.label ? folderTitle(F) : SubSearch.guessTitle(F.eps[0] ? F.eps[0].name : F.label));
}
async function importSubs(files, opts = {}) {
  const F = S.folder; if (!F) { toast('Open a video folder first.'); return; }
  const EPS = opts.eps || F.eps; // online import: only the episodes still without Japanese subtitles
  const subs = files.filter(f => Folders.SUB.test(f.name));
  if (!subs.length) { toast('No subtitle files (.srt .ass .ssa .vtt) there.'); return; }
  const job = opts.job || Jobs.start('Importing subtitles · ' + F.label, { msg: `${subs.length} files` });
  try {
    const items = [];
    for (const [k, f] of subs.entries()) {
      job.update(`Reading ${k + 1} of ${subs.length}…`, 0.5 * k / subs.length);
      try {
        const lang = await Folders.langOf({ name: f.name, path: f.webkitRelativePath || f.name, file: f }).catch(() => 'ja');
        const cues = Subs.parse(await readSubFile(f), f.name); if (!cues.length) continue;
        if (lang === 'ja') await Library.remember(f.name, cues, false); else await enStore(f.name, cues);
        items.push({ name: f.name, lang, ...Folders.parseEp(f.name) });
      } catch (err) { console.warn('import', f.name, err); }
    }
    const all = (await chrome.storage.local.get('folderImports')).folderImports || {};
    const keep = (all[F.label] || []).filter(x => !items.some(i => i.name === x.name));
    F.imports = all[F.label] = [...keep, ...items.map(i => ({ name: i.name, lang: i.lang }))];
    await chrome.storage.local.set({ folderImports: all });
    // 1. by episode number
    const plan = {}, seasons = new Set(EPS.map(e => e.season).filter(x => x != null));
    const left = { ja: items.filter(i => i.lang === 'ja'), en: items.filter(i => i.lang === 'en') };
    const put = (ep, lang, sub) => { (plan[ep.name] = plan[ep.name] || {})[lang] = sub.name; left[lang] = left[lang].filter(x => x !== sub); };
    // 0. picks made before downloading (online import: by number or by AI on the file names)
    for (const [fname, epName] of Object.entries(opts.preset || {})) {
      const ep = EPS.find(e => e.name === epName), sub = [...left.ja, ...left.en].find(x => x.name === fname);
      if (ep && sub && !(plan[ep.name] || {})[sub.lang]) put(ep, sub.lang, sub);
    }
    for (const lang of ['ja', 'en']) for (const ep of EPS) {
      if (ep.ep == null) continue;
      const m = left[lang].filter(s => s.ep === ep.ep && (s.season == null || ep.season == null || s.season === ep.season || seasons.size <= 1));
      if (m.length === 1 || (m.length > 1 && ep.season != null && (m = m.filter(s => s.season === ep.season)).length === 1)) put(ep, lang, m[0]);
    }
    // 2. the rest by AI (names only)
    let byAI = 0;
    const need = lang => EPS.filter(ep => !(plan[ep.name] || {})[lang]);
    if (S.settings.aiMode !== 'off' && (left.ja.length && need('ja').length || left.en.length && need('en').length)) {
      job.update('Asking AI to match the rest…', 0.6);
      try {
        const eps = EPS.map((ep, i) => `${i + 1}. ${ep.name}`).join('\n');
        const subsTxt = [...left.ja, ...left.en].map((s, i) => `${i + 1}. [${s.lang === 'ja' ? 'Japanese' : 'English'}] ${s.name}`).join('\n');
        const r = await AI.ask(`Match subtitle files to the video files of one show. Use episode numbers, titles and any other clues in the names. Skip a subtitle if you are not sure.\n\nVideos:\n${eps}\n\nSubtitles:\n${subsTxt}\n\nReply with JSON only: {"pairs":[{"video":<video number>,"subtitle":<subtitle number>}]}`, { json: true });
        const subsAll = [...left.ja, ...left.en];
        for (const p of (r && r.pairs) || []) {
          const ep = EPS[+p.video - 1], sub = subsAll[+p.subtitle - 1];
          if (!ep || !sub || (plan[ep.name] || {})[sub.lang] || !left[sub.lang].includes(sub)) continue;
          put(ep, sub.lang, sub); byAI++;
        }
      } catch (e) { console.warn('AI match', e); job.update('AI matching failed (' + e.message + '); the rest stay blank.', 0.8); await sleep(800); }
    }
    // 3. save: remembered per video, like subtitles you attach yourself
    const mem = (await chrome.storage.local.get('subMemory')).subMemory || {};
    for (const [v, p] of Object.entries(plan)) {
      mem[v] = { ...(mem[v] || {}), ...(p.ja ? { jp: p.ja } : {}), ...(p.en ? { en: p.en } : {}) };
      const o = F.over[v]; if (o) { if (p.ja) delete o.ja; if (p.en) delete o.en; }
    }
    await chrome.storage.local.set({ subMemory: mem, folderOver: F.over });
    const matched = Object.keys(plan).length, blank = left.ja.length + left.en.length;
    const msg = `${items.length} subtitle file${items.length === 1 ? '' : 's'} imported · ${matched} of ${F.eps.length} episodes matched${opts.eps ? ` (of ${EPS.length} without Japanese subtitles)` : ''}${byAI ? ` (${byAI} by AI)` : ''}${blank ? ` · ${blank} not placed (pick them in the table)` : ''}.`;
    const k = curEpisodeIndex(), reload = k >= 0 && plan[F.eps[k].name];
    job.done(msg, 'ok', reload ? [['Load them for this episode', () => openEpisode(k)]] : []);
    toast(msg, 'ok', 5000);
    if (S.tab === 'library') renderLibrary();
  } catch (e) { job.done('Import failed: ' + e.message, 'err'); }
}

// ---------- scenes: a few minutes to study, loop, card and take with you ----------
const SCENE_PAD = [0.4, 0.6]; // seconds before the first line and after the last
const sceneT0 = sc => Math.max(0, S.cues[sc.a].start + S.offset - SCENE_PAD[0]);
const sceneT1 = sc => Math.min(video.duration || Infinity, S.cues[sc.b].end + S.offset + SCENE_PAD[1]);
const safeName = n => String(n).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'scene';
const sceneTagSlug = n => String(n).replace(/[\s:"]+/g, '_').slice(0, 60);
function curCue() { const a = activeCue(); return a >= 0 ? a : S.lastActive >= 0 ? S.lastActive : Subs.activeIndex(S.cues, subTime()); }
async function scenesOf(name = S.subName) { const ep = name && await Library.get(name); return (ep && ep.scenes) || []; }
async function saveScenes(list, name = S.subName) { await Library.update(name, { scenes: list }); }

function sceneMark(which) {
  if (!S.cues.length) { toast('Open a video with subtitles first.'); return; }
  const i = curCue();
  if (i < 0) { toast('No subtitle line here yet.'); return; }
  if (which === 'a') {
    S.markA = i; markTranscriptRange(i, i);
    toast(`Scene starts at ${fmt(S.cues[i].start)}. Play to where it ends and press ${keyName(S.settings.hotkeys.sceneEnd)}.`, '', 4000);
    return;
  }
  if (S.markA == null) { toast(`Press ${keyName(S.settings.hotkeys.sceneStart)} at the first line of the scene first.`); return; }
  const a = Math.min(S.markA, i), b = Math.max(S.markA, i);
  S.markA = null;
  openSceneDialog({ a, b });
}
function markTranscriptRange(a, b) {
  document.querySelectorAll('#transcript .cue.sel').forEach(el => el.classList.remove('sel'));
  if (a == null) return;
  for (let k = Math.min(a, b); k <= Math.max(a, b); k++) document.querySelector(`#transcript .cue[data-i="${k}"]`)?.classList.add('sel');
}
// drag across lines in the transcript to make a scene
(() => {
  const box = $('#transcript');
  let from = null, moved = false;
  box.addEventListener('mousedown', e => {
    const c = e.target.closest('.cue'); if (!c || e.button !== 0) return;
    from = +c.dataset.i; moved = false; e.preventDefault();
  });
  box.addEventListener('mouseover', e => {
    if (from == null) return;
    const c = e.target.closest('.cue'); if (!c) return;
    if (+c.dataset.i !== from) moved = true;
    if (moved) markTranscriptRange(from, +c.dataset.i);
  });
  document.addEventListener('mouseup', e => {
    if (from == null) return;
    const c = e.target.closest && e.target.closest('#transcript .cue');
    const a = from; from = null;
    if (!moved || !c) { if (moved) markTranscriptRange(null); return; }
    S.dragJustMade = true; setTimeout(() => S.dragJustMade = false, 50);
    const b = +c.dataset.i;
    openSceneDialog({ a: Math.min(a, b), b: Math.max(a, b) });
  });
})();

function openSceneDialog(sc) {
  const ep = S.subName.replace(/\.(srt|ass|ssa|vtt)$/i, '').replace(/\[[^\]]*\]$/, '').trim();
  const first = S.cues[sc.a].text.replace(/\s+/g, ' ').slice(0, 14);
  const n = sc.b - sc.a + 1;
  markTranscriptRange(sc.a, sc.b);
  $('#sceneInfo').textContent = `${fmt(S.cues[sc.a].start)}–${fmt(S.cues[sc.b].end)} · ${n} line${n === 1 ? '' : 's'} · ${Math.round(S.cues[sc.b].end - S.cues[sc.a].start)} s`;
  $('#sceneName').value = sc.name || `${ep.slice(0, 40)} ${fmt(S.cues[sc.a].start)} ${first}`.trim();
  $('#sceneSave').onclick = async () => {
    const name = $('#sceneName').value.trim() || 'Scene';
    const list = await scenesOf();
    const old = sc.id && list.find(x => x.id === sc.id);
    if (old) Object.assign(old, { name, a: sc.a, b: sc.b });
    else list.push(Object.assign(sc, { id: 'sc' + Date.now(), name, video: S.videoName, created: Date.now() }));
    await saveScenes(list);
    $('#dlgScene').close();
    enterScene(old || sc);
    toast(`Saved “${name}”. Press Make clips… on the scene bar for cards, audio or video.`, 'ok', 3500);
  };
  $('#dlgScene').showModal();
  $('#sceneName').select();
}
$('#dlgScene').addEventListener('close', () => { if (!S.scene) markTranscriptRange(null); });

function enterScene(sc) {
  S.scene = { ...sc, loop: true, rounds: 0 };
  if (S.tab !== 'transcript') showTab('transcript');
  applySceneToTranscript();
  renderSceneBar();
  seekCue(sc.a);
}
function exitScene() {
  S.scene = null;
  if (S.shadow) toggleShadow();
  document.body.classList.remove('subs-hidden');
  applySceneToTranscript(); renderSceneBar();
}
function applySceneToTranscript() {
  const sc = S.scene;
  $('#transcript').classList.toggle('scene-only', !!sc);
  document.querySelectorAll('#transcript .cue').forEach(el => { const i = +el.dataset.i; el.classList.toggle('out', !!sc && (i < sc.a || i > sc.b)); el.classList.remove('sel'); });
}
function renderSceneBar() {
  const bar = $('#sceneBar'), sc = S.scene;
  bar.hidden = !sc;
  if (!sc) return;
  const n = sc.b - sc.a + 1;
  bar.innerHTML = `<div class="sc-title"><b title="${esc(sc.name)}">🎬 ${esc(sc.name)}</b><span class="hint">${fmt(S.cues[sc.a].start)}–${fmt(S.cues[sc.b].end)} · ${n} lines${sc.rounds ? ` · heard ${sc.rounds}×` : ''}</span><button class="icon" type="button" id="scExit" title="Leave the scene">×</button></div>
    <div class="sc-acts">
      <button class="btn small${sc.loop ? '' : ' ghost'}" type="button" id="scLoop" title="Start again from the top when the scene ends">⟳ Loop ${sc.loop ? 'on' : 'off'}</button>
      <button class="btn small${S.shadow ? '' : ' ghost'}" type="button" id="scLines" title="Plays one line, pauses for you to repeat it (shadowing, ${keyName(S.settings.hotkeys.shadow)})">Line by line</button>
      <button class="btn small${document.body.classList.contains('subs-hidden') ? '' : ' ghost'}" type="button" id="scHide" title="Hide the subtitles to test your ears. Hover the subtitle area to peek.">Hide subs</button>
      <button class="btn small" type="button" id="scClips" title="Make Anki cards, audio, video or ffmpeg commands from this range, like the per-line clips">Make clips…</button>
      <button class="btn small ghost" type="button" id="scPack">Export pack</button>
      <button class="btn small ghost" type="button" id="scEdit" title="Rename, or change where it starts and ends">Edit</button></div>`;
  $('#scExit').onclick = exitScene;
  $('#scLoop').onclick = () => { sc.loop = !sc.loop; renderSceneBar(); };
  $('#scLines').onclick = () => { toggleShadow(); renderSceneBar(); };
  $('#scHide').onclick = () => { document.body.classList.toggle('subs-hidden'); renderSceneBar(); };
  $('#scClips').onclick = () => openClips('s-' + sc.id);
  $('#scPack').onclick = () => openScenePack(sc);
  $('#scEdit').onclick = () => openSceneEdit(sc);
}
function openSceneEdit(sc) {
  $('#sceneEditA').max = $('#sceneEditB').max = S.cues.length;
  $('#sceneEditName').value = sc.name; $('#sceneEditA').value = sc.a + 1; $('#sceneEditB').value = sc.b + 1;
  const show = () => { const a = +$('#sceneEditA').value - 1, b = +$('#sceneEditB').value - 1;
    $('#sceneEditInfo').textContent = S.cues[a] && S.cues[b] && a <= b ? `${fmt(S.cues[a].start)} 「${S.cues[a].text.slice(0, 16)}」 → ${fmt(S.cues[b].end)} 「${S.cues[b].text.slice(0, 16)}」` : 'The first line must come before the last.'; };
  $('#sceneEditA').oninput = $('#sceneEditB').oninput = show; show();
  $('#sceneEditSave').onclick = async () => {
    const a = +$('#sceneEditA').value - 1, b = +$('#sceneEditB').value - 1;
    if (!S.cues[a] || !S.cues[b] || a > b) return;
    const list = await scenesOf(); const it = list.find(x => x.id === sc.id);
    if (it) { Object.assign(it, { name: $('#sceneEditName').value.trim() || it.name, a, b }); await saveScenes(list); }
    Object.assign(S.scene, { name: $('#sceneEditName').value.trim() || sc.name, a, b });
    $('#dlgSceneEdit').close(); applySceneToTranscript(); renderSceneBar();
  };
  $('#sceneEditDel').onclick = async () => {
    await saveScenes((await scenesOf()).filter(x => x.id !== sc.id));
    $('#dlgSceneEdit').close(); exitScene(); toast('Scene deleted.', '', 2000);
  };
  $('#dlgSceneEdit').showModal();
}
// loop + keep the scene in view (called from loop())
function sceneTick() {
  const sc = S.scene;
  if (!sc || S.recording || video.paused || S.shadowBusy) return;
  if (video.currentTime >= sceneT1(sc)) {
    if (sc.loop) { video.currentTime = sceneT0(sc); sc.rounds++; renderSceneBar(); }
    else { video.pause(); }
  }
}

// ---------- scene → Anki: every line, in order, into its own deck ----------
function openSceneAnki(sc) {
  const s = S.settings;
  const root = `${s.deck}::Scenes::${sc.name.replace(/::/g, ' ')}`;
  $('#sceneAnkiTypes').innerHTML = Object.entries(Anki.TYPES).filter(([t, T]) => !T.hidden && !['word', 'pitch', 'wordListen'].includes(t)).map(([t, T]) =>
    `<label class="chk"><input type="checkbox" data-t="${t}"${s['ct_' + t] ? ' checked' : ''}> ${esc(T.label)}</label>`).join('');
  $('#sceneAnkiDeck').value = root;
  $('#sceneAnkiBd').checked = s.aiMode !== 'off'; $('#sceneAnkiBd').disabled = s.aiMode === 'off';
  $('#sceneAnkiMsg').textContent = '';
  $('#sceneAnkiGo').disabled = false;
  $('#sceneAnkiGo').onclick = () => sceneToAnki(sc);
  $('#dlgSceneAnki').showModal();
}
async function sceneToAnki(sc) {
  const types = [...document.querySelectorAll('#sceneAnkiTypes input:checked')].map(x => x.dataset.t);
  if (!types.length) { $('#sceneAnkiMsg').textContent = 'Pick at least one card type.'; return; }
  const root = $('#sceneAnkiDeck').value.trim() || `${S.settings.deck}::Scenes::${sc.name}`;
  const decks = {}; for (const t of types) decks[t] = types.length === 1 ? root : `${root}::${Anki.TYPES[t].deck || t}`;
  const msg = m => $('#sceneAnkiMsg').textContent = m;
  $('#sceneAnkiGo').disabled = true;
  const lines = []; for (let i = sc.a; i <= sc.b; i++) if (JP.hasJapanese(S.cues[i].text)) lines.push(i);
  try {
    if ($('#sceneAnkiBd').checked) {
      msg('Breaking down every line first…');
      const iv = setInterval(() => { const el = $('#bdAheadMsg'); if (S.ahead) msg('Breaking down every line… ' + (S.ahead.msg || '')); }, 500);
      await breakdownAhead(sc.a - 1, sc.b - sc.a + 1);
      clearInterval(iv);
    }
    const slug = sceneTagSlug(sc.name);
    let made = 0, failed = 0;
    for (let k = 0; k < lines.length; k++) {
      msg(`Making cards ${k + 1} of ${lines.length}…`);
      while (cardBusy) await sleep(200);
      const r = await makeCard({ cue: lines[k], line: true, scene: sc.id }, false, { types, decks }, { batch: true, force: true,
        tags: ['km-scene', 'scene::' + slug, `scene::${slug}::${String(k + 1).padStart(3, '0')}`] });
      if (r && r.ok) made++; else { failed++; console.warn('scene card', lines[k], r && r.err); }
    }
    msg(`Done: ${made} line${made === 1 ? '' : 's'} carded into ${root}${failed ? `, ${failed} failed (see the Queue tab message or try again)` : ''}. Anki shows new cards in the order they were made, so they come up in scene order.`);
    toast(`Scene cards made: ${made} lines`, 'ok', 4000, [['Open in Anki', () => Anki.guiBrowse(`tag:"scene::${slug}"`)]]);
  } catch (e) { msg('Stopped: ' + e.message); }
  $('#sceneAnkiGo').disabled = false;
}

// ---------- scene pack: audio, condensed audio, subtitles, video clip ----------
function srtTime(s) { const ms = Math.max(0, Math.round(s * 1000)); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; }
function sceneSrt(sc, english) {
  const t0 = sceneT0(sc), t1 = sceneT1(sc);
  const shift = english ? enShift() : S.offset;
  const src = english ? (S.enCues || []) : S.cues.slice(sc.a, sc.b + 1);
  const out = src.filter(c => c.end + shift > t0 && c.start + shift < t1);
  return out.map((c, k) => `${k + 1}\n${srtTime(c.start + shift - t0)} --> ${srtTime(Math.min(t1, c.end + shift) - t0)}\n${c.text}\n`).join('\n');
}
function audioOrdinal() { const sel = $('#audioTrack'); return sel.hidden ? 0 : Math.max(0, sel.selectedIndex); }
function sceneFfmpeg(sc) {
  const t0 = sceneT0(sc).toFixed(2), t1 = sceneT1(sc).toFixed(2), nm = safeName(sc.name);
  return `ffmpeg -ss ${t0} -to ${t1} -i "${S.videoName}" -i "$HOME/Downloads/${nm}.ja.srt" -map 0:v:0 -map 0:a:${audioOrdinal()} -map 1:0 -c copy -c:s srt -metadata:s:s:0 language=jpn "${nm}.mkv"`;
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
function openScenePack(sc) {
  $('#packEn').disabled = !S.enCues; $('#packEn').checked = !!S.enCues;
  $('#packBurnEn').disabled = !S.enCues;
  $('#packCmd').value = sceneFfmpeg(sc);
  $('#packMsg').textContent = '';
  $('#packGo').disabled = false;
  $('#packGo').onclick = () => scenePack(sc);
  $('#packCopy').onclick = () => navigator.clipboard.writeText($('#packCmd').value).then(() => toast('Command copied. Download the .ja.srt too, then run it in Terminal in the folder that has the video.', 'ok', 5000));
  $('#dlgPack').showModal();
}
async function scenePack(sc) {
  const job = Jobs.start('Scene export · ' + sc.name, { show: () => $('#dlgPack').showModal(), stop: () => { const st = $('#recStop'); if (S.recording && st) st.click(); } });
  const nm = safeName(sc.name), msg = m => { $('#packMsg').textContent = m; job.update(m, (String(m).match(/(\d+)%/) || [])[1] / 100); };
  const file = S.mediaBlob || S.videoFile;
  if (!file) { msg('Open the video first.'); job.done('Open the video first.', 'err'); return; }
  $('#packGo').disabled = true;
  const got = [];
  try {
    if ($('#packJa').checked) { download(new Blob([sceneSrt(sc, false)], { type: 'text/plain' }), nm + '.ja.srt'); got.push('Japanese .srt'); }
    if ($('#packEn').checked && S.enCues) { download(new Blob([sceneSrt(sc, true)], { type: 'text/plain' }), nm + '.en.srt'); got.push('English .srt'); }
    if ($('#packFull').checked || $('#packCond').checked) {
      const audio = await Library.decode(file, msg);
      const t0 = sceneT0(sc), t1 = sceneT1(sc);
      if ($('#packFull').checked) { const r = await Library.encode(audio, [[t0, t1]], m => msg('Scene MP3: ' + m)); download(r.blob, nm + '.mp3'); got.push(`scene MP3 (${Math.round(r.seconds)} s)`); }
      if ($('#packCond').checked) { const r = await Library.encode(audio, Library.lineSegments(S.cues.slice(sc.a, sc.b + 1), S.offset, audio.duration), m => msg('Condensed MP3: ' + m)); download(r.blob, nm + ' (condensed).mp3'); got.push(`condensed MP3 (${Math.round(r.seconds)} s)`); }
    }
    if ($('#packVideo').checked) {
      const r = await recordScene(sc, { burnJa: $('#packBurnJa').checked, burnEn: $('#packBurnEn').checked && !!S.enCues }, msg);
      if (r) { download(r.blob, nm + '.' + r.ext); got.push(`video clip (.${r.ext})`); }
    }
    msg(got.length ? 'Saved to Downloads: ' + got.join(', ') + '.' : 'Pick something to export.');
    job.done($('#packMsg').textContent, got.length ? 'ok' : 'warn');
  } catch (e) { msg('Export failed: ' + e.message + (/decode/i.test(e.message) ? ' (Chrome can\'t decode this audio, e.g. AC-3. Use the ffmpeg command instead.)' : '')); job.done($('#packMsg').textContent, 'err'); }
  $('#packGo').disabled = false;
}
// Record the scene in real time (the only way a browser can cut video), optionally with subtitles burned in.
async function recordScene(sc, opt, msg) {
  if (typeof video.captureStream !== 'function') throw new Error('this browser can\'t record video');
  const t0 = sceneT0(sc), t1 = sceneT1(sc);
  const wasShadow = S.shadow, wasAuto = S.settings.autoPause;
  if (wasShadow) toggleShadow();
  S.settings.autoPause = false; S.recording = true; hidePopup();
  const cover = $('#recCover'); cover.hidden = false;
  let stop = false; $('#recStop').onclick = () => { stop = true; };
  try {
    video.pause(); video.currentTime = t0;
    await new Promise(r => video.addEventListener('seeked', r, { once: true }));
    const vs = video.captureStream();
    let stream = vs, raf = 0;
    const burn = opt.burn || (opt.burnJa ? (opt.burnEn ? 'jaEn' : 'ja') : opt.burnEn ? 'en' : 'none'), bh = burnHas(burn);
    if (bh.ja || bh.en) {
      const W = video.videoWidth || 1280, H = video.videoHeight || 720;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      const draw = (text, y, size, color) => {
        if (!text) return;
        g.font = `600 ${size}px "Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",sans-serif`;
        g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = size / 6; g.strokeStyle = 'rgba(0,0,0,.9)'; g.fillStyle = color;
        const lines = text.split('\n');
        lines.forEach((l, k) => { const yy = y - (lines.length - 1 - k) * size * 1.25; g.strokeText(l, W / 2, yy); g.fillText(l, W / 2, yy); });
      };
      const at = (cues, t) => { const i = Subs.activeIndex(cues, t); return i >= 0 && t <= cues[i].end ? cues[i].text : ''; };
      const rubyCache = new Map();
      // Japanese with furigana: each reading centred over its kanji, measured with the real font
      const drawRuby = (i, yb, size) => {
        if (!rubyCache.has(i)) rubyCache.set(i, rubyLines(i));
        const lines = rubyCache.get(i), font = n => `600 ${n}px "Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic",sans-serif`;
        g.textAlign = 'left'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.9)'; g.fillStyle = '#fff';
        let y = yb;
        for (let li = lines.length - 1; li >= 0; li--) {
          const line = lines[li];
          g.font = font(size);
          const ws = line.map(p => g.measureText(p.t).width), lw = ws.reduce((a, b) => a + b, 0);
          const f = size * Math.min(1, W * 0.94 / Math.max(1, lw)), rf = Math.round(f * 0.5);
          g.font = font(f); const ws2 = line.map(p => g.measureText(p.t).width), lw2 = ws2.reduce((a, b) => a + b, 0);
          let x = W / 2 - lw2 / 2;
          line.forEach((p, k) => { g.font = font(f); g.lineWidth = f / 6; g.strokeText(p.t, x, y); g.fillText(p.t, x, y);
            if (p.r) { g.font = font(rf); g.lineWidth = rf / 5; const rw = g.measureText(p.r).width, sx = Math.min(1, (ws2[k] * 1.15) / rw);
              g.save(); g.translate(x + ws2[k] / 2, y - f * 0.95); g.scale(sx, 1); g.textAlign = 'center'; g.strokeText(p.r, 0, 0); g.fillText(p.r, 0, 0); g.restore(); }
            x += ws2[k]; });
          y -= f * 1.25 + rf * 1.1;
        }
      };
      const frame = () => {
        g.drawImage(video, 0, 0, W, H);
        const t = video.currentTime - S.offset, big = Math.round(H * 0.062), small = Math.round(H * 0.045);
        const en = bh.en && S.enCues ? at(S.enCues, video.currentTime - enShift()) : '';
        const yJa = H - big * 0.9 - (en ? small * 1.6 * en.split('\n').length : 0);
        if (bh.furi) { const i = Subs.activeIndex(S.cues, t); if (i >= 0 && t <= S.cues[i].end && S.cues[i].text.trim()) drawRuby(i, yJa, big); }
        else if (bh.ja) draw(at(S.cues, t), yJa, big, '#fff');
        if (en) draw(en, H - small * 0.9, small, '#ffe9a8');
        raf = requestAnimationFrame(frame);
      };
      frame();
      stream = cv.captureStream(30);
      vs.getAudioTracks().forEach(t => stream.addTrack(t));
    }
    const types = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mime = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6, audioBitsPerSecond: 160e3 });
    const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.start(1000);
    await video.play();
    await new Promise(res => {
      const tick = () => {
        const left = t1 - video.currentTime;
        $('#recMsg').textContent = `Recording the scene in real time… ${fmt(Math.max(0, video.currentTime - t0))} / ${fmt(t1 - t0)}`;
        if (stop || left <= 0 || video.ended) return res();
        setTimeout(tick, 100);
      };
      tick();
    });
    video.pause();
    await new Promise(r => { rec.onstop = r; rec.stop(); });
    cancelAnimationFrame(raf);
    if (stop) { msg('Recording stopped.'); return null; }
    return { blob: new Blob(chunks, { type: rec.mimeType }), ext: /mp4/.test(rec.mimeType) ? 'mp4' : 'webm' };
  } finally {
    S.recording = false; S.settings.autoPause = wasAuto; cover.hidden = true;
    if (wasShadow) toggleShadow();
  }
}
// Library: the scenes of every episode
async function renderLibraryScenes(box) {
  const eps = (await Library.all()).filter(ep => ep.scenes && ep.scenes.length);
  if (!eps.length) { box.innerHTML = `<p class="hint">No scenes yet. Press ${keyName(S.settings.hotkeys.sceneStart)} at the first line and ${keyName(S.settings.hotkeys.sceneEnd)} at the last, or drag across lines in the transcript.</p>`; return; }
  box.innerHTML = eps.map(ep => `<div class="sc-ep"><div class="hint">${esc(ep.name.replace(/\.(srt|ass|ssa|vtt)$/i, ''))}</div>${ep.scenes.map(sc =>
    `<div class="sc-row" data-ep="${esc(ep.name)}" data-id="${sc.id}"><span>🎬 ${esc(sc.name)}</span><span class="hint">${fmt(ep.cues[sc.a][0])}–${fmt(ep.cues[sc.b][1])} · ${sc.b - sc.a + 1} lines</span>
      <button class="btn small ghost" type="button" data-scopen>Open</button><button class="icon" type="button" data-scdel title="Delete scene">×</button></div>`).join('')}</div>`).join('');
  box.onclick = async e => {
    const row = e.target.closest('.sc-row'); if (!row) return;
    const list = await scenesOf(row.dataset.ep), sc = list.find(x => x.id === row.dataset.id); if (!sc) return;
    if (e.target.closest('[data-scdel]')) { await saveScenes(list.filter(x => x !== sc), row.dataset.ep); if (S.scene && S.scene.id === sc.id) exitScene(); renderLibraryScenes(box); return; }
    if (row.dataset.ep !== S.subName || !S.videoFile) { toast(`Open ${sc.video || 'that episode\'s video'} first, then open the scene here.`, '', 5000); return; }
    enterScene(sc);
  };
}

// ---------- episode → clips: every N lines become a clip (own Anki deck, one card per line, audio/video files) ----------
const pad2 = n => String(n).padStart(2, '0');
function clipSplit(n, cues = S.cues) {
  n = Math.max(2, Math.min(60, Math.round(+n) || 10));
  const idx = []; for (let i = 0; i < cues.length; i++) if (JP.hasJapanese(cues[i].text)) idx.push(i);
  const out = [];
  for (let k = 0; k < idx.length; k += n) out.push(idx.slice(k, k + n));
  // a tiny leftover at the end joins the clip before it
  if (out.length > 1 && out[out.length - 1].length < Math.ceil(n / 3)) { const last = out.pop(); out[out.length - 1].push(...last); }
  return out.map((lines, k) => ({ no: k + 1, lines, a: lines[0], b: lines[lines.length - 1], key: lines[0] + '-' + lines[lines.length - 1] }));
}
function clipEpName() {
  const f = S.videoName || S.subName || '';
  const title = SubSearch.guessTitle(f) || f.replace(/\.[^.]+$/, '');
  const { season, ep } = Folders.parseEp(f);
  return (title + (season && season > 1 ? ` S${season}` : '') + (ep != null ? ` Ep ${pad2(ep)}` : '')).trim();
}
// a saved clip name is only reused for the video it was made for (older saves have no video: the show title must match)
function clipNameFits(info) {
  if (!info.name) return false;
  if (info.video) return info.video === S.videoName;
  const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]/g, '');
  const t = norm(SubSearch.guessTitle(S.videoName || '')).slice(0, 4);
  return !!t && norm(info.name).startsWith(t);
}
const clipLabel = c => c.custom ? c.label : `Clip ${pad2(c.no)}`;
const clipDeckFor = (root, name, c) => `${root}::${name.replace(/::+/g, ' - ')}::${c.custom ? 'My clips::' + c.label.replace(/::+/g, ' - ') : 'Clip ' + pad2(c.no)}`;
// the clip's new words go in a deck beside the clip's own (never inside it: parent decks hold no cards)
const clipWordDeckFor = (root, name, c) => clipDeckFor(root, name, c) + ' · Words';
const clipBaseFor = (name, c) => c.custom ? `${safeName(name)} ${safeName(c.label)}` : `${safeName(name)} Clip ${pad2(c.no)}`;
// ranges you marked with [ and ] (saved scenes of this episode) are clips too, in front of the auto-split ones
async function clipCustom() {
  const out = [];
  for (const sc of await scenesOf()) {
    if (!S.cues[sc.a] || !S.cues[sc.b] || sc.a > sc.b) continue;
    const lines = []; for (let i = sc.a; i <= sc.b; i++) if (JP.hasJapanese(S.cues[i].text)) lines.push(i);
    if (lines.length) out.push({ no: 901 + out.length, custom: true, label: sc.name, lines, a: sc.a, b: sc.b, key: 's-' + sc.id });
  }
  return out;
}
async function clipInfo() { const ep = S.subName && await Library.get(S.subName); return (ep && ep.clips) || { made: {} }; }

// an open clips window follows the video and subtitles you switch to
function clipsFollow() {
  clearTimeout(S.clipFollowT);
  S.clipFollowT = setTimeout(() => { const d = $('#dlgClips'); if (d.open && !S.clipRun) { stopClipPreview(); if (S.cues.length && S.videoFile) openClips(); else d.close(); } }, 300);
}
async function openClips(focus) {
  S.clipFocus = typeof focus === 'string' ? focus : null;
  if (S.clipRun) { if (!$('#dlgClips').open) $('#dlgClips').showModal(); return; }
  if (!S.cues.length || !S.videoFile) { toast('Open an episode (video + Japanese subtitles) first.'); return; }
  const s = S.settings, info = await clipInfo();
  $('#clipName').value = clipNameFits(info) ? info.name : clipEpName();
  $('#clipSrc').textContent = `${S.videoName} · Japanese: ${S.subName}`;
  $('#clipN').value = info.n || s.clipLines;
  $('#clipDeckRoot').value = s.clipDeck || `${s.deck}::Clips`;
  $('#clipCards').checked = s.clipCards; $('#clipBd').checked = s.clipBreakdown; $('#clipWords').checked = !!s.clipWords; $('#clipWordType').value = s.clipWordType || 'word'; $('#clipBd').disabled = s.aiMode === 'off';
  $('#clipAudio').checked = s.clipAudio; $('#clipVideo').checked = s.clipVideo;
  $('#clipBurn').value = BURN[s.clipBurn] ? s.clipBurn : 'furi'; $('#clipSize').value = String(s.clipSize || 0); $('#clipSoft').checked = !!s.clipSoft;
  [...$('#clipBurn').options].forEach(o => o.disabled = /En$|^en$/.test(o.value) && !S.enCues);
  S.videoDirs = (await chrome.storage.local.get('videoDirs')).videoDirs || {};
  $('#clipPath').value = S.videoDirs[S.videoName] || '';
  $('#clipSrt').checked = s.clipSrt;
  $('#clipSrtEn').checked = s.clipSrtEn !== false; $('#clipSrtEn').disabled = !S.enCues; $('#clipSrtEnNote').hidden = !!S.enCues;
  $('#clipHow').value = s.clipFiles === 'browser' ? 'browser' : 'ffmpeg';
  $('#clipCmdBox').hidden = true;
  $('#clipMsg').textContent = '';
  S.clipOut = await Folders.loadOut().catch(() => null);
  renderClipFolder();
  renderClipList(true);
  Anki.invoke('deckNames').then(names => { $('#deckNames').innerHTML = names.map(n => `<option value="${esc(n)}">`).join(''); }).catch(() => {});
  if (!$('#dlgClips').open) $('#dlgClips').showModal();
}
// 0.33.6: whatever he changes in the clips window is the default next time (not Name / Replace, those are per run)
const CLIP_KEEP = { clipN: ['clipLines', x => Math.max(2, +x.value || 10)], clipCards: ['clipCards'], clipBd: ['clipBreakdown'], clipWords: ['clipWords'], clipWordType: ['clipWordType'],
  clipAudio: ['clipAudio'], clipVideo: ['clipVideo'], clipBurn: ['clipBurn'], clipSize: ['clipSize'], clipSoft: ['clipSoft'], clipSrt: ['clipSrt'], clipSrtEn: ['clipSrtEn'],
  clipHow: ['clipFiles'], clipDeckRoot: ['clipDeck', x => { const v = x.value.trim(); return v === `${S.settings.deck}::Clips` ? '' : v; }] };
for (const [id, [key, get]] of Object.entries(CLIP_KEEP)) $('#' + id).addEventListener('change', e => {
  const x = e.target; S.settings[key] = get ? get(x) : x.type === 'checkbox' ? x.checked : x.value;
  chrome.storage.local.set({ settings: S.settings });
});
function renderClipFolder() {
  $('#clipFolder').textContent = S.clipOut ? S.clipOut.name + ' / ' + safeName($('#clipName').value.trim() || clipEpName()) : 'Downloads';
  $('#clipUnpick').hidden = !S.clipOut;
  if (typeof window.showDirectoryPicker !== 'function') $('#clipPick').hidden = true;
}
async function renderClipList(fresh) {
  const info = await clipInfo();
  const prev = fresh ? null : new Set([...document.querySelectorAll('#clipList input:checked')].map(x => x.dataset.key));
  S.clipMade = info.made;
  S.clips = [...await clipCustom(), ...clipSplit($('#clipN').value)];
  const focus = S.clipFocus; S.clipFocus = null;
  const known = S.mine && S.mine.knownLines;
  $('#clipList').innerHTML = S.clips.map(c => {
    const made = info.made[c.key], kn = known ? c.lines.filter(i => known.has(i)).length : null;
    const on = prev ? prev.has(c.key) : focus ? c.key === focus : !made;
    return `<label class="clip-row" data-key="${c.key}"><input type="checkbox" data-key="${c.key}"${on ? ' checked' : ''}><button type="button" class="clip-play${S.clipPv === c.key ? ' on' : ''}" title="Play this clip">${S.clipPv === c.key ? '■' : '▶'}</button>
      <b${c.custom ? ' class="clip-mark" title="A range you marked with [ and ]"' : ''}>${c.custom ? '★ ' : ''}${esc(clipLabel(c))}</b><span class="hint">${fmt(S.cues[c.a].start)}–${fmt(S.cues[c.b].end)}</span>
      <span class="clip-first">${esc(S.cues[c.a].text.replace(/\n/g, ' '))}</span>
      <span>${made ? '<span class="clip-made" title="Made ' + esc(new Date(made.at).toLocaleString()) + '">✓ made</span> ' : ''}<span class="clip-known">${c.lines.length} lines${kn != null ? ` · ${kn} known` : ''}</span></span></label>`;
  }).join('') || '<p class="hint" style="padding:8px">No Japanese lines in these subtitles.</p>';
  clipSummary();
}
function clipPicked() { const on = new Set([...document.querySelectorAll('#clipList input:checked')].map(x => x.dataset.key)); return (S.clips || []).filter(c => on.has(c.key)); }
function clipSummary() {
  const list = clipPicked(), lines = list.reduce((a, c) => a + c.lines.length, 0);
  const again = list.filter(c => S.clipMade && S.clipMade[c.key]).length;
  $('#clipCount').textContent = `${S.clips.length} clips · ${list.length} picked · ${lines} lines${again ? ` · ${again} made before (only what's missing is added)` : ''}`;
  const sec = list.reduce((a, c) => a + sceneT1(c) - sceneT0(c), 0);
  $('#clipVideoTime').textContent = sec < 60 ? Math.round(sec) + ' s' : Math.round(sec / 60) + ' min';
  $('#clipDeckEx').textContent = 'e.g. ' + clipDeckFor($('#clipDeckRoot').value.trim() || `${S.settings.deck}::Clips`, $('#clipName').value.trim() || clipEpName(), list[0] || { no: 1 });
  if (!S.clipRun) $('#clipGo').textContent = list.length ? `Make ${list.length} clip${list.length === 1 ? '' : 's'}` : 'Make clips';
  $('#clipVOpts').hidden = !$('#clipVideo').checked;
  $('#clipBd').disabled = !$('#clipCards').checked || S.settings.aiMode === 'off';
  const ff = $('#clipHow').value === 'ffmpeg';
  $('#clipVideoNote').hidden = ff; $('#clipWhere').hidden = ff; $('#clipPathRow').hidden = !ff;
  $('#clipSize').closest('label').hidden = $('#clipSoft').closest('label').hidden = !ff; // the in-browser recorder keeps the original size, subtitles only burned in
}
// ▶ on a clip row: watch it in a small player inside the dialog before making it
function stopClipPreview() {
  const pv = $('#clipPv'); pv.pause(); pv.ontimeupdate = null;
  S.clipPv = null; $('#clipPvBox').hidden = true;
  document.querySelectorAll('#clipList .clip-play.on').forEach(b => { b.classList.remove('on'); b.textContent = '▶'; });
}
function clipPreview(c) {
  const pv = $('#clipPv'), was = S.clipPv;
  stopClipPreview();
  if (was === c.key) return;
  video.pause();
  if (pv.dataset.url !== S.videoUrl) { pv.src = S.videoUrl; pv.dataset.url = S.videoUrl; }
  pv.volume = video.volume; pv.muted = video.muted;
  S.clipPv = c.key; $('#clipPvBox').hidden = false;
  const b = document.querySelector(`#clipList .clip-row[data-key="${c.key}"] .clip-play`); if (b) { b.classList.add('on'); b.textContent = '■'; }
  $('#clipPvTitle').textContent = `${clipLabel(c)} · ${fmt(S.cues[c.a].start)}–${fmt(S.cues[c.b].end)}`;
  const t0 = sceneT0(c), t1 = sceneT1(c);
  const line = () => { const t = pv.currentTime - S.offset, i = Subs.activeIndex(S.cues, t); $('#clipPvLine').textContent = i >= c.a && i <= c.b && t <= S.cues[i].end ? S.cues[i].text : ''; };
  pv.ontimeupdate = () => { line(); if (pv.currentTime >= t1) stopClipPreview(); };
  pv.currentTime = t0; line();
  pv.play().catch(() => {});
}
$('#clipList').addEventListener('click', e => {
  const b = e.target.closest('.clip-play'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const c = (S.clips || []).find(x => x.key === b.closest('.clip-row').dataset.key); if (c) clipPreview(c);
});
$('#clipPvStop').onclick = stopClipPreview;
$('#dlgClips').addEventListener('close', stopClipPreview);
$('#clipN').addEventListener('input', () => { stopClipPreview(); clearTimeout(S.clipT); S.clipT = setTimeout(() => renderClipList(true), 250); });
$('#clipName').addEventListener('input', () => { renderClipFolder(); clipSummary(); });
$('#clipDeckRoot').addEventListener('input', clipSummary);
// where the video is on your Mac: a folder, or a file path (Finder: ⌥⌘C copies it); remembered per video
function clipPathValue() {
  let v = $('#clipPath').value.trim().replace(/^['"]|['"]$/g, '').replace(/\\ /g, ' ');
  if (v.endsWith('/' + S.videoName) || /\.(mkv|mp4|m4v|webm|mov|avi)$/i.test(v)) v = v.replace(/\/[^/]*$/, '');
  return v.replace(/\/+$/, '');
}
// the commands already shown follow the box as you type
$('#clipPath').addEventListener('input', () => { if (S.clipCmdArgs && !$('#clipCmdBox').hidden) { const a = S.clipCmdArgs; showClipCmd(clipFfmpeg(a.list, a.name, a.want), a.name); } });
$('#clipPath').addEventListener('change', async () => {
  const v = clipPathValue();
  $('#clipPath').value = v;
  S.videoDirs = (await chrome.storage.local.get('videoDirs')).videoDirs || {};
  if (v) S.videoDirs[S.videoName] = v; else delete S.videoDirs[S.videoName];
  await chrome.storage.local.set({ videoDirs: S.videoDirs });
});
$('#dlgClips').addEventListener('change', e => { if (e.target.matches('#clipList input, #clipCards, #clipVideo, #clipHow')) clipSummary(); });
$('#clipAll').onclick = () => { document.querySelectorAll('#clipList input').forEach(x => x.checked = true); clipSummary(); };
$('#clipNone').onclick = () => { document.querySelectorAll('#clipList input').forEach(x => x.checked = false); clipSummary(); };
$('#clipNew').onclick = async () => { const info = await clipInfo(); document.querySelectorAll('#clipList input').forEach(x => x.checked = !info.made[x.dataset.key]); clipSummary(); };
$('#clipPick').onclick = async () => {
  try { S.clipOut = await window.showDirectoryPicker({ id: 'kotoba-clips', mode: 'readwrite' }); await Folders.saveOut(S.clipOut); renderClipFolder(); }
  catch (e) { if (e.name !== 'AbortError') $('#clipMsg').textContent = 'Could not use that folder: ' + e.message; }
};
$('#clipUnpick').onclick = async () => { S.clipOut = null; await Folders.saveOut(null); renderClipFolder(); };
$('#clipGo').onclick = () => { if (S.clipRun) { S.clipRun.stop = true; const st = $('#recStop'); if (S.recording && st) st.click(); $('#clipGo').textContent = 'Stopping…'; return; } makeClips(); };
$('#setOpenImm') && ($('#setOpenImm').onclick = () => { tryCloseSettings(); if (!$('#dlgSettings').open) openImm(); });
$('#setOpenClips') && ($('#setOpenClips').onclick = () => { tryCloseSettings(); if (!$('#dlgSettings').open) openClips(); });

// Only the clip's own stretch of audio is read (never the whole file: a movie's whole track is
// gigabytes once decoded, which is what froze the computer in 0.21–0.22). It's captured from a hidden
// copy of the video at 2× speed; the line cuts come out of that same capture.
async function clipCapture(t0, t1) { return Clipper.recordPCM(S.videoUrl, t0, t1, 2); }
function pcmSlice(cap, t0, a, b) {
  const s0 = Math.max(0, Math.floor((a - t0) * cap.rate)), s1 = Math.min(cap.pcm.length, Math.ceil((b - t0) * cap.rate));
  return Clipper.encodeMp3(cap.pcm.subarray(s0, Math.max(s0 + 1, s1)), cap.rate);
}
// ---- ffmpeg route: a script you paste into Terminal. It finds the video itself (browsers never
// tell a page where a file lives), using the folder you pasted, else Spotlight, else your home folder.
const shq = v => "'" + String(v).replace(/'/g, "'\\''") + "'";
const BURN = { none: 'None', ja: 'Japanese', furi: 'Japanese with furigana', jaEn: 'Japanese + English', furiEn: 'Japanese with furigana + English', en: 'English' };
const burnHas = m => ({ ja: /^(ja|furi)/.test(m), furi: /^furi/.test(m), en: /En$|^en$/.test(m) });
// Japanese line i as display lines of pieces {t, r?} (r = furigana over t)
function rubyLines(i) {
  const un = x => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const pieces = [];
  const ws = wordsFor(i);
  if (ws && ws.length) for (const w of ws) {
    const re = /<ruby>(.*?)<rt>(.*?)<\/rt><\/ruby>|([^<]+)/g; let m; const html = JP.furiganaHTML(w);
    while ((m = re.exec(html))) pieces.push(m[3] != null ? { t: un(m[3]) } : { t: un(m[1]), r: un(m[2]) });
  } else pieces.push({ t: S.cues[i].text });
  const lines = [[]];
  for (const p of pieces) p.t.split('\n').forEach((sg, k) => { if (k) lines.push([]); if (sg) lines[lines.length - 1].push(k || !p.t.includes('\n') ? { ...p, t: sg } : { t: sg }); });
  // a line break the tokenizer swallowed: fall back to the cue's own line breaks
  if (lines.length === 1 && S.cues[i].text.includes('\n')) {
    const want = S.cues[i].text.split('\n').map(l => l.replace(/\s/g, '').length), out = [[]]; let n = 0, li = 0;
    for (const p of lines[0]) { if (n >= want[li] && li < want.length - 1) { out.push([]); li++; n = 0; } out[out.length - 1].push(p); n += p.t.replace(/\s/g, '').length; }
    return out.filter(l => l.length);
  }
  // join neighbouring pieces without furigana into one run
  return lines.filter(l => l.length).map(l => l.reduce((o, p) => { const last = o[o.length - 1]; if (last && !last.r && !p.r) last.t += p.t; else o.push({ ...p }); return o; }, []));
}
// .ass subtitles for a clip, furigana placed over each kanji word (libass has no ruby, so each reading is its own positioned line)
function clipAss(c, mode, W0, H0) {
  const H = 1080, W = Math.round((W0 || 1920) * 1080 / (H0 || 1080)); // a fixed 1080-high canvas keeps positions precise; libass scales it to the video
  const has = burnHas(mode), t0 = sceneT0(c), t1 = sceneT1(c);
  const fs = Math.round(H * 0.062), efs = Math.round(H * 0.045), bottom = Math.round(H * 0.045);
  const tm = s => { const cs = Math.max(0, Math.round(s * 100)); return `${Math.floor(cs / 360000)}:${pad2(Math.floor(cs / 6000) % 60)}:${pad2(Math.floor(cs / 100) % 60)}.${pad2(cs % 100)}`; };
  const ae = s => String(s).replace(/[{}]/g, '').replace(/\\/g, '＼');
  const cw = ch => /[\u0000-ÿ]/.test(ch) ? (ch === ' ' ? 0.3 : 0.56) : /[｡-ﾟ]/.test(ch) ? 0.5 : 1;
  // widths measured with the same font the video will use (Hiragino Sans on a Mac), in ems
  const mc = (clipAss.cv || (clipAss.cv = document.createElement('canvas'))).getContext('2d');
  const FONT = S.assFont || 'Hiragino Sans'; // S.assFont: tests use a font this machine has
  mc.font = `bold 100px "${FONT}","Hiragino Kaku Gothic ProN",sans-serif`;
  const wOf = s => { const m = mc.measureText(s).width / 100; return m > 0 ? m : [...s].reduce((a, ch) => a + cw(ch), 0); };
  const ev = [];
  if (has.ja) for (let i = c.a; i <= c.b; i++) {
    const cue = S.cues[i], a = cue.start + S.offset - t0, b = Math.min(t1, cue.end + S.offset) - t0;
    if (b <= 0 || !cue.text.trim()) continue;
    const enN = has.en ? (enTextFor(i) || '').split('\n').filter(Boolean).length : 0;
    let y = H - bottom - (enN ? efs * 1.3 * enN + efs * 0.3 : 0);
    const lines = rubyLines(i);
    for (let li = lines.length - 1; li >= 0; li--) {
      const line = lines[li], lw = line.reduce((s, p) => s + wOf(p.t), 0);
      const f = Math.round(fs * Math.min(1, (W * 0.94) / Math.max(1, lw * fs))), rf = Math.round(f * 0.5);
      if (!has.furi) ev.push(`Dialogue: 1,${tm(a)},${tm(b)},JA,,0,0,0,,{\\an2\\pos(${Math.round(W / 2)},${Math.round(y)})\\fs${f}}${ae(line.map(p => p.t).join(''))}`);
      else {
        // each piece is placed on its own, so a reading always sits over its kanji whatever the font's widths
        let x = W / 2 - lw * f / 2;
        for (const p of line) {
          const pw = wOf(p.t) * f;
          ev.push(`Dialogue: 1,${tm(a)},${tm(b)},JA,,0,0,0,,{\\an2\\pos(${Math.round(x + pw / 2)},${Math.round(y)})\\fs${f}}${ae(p.t)}`);
          if (p.r) {
            const need = wOf(p.r) * rf, sx = need > pw * 1.15 ? Math.max(55, Math.round(100 * pw * 1.15 / need)) : 100;
            ev.push(`Dialogue: 2,${tm(a)},${tm(b)},RT,,0,0,0,,{\\an2\\pos(${Math.round(x + pw / 2)},${Math.round(y - f * 1.02)})\\fs${rf}\\fscx${sx}}${ae(p.r)}`);
          }
          x += pw;
        }
      }
      y -= f * 1.18 + (has.furi ? rf * 1.05 : 0);
    }
  }
  if (has.en && S.enCues) {
    const sh = enShift();
    for (const e of S.enCues) {
      const a = e.start + sh - t0, b = Math.min(t1, e.end + sh) - t0;
      if (b <= 0 || a >= t1 - t0) continue;
      ev.push(`Dialogue: 0,${tm(Math.max(0, a))},${tm(b)},EN,,0,0,${bottom},,${ae(e.text).replace(/\n/g, '\\N')}`);
    }
  }
  const ol = Math.max(1, Math.round(fs / 13));
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
ScaledBorderAndShadow: yes
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: JA,${FONT},${fs},&H00FFFFFF,&H000000FF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,${ol},0,2,10,10,${bottom},1
Style: RT,${FONT},${Math.round(fs / 2)},&H00FFFFFF,&H000000FF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,${Math.max(1, Math.round(ol * 0.6))},0,2,10,10,0,1
Style: EN,Helvetica,${efs},&H00A8E9FF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,${Math.max(1, Math.round(ol * 0.8))},0,2,20,20,${bottom},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ev.join('\n')}
`;
}
function clipFfmpeg(list, name, want) {
  const dir = safeName(name), vn = S.videoName, a = audioOrdinal();
  const W = video.videoWidth || 1920, H = video.videoHeight || 1080;
  const folder = clipPathValue() || (S.videoDirs || {})[vn] || '';
  const findPat = vn.replace(/([[\]*?\\])/g, '\\$1');
  const L = ['# Kotoba Mine clips. Paste into Terminal (any folder).', '(',
    `VIDEO=${shq(vn)}`,
    folder ? `cd ${shq(folder)} 2>/dev/null` : 'true',
    'if [ ! -f "$VIDEO" ]; then',
    '  F=$(mdfind -name "$VIDEO" 2>/dev/null | awk -F/ -v n="$VIDEO" \'$NF==n\' | head -1)',
    `  [ -n "$F" ] || F=$(find "$HOME" -type f -name ${shq(findPat)} 2>/dev/null | head -1)`,
    '  [ -n "$F" ] || { echo "Could not find $VIDEO. In Kotoba Mine, paste its folder into Video folder and copy the commands again."; exit 1; }',
    '  cd "$(dirname "$F")" || exit 1',
    'fi',
    'echo "Video: $PWD/$VIDEO"',
    `mkdir -p ${shq(dir)} && cd ${shq(dir)} || exit 1`];
  const FF = '"$FFB" -nostdin -hide_banner -loglevel error -y';
  // newer ffmpeg builds print "[mp4] Application provided duration … is invalid" for the subtitle track of every video; the file is fine, so only that line is hidden
  const burnIt = want.video && want.burn !== 'none';
  // Homebrew's plain ffmpeg has no libass (can't burn subtitles); its "ffmpeg-full" does and is used when installed
  L.push('FFB=ffmpeg; for c in /opt/homebrew/opt/ffmpeg-full/bin/ffmpeg /usr/local/opt/ffmpeg-full/bin/ffmpeg; do [ -x "$c" ] && FFB="$c" && break; done',
    'command -v "$FFB" >/dev/null || { echo "ffmpeg is not installed. Install it with: brew install ffmpeg-full"; exit 1; }');
  if (burnIt) L.push('HAS_ASS=0; "$FFB" -hide_banner -filters 2>/dev/null | grep -q " ass " && HAS_ASS=1',
    '[ $HAS_ASS = 1 ] || echo "Your ffmpeg cannot burn subtitles (it was built without libass). Fix: brew install ffmpeg-full, then paste these commands again. For now each video gets a Japanese subtitle track you can turn on instead."');
  const hb = burnHas(want.burn);
  for (const c of list) {
    const t0 = sceneT0(c).toFixed(2), t1 = sceneT1(c).toFixed(2), base = clipBaseFor(name, c), tmp = `km_clip${pad2(c.no)}`;
    const needSrt = want.srt || want.srtEn || (want.video && (want.soft || want.burn !== 'none'));
    if (needSrt) L.push(`cat > ${tmp}.ja.srt <<'KM_SUB_END'`, sceneSrt(c, false).trim(), 'KM_SUB_END');
    const enSrt = S.enCues ? sceneSrt(c, true).trim() : ''; // English track beside the Japanese one (0.33.5)
    if (enSrt && needSrt) L.push(`cat > ${tmp}.en.srt <<'KM_SUB_END'`, enSrt, 'KM_SUB_END');
    if (want.video && want.burn !== 'none') L.push(`cat > ${tmp}.ass <<'KM_SUB_END'`, clipAss(c, want.burn, W, H).trim(), 'KM_SUB_END');
    const skip = f => want.replace ? '' : `if [ -s ${shq(f)} ]; then echo ${shq(f + ' is already there, kept')}; else `, fi = want.replace ? '' : '; fi';
    if (want.audio) L.push(`${skip(base + '.mp3')}echo ${shq(clipLabel(c) + ' audio')}; ${FF} -ss ${t0} -to ${t1} -i "../$VIDEO" -map 0:a:${a} -vn -c:a libmp3lame -q:a 4 ${shq(base + '.mp3')}${fi}`);
    if (want.video) {
      const vf = [];
      if (+want.size && +want.size < H) vf.push(`scale=-2:${+want.size}`);
      if (want.burn !== 'none') vf.push(`ass=${tmp}.ass`);
      const vcmd = (vf, soft) => `${FF} -ss ${t0} -to ${t1} -i "../$VIDEO" ${soft ? `-i ${tmp}.ja.srt ${enSrt ? `-i ${tmp}.en.srt ` : ''}` : ''}-map 0:v:0 -map 0:a:${a} ${soft ? `-map 1:0 ${enSrt ? '-map 2:0 ' : ''}-c:s mov_text -metadata:s:s:0 language=jpn -metadata:s:s:0 title=Japanese -metadata:s:s:0 handler_name=Japanese -disposition:s:0 default ${enSrt ? '-metadata:s:s:1 language=eng -metadata:s:s:1 title=English -metadata:s:s:1 handler_name=English -disposition:s:1 0 ' : ''}` : ''}${vf.length ? `-vf "${vf.join(',')}" ` : ''}-c:v libx264 -preset veryfast -crf 21 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart ${shq(base + '.mp4')} 2>&1 | { grep -v 'Application provided duration' || true; }`;
      const run = want.burn === 'none' ? vcmd(vf, want.soft)
        : `if [ $HAS_ASS = 1 ]; then ${vcmd(vf, want.soft)}; else ${vcmd(vf.filter(x => !/^ass=/.test(x)), true)}; fi`; // no libass: subtitle track instead
      L.push(`${skip(base + '.mp4')}echo ${shq(clipLabel(c) + ' video')}; ${run}${fi}`);
    }
    if (enSrt && want.srtEn) L.push(want.replace ? `cp ${tmp}.en.srt ${shq(base + '.en.srt')}` : `[ -e ${shq(base + '.en.srt')} ] || cp ${tmp}.en.srt ${shq(base + '.en.srt')}`);
    if (want.srt) L.push(want.replace ? `mv ${tmp}.ja.srt ${shq(base + '.ja.srt')}` : `[ -e ${shq(base + '.ja.srt')} ] || mv ${tmp}.ja.srt ${shq(base + '.ja.srt')}`);
    L.push(`rm -f ${tmp}.ja.srt ${tmp}.en.srt ${tmp}.ass`);
  }
  L.push(`echo ${shq(`Done: ${list.length} clip${list.length === 1 ? '' : 's'}`)} "in $PWD"`, 'if [ "$(uname)" = Darwin ]; then open .; fi', ')');
  return L.join('\n') + '\n';
}
function showClipCmd(cmd, name) {
  $('#clipCmd').value = cmd; $('#clipCmdBox').hidden = false;
  $('#clipCmdCopy').onclick = () => navigator.clipboard.writeText($('#clipCmd').value).then(() => toast('ffmpeg commands copied. Paste them into Terminal.', 'ok', 4000));
  $('#clipCmdSave').onclick = () => download(new Blob([$('#clipCmd').value], { type: 'text/x-shellscript' }), safeName(name) + ' clips.sh');
}
// Lines already carded in a deck (any Kotoba Mine clip or listening-cloze note), as plain text → count
const plainLine = h => String(h || '').replace(/\{\{c\d+::([\s\S]*?)(?:::[^}]*)?\}\}/g, '$1').replace(/<rt>[\s\S]*?<\/rt>/g, '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '').replace(/\s+/g, '');
async function clipExisting(deck) {
  const q = '"deck:' + deck.replace(/["\\]/g, '\\$&').replace(/[*_]/g, '\\$&') + '"';
  const ids = await Anki.invoke('findNotes', { query: q });
  const have = new Map();
  if (!ids.length) return have;
  const info = await Anki.invoke('notesInfo', { notes: ids });
  for (const n of info) { const f = n.fields || {}; const t = plainLine((f.Sentence && f.Sentence.value) || (f.Text && f.Text.value)); if (t) have.set(t, (have.get(t) || 0) + 1); }
  return have;
}
async function clipExists(run, name) {
  if (!run.dir) return false;
  try { await run.dir.getFileHandle(name); return true; } catch { return false; }
}
async function clipWrite(run, name, blob) {
  if (!run.dir) { download(blob, name); await sleep(300); return; }
  const fh = await run.dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable(); await w.write(blob); await w.close();
}
async function clipBreakdowns(run, lines, msg) {
  const todo = lines.filter(i => !S.aiCache.has(S.cues[i].text));
  let next = 0, done = lines.length - todo.length, failed = 0;
  const worker = async () => {
    while (!run.stop && !run.aiDead && next < todo.length) {
      const i = todo[next++];
      try { await Promise.race([getBreakdown(i), new Promise((_, rej) => setTimeout(() => rej(new Error('timed out')), 90000))]); done++; markTranscriptBd(i); }
      catch (e) { failed++; if (e.needsConnect || (failed >= 3 && done === lines.length - todo.length)) { run.aiDead = e.message || 'AI not answering'; } }
      msg(`breakdowns ${done}/${lines.length}`);
    }
  };
  await Promise.all([worker(), worker()]);
}
async function makeClips() {
  stopClipPreview();
  const s = S.settings, list = clipPicked();
  const want = { cards: $('#clipCards').checked, bd: $('#clipCards').checked && $('#clipBd').checked && s.aiMode !== 'off', audio: $('#clipAudio').checked,
    words: $('#clipWords').checked, wordType: $('#clipWordType').value || 'word',
    video: $('#clipVideo').checked, burn: S.enCues ? $('#clipBurn').value : $('#clipBurn').value.replace(/En$/, '').replace(/^en$/, 'none'), size: $('#clipSize').value, soft: $('#clipSoft').checked, srt: $('#clipSrt').checked, srtEn: !!S.enCues && $('#clipSrtEn').checked, replace: $('#clipReplace').checked };
  const msg = (m, frac) => { $('#clipMsg').textContent = m; if (S.clipRun && S.clipRun.job) S.clipRun.job.update(m, frac); };
  if (!list.length) { msg('Pick at least one clip.'); return; }
  if (!want.cards && !want.words && !want.audio && !want.video && !want.srt && !want.srtEn) { msg('Pick something to make: cards, audio or video.'); return; }
  if (want.words && !S.mine) { analyzeEpisode(); if (!S.mine) { msg('Sync Migaku (or Anki) first, so I know which words are new.'); return; } }
  const name = $('#clipName').value.trim() || clipEpName(), n = +$('#clipN').value || s.clipLines;
  const root = $('#clipDeckRoot').value.trim() || `${s.deck}::Clips`;
  const viaFF = $('#clipHow').value === 'ffmpeg';
  if (viaFF && (want.audio || want.video || want.srt || want.srtEn)) {
    S.clipCmdArgs = { list, name, want: { ...want } };
    const cmd = clipFfmpeg(list, name, want);
    navigator.clipboard.writeText(cmd).catch(() => {});
    showClipCmd(cmd, name);
    if (!want.cards && !want.words) { msg(`ffmpeg commands for ${list.length} clip${list.length === 1 ? '' : 's'} copied. Paste them into Terminal (or Save as .sh).`); return; }
    want.audio = want.video = want.srt = want.srtEn = false; // the script makes the files; here we only make cards
    want.ff = true;
  }
  const run = S.clipRun = { stop: false, dir: null, aiDead: '' };
  // the folder first, while the click still counts as your permission
  if (S.clipOut && (want.audio || want.video || want.srt || want.srtEn)) {
    try {
      let p = await S.clipOut.queryPermission({ mode: 'readwrite' });
      if (p !== 'granted') p = await S.clipOut.requestPermission({ mode: 'readwrite' });
      if (p !== 'granted') throw new Error('permission not given');
      run.dir = await S.clipOut.getDirectoryHandle(safeName(name), { create: true });
    } catch (e) { S.clipRun = null; msg(`Can't write to ${S.clipOut.name} (${e.message}). Choose the folder again, or × to use Downloads.`); return; }
  }
  $('#clipGo').textContent = 'Stop'; $('#clipCancel').hidden = true;
  run.job = Jobs.start('Clips · ' + name, { msg: 'Starting…', show: () => $('#dlgClips').showModal(), stop: () => { run.stop = true; const st = $('#recStop'); if (S.recording && st) st.click(); $('#clipGo').textContent = 'Stopping…'; } });
  const stats = { clips: 0, cards: 0, failed: 0, files: 0, i1: 0, dupCards: 0, dupFiles: 0, words: 0, wordDup: 0 };
  // each clip's new words, worked out now (making cards re-analyses the episode as it goes); a word new in clip 1 isn't carded again in clip 3
  const clipNewWords = new Map();
  if (want.words && S.mine) { const seen = new Set(); for (const c of list) { const todo = []; for (const i of c.lines) { const ml = S.mine.lines[i]; if (ml) for (const [key, idx] of ml.unk) if (!seen.has(key)) { seen.add(key); todo.push({ i, idx }); } } clipNewWords.set(c.key, todo); } }
  const errs = [];
  try {
    if (want.cards) { await Anki.ensureModel('clip'); if (S.mine) await Anki.ensureModel('listenCloze'); }
    if (want.words) await Anki.ensureModel(want.wordType);
    const info = await clipInfo();
    const tags = [...(s.tags || '').split(/\s+/).filter(Boolean), 'km-clip', 'clip::' + sceneTagSlug(name)];
    for (const c of list) {
      if (run.stop) break;
      const row = document.querySelector(`#clipList .clip-row[data-key="${c.key}"]`);
      document.querySelectorAll('#clipList .clip-row.run').forEach(r => r.classList.remove('run'));
      if (row) { row.classList.add('run'); row.scrollIntoView({ block: 'nearest' }); }
      const ci = list.indexOf(c), tag = `${clipLabel(c)} (${ci + 1} of ${list.length})`, fr = x => (ci + x) / list.length;
      const t0 = sceneT0(c), t1 = sceneT1(c), base = clipBaseFor(name, c);
      const prev = info.made[c.key] || {}, prevFiles = new Set(prev.files || []);
      // already there? Anki: lines already carded in this clip's deck. Files: in the folder (or made before, for Downloads)
      const deck = clipDeckFor(root, name, c);
      let have = new Map();
      if (want.cards) { try { have = await clipExisting(deck); } catch (e) { console.warn('dup check', e); } }
      const todoLines = c.lines.filter(i => { const t = plainLine(cardLineHTML(i, null, '')); if (have.get(t) > 0) { have.set(t, have.get(t) - 1); return false; } return true; });
      stats.dupCards += c.lines.length - (want.cards ? todoLines.length : c.lines.length);
      const fileThere = async f => !want.replace && (run.dir ? await clipExists(run, f) : prevFiles.has(f));
      const doAudio = want.audio && !(await fileThere(base + '.mp3')), doSrt = want.srt && !(await fileThere(base + '.ja.srt')), doSrtEn = want.srtEn && !(await fileThere(base + '.en.srt'));
      const doVideo = want.video && !(await fileThere(base + '.mp4')) && !(await fileThere(base + '.webm'));
      stats.dupFiles += (want.audio && !doAudio) + (want.srt && !doSrt) + (want.srtEn && !doSrtEn) + (want.video && !doVideo);
      const doCards = want.cards && todoLines.length > 0;
      // the clip's new words, each as a word card in "<clip deck> · Words" (first, so the clip's own i+1 card doesn't count as a duplicate)
      if (want.words) {
        const wdeck = clipWordDeckFor(root, name, c), todo = clipNewWords.get(c.key) || [];
        if (todo.length) await Anki.ensureDeck(wdeck);
        for (let k = 0; k < todo.length && !run.stop; k++) {
          const { i, idx } = todo[k], w = (wordsFor(i) || [])[idx]; if (!w) continue;
          msg(`${tag}: word card ${k + 1} of ${todo.length} (${w.base})…`, fr(0.02));
          for (let t = 0; cardBusy && t < 900; t++) await sleep(200); // a card still being made (max 3 min)
          cardBusy = false;
          const r = await Promise.race([
            makeCard({ cue: i, idx, w }, false, { types: [want.wordType], decks: { [want.wordType]: wdeck } }, { batch: true, tags: [...tags, 'km-clip-word'] }).catch(e => ({ err: e.message })),
            sleep(150000).then(() => ({ err: `${w.base}: took over 2.5 minutes, skipped` }))]);
          if (r && r.ok) stats.words++; else if (r && r.dup) stats.wordDup++; else { stats.failed++; if (r && r.err) errs.push(Anki.explainError(String(r.err))); }
        }
      }
      let clipMp3 = null, cap = null;
      if (doAudio || doCards) { msg(`${tag}: reading its audio…`, fr(0)); cap = await clipCapture(t0, t1); clipMp3 = Clipper.encodeMp3(cap.pcm, cap.rate); }
      const record = { at: Date.now(), n, deck: prev.deck, cards: prev.cards || 0, files: [...prevFiles], label: clipLabel(c), custom: !!c.custom, a: c.a, b: c.b, t0: S.cues[c.a].start, t1: S.cues[c.b].end, first: S.cues[c.a].text.replace(/\n/g, ' '), base, thumb: prev.thumb };
      if (!record.thumb) record.thumb = await clipThumbHere(c.a).catch(() => null); // the Clips tab's picture
      if (doCards) {
        if (want.bd && !run.aiDead) await clipBreakdowns(run, c.lines, m => msg(`${tag}: ${m}`, fr(0.05)));
        if (run.stop) break;
        if (s.autoFixReadings !== false) for (const i of todoLines) { const bd = S.aiCache.get(S.cues[i].text); if (bd) await saveLineFixes(i, cardReadingFixes(i, bd, null, null)); }
        await Anki.ensureDeck(deck);
        const stamp = Date.now(), clipFile = `kotobamine_clip_${stamp}.mp3`;
        await Anki.storeMedia(clipFile, await blobToB64(clipMp3));
        const ctxHTML = k => c.lines.map(j => `<div${j === k ? ' class="km-clip-cur"' : ''}>${cardLineHTML(j, null, '')}</div>`).join('');
        let made = 0;
        for (let k = 0; k < c.lines.length && !run.stop; k++) {
          const i = c.lines[k], cue = S.cues[i];
          if (!todoLines.includes(i)) continue; // already in Anki
          msg(`${tag}: card ${k + 1} of ${c.lines.length}…`, fr(0.1 + 0.6 * k / c.lines.length));
          // i+1 line (one unknown word): a listening cloze card on that word, with the clip on the back
          const ml = S.mine && S.mine.lines[i];
          if (ml && ml.unk.size === 1) {
            const idx = [...ml.unk.values()][0], w = (wordsFor(i) || [])[idx];
            if (w) {
              while (cardBusy) await sleep(200);
              const r = await makeCard({ cue: i, idx, w }, false, { types: ['listenCloze'], decks: { listenCloze: deck } },
                { batch: true, force: true, tags: [...tags, 'km-clip-i1'], extra: { ClipContext: ctxHTML(i), ClipAudio: audioButton(clipFile, `Whole ${clipLabel(c).replace(/^Clip/, 'clip')}`), Source: esc(`${name} · ${clipLabel(c)} · line ${k + 1}/${c.lines.length}`) } });
              if (r && r.ok) { made++; stats.cards++; stats.i1++; continue; }
              console.warn('i+1 listening cloze failed, making a clip card instead', r && r.err);
            }
          }
          try {
            const bd = S.aiCache.get(cue.text) || null;
            if (bd && s.aiMode !== 'off') await withTimeout(AI.fillGrammar(bd, cue.text), 60000);
            const a = cueStartVideo(cue) - (+s.padBefore), b = cue.end + S.offset + (+s.padAfter);
            const f = `kotobamine_clip_${stamp}_${pad2(k + 1)}`;
            const pic = await frameAt((cueStartVideo(cue) + cue.end + S.offset) / 2).catch(() => null);
            if (pic) await Anki.storeMedia(f + '.jpg', await blobToB64(pic));
            await Anki.storeMedia(f + '.mp3', await blobToB64(pcmSlice(cap, t0, a, b)));
            const line = cardLineHTML(i, null, '');
            const fields = {
              Text: line, Sentence: line, SentenceFront: line,
              SentenceEN: esc((bd && bd.translation) || enTextFor(i) || ''),
              Breakdown: breakdownHTML(bd, null),
              Picture: pic ? `<img src="${f}.jpg">` : '', Audio: `[sound:${f}.mp3]`,
              ClipContext: ctxHTML(i), ClipAudio: audioButton(clipFile, `Whole ${clipLabel(c).replace(/^Clip/, 'clip')}`),
              Source: esc(`${name} · ${clipLabel(c)} · line ${k + 1}/${c.lines.length}`), Timestamp: fmt(cue.start)
            };
            await Anki.addNote(deck, Anki.fieldsFor('clip', fields), tags, 'clip');
            made++; stats.cards++;
          } catch (e) { stats.failed++; errs.push(Anki.explainError(e.message)); console.error('clip card', i, e); if (/reach Anki/.test(e.message)) { run.stop = true; } }
        }
        record.deck = deck; record.cards += made;
        logStat('cards', made);
      }
      if (run.stop) break;
      const saved = f => { if (!record.files.includes(f)) record.files.push(f); stats.files++; };
      if (doAudio) { msg(`${tag}: saving audio…`); await clipWrite(run, base + '.mp3', clipMp3); saved(base + '.mp3'); }
      if (doSrt) { await clipWrite(run, base + '.ja.srt', new Blob([sceneSrt(c, false)], { type: 'text/plain' })); saved(base + '.ja.srt'); }
      if (doSrtEn) { const en = sceneSrt(c, true); if (en.trim()) { await clipWrite(run, base + '.en.srt', new Blob([en], { type: 'text/plain' })); saved(base + '.en.srt'); } }
      if (doVideo) {
        msg(`${tag}: recording the video in real time…`, fr(0.75));
        const r = await recordScene(c, { burn: want.burn }, m => msg(`${tag}: ${m}`, fr(0.75)));
        if (r) { await clipWrite(run, base + '.' + r.ext, r.blob); saved(base + '.' + r.ext); }
      }
      if (run.stop) break;
      info.made[c.key] = record; stats.clips++; S.clipMade = info.made;
      await Library.update(S.subName, { clips: { name, n, made: info.made, video: S.videoName } });
      if (row && !row.querySelector('.clip-made')) row.lastElementChild.insertAdjacentHTML('afterbegin', '<span class="clip-made">✓ made</span> ');
      if (row) row.querySelector('input').checked = false;
    }
    const where = run.dir ? `${S.clipOut.name}/${run.dir.name}` : 'Downloads';
    const parts = [`${stats.clips} clip${stats.clips === 1 ? '' : 's'} done`];
    if (want.cards) parts.push(`${stats.cards} cards${stats.i1 ? ` (${stats.i1} i+1 as listening cloze)` : ''} in ${root}::${name.replace(/::+/g, ' - ')}`);
    if (want.words) parts.push(`${stats.words} word card${stats.words === 1 ? '' : 's'} in the “· Words” decks${stats.wordDup ? ` (${stats.wordDup} word${stats.wordDup === 1 ? ' already had' : 's already had'} a card, skipped)` : ''}`);
    if (stats.dupCards) parts.push(`${stats.dupCards} line${stats.dupCards === 1 ? ' was' : 's were'} already in Anki (skipped)`);
    if (stats.dupFiles) parts.push(`${stats.dupFiles} file${stats.dupFiles === 1 ? '' : 's'} already there (kept)`);
    if (want.ff) parts.push('files: paste the ffmpeg commands in Terminal');
    if (stats.files) parts.push(`${stats.files} file${stats.files === 1 ? "" : "s"} in ${where}`);
    if (stats.failed) parts.push(`${stats.failed} cards failed (${[...new Set(errs)].slice(0, 2).join('; ')})`);
    if (run.aiDead) parts.push(`no AI breakdowns after it stopped answering: ${run.aiDead}`);
    msg((run.stop ? 'Stopped. ' : '') + parts.join(' · ') + '.');
    run.job.done((run.stop ? 'Stopped. ' : '') + parts.join(' · '), stats.failed || run.stop ? 'warn' : 'ok',
      (want.cards && stats.cards) || stats.words ? [['Open in Anki', () => Anki.guiBrowse(`tag:"clip::${sceneTagSlug(name)}"`)]] : []);
  } catch (e) {
    msg('Stopped: ' + (/decode/i.test(e.message) ? e.message + ' (Chrome can\'t decode this audio)' : Anki.explainError(e.message)));
    run.job.done($('#clipMsg').textContent, 'err');
    console.error(e);
  } finally {
    if (run.job && !run.job.finished) run.job.done($('#clipMsg').textContent, 'warn');
    $('#clipCancel').hidden = false;
    document.querySelectorAll('#clipList .clip-row.run').forEach(r => r.classList.remove('run'));
    S.clipRun = null; clipSummary();
    if (S.tab === 'clips') renderClipsTab();
  }
}

// ---------- hotkeys ----------
function keyName(k) { if (!k) return ''; const A = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }; return k === ' ' ? 'Space' : A[k] || (k.length === 1 ? (k === k.toUpperCase() && /[A-Z]/.test(k) ? 'Shift+' + k : k.toUpperCase()) : k); }
document.addEventListener('keydown', e => {
  if (e.target.closest('input,select,textarea,dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
  const hk = S.settings.hotkeys;
  const k = e.key;
  const is = name => hk[name] === k;
  const hoverOrActive = () => S.hover || null;
  let handled = true;
  if (is('help')) openKeys();
  else if (is('playWord')) { if (S.popupWord) playWordAudio(S.popupWord.info, true); else toast('Hover over a word first.'); }
  else if (is('chooseCard')) openCardChooser(hoverOrActive());
  else if (is('undoCard')) undoLastCard();
  else if (is('markKnown')) markWord(hoverOrActive(), 'KNOWN');
  else if (is('markIgnore')) markWord(hoverOrActive(), 'IGNORED');
  else if (is('queue')) queueAdd(hoverOrActive());
  else if (is('shadow')) { toggleShadow(); if (S.scene) renderSceneBar(); }
  else if (is('fullscreen')) toggleFullscreen();
  else if (is('toggleBar')) { S.settings.hideBar = !S.settings.hideBar; saveSettings(); }
  else if (is('listenMode')) { const o = ['normal', 'prime', 'primePlus']; setListenMode(o[(o.indexOf(S.settings.listenMode) + 1) % 3], true); }
  else if (is('sceneStart')) sceneMark('a');
  else if (is('sceneEnd')) sceneMark('b');
  else if (is('card')) makeCard(hoverOrActive(), !!S.settings.chooseCtx); // 0.32.3: Shift+Q gone, context is a saved default
  else if (is('breakdown') || ((k === 'b' || k === 'B') && !Object.values(hk).includes(k))) toggleBreakdown(); // B always works too, unless you gave it to something else
  else if (is('quickTr')) quickLine(hoverOrActive());
  else if (is('autoTr')) setAutoTr(!S.settings.autoTr);
  else if (is('transcript')) toggleTranscript();
  else if (is('mine')) showTab(S.tab === 'mine' ? 'transcript' : 'mine');
  else if (is('japanese')) cycleJa();
  else if (is('english')) { const o = ['show', 'blur', 'hide']; S.settings.subEn = o[(o.indexOf(S.settings.subEn) + 1) % 3]; saveSettings(); toast('English subtitles: ' + S.settings.subEn, '', 1500); }
  else if (is('level')) showTab(S.tab === 'level' ? 'transcript' : 'level');
  else if (is('playPause') && S.shadow && S.shadowBusy) { if (!e.repeat) shadowPress(); } // holding it down is one press
  else if (is('playPause')) video.paused ? video.play() : video.pause();
  else if (is('prevLine')) { const i = Subs.activeIndex(S.cues, subTime() - 0.3); seekCue(activeCue() >= 0 ? Math.max(0, activeCue() - 1) : i); }
  else if (is('nextLine')) { const i = Subs.activeIndex(S.cues, subTime()); seekCue(i + 1); }
  else if (is('stopAtEnd')) stopAtLineEnd();
  else if (is('skipSilence')) setSkipSilence(!S.settings.skipSilence, true);
  else if (is('minePause')) setMinePause(!S.settings.minePause, true);
  else if (is('replay') && S.shadowWait && S.shadowDone != null) playLineOnce(S.shadowDone);
  else if (is('replay')) { const i = activeCue() >= 0 ? activeCue() : S.lastActive >= 0 ? S.lastActive : Subs.activeIndex(S.cues, subTime()); seekCue(i); }
  else if (is('back5')) video.currentTime = Math.max(0, video.currentTime - 5);
  else if (is('fwd5')) video.currentTime += 5;
  else if (is('offMinus')) nudge(-0.1);
  else if (is('offPlus')) nudge(0.1);
  else if (is('autoPause')) { S.settings.autoPause = !S.settings.autoPause; saveSettings(); toast('Auto-pause ' + (S.settings.autoPause ? 'on' : 'off'), '', 1500); }
  else handled = false;
  if (handled) e.preventDefault();
});
video.addEventListener('click', () => { if (S.swallowClick) { S.swallowClick = false; return; } if (shadowPress()) return; video.paused ? video.play() : video.pause(); });
document.addEventListener('click', () => setTimeout(() => { S.swallowClick = false; }, 0));

// ---------- hotkey quick menu (?) ----------
function renderKeys(flash) {
  const hk = S.settings.hotkeys;
  $('#keysList').innerHTML = HOTKEY_GROUPS.map(([g, names]) => `<h3>${g}</h3>` + names.map(n =>
    `<div class="hk${flash === n ? ' flash' : ''}"><span>${esc(HOTKEY_LABELS[n])}</span><button type="button" class="key" data-k="${n}">${esc(keyName(hk[n]))}</button></div>`).join('')).join('');
}
function openKeys() { $('#keysMsg').textContent = ''; renderKeys(); $('#dlgKeys').showModal(); }
let keyWait = null;
$('#keysList').addEventListener('click', e => {
  const b = e.target.closest('button.key'); if (!b) return;
  document.querySelectorAll('#keysList button.key.wait').forEach(x => { x.classList.remove('wait'); x.textContent = keyName(S.settings.hotkeys[x.dataset.k]); });
  keyWait = b.dataset.k; b.classList.add('wait'); b.textContent = 'Press a key…';
});
$('#dlgKeys').addEventListener('keydown', e => {
  if (!keyWait) return;
  if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
  e.preventDefault(); e.stopPropagation();
  const name = keyWait; keyWait = null;
  if (e.key === 'Escape') { renderKeys(); return; }
  const hk = S.settings.hotkeys, old = hk[name];
  const clash = Object.keys(hk).find(n => n !== name && hk[n] === e.key);
  hk[name] = e.key;
  if (clash) hk[clash] = old;
  saveSettings(); renderKeys(name);
  $('#keysMsg').textContent = clash ? `${keyName(e.key)} was used for "${HOTKEY_LABELS[clash]}", so the two keys were swapped (that one is now ${keyName(old)}).` : `${HOTKEY_LABELS[name]}: ${keyName(e.key)}`;
}, true);
$('#keysReset').onclick = () => { S.settings.hotkeys = { ...DEFAULTS.hotkeys }; saveSettings(); renderKeys(); $('#keysMsg').textContent = 'All hotkeys reset.'; };
$('#dlgKeys').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#dlgKeys').addEventListener('cancel', e => { if (keyWait) e.preventDefault(); });
$('#dlgKeys').addEventListener('close', () => { keyWait = null; });

// ---------- settings dialog ----------
const form = $('#settingsForm');
$('#cardTypeList').innerHTML = Object.entries(Anki.TYPES).filter(([, T]) => !T.hidden).map(([id, T]) =>
  `<div class="ct-row"><label class="chk"><input type="checkbox" name="ct_${id}"> ${esc(T.label)}</label>
   <input name="ctDeck_${id}" placeholder="${esc(T.deck ? 'Deck::' + T.deck : 'Deck')}" title="Deck for this type. Empty = your deck${T.deck ? '::' + esc(T.deck) : ''}"></div>`).join('');
$('#btnSettings').onclick = () => {
  fillModelSelect(); loadApiModels();
  for (const el of form.elements) {
    if (!el.name || !(el.name in S.settings)) continue;
    if (el.type === 'checkbox') el.checked = !!S.settings[el.name]; else el.value = S.settings[el.name];
  }
  form.elements._jpOff.value = S.offset; form.elements._enOff.value = enShift();
  $('#setMatch').hidden = !(S.enCues && S.enCues.length);
  const list = $('#hotkeyList'); list.innerHTML = '';
  for (const [name, label] of Object.entries(HOTKEY_LABELS)) {
    if (name === 'pitchQuiz' && !PITCH_TRAINING) continue; // 0.31.10: removed feature has no key; it used to crash this list
    const row = document.createElement('div'); row.className = 'hk';
    const inp = document.createElement('input'); inp.readOnly = true; inp.dataset.hk = name; inp.dataset.key = S.settings.hotkeys[name]; inp.value = keyName(S.settings.hotkeys[name]);
    inp.addEventListener('keydown', ev => { ev.preventDefault(); ev.stopPropagation(); if (['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'Escape'].includes(ev.key)) return; inp.dataset.key = ev.key; inp.value = keyName(ev.key); });
    row.append(Object.assign(document.createElement('span'), { textContent: label }), inp);
    list.appendChild(row);
  }
  $('#settingsDirty').hidden = true;
  previewSnap();
  meanHint();
  $('#dlgSettings').showModal();
  setTab(S.setTab || 'Player');
  settingsSnap = formState();
};
// Clicking outside the dialog or pressing Escape closes it; asks first if something changed
let settingsSnap = '';
function formState() {
  return JSON.stringify([[...form.elements].filter(el => el.name).map(el => el.type === 'checkbox' ? el.checked : el.value),
    [...form.querySelectorAll('[data-hk]')].map(i => i.dataset.key)]);
}
function tryCloseSettings() {
  const dlg = $('#dlgSettings');
  if (formState() === settingsSnap) { dlg.close('cancel'); return; }
  $('#settingsDirty').hidden = false;
  $('#settingsDirty').scrollIntoView({ block: 'nearest' });
}
$('#dlgSettings').addEventListener('cancel', e => { e.preventDefault(); tryCloseSettings(); });
for (const id of ['#dlgSettings', '#dlgDicts']) {
  $(id).addEventListener('mousedown', e => {
    if (e.target !== e.currentTarget) return; // only the backdrop, not the content
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return;
    id === '#dlgSettings' ? tryCloseSettings() : e.currentTarget.close('close');
  });
}
$('#settingsDirty').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  e.preventDefault();
  if (b.dataset.d === 'keep') { $('#settingsDirty').hidden = true; return; }
  $('#dlgSettings').close(b.dataset.d === 'save' ? 'save' : 'cancel');
});
$('#dlgSettings').addEventListener('close', () => {
  if ($('#dlgSettings').returnValue !== 'save') return;
  for (const el of form.elements) {
    if (!el.name || !(el.name in DEFAULTS)) continue;
    S.settings[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value.trim();
  }
  if (!S.settings.apiModel || S.settings.apiModel === '__other') S.settings.apiModel = DEFAULTS.apiModel;
  form.querySelectorAll('[data-hk]').forEach(inp => S.settings.hotkeys[inp.dataset.hk] = inp.dataset.key);
  const jo = +form.elements._jpOff.value || 0, eo = +form.elements._enOff.value || 0;
  if (Math.abs(jo - S.offset) > 0.001) nudge(jo - S.offset);
  if (Math.abs(eo - enShift()) > 0.001) setEnShift(eo);
  if (S.prime) endPrime(false);
  saveSettings();
  if (S.speakerNames && S.speakerNames.length) setSpeakerMode(speakerPref(), false); // also re-applies "Two speakers in one line"
  S.words.clear(); if (S.cues.length) { analyzeEpisode(); renderTranscript(); }
  toast('Settings saved', 'ok', 1500);
});

// ---------- Settings: tabs, search, live preview ----------
const SET_ORDER = ['Player', 'Subtitles', 'Cards', 'Clips', 'AI', 'Migaku / Anki', 'Dictionaries', 'Hotkeys'];
(() => {
  const fs = [...form.querySelectorAll(':scope > fieldset')];
  fs.sort((a, b) => SET_ORDER.indexOf(a.querySelector('legend').textContent) - SET_ORDER.indexOf(b.querySelector('legend').textContent));
  const anchor = $('#setNoHits');
  for (const f of fs.reverse()) anchor.after(f);
  $('#setTabs').innerHTML = SET_ORDER.map(n => `<button type="button" class="set-tab" data-tab="${esc(n)}">${esc(n)}</button>`).join('');
})();
function setTab(name) {
  S.setTab = name;
  $('#setSearch').value = '';
  form.querySelectorAll(':scope > fieldset').forEach(f => { f.hidden = f.querySelector('legend').textContent !== name; f.querySelectorAll('.set-hide').forEach(x => x.classList.remove('set-hide')); });
  document.querySelectorAll('.set-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  $('#setNoHits').hidden = true;
  $('#dlgSettings').classList.toggle('preview', name === 'Subtitles');
}
$('#setTabs').onclick = e => { const b = e.target.closest('.set-tab'); if (b) setTab(b.dataset.tab); };
$('#setSearch').addEventListener('input', () => {
  const q = $('#setSearch').value.trim().toLowerCase();
  if (!q) { setTab(S.setTab || 'Player'); return; }
  document.querySelectorAll('.set-tab').forEach(b => b.classList.remove('on'));
  let hits = 0;
  form.querySelectorAll(':scope > fieldset').forEach(f => {
    let any = false;
    f.querySelectorAll('label, .ct-box, .hk, button.btn, .row').forEach(el => {
      if (el.closest('.row') && el.matches('label')) return; // rows are judged as a whole
      const ok = el.textContent.toLowerCase().includes(q) || [...el.querySelectorAll('option')].some(o => o.textContent.toLowerCase().includes(q));
      el.classList.toggle('set-hide', !ok); if (ok) any = true;
    });
    if (f.querySelector('legend').textContent.toLowerCase().includes(q)) { any = true; f.querySelectorAll('.set-hide').forEach(x => x.classList.remove('set-hide')); }
    f.hidden = !any; if (any) hits++;
  });
  $('#setNoHits').hidden = hits > 0;
  $('#dlgSettings').classList.remove('preview');
});
// live preview of how subtitles look; Cancel restores
const PREVIEW = ['subSize', 'subEnSize', 'subBottom', 'subJa', 'subEn', 'subEnPos', 'enMix', 'enMixFuri', 'subShadow', 'subBox', 'pitchColors', 'furigana', 'hideBar', 'bdDisplay'];
function previewSnap() { S.prevSnap = { s: Object.fromEntries(PREVIEW.map(k => [k, S.settings[k]])), off: S.offset, en: enShift() }; }
form.addEventListener('input', e => {
  const el = e.target; if (!el.name) return;
  if (PREVIEW.includes(el.name)) { S.settings[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value; applySettings(); }
  else if (el.name === '_jpOff' && el.value !== '') { S.offset = Math.round(+el.value * 10) / 10; showOffset(); }
  else if (el.name === '_enOff' && el.value !== '') { S.enOffset = Math.round(+el.value * 10) / 10; S.lastEn = -2; renderEnglish(true); }
});
$('#dlgSettings').addEventListener('close', () => {
  const P = S.prevSnap; S.prevSnap = null;
  if (!P || $('#dlgSettings').returnValue === 'save') return;
  Object.assign(S.settings, P.s); applySettings();
  S.offset = P.off; showOffset(); S.enOffset = P.en; S.lastEn = -2; renderEnglish(true);
});

// ---------- breakdown as a window in the middle (or the side panel) ----------
function placeBreakdown() {
  const modal = S.settings.bdDisplay !== 'side', bd = $('#breakdown');
  document.body.classList.toggle('bd-modal', modal);
  if (modal && bd.parentElement !== document.body) document.body.appendChild(bd);
  if (!modal && bd.parentElement !== $('#side')) $('#side').appendChild(bd);
}
$('#bdBackdrop').addEventListener('mousedown', () => setBd(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('bd-modal') && !$('#breakdown').hidden && $('#popup').hidden && !document.querySelector('dialog[open]')) setBd(false); });

// ---------- status chip: Anki / AI / Migaku ----------
const STATUS = { anki: { s: 'wait', t: 'Checking…' }, ai: { s: 'wait', t: 'Checking…' }, migaku: { s: 'wait', t: 'Checking…' }, dict: { s: 'wait', t: 'Checking…' } };
function setStatus(k, s, t) { STATUS[k] = { s, t }; renderStatusChip(); renderSetup(); }
function renderStatusChip() {
  const dot = k => `<i class="sd ${STATUS[k].s}"></i>`;
  $('#statusChip').innerHTML = `${dot('anki')}<span class="lbl">Anki </span>${dot('ai')}<span class="lbl">AI </span>${dot('migaku')}<span class="lbl">Migaku</span>`;
  $('#statusChip').title = ['anki', 'ai', 'migaku'].map(k => `${({ anki: 'Anki', ai: 'AI', migaku: 'Migaku' })[k]}: ${STATUS[k].t}`).join('\n') + '\nClick for details';
  if (!$('#statusPanel').hidden) renderStatusPanel();
}
// Nothing lives in the parent deck: cards a type put straight into it (sentence cloze did, before 0.27.1) move to that type's subdeck
async function moveRootCards() {
  const root = (S.settings.deck || '').trim(); if (!root) return 0;
  const q = x => x.replace(/"/g, '\\"');
  let moved = 0; const where = [];
  for (const [t, T] of Object.entries(Anki.TYPES)) {
    if (!T.deck || (S.settings['ctDeck_' + t] || '').trim() === root) continue; // you chose the parent deck yourself
    const cards = await Anki.invoke('findCards', { query: `deck:"${q(root)}" -deck:"${q(root)}::*" (note:"${q(T.model)}" OR note:"${q(T.model)} (fixed)")` });
    if (!cards || !cards.length) continue;
    const to = (S.settings['ctDeck_' + t] || '').trim() || `${root}::${T.deck}`;
    await Anki.invoke('changeDeck', { cards, deck: to });
    moved += cards.length; where.push(`${cards.length} → ${to}`);
  }
  if (moved) toast(`Moved ${moved} card${moved === 1 ? '' : 's'} out of the parent deck ${root} into their own decks (${where.join(', ')}).`, 'ok', 8000);
  return moved;
}
async function checkAnki() {
  try { const v = await Anki.invoke('version'); setStatus('anki', 'ok', 'Connected' + (v != null ? ` (AnkiConnect v${v})` : '')); if (!S.rootMoved) { S.rootMoved = true; moveRootCards().catch(e => console.warn('moveRootCards', e)); } }
  catch (e) { setStatus('anki', 'bad', /forbidden|403/.test(e.message) ? 'AnkiConnect refused this extension (add it to webCorsOriginList)' : 'Not reachable: is Anki open with AnkiConnect installed?'); }
}
// 0.50.1: after Reconnect, the companion tab comes to the front when Claude still doesn't answer (a sign-in or
// permission prompt there can't be seen while it is a tab in the background)
const reconnectHelp = st => st.viaHelper ? 'Claude Code on this Mac did not answer: ' + (AI.status().err || 'no reply') : st.noAnswer ? 'Claude did not answer in the companion tab. Look there for a sign-in or permission prompt.' : 'Press Connect in the companion tab once.';
async function checkAI() {
  const s = S.settings;
  if (s.aiMode === 'off') return setStatus('ai', 'off', 'Turned off in Settings');
  if (s.aiMode === 'apikey') return setStatus('ai', s.apiKey ? 'ok' : 'bad', s.apiKey ? 'Using your API key' : 'No API key set');
  if (!s.companionUrl) return setStatus('ai', 'bad', 'No companion link set');
  // 0.45.3 (his ask): an honest status, checked every 5 s. "Connected" only when Claude really answered (a tiny
  // test question at most every 10 min keeps the link fresh; a dead link is reloaded by itself).
  let r; try { r = await AI.liveCheck(); } catch (e) { r = { state: 'silent' }; }
  const ago = t => { const x = Math.round((Date.now() - t) / 1000); return x < 60 ? 'under a minute' : x < 3600 ? Math.round(x / 60) + ' min' : Math.round(x / 3600) + ' h'; };
  const h = AI.status();
  if (r.state === 'ok' && r.lastOk && !s.aiConnectedOnce) { s.aiConnectedOnce = true; saveSettings(); }
  const [st, txt] = {
    closed: ['warn', 'Companion tab not open (opens by itself when needed)'],
    asleep: ['warn', 'Companion tab asleep (wakes up when needed)'],
    silent: ['bad', 'Companion tab not answering. Press Reconnect.'],
    needsConnect: ['bad', 'Press Connect in the companion tab once (it opens by itself when you ask for AI)'],
    waiting: ['bad', 'Claude is not answering in the companion tab (it may want your OK there). It opens by itself when you ask for AI; press Connect in it, or Reconnect.'],
    noSample: ['warn', 'Companion page could not reach Claude: reloading it'],
    failing: ['bad', 'Claude is not answering through the companion (' + (h.err || 'no reply').slice(0, 80) + '). Press Reconnect.'],
    ok: r.via === 'helper' ? ['ok', 'Claude Code on this Mac' + (r.lastOk ? ' · answered ' + ago(r.lastOk) + ' ago' : ' · ready')] : ['ok', r.lastOk ? 'Connected · Claude answered ' + ago(r.lastOk) + ' ago' : 'Companion open · checking Claude…'],
    helperSignin: ['bad', 'Claude Code on this Mac is not signed in: open Terminal, run "claude" and sign in'],
  }[r.state] || ['warn', 'Checking…'];
  if (STATUS.ai && STATUS.ai.s === st && STATUS.ai.t === txt) return; // nothing changed: no redraw every 5 s
  setStatus('ai', st, txt);
}
function checkMigaku() {
  if (!Migaku.has()) return setStatus('migaku', 'warn', 'Not synced yet');
  const m = Migaku.meta, age = m && m.at ? (Date.now() - m.at) / 864e5 : 99;
  setStatus('migaku', age > 3 ? 'warn' : 'ok', `${Migaku.combined().known.toLocaleString()} known${m && m.at ? ', synced ' + new Date(m.at).toLocaleDateString() : ''}${age > 3 ? ' (sync again?)' : ''}`);
}
async function checkDicts() { const n = (await DictDB.listDicts().catch(() => [])).length; $('#btnDicts').hidden = n > 0; setStatus('dict', n ? 'ok' : 'bad', n ? `${n} installed` : 'None installed'); }
function checkAll() { checkAnki(); checkAI(); checkMigaku(); checkDicts(); trackPush(); }
function renderStatusPanel() {
  const row = (k, name, acts) => `<div class="sp-row"><i class="sd ${STATUS[k].s}"></i><div><b>${name}</b><div class="hint">${esc(STATUS[k].t)}</div></div><div class="sp-acts">${acts}</div></div>`;
  $('#statusPanel').innerHTML = row('anki', 'Anki', '<button class="btn small ghost" type="button" data-sp="anki">Check again</button>') +
    row('ai', 'AI', `${S.settings.aiMode === 'companion' && S.settings.companionUrl ? '<button class="btn small ghost" type="button" data-sp="aire">Reconnect</button><button class="btn small ghost" type="button" data-sp="aiopen">Open companion</button><button class="btn small ghost" type="button" data-sp="ailog">Copy AI log</button>' : ''}<button class="btn small ghost" type="button" data-sp="aiset">Settings</button>`) +
    row('migaku', 'Migaku', '<button class="btn small ghost" type="button" data-sp="sync">Sync now</button>') +
    row('dict', 'Dictionaries', '<button class="btn small ghost" type="button" data-sp="dicts">Manage</button>');
}
$('#statusChip').onclick = e => { e.stopPropagation(); const p = $('#statusPanel'); p.hidden = !p.hidden; if (!p.hidden) { renderStatusPanel(); checkAll(); } };
$('#statusPanel').addEventListener('click', async e => {
  const b = e.target.closest('[data-sp]'); if (!b) return;
  const a = b.dataset.sp;
  if (a === 'anki') checkAnki();
  else if (a === 'aiopen') AI.focusCompanion().then(checkAI).catch(err => setStatus('ai', 'bad', err.message));
  // 0.53.0: every drop and why, for pasting into a chat with Claude
  else if (a === 'ailog') AI.logText().then(t => navigator.clipboard.writeText(t)).then(() => toast('AI log copied', 'ok', 2500)).catch(err => toast('Could not copy: ' + err.message, 'err'));
  else if (a === 'aire') { setStatus('ai', 'warn', 'Reconnecting…'); renderStatusPanel(); AI.reconnect().then(st => { checkAI(); toast(st.connected ? (st.viaHelper ? 'Claude Code answered' : 'Companion reconnected') : reconnectHelp(st), st.connected ? 'ok' : 'err', st.connected ? 3000 : 8000); }).catch(err => setStatus('ai', 'bad', err.message)).finally(() => !$('#statusPanel').hidden && renderStatusPanel()); }
  else if (a === 'aiset') { $('#statusPanel').hidden = true; $('#btnSettings').click(); setTab('AI'); }
  else if (a === 'sync') { $('#statusPanel').hidden = true; $('#btnSync').click(); }
  else if (a === 'dicts') { $('#statusPanel').hidden = true; $('#btnDicts').click(); }
});
document.addEventListener('mousedown', e => { if (!e.target.closest('#statusPanel,#statusChip')) $('#statusPanel').hidden = true; });

// ---------- immersion tracker (0.38.0): counts for the tracker page in the companion (js/tracker.js) ----------
// Time: while the video plays it counts as Active, or Passive (Settings → Player "trackMode", and always while an
// immersion playlist plays). Freeform is a stopwatch for anything else; while it runs the video isn't counted twice.
S.trk = { acc: { active: 0, passive: 0, free: 0 }, t: 0, line: -1, looked: new Set(), lookDay: '', free: null };
function trackModeNow() { return S.imm || (S.settings || {}).trackMode === 'passive' ? 'passive' : 'active'; }
function trackTick() {
  const T = S.trk, now = Date.now();
  const dt = T.t ? (now - T.t) / 1000 : 0; T.t = now;
  if (T.free) T.acc.free += Math.min(dt, 900); // a background tab ticks slowly: count the wall time (not a sleeping laptop)
  else if (S.videoFile && !video.paused && !video.ended && video.readyState > 2) T.acc[trackModeNow()] += Math.min(dt, 30);
  trackSave(false);
  if (!$('#trackPanel').hidden || T.free) renderTrackChip();
}
function trackSave(all) {
  for (const k of ['active', 'passive', 'free']) {
    const v = S.trk.acc[k]; if (v >= (all ? 1 : 15)) { Tracker.add('km.' + k + 'Sec', Math.round(v)); S.trk.acc[k] -= Math.round(v); }
  }
  if (all) Tracker.flush();
}
setInterval(trackTick, 2000);
addEventListener('pagehide', () => trackSave(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) trackSave(true); });
// words read: the Japanese words of each line that plays (a line counts once until another line plays)
video.addEventListener('timeupdate', () => {
  if (video.paused || !S.cues.length || S.trk.free) return;
  const i = activeCue(); if (i < 0 || i === S.trk.line) return;
  S.trk.line = i;
  const n = (wordsFor(i) || []).filter(w => w.isContent).length;
  if (n) Tracker.add('km.words', n);
});
function trackLookup(word) { // each word you look up counts once a day
  if (!word) return;
  const d = Tracker.day(); if (S.trk.lookDay !== d) { S.trk.lookDay = d; S.trk.looked.clear(); }
  if (S.trk.looked.has(word)) return;
  S.trk.looked.add(word); Tracker.add('km.lookups', 1);
}
const TRACK_TYPES = { watching: 'Watching', listening: 'Listening', reading: 'Reading', speaking: 'Speaking', other: 'Other' };
const fmtMin = m => { m = Math.round(m); return m >= 60 ? `${Math.floor(m / 60)}h` + (m % 60 ? ` ${String(m % 60).padStart(2, '0')}m` : '') : `${m}m`; };
const fmtClock = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
async function trackToday() {
  const st = await chrome.storage.local.get(['track', 'trackLogs', 'trackRemote']);
  const d = Tracker.day(), t = (st.track || {})[d] || {}, km = t.km || {}, yt = t.yt || {}, A = S.trk.acc;
  const sec = (km.activeSec || 0) + (km.passiveSec || 0) + (km.freeSec || 0) + A.active + A.passive + A.free + (yt.activeSec || 0) + (yt.passiveSec || 0); // + YouTube with Kotoba Manga
  const rem = st.trackRemote && st.trackRemote.day === d ? st.trackRemote : null;
  const local = (st.trackLogs || []).filter(l => l.day === d).reduce((a, l) => a + l.min, 0);
  return { day: d, t, km, min: sec / 60 + local + (rem ? rem.logMin || 0 : 0), goal: (rem && rem.goalMin) || (st.trackRemote && st.trackRemote.goalMin) || 120 };
}
async function renderTrackChip() {
  const x = await trackToday(), ch = $('#trackChip'), F = S.trk.free;
  const ic = F ? '<i class="tk-rec"></i>' : (trackModeNow() === 'passive' ? '🎧' : '▶');
  ch.innerHTML = `${ic}<b>${F ? fmtClock((Date.now() - F.start) / 1000) : fmtMin(x.min)}</b><span class="tk-goal"> / ${fmtMin(x.goal)}</span>`;
  ch.classList.toggle('met', x.min >= x.goal);
  ch.title = `Immersion today: ${fmtMin(x.min)} of ${fmtMin(x.goal)}${F ? '\nFreeform stopwatch running' : '\nVideo time counts as ' + (trackModeNow() === 'passive' ? 'Passive' : 'Active')}\nClick for the tracker`;
  if (!$('#trackPanel').hidden) renderTrackPanel(x);
}
function renderTrackPanel(x) {
  const p = $('#trackPanel'), F = S.trk.free, mode = trackModeNow(), km = x.km, num = n => (n || 0).toLocaleString();
  const keep = p.querySelector('#tkMin') ? { min: $('#tkMin').value, type: $('#tkType').value, note: $('#tkNote').value, focus: document.activeElement && document.activeElement.id } : null;
  p.innerHTML = `<div class="tk-head"><b>Immersion today</b><span>${fmtMin(x.min)} of ${fmtMin(x.goal)}</span></div>
    <div class="tk-bar"><i style="width:${Math.min(100, x.min / x.goal * 100)}%"></i></div>
    <div class="tk-row"><span class="hint">Video counts as</span><div class="seg" role="group">
      <button type="button" class="btn small ${mode === 'active' ? '' : 'ghost'}" data-tk="active" ${S.imm ? 'disabled' : ''} title="Watching with attention">▶ Active</button>
      <button type="button" class="btn small ${mode === 'passive' ? '' : 'ghost'}" data-tk="passive" ${S.imm ? 'disabled' : ''} title="Background listening (immersion playlists always count as passive)">🎧 Passive</button></div></div>
    <div class="tk-row"><span class="hint">Freeform</span>${F ? `<button type="button" class="btn small" data-tk="free">■ Stop ${fmtClock((Date.now() - F.start) / 1000)}</button>` : '<button type="button" class="btn small ghost" data-tk="free" title="A stopwatch for anything else: a podcast, a book, a call">▶ Start stopwatch</button>'}</div>
    <div class="tk-log"><span class="hint">Log</span><input id="tkMin" type="number" min="1" max="720" step="5" value="30" aria-label="Minutes"><span class="hint">min of</span>
      <select id="tkType" aria-label="Type">${Object.entries(TRACK_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
    <div class="tk-log"><input id="tkNote" placeholder="Note (optional)" maxlength="80"><button type="button" class="btn small" data-tk="log">Log</button></div>
    <div class="tk-nums"><span><b>${num(km.words)}</b> words read</span><span><b>${num(km.lookups)}</b> looked up</span><span><b>${num(km.cards)}</b> cards</span>${x.t.anki ? `<span><b>${num(x.t.anki.reviews)}</b> Anki reviews</span>` : ''}${x.t.yt && (x.t.yt.activeSec || x.t.yt.passiveSec) ? `<span><b>${fmtMin(((x.t.yt.activeSec || 0) + (x.t.yt.passiveSec || 0)) / 60)}</b> on YouTube</span>` : ''}</div>
    <div class="tk-row"><button type="button" class="btn small ghost" data-tk="open">Open tracker ↗</button><button type="button" class="btn small ghost" data-tk="update" title="Ask Anki for today's numbers now and send everything to the tracker page">↻ Update tracker</button><span class="hint tk-st" id="tkSt">${tkStMsg}</span></div>`;
  if (keep) { $('#tkMin').value = keep.min; $('#tkType').value = keep.type; $('#tkNote').value = keep.note; if (keep.focus && $('#' + keep.focus)) $('#' + keep.focus).focus(); }
}
async function trackFreeToggle() {
  if (S.trk.free) { trackSave(true); S.trk.free = null; await chrome.storage.local.remove('trackFree'); toast('Freeform time saved', 'ok', 2000); }
  else { trackSave(true); S.trk.free = { start: Date.now() }; await chrome.storage.local.set({ trackFree: S.trk.free }); }
  renderTrackChip();
}
chrome.storage.local.get('trackFree').then(st => { if (st.trackFree) { S.trk.free = st.trackFree; S.trk.free.start = Date.now(); renderTrackChip(); } }); // after a reload: keep going from now
let tkStMsg = ''; // status line of the tracker panel: kept when the panel re-renders (counts change while it waits for Anki)
function setTkSt(m) { tkStMsg = m; const el = $('#tkSt'); if (el) el.textContent = m; }
// 0.55.0: with no tracker tab open, the background sends by itself (it opens the page for a moment, hourly): say when it last did
function trackPush(force) { try { chrome.runtime.sendMessage({ type: 'km-track-push', force: !!force }, async r => { void chrome.runtime.lastError; if (r && r.ok) return setTkSt('✓ Sent to the tracker'); const y = (await chrome.storage.local.get('trackSync')).trackSync || {}; setTkSt(y.at && y.ok !== false ? 'Sent to the tracker ' + agoText(y.at) : y.ok === false ? 'Not sent: ' + (y.why || 'no answer') : ''); }); } catch {} }
function agoText(t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; }
$('#trackChip').onclick = e => { e.stopPropagation(); const p = $('#trackPanel'); p.hidden = !p.hidden; if (!p.hidden) { trackSave(true); renderTrackChip(); trackPush(); } };
$('#trackPanel').addEventListener('click', async e => {
  const b = e.target.closest('[data-tk]'); if (!b) return;
  const a = b.dataset.tk;
  if (a === 'active' || a === 'passive') { trackSave(true); S.settings.trackMode = a; await saveSettings(); renderTrackChip(); }
  else if (a === 'free') trackFreeToggle();
  else if (a === 'log') {
    const min = Math.round(+$('#tkMin').value); if (!(min > 0 && min <= 720)) { $('#tkMin').focus(); return; }
    await Tracker.logTime(min, $('#tkType').value, $('#tkNote').value.trim());
    $('#tkNote').value = ''; toast(`Logged ${fmtMin(min)} of ${TRACK_TYPES[$('#tkType').value].toLowerCase()}`, 'ok', 2500);
    await renderTrackChip(); trackPush();
  }
  else if (a === 'update') { // his ask: update the tracker page now (Anki asked again, not the 5-minute cache)
    setTkSt('Getting numbers from Anki…'); trackSave(true);
    chrome.runtime.sendMessage({ type: 'km-track-push', force: true, open: true }, r => { // 0.55.0: no tracker tab → opens it for a moment
      void chrome.runtime.lastError;
      setTkSt(!r || !r.ok ? 'Not sent: ' + ((r && r.why) || 'no answer')
        : r.anki === true ? '✓ Tracker updated from Anki' : '✓ Sent, but Anki didn\'t answer (is it open?)');
    });
  }
  else if (a === 'open') {
    if (!S.settings.companionUrl) { toast('The tracker lives in the Claude companion page: set it up in Settings → AI', 'err', 5000); return; }
    AI.focusCompanion().catch(err => toast(err.message, 'err', 4000));
  }
});
$('#trackPanel').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && e.target.closest('.tk-log')) $('#trackPanel [data-tk=log]').click(); });
document.addEventListener('mousedown', e => { if (!e.target.closest('#trackPanel,#trackChip')) $('#trackPanel').hidden = true; });
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch.track || ch.trackRemote)) renderTrackChip(); });
renderTrackChip(); setInterval(renderTrackChip, 60000);

// ---------- first-run checklist (on the empty screen until everything is set up) ----------
async function renderSetup() {
  if (!S.videoFile) renderContinue($('#cwEmpty'));
  const box = $('#setupList'); if (!box) return;
  const hasFolder = !!S.folder || !!(await Folders.loadHandles().catch(() => null) || {}).video;
  const jk = !!(await chrome.storage.local.get('jimakuKey')).jimakuKey;
  const comp = S.settings.aiMode === 'companion';
  // [text, done, action, button, optional, hint]
  const items = [
    ['Install the dictionaries', STATUS.dict.s === 'ok', 'dicts', 'Open Dictionaries', false, 'Japanese + English definitions and word frequency, downloaded once (a minute or two).'],
    ['Connect Anki', STATUS.anki.s === 'ok', 'anki', 'Check again', false, 'Open Anki with the <a href="https://ankiweb.net/shared/info/2055492159" target="_blank" rel="noopener">AnkiConnect add-on</a> (code 2055492159: Tools → Add-ons → Get Add-ons), then press Check again.'],
    ['Connect Claude for the AI', STATUS.ai.s === 'ok' || (comp ? !!S.settings.aiConnectedOnce : STATUS.ai.s !== 'bad'), comp ? 'aiopen' : 'aiset', comp ? 'Open companion' : 'AI settings', false,
      comp ? 'Opens the Kotoba Mine companion on claude.ai. Sign in with <b>your own</b> Claude account and press <b>Connect</b>: the AI then runs on your plan, no API key. (Or use an API key in <a href="#" data-su="aiset">AI settings</a>.)' : 'Using an API key. Settings → AI.'],
    ['Open your episode folder', hasFolder, 'folder', 'Open folder', true, 'A folder of videos. Subtitles next to them (or inside MKVs) are found by episode number.'],
    ['Jimaku key for finding subtitles', jk, 'jimaku', 'Add key', true, 'Free key from <a href="https://jimaku.cc/login" target="_blank" rel="noopener">jimaku.cc</a> (Account → API). Then the Library can fill a whole folder with Japanese subtitles.'],
    ['Sync your Migaku words', Migaku.has(), 'sync', 'Sync now', true, 'Only if you use Migaku: your known words make the underlines and the Mine tab smarter. Anki cards count too.']];
  const need = items.filter(i => !i[4]), done = need.filter(i => i[1]).length;
  $('#setup').hidden = !!S.settings.setupDismissed || items.every(i => i[1]);
  const hk = S.settings.hotkeys, K = k => `<kbd>${esc(keyName(hk[k]))}</kbd>`;
  box.innerHTML = `<div class="su-head"><b>Get set up</b> <span class="hint">${done} of ${need.length} needed done</span><button class="icon" type="button" data-su="hide" title="Hide this (Settings → Player brings it back)">×</button></div>` +
    items.map(([t, ok, a, l, opt, hint]) => `<div class="su-row${ok ? ' ok' : ''}"><i>${ok ? '✓' : '○'}</i><span>${t}${opt ? ' <em class="hint">optional</em>' : ''}${ok ? '' : `<small class="su-hint">${hint}</small>`}</span>${ok ? '' : `<button class="btn small ghost" type="button" data-su="${a}">${l}</button>`}</div>`).join('') +
    `<details class="su-tour"><summary>Quick tour (1 minute)</summary><ol>
      <li><b>Open a video</b> (or a folder) and its Japanese subtitles. Subs ▾ at the top picks or finds them; right-click the subtitles for more.</li>
      <li><b>Hover a word</b> for the pop-up dictionary: meaning, pitch, audio (${K('playWord')}), and Unknown / Learning / Known buttons.</li>
      <li><b>${K('card')} makes a card</b> of the hovered word with the line, picture and audio; ${K('chooseCard')} lets you pick card types; ${K('undoCard')} undoes.</li>
      <li>${K('breakdown')} <b>breaks the line down</b> with AI. ${K('prevLine')} ${K('nextLine')} go line by line, ${K('replay')} repeats it, ${K('stopAtEnd')} stops at every line end.</li>
      <li>The side tabs: <b>Mine</b> ranks the best new words and sentences, <b>Level</b> shows what's in this episode, <b>Library</b> holds your folder, clips and stats.</li>
      <li>${K('shadow')} shadowing, ${K('listenMode')} listening modes, ${K('help')} all hotkeys (change any of them there).</li></ol></details>`;
}
$('#setShowSetup') && ($('#setShowSetup').onclick = () => { S.settings.setupDismissed = false; saveSettings(); tryCloseSettings(); if (!S.videoFile) renderSetup(); else toast('The checklist shows on the start screen (before a video is open).', '', 4000); });
$('#setup').addEventListener('click', async e => {
  const b = e.target.closest('[data-su]'); if (!b) return;
  e.preventDefault();
  const a = b.dataset.su;
  if (a === 'hide') { S.settings.setupDismissed = true; saveSettings(); renderSetup(); }
  else if (a === 'dicts') $('#btnDicts').click();
  else if (a === 'anki') checkAnki();
  else if (a === 'aiset') { $('#btnSettings').click(); setTab('AI'); }
  else if (a === 'aiopen') AI.focusCompanion().then(checkAI).then(renderSetup).catch(err => toast('Companion: ' + err.message, 'err', 5000));
  else if (a === 'jimaku') openSubSearch();
  else if (a === 'sync') $('#btnSync').click();
  else if (a === 'folder') { showTab('library'); if (!S.settings.showTranscript) { S.settings.showTranscript = true; saveSettings(); } setTimeout(() => $('#fdVid') && $('#fdVid').click(), 300); }
});

// ---------- dictionaries dialog ----------
const DL = {
  ja: { hf: 'https://huggingface.co/datasets/daxida/wty-release/resolve/main/latest/dict/ja/ja/wty-ja-ja.zip', kind: 'ja' },
  en: { url: 'https://github.com/yomidevs/jmdict-yomitan/releases/latest/download/JMdict_english.zip', kind: 'en' },
  jpdb: { url: 'https://raw.githubusercontent.com/Kuuuube/yomitan-dictionaries/main/dictionaries/JPDB_v2.2_Frequency_Kana_2024-10-13.zip', kind: 'freq' },
  bccwj: { url: 'https://raw.githubusercontent.com/Kuuuube/yomitan-dictionaries/main/dictionaries/BCCWJ_SUW_LUW_combined.zip', kind: 'freq' }
};
async function renderDicts() {
  const list = (await DictDB.listDicts()).sort((a, b) => a.priority - b.priority);
  $('#emptyDictHint').hidden = list.length > 0;
  $('#btnDicts').hidden = list.length > 0;
  const box = $('#dictList');
  if (!list.length) { box.innerHTML = '<p class="hint">No dictionaries installed.</p>'; return; }
  box.innerHTML = '';
  list.forEach((d, idx) => {
    const row = document.createElement('div'); row.className = 'dict';
    row.innerHTML = `<span class="t" title="${esc(d.title)}">${esc(d.title)} <span class="hint">${d.count.toLocaleString()}</span></span>`;
    let kind;
    if (d.kind === 'freq') { kind = document.createElement('span'); kind.className = 'hint'; kind.textContent = 'Frequency'; }
    else {
      kind = document.createElement('select');
      kind.innerHTML = '<option value="ja">国語 (Japanese)</option><option value="en">English</option>';
      kind.value = d.kind; kind.onchange = async () => { d.kind = kind.value; await DictDB.setDict(d); };
    }
    if (d.kind === 'freq') row.querySelector('.hint').textContent = d.count.toLocaleString() + ' words';
    const en = document.createElement('label'); en.className = 'chk';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = d.enabled; cb.onchange = async () => { d.enabled = cb.checked; await DictDB.setDict(d); S.level = null; };
    en.append(cb, 'on');
    const up = document.createElement('button'); up.type = 'button'; up.className = 'icon'; up.textContent = '↑'; up.title = 'Show earlier';
    up.disabled = idx === 0;
    up.onclick = async () => { const p = list[idx - 1]; [p.priority, d.priority] = [d.priority, p.priority]; await DictDB.setDict(p); await DictDB.setDict(d); renderDicts(); };
    const del = document.createElement('button'); del.type = 'button'; del.className = 'icon'; del.textContent = '×'; del.title = 'Remove';
    del.onclick = async () => { del.disabled = true; S.level = null; await DictDB.deleteDict(d.title, m => $('#dictProgress').textContent = m); $('#dictProgress').textContent = 'Removed ' + d.title; renderDicts(); };
    row.append(kind, en, up, del);
    box.appendChild(row);
  });
}
$('#btnDicts').onclick = () => { renderDicts(); $('#dlgDicts').showModal(); };
async function downloadWithProgress(url, label, job, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
  const total = +res.headers.get('content-length') || 0;
  const reader = res.body.getReader(); const chunks = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    chunks.push(value); got += value.length;
    $('#dictProgress').textContent = `Downloading ${label}: ${(got / 1048576).toFixed(1)} MB${total ? ' of ' + (total / 1048576).toFixed(1) + ' MB' : ''}`;
    if (job) job.update(`Downloading: ${(got / 1048576).toFixed(1)} MB${total ? ' of ' + (total / 1048576).toFixed(1) + ' MB' : ''}`, total ? got / total : null);
  }
  return new Blob(chunks);
}
async function importBlob(blob, kind, job) {
  const meta = await DictDB.importZip(blob, m => { $('#dictProgress').textContent = m; if (job) job.update(m, (String(m).match(/(\d+)%/) || [])[1] / 100); }, kind);
  $('#dictProgress').textContent = `Installed ${meta.title} (${meta.count.toLocaleString()} entries) as ${meta.kind === 'ja' ? 'Japanese' : meta.kind === 'freq' ? 'a frequency list' : 'English'}.`;
  if (job) job.done($('#dictProgress').textContent);
  S.level = null; S.mineRanks = null; mineStopRefresh(); // a new frequency list changes the level filters
  renderDicts();
}
document.querySelectorAll('[data-dl]').forEach(b => b.onclick = async () => {
  const d = DL[b.dataset.dl];
  b.disabled = true;
  const label = b.closest('.dl-row').querySelector('b').textContent, ac = new AbortController();
  const job = Jobs.start('Dictionary · ' + label, { show: () => { renderDicts(); $('#dlgDicts').showModal(); }, stop: () => ac.abort() });
  try { await importBlob(await downloadWithProgress(d.url || d.hf, label, job, ac.signal), d.kind, job); }
  catch (e) { const m = e.name === 'AbortError' ? 'Download stopped.' : 'Failed: ' + e.message; $('#dictProgress').textContent = m; job.done(m, e.name === 'AbortError' ? 'warn' : 'err'); }
  b.disabled = false;
});
$('#pickDict').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const job = Jobs.start('Dictionary · ' + f.name, { show: () => { renderDicts(); $('#dlgDicts').showModal(); } });
  try { await importBlob(f, undefined, job); } catch (err) { $('#dictProgress').textContent = 'Failed: ' + err.message; job.done('Failed: ' + err.message, 'err'); }
  e.target.value = '';
};

// ---------- boot ----------
(async () => {
  await loadSettings();
  await loadFixes();
  renderDicts();
  await Migaku.load().catch(() => {});
  await loadBdCache().catch(() => {});
  await loadDefCache().catch(() => {});
  showSyncState();
  const boot = toast('Loading Japanese tokenizer…', '', 0);
  try {
    [S.tokenizer] = await Promise.all([buildTokenizer(), JP.loadPitch()]);
    boot.remove();
    S.words.clear();
    if (S.cues.length) { analyzeEpisode(); renderTranscript(); renderSubtitle(true); }
  } catch (e) { boot.textContent = 'Tokenizer failed to load: ' + e.message; }
  requestAnimationFrame(loop);
  checkAll(); setInterval(() => { checkAnki(); checkMigaku(); }, 60000); setInterval(() => { if (!document.hidden) checkAI(); }, 5000);
  window.__km = S; // for debugging / tests
})();
$('#btnKeys').onclick = () => openKeys();

// ---------- responsive top bar ----------
// Squeeze in steps (compact labels, then move the least-used buttons into the ⋯ menu)
// until the bar fits the window. Re-runs on resize, zoom and whenever the bar's contents change.
const BAR_OVERFLOW = ['btnKeys', 'btnFull', 'btnDicts', 'btnSettings', 'btnTranscript', 'btnSync', 'btnFolder', 'audioTrack'];
let barMO = null;
function fitBar() {
  const bar = $('#bar'), menu = $('#moreMenu'), more = $('#barMore');
  if (!bar || document.body.classList.contains('bar-hidden')) return;
  S.fitRuns = (S.fitRuns || 0) + 1;
  // our own moves must not re-trigger the observer (that loop kept re-inserting the buttons, so clicks never landed)
  if (barMO) barMO.disconnect();
  try { fitBarNow(bar, menu, more); } finally { if (barMO) { barMO.takeRecords(); barMO.observe(bar, BAR_MO_OPTS); } }
}
const BAR_MO_OPTS = { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] };
function fitBarNow(bar, menu, more) {
  // put everything back
  // put back only what's in the menu, in the original order (buttons already in the bar stay put)
  for (const id of BAR_OVERFLOW.slice().reverse()) { const el = $('#' + id); if (el && el.parentNode === menu) (S.barSlots[id] && S.barSlots[id].parentNode === bar ? S.barSlots[id] : more).before(el); }
  bar.classList.remove('c1', 'c2', 'c3');
  more.hidden = true;
  const over = () => bar.scrollWidth > bar.clientWidth + 1;
  for (const c of ['c1', 'c2', 'c3']) { if (!over()) break; bar.classList.add(c); }
  if (!over()) return;
  more.hidden = false;
  for (const id of BAR_OVERFLOW) {
    if (!over()) break;
    const el = $('#' + id);
    if (!el || el.hidden) continue;
    menu.append(el);
  }
}
$('#btnMore').onclick = e => { e.stopPropagation(); $('#moreMenu').hidden = !$('#moreMenu').hidden; };
document.addEventListener('mousedown', e => { if (!e.target.closest('#barMore')) $('#moreMenu').hidden = true; });
$('#moreMenu').addEventListener('click', e => { if (e.target.closest('button.btn')) $('#moreMenu').hidden = true; });
{
  let raf = 0;
  const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fitBar); };
  new ResizeObserver(schedule).observe(document.body);
  // remember where each button lives so it can go back to the same place
  S.barSlots = {};
  for (const id of BAR_OVERFLOW) { const el = $('#' + id); if (el) { const mark = document.createComment(id); el.after(mark); S.barSlots[id] = mark; } }
  barMO = new MutationObserver(schedule); barMO.observe($('#bar'), BAR_MO_OPTS);
  window.addEventListener('resize', schedule);
  schedule();
}

// ---------- full screen ----------
// The whole player goes full screen (so subtitles, the pop-up dictionary and breakdown still work),
// with the top bar and side panel hidden.
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(e => toast('Full screen failed: ' + e.message, 'err'));
}
document.addEventListener('fullscreenchange', () => {
  const on = !!document.fullscreenElement;
  document.body.classList.toggle('fs', on);
  $('#btnFull').classList.toggle('on', on);
  S.lastActive = -2; renderSubtitle(true);
});
$('#btnFull').onclick = toggleFullscreen;
$('#video').addEventListener('dblclick', e => { e.preventDefault(); toggleFullscreen(); });

// ---------- video controls: scrub bar, ±5 s, time, speed, volume ----------
async function meanHint() { // Japanese dictionary picked but none installed (or switched off)
  const ds = await DictDB.listDicts().catch(() => []);
  $('#meanHint').hidden = !($('#dlgSettings [name=meaningSource]').value !== 'en' && !ds.some(d => d.kind === 'ja' && d.enabled));
}
$('#dlgSettings [name=meaningSource]').addEventListener('change', meanHint);
$('#dlgDicts').addEventListener('close', meanHint);
$('#setDicts').onclick = () => { renderDicts(); $('#dlgDicts').showModal(); };
{
  const seek = $('#vSeek'), ctl = $('#vctl'), stageEl = $('#stage');
  let dragging = false, hideT = 0;
  const dur = () => isFinite(video.duration) ? video.duration : 0;
  const sync = () => {
    $('#vPlay').textContent = video.paused ? '▶' : '❚❚';
    $('#vTime').textContent = `${fmt(video.currentTime || 0)} / ${fmt(dur())}`;
    if (!dragging && dur()) { seek.value = Math.round(1000 * video.currentTime / dur()); seek.style.setProperty('--p', (seek.value / 10) + '%'); }
    ctl.classList.toggle('paused', video.paused);
  };
  ['timeupdate', 'play', 'pause', 'loadedmetadata', 'durationchange', 'seeked'].forEach(ev => video.addEventListener(ev, sync));
  seek.addEventListener('input', () => {
    dragging = true;
    seek.style.setProperty('--p', (seek.value / 10) + '%');
    if (dur()) { video.currentTime = seek.value / 1000 * dur(); $('#vTime').textContent = `${fmt(video.currentTime)} / ${fmt(dur())}`; }
  });
  seek.addEventListener('change', () => { dragging = false; seek.blur(); sync(); });
  $('#vPlay').onclick = () => { if (!shadowPress()) video.paused ? video.play() : video.pause(); };
  $('#vBack').onclick = () => { video.currentTime = Math.max(0, video.currentTime - 5); };
  $('#vFwd').onclick = () => { video.currentTime = Math.min(dur() || 1e9, video.currentTime + 5); };
  $('#vFull').onclick = toggleFullscreen;
  $('#vRate').onchange = e => { video.playbackRate = +e.target.value; e.target.blur(); };
  video.addEventListener('ratechange', () => { if (!Quiet.ff) $('#vRate').value = String(video.playbackRate); }); // not the 4× of skip silence
  $('#vVol').oninput = e => { video.volume = +e.target.value; video.muted = video.volume === 0; };
  $('#vVol').onchange = e => e.target.blur();
  $('#vMute').onclick = () => { video.muted = !video.muted; };
  video.addEventListener('volumechange', () => { $('#vMute').textContent = video.muted || video.volume === 0 ? '🔇' : '🔊'; $('#vVol').value = video.muted ? 0 : video.volume; });
  // keep clicks on the controls from reaching the video / pop-up handlers, and give focus back to the player
  ctl.addEventListener('click', e => { e.stopPropagation(); if (e.target.tagName === 'BUTTON') e.target.blur(); });
  ctl.addEventListener('mousedown', e => e.stopPropagation());
  // show while the mouse moves over the video, hide after 2.5 s still (always shown when paused)
  const showCtl = on => ctl.classList.toggle('show', on);
  const wake = () => { showCtl(true); clearTimeout(hideT); hideT = setTimeout(() => { if (!ctl.matches(':hover') && !$('#subGrip').matches(':hover') && !dragging) showCtl(false); }, 2000); };
  // 0.68.1 (his report: the bar popped up with a still mouse): any 1 px twitch, or a move the browser made up when the page
  // changed under the mouse, used to count. Now the mouse has to get BAR_MOVE px away from where it last rested.
  const BAR_MOVE = 6;
  let rest = null, lastMove = 0;
  stageEl.addEventListener('mousemove', e => {
    const now = performance.now(), p = { x: e.screenX, y: e.screenY };
    if (!rest || now - lastMove > 500) rest = rest && Math.hypot(p.x - rest.x, p.y - rest.y) >= BAR_MOVE ? rest : p; // it rested: small drifts don't add up
    lastMove = now;
    if (Math.hypot(p.x - rest.x, p.y - rest.y) < BAR_MOVE) return;
    rest = p;
    if (S.settings.barShow === 'bottom' && !ctl.classList.contains('show') && !e.target.closest('#subGrip')) { // only near the bottom of the video
      const r = stageEl.getBoundingClientRect(); if (e.clientY < r.bottom - Math.max(110, r.height * 0.18)) return;
    }
    wake();
  });
  stageEl.addEventListener('mouseleave', () => { if (!dragging) showCtl(false); });
  const paint = () => {
    document.body.classList.toggle('vpaused', video.paused && !!video.src);
  };
  ['play', 'pause', 'loadedmetadata'].forEach(ev => video.addEventListener(ev, paint));
  paint();
  sync();
}

function cycleJa() { const o = ['show', 'blur', 'hide']; S.settings.subJa = o[(o.indexOf(S.settings.subJa) + 1) % 3]; saveSettings(); toast('Japanese subtitles: ' + S.settings.subJa, '', 1500); }
$('#vJa').onclick = cycleJa;

// ---------- transcript sync + "last clicked" highlight in every side tab ----------
function syncScroll(el, instant) {
  const box = $('#transcript'); if (!el || box.hidden) return;
  let t = el.previousElementSibling;
  while (t && (!t.classList.contains('cue') || t.offsetParent === null)) t = t.previousElementSibling;
  t = t || el;
  const top = box.scrollTop + (t.getBoundingClientRect().top - box.getBoundingClientRect().top) - 4;
  S.progScrollUntil = performance.now() + 900;
  box.scrollTo({ top: Math.max(0, top), behavior: instant ? 'auto' : 'smooth' });
}
function setSync(on) {
  S.sync = on;
  const b = $('#syncBtn'); b.classList.toggle('on', on); b.innerHTML = '⟳<span class="sync-word"> ' + (on ? 'Synced' : 'Sync') + '</span>';
  b.title = on ? 'Following the video. Scrolling or clicking a line turns this off.' : 'Click to follow the video again';
  if (on) { // jump straight there (a filtered-out line: the nearest line shown before it)
    let el = $('#transcript .cue.active');
    if (!el) { highlightTranscript(activeCue()); el = $('#transcript .cue.active'); }
    let t = el; while (t && (!t.classList.contains('cue') || t.offsetParent === null)) t = t.previousElementSibling;
    if (!t) { t = el; while (t && (!t.classList.contains('cue') || t.offsetParent === null)) t = t.nextElementSibling; }
    if (t) syncScroll(t, true);
  }
}
$('#syncBtn').onclick = () => setSync(!(S.sync !== false));
{
  const box = $('#transcript');
  const off = () => { if (S.sync !== false) setSync(false); };
  box.addEventListener('wheel', off, { passive: true });
  box.addEventListener('touchmove', off, { passive: true });
  box.addEventListener('mousedown', e => { if (e.target === box) off(); }); // scroll bar drag
  box.addEventListener('keydown', e => { if (/Page|Home|End/.test(e.key)) off(); });
}
const PICK_ROWS = '.cue,.mine-row,.lw-row,.lw-line,.gr-row,.gr-exl,.q-row,#library tr,#library [data-cue],#library [data-i]';
$('#side').addEventListener('click', e => {
  if (e.target.closest('button,select,input,a,label,summary')) return;
  const row = e.target.closest(PICK_ROWS); if (!row) return;
  const panel = row.closest('#transcript,#mineList,#level,#queue,#library'); if (!panel) return;
  panel.querySelectorAll('.picked').forEach(x => x.classList.remove('picked'));
  row.classList.add('picked');
  if (panel.id === 'transcript') setSync(false);
  // remember the line (and word) you picked, so every tab shows it: Transcript, Mine, Level, Queue
  const c = rowCue(row);
  S.pick = { cue: c, key: rowKey(row), from: panel.id };
  if (c == null) setTimeout(() => { if (S.pick && S.pick.cue == null) { const a = activeCue(); S.pick.cue = a >= 0 ? a : (S.lastActive >= 0 ? S.lastActive : null); } }, 500);
}, true);
function rowCue(row) {
  const el = [row, ...row.querySelectorAll('[data-cue],[data-i],[data-pick]')].find(x => x.dataset.cue != null || x.dataset.i != null || x.dataset.pick != null);
  if (!el || (row.closest('#library') && row.dataset.ep && row.dataset.ep !== S.subName)) return null; // a line from another episode
  const v = +(el.dataset.cue ?? el.dataset.i ?? el.dataset.pick);
  return Number.isFinite(v) ? v : null;
}
function rowKey(row) {
  const w = row.querySelector('.mr-word,.lw-word'); if (!w) return null;
  const c = w.cloneNode(true); c.querySelectorAll('rt').forEach(x => x.remove());
  return c.textContent.trim() || null;
}
// mark the picked line / word in a panel (after it re-renders, or when you switch to it)
function applyPick(panel, scroll) {
  const p = S.pick; if (!p || !panel) return;
  const rows = [...panel.querySelectorAll(PICK_ROWS)];
  let hit = p.key ? rows.filter(r => !r.closest('.lw-lines,.mr-lines') && rowKey(r) === p.key) : [];
  if (!hit.length && p.cue != null) hit = rows.filter(r => rowCue(r) === p.cue && !r.closest('#library'));
  if (!hit.length) return;
  rows.forEach(r => { if (!hit.includes(r)) r.classList.remove('picked'); });
  hit.forEach(r => r.classList.add('picked'));
  if (scroll && !(panel.id === 'transcript' && S.sync)) hit[0].scrollIntoView({ block: 'center' });
}
{
  const panels = ['#transcript', '#mineList', '#level', '#queue', '#library'].map(q => $(q)).filter(Boolean);
  const mo = new MutationObserver(recs => {
    const seen = new Set(recs.map(r => r.target.closest && r.target.closest('#transcript,#mineList,#level,#queue,#library')).filter(Boolean));
    clearTimeout(S.pickT); S.pickT = setTimeout(() => seen.forEach(pn => applyPick(pn, false)), 30);
  });
  panels.forEach(pn => mo.observe(pn, { childList: true, subtree: true }));
}

// ---------- find subtitles online (Jimaku, OpenSubtitles) ----------
const SS_SRC = {
  jimaku: { lab: 'Jimaku API key', link: 'https://jimaku.cc/account', linkText: 'get a free key (jimaku.cc → Account)', store: 'jimakuKey' },
  os: { lab: 'OpenSubtitles API key', link: 'https://www.opensubtitles.com/en/consumers', linkText: 'get a free key (opensubtitles.com → API consumers)', store: 'osKey' }
};
async function openSubSearch(query) {
  const dlg = $('#dlgSubSearch');
  const st = await chrome.storage.local.get(['jimakuKey', 'osKey', 'ssSrc']);
  S.ss = { src: st.ssSrc || 'jimaku', keys: { jimaku: st.jimakuKey || '', os: st.osKey || '' } };
  const name = S.videoName || S.subName || '';
  if (!$('#ssQ').value || S.ss.lastFor !== name) {
    $('#ssQ').value = SubSearch.guessTitle(name);
    const p = name ? Folders.parseEp(name) : {};
    $('#ssEp').value = p.ep || ''; $('#ssSeason').value = p.season || '';
    S.ss.lastFor = name;
  }
  if (query) { S.ss.src = 'jimaku'; $('#ssQ').value = query; $('#ssEp').value = ''; }
  ssPaint(); $('#ssList').innerHTML = ''; $('#ssMsg').textContent = '';
  if (!dlg.open) dlg.showModal();
  $('#ssQ').focus();
  if (query && S.ss.keys.jimaku) $('#dlgSubSearch form').requestSubmit();
}
// quick check from the start screen, the address bar ("jimaku <show>") or player.html#jimaku=<show>
$('#jmCheck').addEventListener('submit', e => { e.preventDefault(); const q = $('#jmCheckQ').value.trim(); if (q) openSubSearch(q); });
chrome.runtime.onMessage.addListener(m => { if (m && m.type === 'km-jimaku') openSubSearch(m.q); });
{
  const h = location.hash.match(/^#jimaku=(.*)$/);
  if (h) { history.replaceState(null, '', location.pathname); setTimeout(() => openSubSearch(decodeURIComponent(h[1])), 300); }
}
// search as you type (Jimaku)
$('#ssQ').addEventListener('input', () => {
  clearTimeout(S.ssTyping);
  if (!S.ss || S.ss.src !== 'jimaku' || !S.ss.keys.jimaku || $('#ssQ').value.trim().length < 2) return;
  // typing searches the saved show list only (no requests); if there isn't one, Enter asks Jimaku
  S.ssTyping = setTimeout(() => { S.ssLive = true; $('#dlgSubSearch form').requestSubmit(); S.ssLive = false; }, 200);
});
// file counts you've already seen (saved when you open a show); nothing is fetched just to count
async function ssCounts(list) {
  const c = await SubSearch.counts();
  list.forEach((x, n) => {
    const el = document.querySelector(`#ssList [data-entry="${n}"] .ss-count`); if (!el) return;
    const k = c[x.id];
    el.textContent = !k ? '' : k.n ? `✓ ${k.n} file${k.n > 1 ? 's' : ''}${k.a && k.b && k.b > k.a ? ` · ep ${k.a}–${k.b}` : ''}` : '✗ no files yet';
    if (k) el.classList.add(k.n ? 'yes' : 'no');
  });
}
function ssPaint() {
  const src = S.ss.src, d = SS_SRC[src];
  document.querySelectorAll('#dlgSubSearch [data-src]').forEach(b => b.classList.toggle('on', b.dataset.src === src));
  document.querySelectorAll('#dlgSubSearch .ss-os').forEach(e => e.hidden = src !== 'os');
  $('#ssKeyLab').textContent = d.lab; $('#ssKey').value = S.ss.keys[src];
  $('#ssKeyLink').href = d.link; $('#ssKeyLink').textContent = S.ss.keys[src] ? 'change key' : d.linkText;
  $('#dlgSubSearch .ss-key').classList.toggle('have', !!S.ss.keys[src]);
}
document.querySelectorAll('#dlgSubSearch [data-src]').forEach(b => b.onclick = () => { S.ss.src = b.dataset.src; chrome.storage.local.set({ ssSrc: S.ss.src }); ssPaint(); $('#ssList').innerHTML = ''; $('#ssMsg').textContent = ''; });
$('#ssKey').onchange = () => { const v = $('#ssKey').value.trim(); S.ss.keys[S.ss.src] = v; chrome.storage.local.set({ [SS_SRC[S.ss.src].store]: v }); ssPaint(); };
const ssMsg = (t, err) => { $('#ssMsg').textContent = t; $('#ssMsg').classList.toggle('err', !!err); };
$('#dlgSubSearch form').addEventListener('submit', async e => {
  if (e.submitter && e.submitter.value === 'cancel') return;
  e.preventDefault();
  const key = ($('#ssKey').value || '').trim(); if (key !== S.ss.keys[S.ss.src]) $('#ssKey').onchange();
  const q = $('#ssQ').value.trim(), ep = +$('#ssEp').value || null;
  if (!q) return ssMsg('Type a show name.', true);
  if (!S.ssLive) { ssMsg('Searching…'); $('#ssList').innerHTML = ''; }
  try {
    if (S.ss.src === 'jimaku') {
      const r = await SubSearch.findShows(q, key, !!S.ssLive);
      if (!r) { ssMsg('Press Enter to search Jimaku for "' + q + '".'); return; }
      const list = r.list;
      S.ss.entries = list;
      ssMsg(list.length ? `${list.length} shows. Pick one${ep ? ` to see episode ${ep}` : ''}.` : 'Nothing found on Jimaku. Try the Japanese or romaji title.');
      $('#ssList').innerHTML = list.map((x, n) => `<div class="ss-item" data-entry="${n}"><b>${esc(x.title)}</b> <span class="hint">${esc(x.ja)}${x.romaji && x.romaji !== x.title ? ' · ' + esc(x.romaji) : ''}</span><span class="ss-count">…</span><a class="ss-open" href="https://jimaku.cc/entry/${encodeURIComponent(x.id)}" target="_blank" rel="noopener" title="Open this show on jimaku.cc">jimaku.cc ↗</a></div>`).join('');
      ssCounts(list);
    } else {
      const list = await SubSearch.osSearch({ query: q, lang: $('#ssLang').value, season: +$('#ssSeason').value || null, ep }, key);
      S.ss.files = list.map(f => ({ ...f, os: true }));
      ssMsg(list.length ? `${list.length} files, most downloaded first.` : 'Nothing found on OpenSubtitles.');
      S.ss.files.sort((a, b) => b.downloads - a.downloads);
      ssFiles();
    }
  } catch (err) { ssMsg(err.message, true); }
});
function ssFiles() {
  $('#ssList').innerHTML = S.ss.files.map((f, n) => `<div class="ss-item ss-file" data-file="${n}"><span>${esc(f.name)}</span><span class="hint">${f.os ? `${esc(f.lang || '')} · ${f.downloads.toLocaleString()} downloads` : `${f.size ? Math.round(f.size / 1024) + ' KB' : ''}`}</span><button class="btn small" type="button">Load</button></div>`).join('')
    || '<p class="hint">No files.</p>';
}
$('#ssList').addEventListener('click', async e => {
  const ent = e.target.closest('[data-entry]');
  if (e.target.closest('a.ss-open')) return;
  if (ent) {
    const x = S.ss.entries[+ent.dataset.entry], ep = +$('#ssEp').value || null;
    ssMsg('Loading files…');
    try {
      let files = await SubSearch.jimakuFiles(x.id, ep, S.ss.keys.jimaku);
      if (!ep) SubSearch.saveCount(x.id, files, n => Folders.parseEp(n).ep);
      if (!files.length && ep) { files = await SubSearch.jimakuFiles(x.id, null, S.ss.keys.jimaku); SubSearch.saveCount(x.id, files, n => Folders.parseEp(n).ep); ssMsg(`No files tagged episode ${ep}; showing all ${files.length} files of ${x.title}.`); }
      else ssMsg(`${files.length} files for ${x.title}${ep ? `, episode ${ep}` : ''}.`);
      S.ss.files = files; S.ss.entry = x;
      ssFiles();
      $('#ssList').insertAdjacentHTML('afterbegin', '<div class="ss-item ss-back" data-back="1">← Back to shows</div>'
        + (S.folder ? `<div class="ss-item ss-all"><span><b>Whole folder</b> · ${esc(folderTitle(S.folder))}: every episode without Japanese subtitles gets its file (by number, then AI)</span><button class="btn small" type="button" data-ssall>Get for all episodes</button></div>` : ''));
    } catch (err) { ssMsg(err.message, true); }
    return;
  }
  if (e.target.closest('[data-back]')) { $('#dlgSubSearch form').requestSubmit(); return; }
  if (e.target.closest('[data-ssall]')) {
    const x = S.ss.entry; $('#dlgSubSearch').close();
    // the list shown may be one episode's files: fetch the show's full list
    folderSubsOnline(x, +$('#ssEp').value ? null : S.ss.files);
    return;
  }
  const row = e.target.closest('[data-file]'); if (!row) return;
  const f = S.ss.files[+row.dataset.file];
  ssMsg('Downloading ' + f.name + '…');
  try {
    let url = f.url, name = f.name, extra = '';
    if (f.os) { const d = await SubSearch.osDownload(f.fileId, S.ss.keys.os); url = d.link; name = d.name || name; if (d.remaining != null) extra = ` (${d.remaining} OpenSubtitles downloads left today)`; }
    const files = await SubSearch.fetchFiles(url, name);
    let pick = files;
    if (files.length > 1) { // a zip of a whole season: take the one for this episode if we can tell
      const ep = +$('#ssEp').value || null;
      const m = ep && files.filter(x => Folders.parseEp(x.name).ep === ep);
      if (m && m.length) pick = [m[0]];
      else { S.ss.files = files.map(x => ({ name: x.name, file: x })); ssMsg(`${files.length} subtitles in that archive. Pick one.`); $('#ssList').innerHTML = files.map((x, n) => `<div class="ss-item ss-zip" data-zip="${n}"><span>${esc(x.name)}</span><button class="btn small" type="button">Load</button></div>`).join(''); S.ss.zip = files; return; }
    }
    await ssLoad(pick[0], extra);
  } catch (err) { ssMsg(err.message, true); }
});
$('#ssList').addEventListener('click', async e => { const z = e.target.closest('[data-zip]'); if (z) await ssLoad(S.ss.zip[+z.dataset.zip], ''); }, true);
async function ssLoad(file, extra) {
  await openSubs(file, S.ss.src === 'os' && $('#ssLang').value === 'en', S.ss.src === 'jimaku');
  $('#dlgSubSearch').close();
  toast(`Loaded ${file.name}${extra}`, 'ok', 3500);
}

// ---------- every dialog behaves the same (UI.md) ----------
// ✕ top-right, Esc, or a click outside closes it. Dialogs where you type something and save it
// ask first if you changed anything. Settings keeps its own unsaved-changes check.
const DLG_SAVE = { dlgLineEdit: '#lineEditSave', dlgScene: '#sceneSave', dlgSceneEdit: '#sceneEditSave' };
const dlgState = d => JSON.stringify([...d.querySelectorAll('input,textarea,select')].map(e => e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value));
function dlgAskClose(d) {
  const ev = new Event('cancel', { cancelable: true });
  if (d.dispatchEvent(ev)) d.close('cancel');
}
for (const d of document.querySelectorAll('dialog')) {
  const x = document.createElement('button');
  x.type = 'button'; x.className = 'dlg-x'; x.textContent = '✕'; x.title = 'Close (Esc)'; x.setAttribute('aria-label', 'Close');
  x.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); dlgAskClose(d); });
  d.prepend(x);
  if (d.id !== 'dlgSettings' && d.id !== 'dlgDicts') d.addEventListener('mousedown', e => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return;
    dlgAskClose(d);
  });
  if (DLG_SAVE[d.id]) {
    new MutationObserver(() => { if (d.open) { d._snap = dlgState(d); const b = d.querySelector('.dlg-dirty'); if (b) b.remove(); } }).observe(d, { attributes: true, attributeFilter: ['open'] });
    d.addEventListener('cancel', e => {
      if (d._force || d._snap == null || dlgState(d) === d._snap) return;
      e.preventDefault();
      let bar = d.querySelector('.dlg-dirty');
      if (!bar) {
        bar = document.createElement('div'); bar.className = 'dlg-dirty';
        bar.innerHTML = '<span>You changed something.</span><span class="spacer"></span><button type="button" class="btn ghost small" data-d="keep">Keep editing</button><button type="button" class="btn ghost small" data-d="discard">Discard</button><button type="button" class="btn small" data-d="save">Save</button>';
        bar.addEventListener('click', ev => {
          const b = ev.target.closest('button'); if (!b) return;
          if (b.dataset.d === 'keep') bar.remove();
          else if (b.dataset.d === 'discard') { d._force = true; d.close('cancel'); d._force = false; }
          else { bar.remove(); $(DLG_SAVE[d.id]).click(); }
        });
        (d.querySelector('form') || d).appendChild(bar);
      }
      bar.scrollIntoView({ block: 'nearest' });
    });
  }
}

// ---------- dialogs move: drag them by their title (double-click the title puts it back) ----------
// 0.32.5 (his ask): a dialog can be dragged partly off screen, but its title bar (the handle) always stays fully
// on screen, so it can never get stuck where you can't grab it. Double-click the title to put it back.
// 0.49.5 (his ask): the title sits inside the scrolling form, so after scrolling down it was measured above the
// dialog, and every resize / reopen pushed the dialog down by the scroll amount until Settings sat at the bottom,
// with the title hidden so it couldn't be dragged back. Now the handle is measured where it sits when the form is
// scrolled to the top, and Settings (KEEP_IN) always stays fully inside the window.
const KEEP_IN = new Set(['dlgSettings']);
function handleBox(d, handle) {
  const h = handle.getBoundingClientRect();
  let sc = 0;
  for (let el = handle.parentElement; el && el !== d; el = el.parentElement) sc += el.scrollTop;
  return { left: h.left, right: h.right, top: h.top + sc, bottom: h.bottom + sc, width: h.width };
}
// the area that must stay inside the window: the title bar, or the whole dialog for KEEP_IN
function keepBox(d, handle) {
  const h = handleBox(d, handle);
  if (!KEEP_IN.has(d.id)) return h;
  const r = d.getBoundingClientRect();
  return { left: Math.min(r.left, h.left), right: Math.max(r.right, h.right), top: Math.min(r.top, h.top), bottom: Math.max(r.bottom, h.bottom), width: r.width };
}
// how far to move so box b is inside the window (top-left wins when it's bigger than the window)
function inside(b, dx = 0, dy = 0) {
  const m = 4;
  if (b.right + dx > innerWidth - m) dx = innerWidth - m - b.right;
  if (b.left + dx < m) dx = m - b.left;
  if (b.bottom + dy > innerHeight - m) dy = innerHeight - m - b.bottom;
  if (b.top + dy < m) dy = m - b.top;
  return [dx, dy];
}
function clampDialog(d) {
  const handle = d.querySelector('h2.dlg-drag'); if (!handle || !d.open) return;
  const b = keepBox(d, handle); if (!b.width) return;
  const [dx, dy] = inside(b);
  if (dx || dy) { const [x, y] = d._pos || [0, 0]; d._pos = [x + dx, y + dy]; d.style.translate = `${d._pos[0]}px ${d._pos[1]}px`; }
}
function makeDraggable(d) {
  const handle = d.querySelector('h2'); if (!handle) return;
  handle.classList.add('dlg-drag'); handle.title = handle.title || 'Drag to move';
  handle.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    const [x0, y0] = d._pos || [0, 0], sx = e.clientX, sy = e.clientY, b = keepBox(d, handle);
    handle.setPointerCapture(e.pointerId);
    const move = ev => {
      // keep the title bar (Settings: the whole dialog) inside the window
      const [dx, dy] = inside(b, ev.clientX - sx, ev.clientY - sy);
      d._pos = [x0 + dx, y0 + dy];
      d.style.translate = `${d._pos[0]}px ${d._pos[1]}px`;
    };
    const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  });
  handle.addEventListener('dblclick', () => { d._pos = null; d.style.translate = ''; });
  // re-check when it opens (the window may have shrunk since) and when the window is resized
  new MutationObserver(() => { if (d.open) requestAnimationFrame(() => clampDialog(d)); }).observe(d, { attributes: true, attributeFilter: ['open'] });
}
addEventListener('resize', () => document.querySelectorAll('dialog[open]').forEach(clampDialog));
document.querySelectorAll('dialog').forEach(makeDraggable);

// ---------- text that doesn't fit its button / tab: shrink it until it does (0.33.4, his ask) ----------
// Runs when something opens, a tab or window size changes, or new UI is drawn. Only touches font-size (style), which
// the observer doesn't watch, so it can't loop. Never below 9 px; past that the text may wrap instead.
const FIT_SEL = 'button, .btn, .tab, .set-tab, summary, .badge, legend';
function fitText(root = document) {
  // 0.45.4 (his ask: no lag on fullscreen): read, then write. Resetting and measuring one element at a time made the
  // browser lay out the whole page once per button (hundreds of times on every resize / fullscreen change).
  const els = [...root.querySelectorAll(FIT_SEL)].filter(el => el.getClientRects().length && !el.closest('#subLayer, #vctl'));
  for (const el of els) if (el.dataset.fit) { el.style.fontSize = ''; el.classList.remove('fit-wrap'); delete el.dataset.fit; }
  const over = els.filter(el => el.scrollWidth > el.clientWidth + 1); // one layout for all of them
  for (const el of over) {
    let size = parseFloat(getComputedStyle(el).fontSize) || 13;
    while (el.scrollWidth > el.clientWidth + 1 && size > 9) { size -= 0.5; el.style.fontSize = size + 'px'; }
    el.dataset.fit = '1';
    if (el.scrollWidth > el.clientWidth + 1) el.classList.add('fit-wrap');
  }
}
let fitT = 0;
const fitSoon = () => { clearTimeout(fitT); fitT = setTimeout(() => requestAnimationFrame(() => fitText()), 250); }; // after a resize / fullscreen change settles
new MutationObserver(ms => {
  if (ms.every(m => m.target.closest && m.target.closest('#subLayer, #transcript, #video, #vctl, #jobs, #toasts'))) return; // subtitles/transcript change all the time
  fitSoon();
}).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'hidden'] });
addEventListener('resize', fitSoon);
fitSoon();

// ---------- lists of checkboxes: shift-click ticks (or unticks) everything between ----------
let shiftDown = false;
document.addEventListener('pointerdown', e => { shiftDown = e.shiftKey; }, true);
document.addEventListener('click', e => {
  const cb = e.target;
  if (!(cb instanceof HTMLInputElement) || cb.type !== 'checkbox') return;
  const list = cb.closest('[data-multi]'); if (!list) return;
  const all = [...list.querySelectorAll('input[type=checkbox]')];
  if ((e.shiftKey || shiftDown) && list._last && list._last !== cb && all.includes(list._last)) {
    const a = all.indexOf(list._last), b = all.indexOf(cb);
    for (let k = Math.min(a, b); k <= Math.max(a, b); k++) all[k].checked = cb.checked;
  }
  shiftDown = false;
  list._last = cb;
}, true);

// Settings → Subtitles: Match timings fills the timing fields (Save keeps them, Cancel puts them back)
$('#setMatch').addEventListener('click', e => {
  const b = e.target.closest('[data-match]'); if (!b) return;
  const f = $('#settingsForm').elements, jo = +f._jpOff.value || 0, eo = +f._enOff.value || 0;
  const r = timingDelta(jo, eo);
  if (!r || r.hits < r.n * 0.3) { toast(r ? `Couldn't find a clear match (${r.hits} of ${r.n} lines).` : 'Load both Japanese and English subtitles first.', 'warn'); return; }
  if (b.dataset.match === 'en') f._enOff.value = Math.round((eo - r.d) * 100) / 100;
  else { f._jpOff.value = Math.round((jo + r.d) * 100) / 100; f._enOff.value = eo; }
  f._enOff.dispatchEvent(new Event('input', { bubbles: true })); f._jpOff.dispatchEvent(new Event('input', { bubbles: true }));
  toast(`${r.hits} of ${r.n} lines line up. Save to keep it.`, 'ok');
});


// ---------- 0.34.0 immersion video: every line you mine, stitched into one MP4 / MP3 ----------
// Each card you make logs its line (times in the video, Japanese + English, the lines around it) in storage minedLines.
async function mineLog(ci, word) {
  if (!S.cues[ci] || !S.videoName) return;
  const st = await chrome.storage.local.get(['minedLines', 'videoDirs']);
  const list = st.minedLines || [];
  if (list.some(m => m.sub === S.subName && m.cue === ci && Date.now() - m.at < 864e5)) return; // the same line twice in a day plays once
  list.unshift(mineSegOf(ci, word, (st.videoDirs || {})[S.videoName] || ''));
  await chrome.storage.local.set({ minedLines: list.slice(0, 3000) });
}
function mineSegOf(ci, word, dir, at = Date.now()) {
  const seg = i => { const x = S.cues[i]; return x ? { a: +(x.start + S.offset).toFixed(2), b: +(x.end + S.offset).toFixed(2), ja: x.text, en: enTextFor(i) || '' } : null; };
  return { at, video: S.videoName, dir, track: audioOrdinal(), word, sub: S.subName, cue: ci, line: seg(ci), prev: seg(ci - 1), next: seg(ci + 1) };
}
// lines to use: the mined-line log, plus queue history of the open episode from before the log existed
async function immLines(days) {
  const st = await chrome.storage.local.get(['minedLines', 'queueHist', 'videoDirs']);
  const out = [...(st.minedLines || [])];
  for (const h of st.queueHist || []) {
    if (out.some(m => m.sub === h.sub && m.cue === h.cue)) continue;
    if (h.sub === S.subName && S.cues[h.cue] && S.cues[h.cue].text === h.line && S.videoName) out.push(mineSegOf(h.cue, h.key, (st.videoDirs || {})[S.videoName] || '', h.at));
  }
  const from = days > 0 ? new Date(new Date().toDateString()).getTime() - (days - 1) * 864e5 : 0;
  return out.filter(m => m.at >= from && m.line).sort((a, b) => a.at - b.at);
}
const IM_KEEP = { imSrc: 'immSrc', imRange: 'immRange', imRepeat: 'immRepeat', imGap: 'immGap', imPad: 'immPad', imContext: 'immContext', imShuffle: 'immShuffle', imMp4: 'immMp4', imMp3: 'immMp3', imSize: 'immSize', imOut: 'immOut' };
async function openImm(src) {
  const s = S.settings;
  for (const [id, key] of Object.entries(IM_KEEP)) { const x = $('#' + id); if (x.type === 'checkbox') x.checked = !!s[key]; else x.value = s[key]; }
  $('#imName').value = 'Immersion ' + new Date().toLocaleDateString('en-CA');
  if (typeof src === 'string') { $('#imSrc').value = src; }
  $('#imCmdBox').hidden = true; $('#imMsg').textContent = '';
  await immCount();
  if (!$('#dlgImm').open) $('#dlgImm').showModal();
}
function immOpts() {
  const n = (id, lo, hi, d) => { const v = +$('#' + id).value; return Number.isFinite(v) && $('#' + id).value !== '' ? Math.max(lo, Math.min(hi, v)) : d; };
  return { src: $('#imSrc').value, days: +$('#imRange').value, repeat: Math.round(n('imRepeat', 1, 5, 2)), gap: n('imGap', 0, 10, 1), pad: n('imPad', 0, 3, 0.5),
    out: $('#imOut').value.trim() || '~/Movies/Kotoba Mine/Immersion', context: $('#imContext').checked, shuffle: $('#imShuffle').checked, mp4: $('#imMp4').checked, mp3: $('#imMp3').checked, size: +$('#imSize').value || 720 };
}
// the save folder as a shell word: ~ and $HOME expand, everything else is taken literally
function immOutSh(p) {
  p = String(p || '').trim().replace(/^["']|["']$/g, '').replace(/\/$/, '') || '~/Movies/Kotoba Mine/Immersion';
  const m = p.match(/^(~|\$HOME)(\/.*)?$/);
  return m ? '"$HOME"' + (m[2] ? shq(m[2]) : '') : shq(p);
}
function immSegs(lines, o) {
  return lines.map(m => {
    const near = (x, gap) => o.context && x && gap < 6 ? x : null;
    const p = near(m.prev, m.line.a - (m.prev ? m.prev.b : 1e9)), q = near(m.next, (m.next ? m.next.a : 1e9) - m.line.b);
    const t0 = Math.max(0, (p ? p.a : m.line.a) - o.pad), t1 = (q ? q.b : m.line.b) + o.pad;
    const cues = [p, m.line, q].filter(Boolean).map(x => ({ a: Math.max(0, x.a - t0), b: Math.min(t1 - t0, x.b - t0), ja: x.ja, en: x.en }));
    return { m, t0, t1, dur: t1 - t0, cues };
  });
}
async function immSource(o) {
  if (o.src !== 'queue') return immLines(o.days);
  const st = await chrome.storage.local.get('videoDirs'), dir = (st.videoDirs || {})[S.videoName] || '';
  return (S.queue || []).filter(q => S.cues[q.cue]).map((q, n) => mineSegOf(q.cue, q.key, dir, Date.now() + n));
}
async function immCount() {
  const o = immOpts(), lines = await immSource(o), segs = immSegs(lines, o);
  $('#imRangeBox').hidden = o.src === 'queue';
  const secs = segs.reduce((t, g) => t + (g.dur + o.gap) * o.repeat, 0), eps = new Set(lines.map(m => m.video)).size;
  $('#imCount').textContent = lines.length ? `${lines.length} line${lines.length === 1 ? '' : 's'} from ${eps} episode${eps === 1 ? '' : 's'} · about ${Math.max(1, Math.round(secs / 60))} min`
    : o.src === 'queue' ? 'Your queue is empty (open the episode the queue belongs to).' : 'No cards made in this range yet. Every card you make from now on is added here (or pick “My queue”).';
  return { o, lines, segs };
}
const srtOf = cues => cues.map((c, k) => `${k + 1}\n${srtTime(c.a)} --> ${srtTime(c.b)}\n${c.text}\n`).join('\n');
function immFfmpeg(segs, o, name) {
  const W = { 1080: 1920, 720: 1280, 480: 854 }[o.size] || 1280, H = { 1080: 1080, 720: 720, 480: 480 }[o.size] || 720;
  const base = safeName(name), hasEn = segs.some(g => g.cues.some(c => c.en.trim()));
  const FF = '"$FFB" -nostdin -hide_banner -loglevel error -y';
  const L = ['# Kotoba Mine immersion video. Paste into Terminal (any folder).', '(',
    'FFB=ffmpeg; for c in /opt/homebrew/opt/ffmpeg-full/bin/ffmpeg /usr/local/opt/ffmpeg-full/bin/ffmpeg; do [ -x "$c" ] && FFB="$c" && break; done',
    'command -v "$FFB" >/dev/null || { echo "ffmpeg is not installed. Install it with: brew install ffmpeg"; exit 1; }',
    `OUT=${immOutSh(o.out)}; mkdir -p "$OUT" && cd "$OUT" || { echo "Could not use the folder $OUT"; exit 1; }`,
    'T=$(mktemp -d) || exit 1; trap \'rm -rf "$T"\' EXIT',
    'findv() { F=""; [ -n "$2" ] && [ -f "$2/$1" ] && F="$2/$1"; [ -n "$F" ] || F=$(mdfind -name "$1" 2>/dev/null | awk -F/ -v n="$1" \'$NF==n\' | head -1); [ -n "$F" ] || F=$(find "$HOME" -type f -name "$3" 2>/dev/null | head -1); printf %s "$F"; }'];
  const vids = [...new Set(segs.map(g => g.m.video))];
  vids.forEach((v, k) => { const dir = (segs.find(g => g.m.video === v).m.dir || '');
    L.push(`V${k}=$(findv ${shq(v)} ${shq(dir)} ${shq(v.replace(/([[\]*?\\])/g, '\\$1'))})`, `[ -n "$V${k}" ] && echo "Video: $V${k}" || echo ${shq('Could not find ' + v + ', its lines are skipped.')}`); });
  const vf = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p${o.gap ? `,tpad=stop_duration=${o.gap}:stop_mode=add:color=black` : ''}`;
  const af = `aresample=48000${o.gap ? `,apad=pad_dur=${o.gap}` : ''}`;
  segs.forEach((g, j) => {
    const id = 's' + String(j + 1).padStart(4, '0'), k = vids.indexOf(g.m.video), len = (g.dur + o.gap).toFixed(2);
    const ja = g.cues.map(c => ({ a: c.a, b: c.b, text: c.ja })), en = g.cues.filter(c => c.en.trim()).map(c => ({ a: c.a, b: c.b, text: c.en }));
    L.push(`echo ${shq(`Line ${j + 1} of ${segs.length}`)}`);
    if (o.mp4) {
      L.push(`cat > "$T/${id}.ja.srt" <<'KM_SUB_END'`, srtOf(ja).trim(), 'KM_SUB_END');
      if (hasEn) L.push(`cat > "$T/${id}.en.srt" <<'KM_SUB_END'`, srtOf(en.length ? en : [{ a: 0, b: 0.1, text: '​' }]).trim(), 'KM_SUB_END');
      L.push(`[ -n "$V${k}" ] && ${FF} -ss ${g.t0.toFixed(2)} -t ${g.dur.toFixed(2)} -i "$V${k}" -i "$T/${id}.ja.srt" ${hasEn ? `-i "$T/${id}.en.srt" ` : ''}-map 0:v:0 -map 0:a:${g.m.track || 0} -map 1:0 ${hasEn ? '-map 2:0 ' : ''}` +
        `-vf "${vf}" -af "${af}" -t ${len} -c:v libx264 -preset veryfast -crf 23 -c:a aac -ar 48000 -ac 2 -b:a 160k -c:s mov_text "$T/${id}.mp4" && ` +
        `for r in ${Array.from({ length: o.repeat }, (_, i) => i + 1).join(' ')}; do echo "file '${id}.mp4'" >> "$T/list.txt"; done`);
    } else {
      L.push(`[ -n "$V${k}" ] && ${FF} -ss ${g.t0.toFixed(2)} -t ${g.dur.toFixed(2)} -i "$V${k}" -map 0:a:${g.m.track || 0} -vn -af "${af}" -t ${len} -c:a aac -ar 48000 -ac 2 -b:a 160k "$T/${id}.m4a" && ` +
        `for r in ${Array.from({ length: o.repeat }, (_, i) => i + 1).join(' ')}; do echo "file '${id}.m4a'" >> "$T/list.txt"; done`);
    }
  });
  L.push('[ -s "$T/list.txt" ] || { echo "No lines could be cut (videos not found)."; exit 1; }');
  if (o.mp4) {
    L.push(`echo ${shq('Joining into ' + base + '.mp4')}`,
      `${FF} -f concat -safe 0 -i "$T/list.txt" -map 0 -c copy -metadata:s:s:0 language=jpn -metadata:s:s:0 handler_name=Japanese -disposition:s:0 default${hasEn ? ' -metadata:s:s:1 language=eng -metadata:s:s:1 handler_name=English -disposition:s:1 0' : ''} -movflags +faststart ${shq(base + '.mp4')} || exit 1`,
      `${FF} -i ${shq(base + '.mp4')} -map 0:s:0 ${shq(base + '.ja.srt')}`);
    if (hasEn) L.push(`${FF} -i ${shq(base + '.mp4')} -map 0:s:1 ${shq(base + '.en.srt')}`);
    if (o.mp3) L.push(`${FF} -i ${shq(base + '.mp4')} -vn -c:a libmp3lame -q:a 4 ${shq(base + '.mp3')}`);
  } else {
    L.push(`${FF} -f concat -safe 0 -i "$T/list.txt" -vn -c:a libmp3lame -q:a 4 ${shq(base + '.mp3')} || exit 1`);
  }
  L.push(`echo ${shq('Done: ' + base)} "in $(pwd)"`, 'if [ "$(uname)" = Darwin ]; then open .; fi', ')');
  return L.join('\n') + '\n';
}
$('#dlgImm').addEventListener('change', e => {
  const key = IM_KEEP[e.target.id];
  if (key) { S.settings[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? +e.target.value : e.target.value.trim(); chrome.storage.local.set({ settings: S.settings }); }
  if (e.target.id !== 'imName') immCount();
});
$('#imGo').onclick = async () => {
  const { o, lines, segs } = await immCount(), name = $('#imName').value.trim() || 'Immersion ' + new Date().toLocaleDateString('en-CA');
  if (!lines.length) { $('#imMsg').textContent = 'No lines to use.'; return; }
  if (!o.mp4 && !o.mp3) { $('#imMsg').textContent = 'Tick Video or Audio.'; return; }
  if (o.shuffle) for (let i = segs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [segs[i], segs[j]] = [segs[j], segs[i]]; }
  const cmd = immFfmpeg(segs, o, name);
  $('#imCmd').value = cmd; $('#imCmdBox').hidden = false;
  navigator.clipboard.writeText(cmd).catch(() => {});
  $('#imMsg').textContent = `Commands for ${lines.length} lines copied. Paste them into Terminal (or Save as .sh).`;
  const st = await chrome.storage.local.get('immersionMade'), made = (st.immersionMade || []).filter(x => x.name !== safeName(name));
  const secs = segs.reduce((t, g) => t + (g.dur + o.gap) * o.repeat, 0);
  made.unshift({ name: safeName(name), at: Date.now(), n: lines.length, min: Math.max(1, Math.round(secs / 60)), mp4: o.mp4, mp3: o.mp3, out: o.out });
  await chrome.storage.local.set({ immersionMade: made.slice(0, 200) });
  if (S.tab === 'clips') renderClipsTab();
};
$('#imCmdCopy').onclick = () => navigator.clipboard.writeText($('#imCmd').value).then(() => toast('Commands copied. Paste them into Terminal.', 'ok', 3000));
$('#imCmdSave').onclick = () => download(new Blob([$('#imCmd').value], { type: 'text/x-shellscript' }), safeName($('#imName').value || 'Immersion') + '.sh');

// ---------- My clips: immersion videos + episode clips, played here when a folder you gave can reach them ----------
async function clipRoots(ask) {
  const roots = [];
  for (const [label, h] of [['clips folder', await Folders.loadKey('clipLib').catch(() => null)], ['save folder', S.clipOut || await Folders.loadOut().catch(() => null)], ['episode folder', S.folder && S.folder.handle]]) {
    if (!h || roots.some(r => r.h === h)) continue;
    let p = await h.queryPermission({ mode: 'read' }).catch(() => 'denied');
    if (p !== 'granted' && ask) p = await h.requestPermission({ mode: 'read' }).catch(() => 'denied');
    roots.push({ label, h, ok: p === 'granted' });
  }
  return roots;
}
async function findDir(h, name, depth = 2) {
  if (h.name === name) return h;
  if (depth <= 0) return null;
  try { for await (const [n, x] of h.entries()) if (x.kind === 'directory') { const f = n === name ? x : await findDir(x, name, depth - 1); if (f) return f; } } catch (e) {}
  return null;
}
async function findFiles(h, names, depth, out) {
  try { for await (const [n, x] of h.entries()) {
    if (x.kind === 'file' && names.has(n) && !out.some(f => f.name === n)) out.push({ name: n, fh: x, dir: h });
    else if (x.kind === 'directory' && depth > 0) await findFiles(x, names, depth - 1, out);
  } } catch (e) {}
  return out;
}
async function mediaIn(dir) {
  const out = [];
  for await (const [n, x] of dir.entries()) if (x.kind === 'file' && /\.(mp4|webm|mkv|mov|m4v|mp3)$/i.test(n)) out.push({ name: n, fh: x, dir });
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
async function playClipFile(it) {
  const file = await it.fh.getFile(), b = it.name.replace(/\.[^.]+$/, '');
  const sib = async n => { try { return await (await it.dir.getFileHandle(n)).getFile(); } catch (e) { return null; } };
  const ja = await sib(b + '.ja.srt'), en = await sib(b + '.en.srt');
  S.skipAuto = !!ja; openVideo(file); if (ja) { await S.mkvProbe; await openSubs(ja); } if (en) await openSubs(en, true);
}
// ---------- Clips tab (0.52.0, his ask: "its own tab, with thumbnails, so I know what they are") ----------
// a small picture of the clip's first line, from the open episode's video
async function clipThumbHere(i) {
  const c = S.cues[i]; if (!c || !S.videoUrl) return null;
  const blob = await frameAt((c.start + c.end) / 2 + S.offset, 320); if (!blob) return null;
  return await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
}
// the made clips of one Library episode, in clip order, with what each card shows (older records only have files + deck)
function clipCardsOf(ep) {
  const made = ep.clips.made, cues = Library.toCues(ep), auto = new Map(clipSplit(ep.clips.n || S.settings.clipLines || 10, cues).map(c => [c.key, c]));
  const scenes = new Map((ep.scenes || []).map(sc => ['s-' + sc.id, sc]));
  return Object.entries(made).map(([key, r]) => {
    const c = auto.get(key), sc = scenes.get(key), m = /^(\d+)-(\d+)$/.exec(key);
    const a = r.a ?? (c ? c.a : sc ? sc.a : m ? +m[1] : null), b = r.b ?? (c ? c.b : sc ? sc.b : m ? +m[2] : null);
    const label = r.label || (c ? `Clip ${pad2(c.no)}` : sc ? sc.name : 'Clip');
    const first = r.first || (cues[a] ? cues[a].text.replace(/\n/g, ' ') : '');
    const base = r.base || (ep.clips.name ? (sc ? `${safeName(ep.clips.name)} ${safeName(label)}` : `${safeName(ep.clips.name)} ${label}`) : '');
    return { key, r, label, custom: r.custom ?? !!sc, a, b, t0: r.t0 ?? (cues[a] || {}).start, t1: r.t1 ?? (cues[b] || {}).end, first, base, order: sc ? -1 : c ? c.no : a ?? 1e9 };
  }).sort((x, y) => x.order - y.order || (x.a ?? 0) - (y.a ?? 0));
}
async function renderClipsTab(ask) {
  const box = $('#clips'); if (!box) return;
  const run = S.clipsTabRun = (S.clipsTabRun || 0) + 1, stale = () => run !== S.clipsTabRun || !box.isConnected;
  const st = await chrome.storage.local.get(['immersionMade', 'immLists']), imm = st.immersionMade || [], pls = st.immLists || [];
  const eps = (await Library.all()).filter(e => e.clips && e.clips.made && Object.keys(e.clips.made).length)
    .sort((x, y) => Math.max(0, ...Object.values(y.clips.made).map(r => r.at || 0)) - Math.max(0, ...Object.values(x.clips.made).map(r => r.at || 0)));
  const roots = await clipRoots(ask), lib = roots.find(r => r.label === 'clips folder'), locked = roots.filter(r => !r.ok);
  if (stale()) return;
  const fold = S.settings.clipFold || {}, isOpen = (k, i) => fold[k] ?? i < 3; // newest three episodes open
  const total = eps.reduce((t, e) => t + Object.keys(e.clips.made).length, 0);
  const groups = eps.map((ep, i) => ({ ep, cards: clipCardsOf(ep) }));
  box.innerHTML = `<div class="lv-sec"><div class="mine-acts">
      ${S.cues.length && S.videoFile ? '<button class="btn small" type="button" id="ctMake">Episode → clips</button>' : ''}
      <button class="btn small ghost" type="button" id="mcImm">Immersion (lines back to back)…</button>
      <button class="btn small ghost" type="button" id="mcPick" title="${lib ? 'Change the folder your clip files are in' : 'Pick Movies › Kotoba Mine (or wherever your clips are) once, so they play here'}">${lib ? 'Clips folder: ' + esc(lib.h.name) : 'Choose clips folder…'}</button>
      ${locked.length ? '<button class="btn small ghost" type="button" id="mcAllow">Allow access to play</button>' : ''}</div>
      ${total ? `<p class="hint">${total} clip${total === 1 ? '' : 's'} from ${eps.length} episode${eps.length === 1 ? '' : 's'}</p>` : ''}</div>
    ${groups.map(({ ep, cards }, i) => `<details class="lv-sec lib-hist ct-ep" data-cfold="${esc(ep.name)}"${isOpen(ep.name, i) ? ' open' : ''}><summary><h4 title="${esc(ep.name)}">${esc(prettyName(ep.name))}</h4> <span class="hint">· ${cards.length} clip${cards.length === 1 ? '' : 's'}</span></summary>
      <div class="ct-grid">${cards.map(c => `<div class="ct-card" data-ep="${esc(ep.name)}" data-key="${esc(c.key)}" title="${esc(c.first)}">
        <div class="ct-pic">${c.r.thumb ? `<img src="${c.r.thumb}" alt="">` : `<span>${esc(c.custom ? '★' : c.label.replace(/^Clip\s*/, ''))}</span>`}<button type="button" class="ct-play" data-ctplay title="Play this clip">▶</button></div>
        <div class="ct-txt"><b>${c.custom ? '★ ' : ''}${esc(c.label)}</b><span class="hint">${c.t0 != null ? `${fmt(c.t0)}–${fmt(c.t1)}` : ''}${c.r.cards ? ` · ${c.r.cards} card${c.r.cards === 1 ? '' : 's'}` : ''}</span>
          <span class="ct-first">${esc(c.first)}</span></div>
        <div class="ct-acts">${c.r.deck ? '<button type="button" class="btn small ghost" data-ctanki title="Show this clip\'s cards in Anki">Anki ↗</button>' : ''}<span class="ct-files"></span></div></div>`).join('')}</div></details>`).join('')}
    ${!eps.length ? `<div class="lv-sec"><p class="hint">No clips yet. Open an episode, then Episode → clips.</p></div>` : ''}
    <div class="lv-sec" id="mcList"></div>`;
  box.querySelector('#mcImm').onclick = () => openImm();
  box.querySelector('#ctMake') && (box.querySelector('#ctMake').onclick = openClips);
  box.querySelector('#mcPick').onclick = async () => { try { const h = await showDirectoryPicker({ id: 'kmClipLib', mode: 'read' }); await Folders.saveKey('clipLib', h); renderClipsTab(); } catch (e) {} };
  if (locked.length) box.querySelector('#mcAllow').onclick = () => renderClipsTab(true);
  box.querySelectorAll('details.ct-ep').forEach(d => d.addEventListener('toggle', () => { S.settings.clipFold = { ...(S.settings.clipFold || {}), [d.dataset.cfold]: d.open }; saveSettings(); }));
  const ok = roots.filter(r => r.ok).map(r => r.h);
  // immersion videos + playlists (as before, under the clips)
  const files = new Map(); // row id → media files
  const immNames = new Set(imm.flatMap(x => [x.name + '.mp4', x.name + '.mp3']));
  const immFiles = []; for (const h of ok) await findFiles(h, immNames, 3, immFiles);
  if (stale()) return;
  const rows = [];
  if (pls.length) rows.push(`<h4>Playlists (play here)</h4>` + pls.map(x => `<div class="q-hist-row"><b>${esc(x.name)}</b> <span class="hint">${x.lines.length} lines · ${new Date(x.at).toLocaleDateString()}</span><button class="btn small ghost" type="button" data-pl="${x.id}">▶ Play</button><button class="icon" type="button" data-plrm="${x.id}" title="Remove">×</button></div>`).join(''));
  if (imm.length) rows.push(`<h4>Immersion videos</h4>` + imm.map((x, k) => {
    const got = immFiles.filter(f => f.name.replace(/\.[^.]+$/, '') === x.name); files.set('i' + k, got);
    return `<div class="q-hist-row"><b>${esc(x.name)}</b> <span class="hint">${x.n} lines · ${x.min} min · ${new Date(x.at).toLocaleDateString()}${got.length ? '' : ' · in ' + esc(x.out || '~/Movies/Kotoba Mine/Immersion')}</span>${got.map((f, n) => `<button class="btn small ghost" type="button" data-mc="i${k}:${n}">▶ ${/mp3$/i.test(f.name) ? 'MP3' : 'Video'}</button>`).join('')}</div>`;
  }).join(''));
  const list = box.querySelector('#mcList');
  list.innerHTML = rows.join(''); list.hidden = !rows.length;
  list.onclick = async e => {
    const pl = e.target.closest('[data-pl]'); if (pl) { playImmList(pl.dataset.pl).catch(err => toast('Could not play: ' + err.message, 'err')); return; }
    const rm = e.target.closest('[data-plrm]');
    if (rm) { const st = await chrome.storage.local.get('immLists'); await chrome.storage.local.set({ immLists: (st.immLists || []).filter(x => x.id !== rm.dataset.plrm) }); renderClipsTab(); return; }
    const b = e.target.closest('[data-mc]'); if (!b) return; const [id, n] = b.dataset.mc.split(':'); const f = (files.get(id) || [])[+n]; if (f) playClipFile(f).catch(err => toast('Could not play it: ' + err.message, 'err')); };
  // each episode's clip files (in its "<name>" folder under a folder you gave)
  const clipFiles = new Map(); // ep name → media files
  for (const { ep, cards } of groups) {
    let got = [];
    for (const h of ok) { const d = ep.clips.name && await findDir(h, safeName(ep.clips.name)); if (d) { got = await mediaIn(d); break; } }
    if (stale()) return;
    clipFiles.set(ep.name, got);
    for (const c of cards) {
      const mine = got.filter(f => c.base && f.name.replace(/\.[^.]+$/, '') === c.base), el = box.querySelector(`.ct-card[data-ep="${CSS.escape(ep.name)}"][data-key="${CSS.escape(c.key)}"]`);
      if (!el) continue;
      el._files = mine; el._clip = c; el._ep = ep;
      el.querySelector('.ct-files').innerHTML = mine.map((f, n) => `<button type="button" class="btn small ghost" data-ctfile="${n}" title="${esc(f.name)}">▶ ${/mp3$/i.test(f.name) ? 'MP3' : 'Video'}</button>`).join('');
    }
  }
  box.querySelectorAll('.ct-card').forEach(el => { if (!el._clip) { const g = groups.find(g => g.ep.name === el.dataset.ep); el._ep = g.ep; el._clip = g.cards.find(c => c.key === el.dataset.key); el._files = []; } });
  box.onclick = e => {
    const card = e.target.closest('.ct-card'); if (!card || !card._clip) return;
    const f = e.target.closest('[data-ctfile]');
    if (f) { playClipFile(card._files[+f.dataset.ctfile]).catch(err => toast('Could not play it: ' + err.message, 'err')); return; }
    if (e.target.closest('[data-ctanki]')) { Anki.guiBrowse(`deck:"${card._clip.r.deck}"`).catch(err => toast('Anki: ' + err.message, 'err')); return; }
    if (e.target.closest('[data-ctplay]') || e.target.closest('.ct-pic')) playClipCard(card._ep, card._clip, card._files);
  };
  clipThumbsFill(groups, clipFiles, stale).catch(e => console.warn('clip thumbs', e));
}
// ▶ on a clip: the open episode plays the range here; else its video file; else open the episode
async function playClipCard(ep, c, files) {
  const here = ep.name === S.subName && S.videoFile;
  if (here && c.t0 != null) {
    S.ctOwn = performance.now(); video.currentTime = Math.max(0, c.t0 + S.offset - 0.3); video.play().catch(() => {});
    S.ctStop = c.t1 + S.offset + 0.4;
    return;
  }
  const vid = (files || []).find(f => !/mp3$/i.test(f.name)) || (files || [])[0];
  if (vid) { await playClipFile(vid); return; }
  // the episode's own video, through a saved show / folder you gave
  const v = ep.clips.video, roots = v ? await immVideoRoots() : [], got = [];
  for (const h of roots) { await findFiles(h, new Set([v]), 3, got); if (got.length) break; }
  if (!got.length) { toast(`I can't reach ${v ? prettyName(v) : 'this episode'}'s video or the clip's files. Save the show's folder in Library › Episode folder, or choose your clips folder.`, 'err', 7000); return; }
  openVideo(await got[0].fh.getFile());
  const t = Date.now(); while ((S.videoName !== v || video.readyState < 1 || ep.name !== S.subName) && Date.now() - t < 15000) await sleep(100);
  if (c.t0 != null && S.videoName === v) { S.ctOwn = performance.now(); video.currentTime = Math.max(0, c.t0 + S.offset - 0.3); video.play().catch(() => {}); S.ctStop = c.t1 + S.offset + 0.4; }
}
video.addEventListener('timeupdate', () => { if (S.ctStop != null && video.currentTime >= S.ctStop) { S.ctStop = null; video.pause(); } });
video.addEventListener('seeking', () => { if (S.ctStop != null && performance.now() - (S.ctOwn || 0) > 500) S.ctStop = null; }); // you jumped yourself: play on
// pictures for clips made before 0.52 (or when no video was reachable): from the clip's video file, else the open episode, else the episode's video in a folder you gave; saved with the clip
async function clipThumbsFill(groups, clipFiles, stale) {
  if (S.clipRun) return; // the clips job is writing these records
  let vroots = null;
  for (const { ep, cards } of groups) for (const c of cards) {
    if (c.r.thumb || c.t0 == null || stale()) continue;
    let url = null;
    const vf = (clipFiles.get(ep.name) || []).find(f => c.base && f.name.startsWith(c.base) && !/mp3$/i.test(f.name));
    if (vf) url = await thumbFromFile(await vf.fh.getFile(), 1);
    else if (ep.name === S.subName && S.videoUrl && c.a != null) url = await clipThumbHere(c.a);
    else if (ep.clips.video) {
      if (!vroots) { vroots = []; for (const sv of await Folders.loadSaved().catch(() => [])) if (sv.handle && await sv.handle.queryPermission({ mode: 'read' }).catch(() => '') === 'granted') vroots.push(sv.handle); if (S.folder && S.folder.handle) vroots.push(S.folder.handle); }
      if (!ep._vfile) { const got = []; for (const h of vroots) { await findFiles(h, new Set([ep.clips.video]), 3, got); if (got.length) break; } ep._vfile = got[0] ? await got[0].fh.getFile() : false; }
      if (ep._vfile) { const cue = Library.toCues(ep)[c.a]; url = cue ? await thumbFromFile(ep._vfile, (cue.start + cue.end) / 2, true) : null; }
    }
    if (!url || stale()) continue;
    c.r.thumb = url;
    await Library.update(ep.name, x => { if (x.clips && x.clips.made && x.clips.made[c.key]) x.clips.made[c.key].thumb = url; return {}; });
    const el = document.querySelector(`.ct-card[data-ep="${CSS.escape(ep.name)}"][data-key="${CSS.escape(c.key)}"] .ct-pic`);
    if (el) { const s = el.querySelector('span'); if (s) s.outerHTML = `<img src="${url}" alt="">`; }
  }
  if (S.thumbVideo) { URL.revokeObjectURL(S.thumbVideo.src); S.thumbVideo.removeAttribute('src'); S.thumbVideo.dataset.f = ''; }
}
async function thumbFromFile(file, t, keep) {
  const v = S.thumbVideo || (S.thumbVideo = Object.assign(document.createElement('video'), { muted: true, preload: 'auto' }));
  const id = file.name + file.size;
  const wait = (setup, ms) => new Promise(r => { const to = setTimeout(() => r(false), ms); setup(() => { clearTimeout(to); r(true); }); });
  if (v.dataset.f !== id) { if (v.src) URL.revokeObjectURL(v.src); v.src = URL.createObjectURL(file); v.dataset.f = id; if (!await wait(d => v.onloadeddata = d, 15000)) { v.dataset.f = ''; return null; } }
  if (!await wait(d => { v.onseeked = d; v.currentTime = Math.min(t, (v.duration || t + 1) - 0.1); }, 10000)) return null;
  const blob = await Clipper.frameFromVideo(v, 320); if (!blob) return null;
  const url = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
  if (!keep) { URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.dataset.f = ''; }
  return url;
}

// ---------- 0.35.0 ▶ Play here: the immersion lines back to back in this player, saved as playlists ----------
async function immPlayClick() {
  const { o, lines, segs } = await immCount();
  if (!lines.length) { $('#imMsg').textContent = 'No lines to play.'; return; }
  if (o.shuffle) for (let i = segs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [segs[i], segs[j]] = [segs[j], segs[i]]; }
  const name = $('#imName').value.trim() || (o.src === 'queue' ? 'Queue ' : 'Immersion ') + new Date().toLocaleDateString('en-CA');
  const st = await chrome.storage.local.get('immLists'), lists = (st.immLists || []).filter(x => x.name !== name);
  lists.unshift({ id: Date.now().toString(36), name, at: Date.now(), o: { repeat: o.repeat, gap: o.gap, pad: o.pad, context: o.context }, lines: segs.map(g => g.m) });
  await chrome.storage.local.set({ immLists: lists.slice(0, 50) });
  $('#dlgImm').close();
  await immPlay(segs, o, name);
}
$('#imPlay').onclick = () => immPlayClick().catch(e => toast('Could not play: ' + e.message, 'err'));
// folders that may hold other episodes' videos (asks for access while the click still counts)
async function immVideoRoots() {
  const hs = [];
  for (const sv of await Folders.loadSaved().catch(() => [])) if (sv && sv.handle) hs.push(sv.handle);
  if (S.folder && S.folder.handle) hs.push(S.folder.handle);
  for (const r of await clipRoots(false)) hs.push(r.h);
  const out = [];
  for (const h of hs) {
    if (out.includes(h)) continue;
    let p = await h.queryPermission({ mode: 'read' }).catch(() => 'denied');
    if (p !== 'granted') p = await h.requestPermission({ mode: 'read' }).catch(() => 'denied');
    if (p === 'granted') out.push(h);
  }
  return out;
}
async function immPlay(segs, o, name) {
  immStop(true);
  const others = [...new Set(segs.map(g => g.m.video))].filter(v => v !== S.videoName);
  const files = new Map();
  if (others.length) {
    const roots = await immVideoRoots();
    for (const v of others) { const got = []; for (const h of roots) { await findFiles(h, new Set([v]), 3, got); if (got.length) break; } if (got.length) files.set(v, got[0].fh); }
  }
  const play = segs.filter(g => g.m.video === S.videoName || files.has(g.m.video));
  const skipped = segs.length - play.length;
  if (!play.length) { toast(`None of these lines are from the open episode, and I can't reach their videos. Open the episode, or save its folder in Library › Episode folder.`, 'err', 8000); return; }
  if (skipped) toast(`${skipped} line${skipped === 1 ? '' : 's'} skipped: I can't reach ${skipped === 1 ? 'its' : 'their'} video. Save the show's folder in Library › Episode folder to include them.`, 'info', 7000);
  // the open episode first, then one episode at a time, so it doesn't switch videos back and forth (unless shuffled)
  if (!S.settings.immShuffle) play.sort((a, b) => (a.m.video === S.videoName ? 0 : 1) - (b.m.video === S.videoName ? 0 : 1) || a.m.video.localeCompare(b.m.video) || a.m.at - b.m.at);
  if (S.run) endRun();
  S.stopAt = null;
  S.imm = { segs: play, k: 0, rep: 0, o, name, files, timer: null, own: 0, iv: null };
  S.imm.iv = setInterval(immTick, 40);
  immGo();
}
async function immGo() {
  const r = S.imm; if (!r) return;
  const g = r.segs[r.k];
  clearTimeout(r.timer); r.waiting = false;
  if (g.m.video !== S.videoName) {
    immShow('Opening ' + prettyName(g.m.video) + '…');
    const file = await r.files.get(g.m.video).getFile();
    r.switching = true;
    openVideo(file);
    const t = Date.now();
    while (S.imm === r && (S.videoName !== g.m.video || video.readyState < 1) && Date.now() - t < 15000) await new Promise(res => setTimeout(res, 100));
    r.switching = false;
    if (S.imm !== r) return;
    if (S.videoName !== g.m.video) { toast('Could not open ' + g.m.video, 'err'); immNext(true); return; }
  }
  r.own = performance.now();
  video.currentTime = g.t0;
  video.play().catch(() => {});
  immShow();
}
function immTick() {
  const r = S.imm; if (!r || r.waiting || r.switching) return;
  const g = r.segs[r.k];
  if (!g || video.paused || video.seeking || S.videoName !== g.m.video) return;
  if (video.currentTime >= g.t1) { video.pause(); immNext(); }
}
function immNext(now) {
  const r = S.imm; if (!r) return;
  if (!now && ++r.rep < r.o.repeat) { r.waiting = true; r.timer = setTimeout(() => S.imm === r && immGo(), r.o.gap * 1000); immShow(); return; }
  r.rep = 0;
  if (++r.k >= r.segs.length) { toast(`Played ${r.segs.length} line${r.segs.length === 1 ? '' : 's'}: ${r.name}`, 'ok', 4000); immStop(); return; }
  r.waiting = true; r.timer = setTimeout(() => S.imm === r && immGo(), now ? 0 : r.o.gap * 1000); immShow();
}
function immStop(quiet) {
  const r = S.imm; if (!r) return;
  clearTimeout(r.timer); clearInterval(r.iv);
  S.imm = null; $('#immBar').hidden = true;
}
function immShow(msg) {
  const r = S.imm; if (!r) return;
  $('#immBar').hidden = false;
  $('#immBarTxt').textContent = msg || `${r.name} · ${r.k + 1}/${r.segs.length}${r.o.repeat > 1 ? ` · ×${r.rep + 1}` : ''}`;
}
$('#immNext').onclick = () => { if (S.imm) { video.pause(); immNext(true); } };
$('#immStopBtn').onclick = () => { video.pause(); immStop(); };
// Space during the gap: go on now
video.addEventListener('play', () => { const r = S.imm; if (r && r.waiting && !r.switching) { clearTimeout(r.timer); immGo(); } });
// you jumped somewhere yourself: stop
video.addEventListener('seeking', () => {
  const r = S.imm; if (!r || r.switching || performance.now() - r.own < 1500) return;
  const g = r.segs[r.k]; if (g && video.currentTime >= g.t0 - 1 && video.currentTime <= g.t1 + 1) return;
  immStop();
});
async function playImmList(id) {
  const st = await chrome.storage.local.get('immLists'), x = (st.immLists || []).find(l => l.id === id); if (!x) return;
  const o = { ...immOpts(), ...x.o };
  await immPlay(immSegs(x.lines, o), o, x.name);
}


// ---------- 0.35.1 skip names, sound effects and cries (AI, once per episode, kept per show) ----------
// storage noiseWords[showKey] = { skip: { word: 'name'|'sound'|'cry' }, asked: [words already asked] }
async function noiseLoad() {
  const sk = showKey(), all = (await chrome.storage.local.get('noiseWords')).noiseWords || {};
  S.noise = all[sk] || { skip: {}, asked: [] }; S.noise.key = sk;
}
async function noiseSave() {
  const all = (await chrome.storage.local.get('noiseWords')).noiseWords || {};
  all[S.noise.key] = { skip: S.noise.skip, asked: S.noise.asked.slice(-5000) };
  await chrome.storage.local.set({ noiseWords: all });
}
function noiseRefresh() {
  for (const ws of S.words.values()) delete ws.st; S.stVer = (S.stVer || 0) + 1;
  S.noiseBusy = true; try { analyzeEpisode(); } finally { S.noiseBusy = false; }
  renderSubtitle(true); renderTranscript(); if (S.tab === 'mine' || S.tab === 'level') showTab(S.tab);
}
async function noiseAuto(force) {
  if (S.noiseBusy || S.noiseRun || !S.cues.length || S.settings.aiMode === 'off') return;
  if (!force && S.noiseFail && Date.now() - S.noiseFail < 300000) return;
  if (!S.noise || S.noise.key !== showKey()) { await noiseLoad(); if (Object.keys(S.noise.skip).length) noiseRefresh(); }
  // the new words of this episode that haven't been asked about yet, each with a line it's in
  const asked = new Set(S.noise.asked), ask = new Map();
  S.cues.forEach((c, i) => {
    const ws = wordsFor(i) || [], st = cueStatus(i) || [];
    ws.forEach((w, k) => { const key = wordKey(w); if ((st[k] === 'NEW' || st[k] === 'UNKNOWN') && !asked.has(key) && !ask.has(key)) ask.set(key, c.text.replace(/\n/g, ' ')); });
  });
  if (!ask.size && !force) return;
  S.noiseRun = true;
  try {
    const list = [...ask].slice(0, 400);
    const reply = await AI.ask(`Words from one episode of a Japanese show's subtitles (file: "${S.videoName || S.subName}"), each with a line it appears in:\n` +
      list.map(([w, l]) => `${w} ← ${l}`).join('\n') +
      `\n\nWhich of these are NOT vocabulary a learner needs to count as unknown words? Pick only:\n- name: a person, character, pet, place, school, shop or group name (also a nickname or a name split oddly by the parser)\n- sound: a sound effect or onomatopoeia used as a noise (ドン, ガタッ, ピンポーン), not mimetic words used as normal adverbs or verbs (ゆっくり, ドキドキする stay)\n- cry: an interjection, scream, laugh, filler or stretched cry (ええっ, うわあ, ふふ, あー)\nReply one per line as: word | name|sound|cry. Copy the word exactly. Reply NONE if there are none.`);
    const kinds = { name: 'name', sound: 'sound', cry: 'cry' }, got = [];
    for (const line of String(reply).split('\n')) {
      const m = line.replace(/^[\s\-*•\d.)]+/, '').split('|').map(x => x.trim());
      if (m.length >= 2 && ask.has(m[0]) && kinds[m[1].toLowerCase()]) { S.noise.skip[m[0]] = kinds[m[1].toLowerCase()]; got.push(m[0]); }
    }
    S.noise.asked.push(...list.map(([w]) => w));
    await noiseSave();
    const names = got.filter(w => S.noise.skip[w] === 'name');
    if (names.length) await ignoreNames(names).catch(() => {});
    if (got.length) { toast(`Skipping ${got.length} name${got.length === 1 ? '' : 's'} / sound${got.length === 1 ? '' : 's'} in this show (Settings › Migaku / Anki).`, 'ok', 3500); noiseRefresh(); }
  } catch (e) { console.warn('noise AI', e); S.noiseFail = Date.now(); }
  finally { S.noiseRun = false; }
}
function renderNoiseList() {
  const box = $('#noiseList'); if (!box) return;
  const sk = S.noise && S.noise.skip || {}, ents = Object.entries(sk);
  box.innerHTML = (ents.length ? ents.map(([w, k]) => `<span class="badge">${esc(w)} <small>${k}</small> <button type="button" class="icon" data-unnoise="${esc(w)}" title="Count it again">×</button></span>`).join(' ') : 'Nothing skipped yet.') +
    ` <button type="button" class="btn small ghost" id="noiseAgain">Ask AI again</button>`;
}
$('#noiseBox').addEventListener('toggle', async () => { if ($('#noiseBox').open) { if (S.cues.length && (!S.noise || S.noise.key !== showKey())) await noiseLoad(); renderNoiseList(); } });
$('#noiseList').addEventListener('click', async e => {
  const x = e.target.closest('[data-unnoise]');
  if (x && S.noise) { delete S.noise.skip[x.dataset.unnoise]; await noiseSave(); renderNoiseList(); noiseRefresh(); return; }
  if (e.target.id === 'noiseAgain' && S.noise) { S.noise.asked = []; await noiseSave(); $('#noiseList').textContent = 'Asking…'; await noiseAuto(true); renderNoiseList(); }
});
$('#skipNoiseTx').onchange = e => { S.settings.skipNoise = e.target.checked; saveSettings(); noiseRefresh(); if (e.target.checked) noiseAuto(); };


// ---------- 0.35.2 API model: a list of the models your key can use (Anthropic GET /v1/models), cached; "Other…" takes any id ----------
const MODEL_FALLBACK = [{ id: 'claude-opus-5-5', name: 'Claude Opus 5.5' }, { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' }, { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' }];
let apiModelList = null;
function fillModelSelect(models) {
  const sel = $('#apiModelSel'); if (!sel) return;
  models = models || apiModelList || MODEL_FALLBACK;
  const keep = sel.value || S.settings.apiModel, cur = S.settings.apiModel;
  const list = [...models];
  for (const id of [cur, keep]) if (id && id !== '__other' && !list.some(m => m.id === id)) list.push({ id, name: id + ' (your choice)' });
  sel.innerHTML = list.map(m => `<option value="${esc(m.id)}">${esc(m.name && m.name !== m.id ? `${m.name} · ${m.id}` : m.id)}</option>`).join('') + '<option value="__other">Other (type a model id)…</option>';
  sel.value = keep && keep !== '__other' ? keep : cur;
  $('#apiModelOtherBox').hidden = true;
}
async function loadApiModels(force) {
  const st = await chrome.storage.local.get('apiModels'), c = st.apiModels;
  if (c && c.ids && c.ids.length) { apiModelList = c.ids; fillModelSelect(); }
  const key = ((form.elements.apiKey && form.elements.apiKey.value) || S.settings.apiKey || '').trim();
  if (!key || (!force && c && c.key === key.slice(-6) && Date.now() - c.at < 864e5)) return;
  try {
    const res = await fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !Array.isArray(j.data)) throw new Error((j.error && j.error.message) || 'HTTP ' + res.status);
    const ids = j.data.filter(m => /^claude/.test(m.id)).map(m => ({ id: m.id, name: m.display_name || m.id }));
    if (!ids.length) return;
    apiModelList = ids; fillModelSelect();
    await chrome.storage.local.set({ apiModels: { at: Date.now(), key: key.slice(-6), ids } });
  } catch (e) { console.warn('models list', e); }
}
$('#apiModelSel').addEventListener('change', e => {
  const other = e.target.value === '__other';
  $('#apiModelOtherBox').hidden = !other;
  if (other) { $('#apiModelOther').value = ''; $('#apiModelOther').focus(); }
});
$('#apiModelOther').addEventListener('change', e => {
  const id = e.target.value.trim(); if (!id) return;
  const sel = $('#apiModelSel');
  if (![...sel.options].some(o => o.value === id)) sel.add(new Option(id, id), sel.options[sel.options.length - 1]);
  sel.value = id; $('#apiModelOtherBox').hidden = true;
  sel.dispatchEvent(new Event('input', { bubbles: true }));
});
form.elements.apiKey && form.elements.apiKey.addEventListener('change', () => loadApiModels(true));
// 0.42: Speed can also be changed from Kotoba Manga's popup; keep it, so the next save here doesn't put it back
chrome.storage.onChanged.addListener((ch, area) => {
  const v = area === 'local' && ch.settings && ch.settings.newValue && ch.settings.newValue.aiSpeed;
  if (v && v !== S.settings.aiSpeed) { S.settings.aiSpeed = v; const f = document.querySelector('[name="aiSpeed"]'); if (f) f.value = v; }
});
