# Kotoba Mine: how it fits together

Read this before changing Kotoba Mine. It says where things live so you can open the right part instead of the whole thing.
Feature history (what each version added and why) is in README.md. UI rules are in ../UI.md.

## Files

| File | What it is |
|---|---|
| `extension/player.html` | The whole app page: top bar, video stage, side tabs, every `<dialog>`, the Settings form (fields are `name=` the setting key). |
| `extension/player.js` | All app logic (~5,900 lines, plain script, everything global). Sections start with `// ---------- name ----------`; `grep -n "^// ----------" player.js` gives the table of contents. |
| `extension/player.css` | All styles. |
| `extension/background.js` | Service worker: toolbar button, omnibox `jimaku`, Migaku capture (webRequest), and `importScripts` of the js/ modules for the Kotoba Everywhere / Manga link (incl. anki.js + forms.js for `km-add-card`). Keep `js/external.js` imported. |
| `extension/bridge.js` | Content script on every page, active only on the Claude companion artifact (`<meta name="kotoba-mine-companion">`); relays AI requests via `postMessage`. |
| `extension/migaku-sync.js`, `migaku-hook.js` | Content scripts on study.migaku.com: read Migaku's IndexedDB word list; capture its writes. |
| `extension/data/config.json` | `defaultCompanion`: the shared companion artifact link every new install uses. |
| `extension/js/*.js` | Modules, each an IIFE that defines one global (below). Loaded by player.html before player.js. |
| `extension/lib/` | kuromoji (tokenizer), lame (MP3), sql.js (Migaku DB), jszip. |
| `extension/dict/` | kuromoji dictionary files. |
| `companion/index.html` | Source of the "Kotoba Mine companion" Claude artifact (AI via the user's own Claude account). |
| `test/` | Playwright tests, mocks and fixtures. See Testing. |

### js/ modules (global name → job)

| Global | File | Job |
|---|---|---|
| `EN` | english.js | COPY of kotoba-everywhere/extension/lib/english.js (lemmatizer, STOP words). Used by mixed English (`enMixLine` in player.js, settings `enMix` off/known/learning + `enMixFuri`). |
| `Forms` | forms.js | `Forms.find(note)` / `Forms.html(note, cls)`: fixed list of grammar forms (regex on the breakdown note → closed <details> with meaning, how it's made, example). Used in the breakdown panel (`bd-form`) and card `breakdownHTML` (`km-form`). |
| `AI` | ai.js | `AI.ask(prompt, {json})` through the companion tab (default) or API key; prompts incl. `BREAKDOWN_RULES`, `breakdownPrompt`, `cardPrompt`. 0.45.3: companion asks race a watch (aiWatchMs 10 s → `probe` = tiny quick-model question; no answer → stale, reload + retry); `AI.liveCheck()` (player `checkAI` every 5 s: ping, probe at most every 10 min / once a minute while failing) → status state closed/asleep/silent/needsConnect/failing/ok. |
| `Anki` | anki.js | AnkiConnect: `invoke(action, params)` (60 s limit), `TYPES` (card types → note types + templates), `ensureModel/ensureDeck/addNote/storeMedia/findWord/guiBrowse`. |
| `Clipper` | audio.js | Audio from the video: `recordPCM(url,t0,t1,speed)` on a hidden `<video>` through an AudioWorklet, `record` → MP3, `encodeMp3`, `frameFromVideo`. Never decode a whole file for clips. |
| `JP` | jp.js | Kana/kanji helpers, morae, pitch pattern names. |
| `DictDB` | dictdb.js | Yomitan dictionaries + frequency lists in IndexedDB `kotoba-mine`. |
| `Migaku`, `MigakuWrite` | migaku.js, migaku-write.js | Known/learning words (Migaku + Anki + own marks), `status/mark/setMark/combined`; writing statuses back into Migaku's DB. |
| `WordAudio` | wordaudio.js | Word audio: JapanesePod101, VOICEVOX (:50021), hummed melody; pitch-pattern sets. |
| `Library` | library.js | IndexedDB `kotoba-lib`: every subtitle file opened (cues, comprehension, scenes, clips), daily `stats`. |
| `Folders` | folders.js | Episode folders: directory handles in IDB `kotoba-folders`, `parseEp(name)` (season/episode from a file name), `langOf`, saved shows. |
| `Subs` | subs.js | Parse .srt/.ass/.vtt → cues `{start,end,text}`; `activeIndex`. |
| `MKV` | mkv.js | Read MKV headers: tracks, embedded subtitles (`extractSubs`), keep one audio track (`onlyAudio`). |
| `SubSearch` | subsearch.js | Jimaku + OpenSubtitles APIs, zip unpacking (`fetchFiles`), `guessTitle`. |
| `Grammar` | grammar.js | Grammar points N5–N1 (regex). Also loaded by the background (0.48): external.js `km-grammar` (spot + match spans), `km-grammar-ai` (AI check per video → storage `grammarAI[key] {n, at, hits:[[id, line, start, end]]}`), `km-grammar-known`; `km-add-card` kind `grammar` = cloze only, deck `<deck>::Grammar`; 0.48.1: AI check `gramCardPrompt` → `gramFix` (right point, hidden part → target, here/note, 1–2 examples into Examples), part wrapped in `.km-gram`, sentence audio kept. |
| `Jobs` | jobs.js | Background job cards (`Jobs.start(title)` → `update/done`). |
| `Tracker` | tracker.js | Immersion tracker counts (0.38). 0.47: `ankiDecks()` → `track[day].anki` = `{reviews, newCards, newWords, sec, decks: {name: {n answers, sec, nw new cards, rv review cards}}, types: {card type: same}}`; new = first answer ever today; `newWords` = distinct Word of today's new cards (cloze + word audio of one word = 1). Companion `ankiCard` / `onTrack` show them. Loaded by the player AND the background. `add('src.key', n)` (debounced 1.5 s) → storage `track[day][src][key]` (src km / ke / manga / yt / anki, + `migakuKnown`); a day ends at 4 AM (`day()`). `logTime` → `trackLogs` (until the companion has them). Background: `startBackground` → every ≤15 s `refreshOthers` (Anki reviews/new, Migaku known) + `push` (last 3 days + logs → companion tab via bridge `km-track` → page `{km:'track'}` → reply `{km:'tracked', today:{logMin, goalMin}}` → storage `trackRemote`). Other extensions may only add `Tracker.EXTERNAL` keys (external.js `km-track`); 0.40: `yt.activeSec` / `yt.passiveSec` / `yt.words` / `yt.lookups` from Kotoba Manga's YouTube subtitles, and `km-add-card` counts `yt.cards` when the source starts with "YouTube" (else `manga.cards`). |
| `Pitch` | pitch.js | Pitch tracking (feature turned off: `PITCH_TRAINING=false`). |
| `Wave` | wave.js | Shadowing waveforms (0.45): `analyse(pcm, rate)` → 10 ms peak/RMS envelope + voiced range, `draw(canvas, nat, you, head)`, `play(w)` (AudioBuffer of the voiced part), `decode(blob)`. |
| (external) | external.js | `onMessageExternal` API for Kotoba Everywhere / Kotoba Manga (fixed extension IDs). `km-add-card` (Manga's Game window; kinds word / chunk / line, optional WAV `audio` → MP3 via `Clipper.encodeMp3`, `before`/`after` context) builds a card in the service worker: no DOM there, so glossaries go through `DictDB.toText`, not `toHTML`. Also `km-card-types(-set)` (ct_* / ctDeck_* settings), `km-undo-card`, `km-open-note`, `km-fixes` / `km-fix-save` (wordFixes; games use show key `game: <name>`); settings/wordFixes writes go through one queue (`oneAtATime`). `km-pitch` (pitch patterns for words) and `km-sub-style` (0.39.1: subSize / subBottom / subShadow / subBox, 0.40: + subEnSize; 0.41 `km-freq` {words} → frequency ranks (first rank-based list); 0.40.2 `km-known` also returns `anki` (forms in ankiWords); 0.40.1 `km-anki-find` / `km-anki-open` {word} (Anki.findWord → counts / guiBrowse) for Manga's "Open in Anki ↗"; 0.45.1 `km-anki-notes` {word} → KM notes {id, model, decks, sentence} + other count, `km-anki-delete` {word, ids} → deletes only ids among that word's KM notes, unmarks Migaku mined when none left (card 🗑 Remove from Anki; 0.45.2 both use `Anki.wordNotes` / `Anki.deleteWordNotes`, also behind the player pop-up's 🗑 Remove → `openRemoveBox`), so Kotoba Manga's YouTube subtitles look like the player's). |

## State

- `S` (top of player.js): the live session. Important fields: `settings`, `cues` (Japanese lines; `c.raw` = original text when speaker names were removed), `enCues`, `videoFile/videoName/videoUrl`, `subName` (Library key of the Japanese subtitles), `offset`, `words` (cache of tokenized lines, `wordsFor(i)`), `mine` (analysis from `analyzeEpisode()`; 0.40.2 adds `learnLines` / `ankiLines` for the transcript filters Learning words / Words in Anki), `folder` (open episode folder: `eps`, `subs`, `imports`, `over`), `aiCache` (breakdowns by line text), `primeMax`/`primeBack` (furthest line primed / lines you went back to get the full prime), `speakerNames`, `showTitles`.
- `DEFAULTS` (top of player.js): every setting with its default. Settings are saved as one object `settings` in `chrome.storage.local`; the Settings dialog binds inputs by `name`.
- `video` = the main `<video>`.

## Saved data

`chrome.storage.local` keys: `settings`, `subMemory` (per video name: `{jp, en}` subtitles you attached; write only through `subMemSet`/`subMemPut`, which queue writes), `folderOver` (table picks), `folderImports`, `epComp` (comprehension per episode), `en:<name>` + `enList` (English subtitles), `wordFixes` (reading fixes: global + per show + per line; Kotoba Manga games under `game: <name>`), `wordMarks`, `migakuWords`, `ankiWords`, `migakuPending`, `mineQueue`, `minedWords`, `grammarKnown`, `stats`, `cardsSinceSync`, `speakerAI` (AI speaker names per show), `showTitles` (AI short titles per show), `audioPicks`, `offsets`, `enOffsets`, `videoDirs`, `jimakuKey`, `jimakuCatalog/Queries/Counts`, `jimakuEp` (0.46: per show+episode Jimaku file list for Kotoba Web's bettermelon, a day), `bdCache`, `pitchQuiz`, `track` + `trackLogs` + `trackRemote` + `trackFree` (immersion tracker, js/tracker.js), `watchPos` {videoName: {t, dur, at, show}} (continue watching, 0.39).

IndexedDB: `kotoba-mine` (dictionaries), `kotoba-lib` (Library), `kotoba-folders` (folder handles, saved shows, clip output folder `clipOut`, My clips folder `clipLib` via `Folders.saveKey/loadKey`), `kotoba-migaku-backup`.

`showKey(name)` turns a file name into a per-show key (used by wordFixes, speakerAI, showTitles).

Also `apiModels` {at, key: last 6 chars, ids} (Settings › AI model list from GET /v1/models, `loadApiModels`/`fillModelSelect`), `noiseWords[showKey]` {skip:{word:name|sound|cry}, asked} (AI, `noiseAuto` from analyzeEpisode when settings.skipNoise; `isMineable` skips them and name fixes), `namesIgnored` (names already marked IGNORED by `ignoreNames`, so an unmark sticks), `minedLines` (every card's line: video, dir, audio track, times incl. offset, ja/en, prev/next; logged by `mineLog` in makeCard, not for clip cards) and `immersionMade` (immersion videos made).

## Main flows

- **Open a video**: `openVideo(file)` → MKV probe (`inspectMkv`) → `autoSubs(file)` picks Japanese/English (memory → embedded track → Library basename match). Folder episodes go through `openEpisode(k)` (memory beats folder match).
- **Load subtitles**: `openSubs(file)` → `loadSubText` → `loadCues(cues, name)` → `speakerSetup` (regex, then AI) → `analyzeEpisode()` → `renderTranscript/renderSubtitle` → `Library.remember` → `subMemSet({jp})`. English: `loadEnglish`.
- **Hover**: `showPopup(h)` → `lookupWord(w)` (dictionaries + pitch) → `wordStatusLine` (Migaku/Anki status, Open in Anki), `markRowHTML` (status buttons).
- **Breakdown**: `getBreakdown(i)` → `AI.ask(AI.breakdownPrompt…, {tier: AI.tiers()[1]})`, cached in `S.aiCache` + `bdCache`; reading mismatches → `wordFixes`. 0.42: `explain(i)` also asks `getQuick(i)` → `AI.quick` (translation only, tier `AI.tiers()[0]`, `light`: never reloads the companion, one try) at the same time and shows it (`quickHTML`) until the breakdown arrives. `settings.aiSpeed` fastest/balanced/best → tiers (quick/default/complex); the bridge passes `tier` to the companion (`sample(…, {modelTier})`); API key: quick = Haiku. 0.43–0.44: a grammar chunk has `gram` (pattern name from #4); opening its lazy toggle (`Forms.lazy`) calls `AI.deep` (#4 parts / #5 literal / #6 pattern, parsed by `parseDeep`) and stores `parts`, `lit`, `pattern` on the chunk; `Forms.deep(c, fmt, cls, card)` renders them (panel, cards, Kotoba Manga). 0.45.5: cards call `AI.fillGrammar(bd, sentence)` first (every unloaded grammar chunk, parallel, 45 s each) so the Breakdown field explains them; `Forms.grammarButton(root, cls)` = "Explain grammar (N)" opens all toggles; `km-add-card` also runs `AI.cardPrompt` (aiOnCards) like makeCard.
- **Shadowing** (H): `shadowTurn(i)` pauses at the line end, records the mic (`MediaRecorder`), waits (`S.shadowWait`, Space) and plays you back (`S.shadowAudio`, Space ends it via `shadowCut`). 0.45 waveforms (settings `shadowWave`, `shadowWaveMode` both/you/nat): `Clipper.recordPCM` (2×) reads the line while you speak → `S.wave.nat`; your take → `S.wave.you`; `waveLoop` puts a stand-in in `S.shadowAudio` and `wavePlay(mode)` alternates until Space; ↻ Again resolves it with `true` and `shadowTurn` records again. Panel `#wavePanel` closes when the video plays. Test: shadowwave.js.
- **Card types**: `settings.ct_<type>` / `ctDeck_<type>` = defaults for every mine; the C chooser (`openCardChooser`) and the Queue tab's `#qCardSet` (`qCardSetHTML`) write back to them (+ `chooseCtx`, used by Q and batches).
- **Folder table ↔ open episode**: a table pick for the open episode runs `applyEpSubs(ep, lang)` (no video reload); `subMemSet1` re-renders the Library table when it's showing. Saved shows: `#fdShows` details (`settings.savedOpen`).
- **Immersion video**: `openImm` (#dlgImm, settings imm*) → `immLines(days)` (minedLines + queueHist of the open episode) → `immSegs` → `immFfmpeg` script: per line an MP4 segment (scaled/padded, tpad/apad gap, its own JA/EN mov_text cues, ZWSP cue when no English) → concat -c copy (repeat = listed N times) → extract .ja/.en.srt + MP3, in ~/Movies/Kotoba Mine/Immersion. Library › My clips (`renderMyClips`) finds files through clipLib / clipOut / folder handles and plays them (`playClipFile`). Test: immersion.js (runs real ffmpeg).
  ▶ Play here (0.35): `immPlayClick` → playlist saved in storage `immLists` → `immPlay` (finds other episodes' videos via `immVideoRoots`: saved shows, folder, clip roots) → `S.imm` {segs,k,rep}, `immTick` 40 ms timer pauses at t1, `immNext` (repeat/gap), `#immBar`. primeTick and stopModeArm skip while `S.imm`. Test: immplay.js.
- **Immersion tracker** (0.38): player `trackTick` (2 s timer, wall clock, works in background tabs) adds `km.activeSec` / `passiveSec` (S.imm or settings.trackMode) / `freeSec` (stopwatch `S.trk.free`, storage `trackFree`); video `timeupdate` → `km.words`; `showPopup` → `trackLookup`; `logStat('cards'|'shadow')`. Top bar `#trackChip` → `#trackPanel` (`renderTrackPanel`). Tracker page = companion/index.html `window.Track` (db `data/users/<uid>/d<YYYY-MM-DD>` {auto, logs} + `settings`; localStorage fallback). Test: tracker.js (servers.js stub fakes db + user). 0.38.1: `refreshOthers` also stores `anki.decks` {deck: {n, sec}} + `anki.sec` from `ankiDecks()` (≤ every 5 min: findCards rated:2 → cardsInfo deck names cached in `deckOf` → getReviewsOfCards in 200s, reviews after 4 AM, ≤60 s each). Companion `summarize()` writes db doc `data/users/<uid>/summary` (today, goal, streak, totals, Anki, decks, week[7], weeks18[126]) which the scheduled iPhone-widget run copies; `pace()` (last 14 full days) drives the forecast + What-if. 0.38.2: day doc auto also has `migakuLearning`; `wordsBy(n, known, learning, newWordsADay)` (MATURE_LAG 30 days) splits What-if into mature / still learning; `pace().wordsPerCard` = growth of known+learning per new card (≥20 cards, clamped 0.2–1.5). Overlap checks: uiaudit.js `audit()` (every text line + control, clipped by overflow, closed details skipped).
- **Add types later**: `openAddTypes` (#dlgAddTypes) → findNotes/notesInfo of KM notes → `clozeFromSentence` (Sentence's .km-target + Hint) → addNote per missing type (dedupe by model + Word + Timestamp + Source). Queue history: storage `queueHist` (`qHistAdd`, `renderQHist`).
- **Make a card**: `makeCard(target, withContext, pick, opt)` (guarded by `cardBusy`): breakdown + AI card text → `cardReadingFixes` → picture `frameAt`/`Clipper.frameFromVideo` + audio `Clipper.record` → word audio + pitch clips → `Anki.storeMedia` + `Anki.addNote` per chosen card type (`Anki.TYPES`, deck `Deck::Type`). Every step has a time limit.
- **Clips**: `openClips()` dialog → `makeClips()`: per clip, word cards (`makeCard`), `clipCapture` (2× speed PCM), clip cards, files (ffmpeg script or folder handle).
- **Continue watching** (0.39): `savePos` (tick every 5 s, pause, pagehide, openVideo of another file; only after `S.posReady`) → storage `watchPos`; `openVideo` → `loadedmetadata` → `resumeAt(name)` seeks (settings.resume) and sets `posReady`. `continueList` (newest per show) → `renderContinue(box)` in Library `#libCont` and start screen `#cwEmpty` (from renderSetup); `continueAt` reopens the saved show (Folders.loadSaved by label, else last handles) then `openEpisode`. `ended` → countdown toast `.next-ep` (settings.autoNext auto/ask/off). Test: continue.js.
- **Folder**: `pickVideoFolder` → `folderFromHandles` → `renderFolder(box)` (table, `subOptions`, embedded-track probe `epTracks`), `importSubs(files, {eps, preset})`, Jimaku whole-folder `folderAutoSubs` / `folderSubsOnline`.
- **Side tabs**: `PANELS[tab]()` renders (`renderMine`, `renderLevel`, `renderQueue`, `renderLibrary`, `renderStats`). `showTab(tab)`.
- **Sync**: `#btnSync` → Migaku read (study.migaku.com tab) + Anki known (`ivl≥21`) → `showSyncState`.
- **Settings dialog**: `SET_ORDER` tabs; closing saves via the form; `PREVIEW` keys apply live.

Companion health (0.37.2): `AI.status()` {lastOk,lastErr,failing}; `ensureCompanion` sets autoDiscardable false, reloads a discarded tab / 3 missed pings / pong.lastOkAt older than 30 min; `askCompanion` reloads + retries once on timeout (settings.aiTimeoutMs, default 120 s) unless the error came from Claude; `AI.reconnect()`; checkAI red when failing (status panel Reconnect). Test aiheal.js (stub hangs on window.__hang / localStorage km-test-hang).

## Testing

- `node test/run-tests.js` runs every test, each with a fresh mock AnkiConnect (:8765) + stub companion (:8766) from `test/servers.js`, and prints one line per test plus a summary. `node test/run-tests.js clips stats` runs only those; `--failed` re-runs the last failures; `--list` lists them. Results: `test/out_last_run.json`.
- A test is a Node script that loads Playwright + Chromium through `test/pw.js` (`require('./pw')`; it finds Playwright from `PW`, local node_modules or the cloud copy, and uses the cloud Chromium when present, else Playwright's own) and prints `PASS …` / `FAIL …` lines. Copy a recent one (e.g. `test/setup.js`, `test/foldersubs.js`) as a template.
- `test/probes/` = old scripts that only print values/screenshots (no PASS/FAIL); the runner skips them.
- First time on a Mac: `cd kotoba-mine && npm install && npx playwright install chromium`, then `npm test` (= run-tests.js). Full-suite runs go on Anthony's Mac.
- Mocks: `servers.js` (AnkiConnect actions, companion stub answers by prompt text: add a branch when a new prompt needs a fake answer), `migaku_mock.html` (routed at study.migaku.com), Jimaku/OpenSubtitles via `ctx.route`. The stub companion page must be opened and `#connect` clicked before AI works.
- Use `.webm` test videos (Chromium in the cloud has no H.264). Folders: OPFS stands in for `showDirectoryPicker`.
- Outputs (`out_*`, `shot_*.png`) are ignored by git.

## Rules that bite

- Load path `~/Developer/kotoba-mine` on Anthony's Mac must never change (no manifest key → extension ID = path).
- Every change: bump `manifest.json` version, add a README section, add/extend a test.
- Don't write to `/mnt/project-files` copies; the repo is the master.
- Text fitting: `fitText()` (player.js, after makeDraggable) shrinks overflowing buttons/tabs/summaries/badges/legends (data-fit, min 9 px, then .fit-wrap); a MutationObserver on open/hidden + resize calls `fitSoon()` (250 ms debounce). It reads all sizes first, then writes (no layout per element); keep it that way. New UI must pass `test/uiaudit.js` (add new dialogs to its list).
