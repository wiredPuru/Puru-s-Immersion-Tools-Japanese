# Kotoba Web (was Kotoba Manga)

Japanese on any web page, with your Kotoba Mine dictionary and known words:
- **Translate the page** (Shift+T): the page's Japanese becomes English in place, like Chrome's "Translate this page". Hover a
  translated part for the original Japanese, split into words you can hover for the dictionary.
- **Read the page** (Shift+R): the Japanese stays and is split into words like Migaku: new / learning underline, furigana,
  pitch colours, hover (click to pin) for the Kotoba Mine card with ＋ Anki, Known, Learning. Can run by itself on sites you pick.
- **YouTube and bettermelon.ru**: Japanese subtitles over the video (see the YouTube sections below).
- **Game window**: visual novels and games (see Game window below).

The folder is still `kotoba-manga/` and the extension ID is unchanged (fixed key), so nothing moves on your Mac: just reload it.

## Install (Helium / Chrome)
1. `chrome://extensions`, Developer mode, **Load unpacked** → `kotoba-manga/extension` (already loaded on his Mac: just reload).
2. Kotoba Mine must be installed in the same browser (dictionary, audio, known words, cards, AI breakdown).

## Use
Toolbar popup: **Translate page** / **Read page**, "Kotoba Web on this site" (Shift+H), "Hotkeys on this site", "Read this site automatically", and every setting.
Right-click any page: **Translate this page (Kotoba Web)** / **Read this page with Kotoba Web**.
Every hotkey is Shift+letter by default and each action takes **two** key combinations (popup › HOTKEYS: click a key, press
the new one; Delete clears; a key already used by something that runs at the same time is refused).

## Quick translation, 1.27.0

Your ask: only the translation of a sentence, without the whole breakdown.

- **Shift+V** shows just the English in a small box beside the sentence you point at. Press it again, press Esc or move away to close it.
- YouTube / bettermelon: the subtitle line or a transcript row (mouse elsewhere: the line on screen). The video waits and goes on when the box closes.
- Any web page: the sentence under the mouse, also when Read page is off.
- Game window and its layer on the shared page: the sentence you point at.
- The dictionary card has a **Translate** button next to Breakdown. The card is 26 px wider so its buttons stay on one row.
- It uses whoever makes your breakdowns (Kotoba Mine's AI by default), then the breakdown fallback (Google), and says so when it had to. Update Kotoba Mine to 0.66.0 with it, so it can reconnect the companion by itself.
- Change the keys in the popup › HOTKEYS ("Quick translation").
- `lib/quicktr.js` is a copy of Kotoba Mine's `js/quicktr.js` (`node tools/sync-curedolly.js` copies it).
- Tests: web.js, youtube.js, watch.js. Not tried on the real sites.

## The transcript shows where you are, 1.26.2

Between lines, the last line said stays highlighted as strongly as while it was playing (it used to fade to almost nothing). Test: youtube.js.

## YouTube's captions don't stay on, 1.26.1

To get a video's Japanese subtitles, Kotoba Web sometimes has to switch on YouTube's own captions (the player only downloads the file then). Before, they stayed on: hide Kotoba with Shift+H or the 字 switch and YouTube's Japanese captions showed, and YouTube kept captions on for every next video.

- Now YouTube's captions go back off as soon as Kotoba has the file (and the English line), so hiding Kotoba leaves a clean video. YouTube also forgets "captions on" for the next video, like when you click CC yourself.
- If you had your own track on before (English, say), that one comes back instead.
- You can still click CC yourself any time; Kotoba only switches off what it switched on, when it loads a video.

## Skip silence, 1.26.0

On YouTube and bettermelon, a new mode jumps over parts where nobody talks (no subtitle line) for longer than 3 s, to half a second before the next line. It works on its own or with Prime listening.

- **Shift+Z** turns it on and off (change the keys in the popup's hotkey list). It's also in the 字 menu › Playback and in the popup, with "longer than (s)", 3 by default (1 to 10).
- It knows from the subtitles where the next line starts, so it jumps right after a line ends instead of waiting out the 3 s. Shorter gaps play. A short note says how much it skipped, and the mode tag on the video says "Skip silence".
- A quiet part you go into yourself is left alone; nothing is skipped after the last line. It doesn't run during Play in a row or Listen.
- Videos with no Japanese subtitles: nothing to go by, so nothing is skipped (Kotoba Mine listens to the sound for those, see its README).

Test: `node kotoba-manga/test/skipsilence.js`.

## Better cloze hints, 1.25.5 (with Kotoba Mine 0.49.9)

Cards made from Kotoba Web get a hint of 1 to 5 words about only the hidden word, never cut in the middle of a phrase. The fuller meaning stays on the back. The change is in Kotoba Mine, which makes the cards, so reload both.

## Blurred subtitles can't be read, 1.25.4 (with Kotoba Mine 0.49.8)

The blur on the subtitles over a video now grows with their size and the line is also see-through, so you can't make out the characters at any size. Hover still shows the line.

## Cut verbs joined like the breakdown, 1.25.3 (with Kotoba Mine 0.49.7)

When a card finds a verb the splitter had cut in two (生 + ん + で + ない), Kotoba Mine sends back where the whole word 生んでない sits, and Kotoba Web saves that split for the line, so the subtitles and transcript show 生んでない as one word, like the card and the breakdown.

## Cards and subtitles agree on readings, 1.25.2 (with Kotoba Mine 0.49.6)

A card now checks every line's reading with Claude before it goes to Anki (生んでない is うんでない, not なんでない), so the sentence, its furigana, the Reading and the explanation match. Kotoba Mine sends the fixed readings back and Kotoba Web saves them for that line, so the YouTube subtitles and transcript show the same furigana as the card.

## Breakdowns say what the main word is, 1.25.1 (with Kotoba Mine 0.49.4)

- A chunk that is a word plus grammar (切ることになった) now gets a note that starts with the main word and its meaning (切る = to cut; スタートを切る = to make a start), then the grammar. Same rule as Kotoba Mine.

## Cure Dolly grammar style, 1.25.0 (with Kotoba Mine 0.49)

- Every AI breakdown, Parts & pattern, and grammar card explains grammar the way Cure Dolly's "Organic Japanese" lessons do. That means the core sentence, the zero pronoun, は as the topic flag, helper verbs instead of "conjugation", and "receptive" instead of passive. See GRAMMAR-STYLE.md.
- Grammar rows in the Mine tab, ▸ Pattern toggles and grammar cards link the Cure Dolly lesson video for that point (📺 Lesson N).

## Better grammar cards, 1.24.1 (needs Kotoba Mine 0.48.1)

- Grammar cards now carry the line's **sentence audio** (still only the sentence cloze card type, no word audio).
- On the back the grammar part is **highlighted** (blue box with an underline), with the point's name and level as the heading.
- Before the card goes to Anki the **AI checks it**: does the line really use this point (if not, it swaps in the right one), and which exact piece shows it (that is what gets hidden). Readings are fixed from the breakdown as with word cards. A short note says when the AI changed something.
- **More examples**: 1–2 very simple sentences using the point, with furigana, the grammar part marked, and an English translation.

## Grammar in the Mine tab, 1.24.0 (needs Kotoba Mine 0.48)

- The Mine tab (YouTube and bettermelon transcripts) has a **Words / Grammar** switch. Grammar lists every N5–N1 grammar point the video's lines use (Kotoba Mine's grammar list), with its meaning, level, how many lines use it, and the best line with the grammar part marked; "▸ N more lines" shows the rest. Click a line to play it.
- It shows ALL points, known or not. Points you marked **I know this** (here or in Kotoba Mine; not Migaku) are greyed out; "Known too" off hides them.
- Filters: level chips (N5…N1), ★ Recommended and i+1 / i+2 / i+3+ (counting unknown WORDS only: grammar never makes a line i+2), sort N5 first / most lines / order in video.
- **Found by patterns** at once (quick, can be wrong); **✦ Check with AI** has Claude read every line once and keep only the grammar each line really uses. Saved per video in Kotoba Mine.
- **Card**: one sentence cloze with the grammar part hidden and its meaning as the hint, with the AI breakdown and the picture, no audio cards. Goes to the deck "Kotoba Mine::Grammar" (tag km-grammar).

## bettermelon: Japanese from Jimaku, 1.23.0 (needs Kotoba Mine 0.46)
His ask: bettermelon sometimes sends no Japanese until a refresh. Now Kotoba Web gets the episode's Japanese from Jimaku
itself, with the Jimaku API key already saved in Kotoba Mine.
- Automatic when bettermelon has sent no Japanese ~12 s after the page opens (字 → Which subtitles → "Jimaku when
  bettermelon has no Japanese", on by default). Or 字 → "Japanese from Jimaku" → **Get** any time.
- The show is found by the AniList number in bettermelon's address (`/watch/<anilist>/<ep>`), else by its title.
  Kotoba Mine keeps Jimaku's show list and each episode's file list a day (no request per click).
- The episode's other Jimaku files are in a list next to the button; picking one loads it.
- Jimaku files are often cut for another release: the lines are moved to match bettermelon's English (most common gap
  between line starts). Your own [ / ] shift wins.
Test: `test/melon.js` (episode 6: no Japanese from the site, routed jimaku.cc, −5 s; sheet `sheet_bettermelon.png`).
Not tried against the real jimaku.cc from here.

## The breakdown fixes the subtitles, ✦ Breakdown subtitles, 1.22.0 (his asks, 2026-12-17)
- A breakdown now fixes where the line's words start and end, not only their readings. His example: 次はしずかちゃんも…
  was parsed 次|は|しず|かち|ゃんもやってみるっ|ピ (かちゃ underlined as a new word). After its breakdown it is
  次|は|しずか|ちゃん|も|やってみる|っ|ピ, and しずか is a name, so it is skipped like other names.
- How: offscreen `parseFix(text, bd)` takes the AI's chunk edges and the names on the R: line (now kana names too,
  Kotoba Mine 0.45.6 prompt). If a parser word crosses an edge, the cuts and names are saved in `readFix[text].__parse`, and
  `wordsFixed` re-parses that line piece by piece (`mo-words-cut`, `wordsCut`). Subtitles, the transcript, statuses and
  cards all use it, and it is still there after a reload.
- **✦ Breakdown subtitles** (transcript bar, plus the 字 menu row "Fix every line with AI"): the AI breaks down every line
  that hasn't been broken down yet, 3 at a time, starting from the line you're on. Each line is fixed as it comes in.
  The button shows ■ Stop · N/M; click it again to stop. After 3 failures with no successes it stops and says why (AI not
  connected). Lines already broken down are skipped.

 (Shift+H), pop-up delay, 1.21.0 (his asks, 2026-12-17)
- **Kotoba Web on <site>** switch: first row of the popup (for the open tab) and first row of the 字 menu on YouTube /
  bettermelon. **Shift+H** (popup › HOTKEYS › "Kotoba Web on / off on this site", two keys like the rest) flips it on the page;
  a note at the bottom says which way it went.
- Off for a site (`settings.siteOff`, host names): no subtitle line, transcript, comprehension bar or hotkeys there, and the
  site's own captions come back; a read / translated page goes back to normal and "Read automatically" waits. The 字 button
  stays (dimmed) so you can turn it back on with the mouse. Other sites are not touched.
- Shift+H itself is handled in `lib/sitekeys.js` (`KMSiteKeys.siteOff()` / `setSite()`), so it still works while everything
  else is off. If "Hotkeys on <site>" is off, Shift+H is left to the site too (use the popup / 字 switch).
- Popup › WEB PAGES lists the sites turned off, each with **Turn on**.

### Dictionary pop-up waits (same release, his ask)
- Passing the mouse over a word no longer pops the dictionary at once. **Wait before it opens** is two settings:
  transcript (`popDelayTx`, default 0.6 s) and subtitles / pages (`popDelay`, default 0 = as before). They're in the 字 menu
  (section "Dictionary pop-up") and in the popup › WEB PAGES. Leave the word before the time is up and nothing opens.
- Word keys (Shift+Q card, Shift+W queue, Shift+K/L/U/I, Shift+B) already work on the pointed word while the pop-up waits.

## Pop-up never over the breakdown, Shift+O opens Anki, 1.20.9 (his asks, 2026-12-16)

- When the breakdown opens (or grows) while the dictionary pop-up is open, the pop-up moves off it. A tall pop-up with no room around the line and the breakdown gets shorter (it scrolls) in the bigger free space above or below, instead of covering the breakdown.
- Shift+O (keys openAnki / vnOpenAnki, changeable in the popup's HOTKEYS) = "Open in Anki ↗" while the pop-up is open and Anki has the word. The button shows its key.
- Test: youtube.js.

## Cards like Kotoba Mine's, grammar explained, the right picture, 1.20.8 (his asks, 2026-12-16)

- Cards now get Kotoba Mine's AI word note like the player's cards: what the word means in this line and how it's used (AIExplanation), the English of the Japanese definition, and the hint from that meaning (Kotoba Mine 0.45.5 `km-add-card`, setting aiOnCards).
- Grammar: the breakdown now names common N5 to N2 grammar points (〜ように, 〜ほうがいい, 〜より, 〜ために…), and every card explains them (Parts + Pattern: what it does in one sentence, a super short example), asked while the card is made. In the breakdown, "Explain grammar" opens them all at once (they still load only when you ask, to keep breakdowns quick). YouTube / bettermelon, web pages and the Game window.
- Picture: each line's frame is kept as it plays (middle of the line), so a card shows the mined line, not where you are when you make it. A line never seen gets its frame by a quick seek there and back.
- Breakdown chunks show the line's reading fixes too.
- Test: youtube.js (card grammar + AI note, Explain grammar). melon, web, watch, layout pass.

## Space keeps working after mining, 1.20.7 (his ask, 2026-12-16)

- After clicking one of our buttons (Make all cards, tabs, toggles, the dictionary card), the keyboard focus stayed on that button inside our panel. The site's player never saw Space (and Space pressed our button again) until a transcript line was clicked. Now a click on our buttons hands the focus back to the page, and Space while the focus is still in our panel plays / pauses the video itself.
- bettermelon (his site): its player only takes Space while it has the focus, so the focus goes back to whatever had it before (the player), and a Space nobody handled (focus on the page) plays / pauses too.
- Test: youtube.js. Not tried on real YouTube / bettermelon.

## Breakdown readings fix the card, names & sounds without AI, 1.20.6 (his asks, 2026-12-16)

- Like Kotoba Mine: when the AI breakdown reads a word differently from the parser (its R: line, or a chunk read on its own; 何 なに → なん, names), that reading is fixed for the line BEFORE the card goes to Anki: the sentence furigana, the pitch and the breakdown field on the card all use it. Works for YouTube / bettermelon, web page cards and the Game window (background `mm-anki` → `cardFixed`).
- The fix is saved per line (storage.local `readFix`), so the subtitle line and the transcript show it at once and every later card of that line has it (`mm-words` answers carry it).
- Names & sounds: "Skip names & sounds" (`ytNoiseSkip`, on) now uses a free scan without AI (`lib/noise.js`): names the parser knows (固有名詞, not countries like 日本), sound effects (ガタッ) and stretched cries (うわあああ). "Also ask AI about names & sounds" (`ytNoiseAI`) is now OFF by default and only asks about the words the scan can't tell. Both in the 字 menu and the popup.
- Test: youtube.js (card furigana fixed, saved fix, free scan). melon, web, watch, layout pass.

## Smoother while watching and making cards, 1.20.5 (his ask, 2026-12-16)

- Line audio is recorded on the browser's audio thread (AudioWorklet, `rec-worklet.js`), so a busy page no longer drops pieces of it. The old recorder is the fallback.
- The subtitle line is placed again only when the video moves or resizes (or every 0.5 s), not on every frame.
- You come first: while you press keys, click, scroll, resize or go in/out of fullscreen, card making waits ("Paused while you do something") and goes on by itself about a second after you stop. A line recording you interrupt is done again (up to 4 tries).
- A card made by replaying its line takes its picture from the middle of that line (batches used to get the frame you were on).
- Test: youtube.js ("card making pauses for you"). Not measured on real sites yet.

## Recently made words open the dictionary, 1.20.4 (his ask, 2026-12-16)
- Queue › Recently made: the word and every word of its line work like the subtitle line. Hover shows the dictionary card (Open in Anki ↗, 🗑 Remove, ⚙ card types, Breakdown); a click keeps it open.
- Test: youtube.js (card with Open in Anki from a Recently made word).

## Making cards: see the state, 1.20.3 (his ask, 2026-12-16)
- Queue › Make all cards shows a live box: "Card N of M", the step it is on (AI breakdown / recording the line audio / adding to Anki through Kotoba Mine) with a timer, made / failed counts, time per card and about how long is left.
- A step that takes longer than usual turns yellow and says what to check (AI companion tab, the video playing, Anki open), with **Skip this card** (the word stays in the queue, marked failed).
- The word being made is marked "making…" in the list; a failed word shows its reason under it (not only on hover).
- Faster: the AI breakdowns of the queued lines are asked for ahead of time, 3 at a time, while earlier cards are being made. Cards go in video order (less jumping around to record). The AI breakdown gives up after 90 s.
- Before starting, it checks Kotoba Mine is reachable and says so if not, instead of failing every card.
- 字 menu says why there's no Kotoba line on a page (no video, no subtitle files yet, files but none in Japanese, Kotoba Mine not reachable). On bettermelon a new episode drops the last one's lines at once.
- Tests: youtube.js (live box, slow-step warning + Skip, "making…"), melon.js (字 says why). Hidden setting qSlowX scales the "slow" times (tests only).

## bettermelon fixes, 1.20.2 (2026-12-16)
- bettermelon now also downloads a thumbnail .vtt (picture addresses for the seek bar). It was picked as the English line ("/proxy?url=…" under the Japanese). Files whose lines are picture addresses are now skipped.
- Checked on the real site (One Piece ep 1 → 2): the Japanese now comes as plain server-action rows (no gzip). Still read fine. test/melon.js has an episode in that format, plus the thumbnail file.
- If nothing shows after an update: reload the extension in helium://extensions and hard-reload the tab (1.20.0 renamed content.js → web.js, so an old manifest can't inject).

## Dictionary card buttons, 1.20.1 (his asks, 2026-12-16)
- **Breakdown** button on the pop-up dictionary (YouTube / bettermelon, Game window, watch page, web pages). Its tooltip shows the key (Shift+B).
  While a breakdown loads, the panel shows a spinning "Breaking down…" hint.
- **⚙** next to + Anki opens the card types right on the card: tick the types and pick each deck (same settings as Kotoba Mine › Settings › Cards).
- **🗑 Remove from Anki** (shown when the word has Kotoba Mine cards): lists the cards by deck, tick the decks, Delete N.
  Notes not made by Kotoba Mine are never touched. Needs **Kotoba Mine 0.45.1**.
- Web pages (Read page / Translate page): Shift+B on a word, or the card's Breakdown, opens a breakdown panel of its sentence.
  Quick translation first, then the full breakdown. Drag it by its top row; click outside or Esc closes it. The card never covers it.
- Shift+B is now one key for "breakdown of the line / sentence" everywhere.
- Tests: test/youtube.js (Breakdown button, ⚙ types, 🗑 remove with a mock AnkiConnect), test/web.js (Shift+B breakdown).

## Kotoba Web, 1.20.0 (his asks, 2026-12-16)
- Renamed Kotoba Manga → **Kotoba Web** (popup, right-click menu, messages). Folder and extension ID unchanged.
- **Removed the manga tools**: drawing boxes / circles / freehand, manga OCR of pages, the overlay boxes, Japanese-only mode
  and saved shapes per page (their storage is cleared on update). manga-ocr is still used by the Game window.
- **Translate the page** (`web.js`): text near the screen first, the rest as you scroll, and text the page adds later.
  A paragraph's pieces (`<b>`, `<span>`) are translated as one sentence; links and buttons are their own piece and stay links.
  Skips code, inputs, editable text, our own subtitle / game layers, and `translate="no"`. Google gets the pieces in batches
  (one POST per ~1500 characters), answers are cached while the browser runs. Setting "Translate page shows": English instead
  of the Japanese (default) or Japanese with English under it. "Original Japanese pop-up": on hover / only while holding Shift / off.
  The page's own furigana is hidden while its word is English. Shift+T again puts the page back exactly as it was.
- **Read the page**: kuromoji words (the same splitter as the subtitles), Kotoba Mine statuses and pitch. Settings: furigana
  (words you don't know / all / off), pitch colours (all / words you don't know / off), underline. The page's own `<ruby>`
  furigana isn't doubled. Shift+Q on a hovered word = Kotoba Mine card for its sentence (with the AI breakdown; if there's no
  AI breakdown the button says so, a second click makes it anyway), Shift+K / L / U / I = Known / Learning / Unknown / Ignored.
  Clicking a word pins the card, except inside a link (the link still works). Popup: "Read <site> automatically".
- **Hotkeys**: one list for everything (`lib/hotkeys.js`): page (Shift+T, Shift+R), words (Shift+Q/K/L/U/I/W), YouTube /
  bettermelon (Shift+B breakdown, Shift+A / Shift+D line, Shift+S replay, Shift+G transcript, Shift+X bar, Shift+E English,
  Shift+J Japanese, Shift+N listening mode, Shift+P pause after each line, [ / ] timing), Game window (Shift+B or ↑ breakdown,
  ← / →, Shift+A hear, Shift+M record, Shift+I picture, Shift+R read again, Shift+P pause). Two combos each; letters also
  match by key position (Option on a Mac, Japanese keyboard input on). Labels in menus and tips follow your keys.
  Note: on YouTube with our subtitles on, Shift+N / Shift+P are ours (YouTube's next / previous video); change them if you miss those.
- **Subtitles (YouTube, bettermelon)**: drag the line anywhere on the video (height and side are saved, like Kotoba Mine);
  right-click the line for the subtitle settings menu (字); "Position: Reset" puts it back in the middle. New setting
  **Hide （names） and ［sounds］ in brackets** (on by default): speaker names like （花子） and notes like ［拍手］ are removed from
  the lines. "AI finds names, sounds and fillers (they don't count)" is in the same menu.
- **Breakdown never hidden**: the dictionary card avoids the open breakdown (goes beside it when there's no room above or below),
  on subtitles and on the game layer. Drag the breakdown by its top row; it stays there until it closes; double-click puts it back.
  A click outside closes it (also B / Esc / ✕).
- Tests: `test/web.js` (new: translate, read, cards, marks, right-click path, auto-read, popup hotkeys, contact sheet
  `sheet_web.png`), `test/youtube.js` (+ name filter, drag, right-click menu, breakdown vs card, drag the breakdown, click outside),
  `test/melon.js`, `test/watch.js`, `test/layout.js`, `test/tutor.js` all pass. Not tested on real sites from the cloud
  (YouTube, bettermelon, real Japanese news sites are blocked here); the built-in translator path isn't in the tests.

## Game window (visual novels), 1.7.0
For games and other apps outside the browser. Toolbar popup → **🎮 Game window** opens a page in a tab:
1. **Pick window**: choose the game's window in the browser's share prompt (the window, not the whole screen).
2. **Draw box**: drag over the game's text box. The box is remembered for that game.
3. Every time the text in the box changes and stops typing out, it's read with manga-ocr. The box shows live with an
   **invisible layer over each character**: hover a word for the Kotoba Mine dictionary card (click a word to keep it while
   you move to the card's buttons). The card has **＋ Anki** (Kotoba Mine 0.36+), Known and Learning.
4. **Breakdown** (B) shows T / L / chunks / N for the line, with hoverable words. Older lines are under "Earlier lines".
5. **On a shared Chrome tab** (a YouTube playthrough) the box you drew is copied onto that tab: invisible characters sit over the
   text in the video, so you hover the game's own text there (see 1.9.0).

Keys on that page: ← / → older / newer line (◀ ▶ in the bar too) · ↑ or B breakdown · A hear the line · M record / stop (Manual sound) · I hide / show the picture · R read again · P pause.

**1.7.1**: ← / → go back through the last 50 lines (setting "Keep the last N lines"): each comes back with its picture of the
box, the hover layer, its breakdown and ＋ Anki; new lines keep being read while you look back, → returns to Live.
Cards made here now get furigana and pitch colours like Kotoba Mine's own cards (needs Kotoba Mine 0.36.1). Settings (popup → GAME WINDOW): how lines are found, piece size,
underline new words on the game, breakdown every line, card picture (whole window / text box / none).

How: `getDisplayMedia` shares the window; frames are read from the stream (`MediaStreamTrackProcessor`) and a worker clock
(`ticker.js`) drives checks, so it keeps working while the tab is in the background. A 160 px wide grey thumbnail of the box
is compared every 250 ms: a big change = still typing; still for 0.5 s and unlike the last pictures of this line = read
(a blinking ▼ doesn't cause re-reads). Lines are found from rows with many light/dark edges, each line is cut into pieces of
about 10 characters at gaps between characters (manga-ocr squeezes every picture to 224×224, so long lines read badly whole),
light-on-dark pieces are inverted, and the characters read are spread evenly across their piece.

**1.8.0** (needs Kotoba Mine 0.37):
- **Line audio.** When you share a Chrome tab (a YouTube playthrough) and leave "Also share tab audio" on, the tab's sound is kept
  for the last 90 s. Each line's sound runs from when the text box started changing for it until it changed for the next line.
  Inside that, the voice is found as loudness in the speech band (300–3400 Hz) above the music level just before the line, then
  trimmed with a little padding (max 15 s). **▶ 2.0 s** next to the line plays it (key A); "no voice" means none was found, and
  that line's cards get no audio and no Listening cards. Setting "Line audio on cards": Voice only (trimmed) / Whole stretch / Off.
  Chrome on a Mac usually can't share a *window's* sound (a real game), so for now this is for tabs.
- **🃏 Cards** menu in the bar (and a CARDS section in the popup): which card types each add makes and their decks. It's the same
  setting as Kotoba Mine › Settings › Cards, changed in either place. 🎧 types are only made when the line has voice.
- **After a card**: a bar says what was made (and what was skipped), with **Undo** (deletes those notes) and **Open in Anki**.
- **More card kinds**: ＋ on each breakdown chunk (the chunk is clozed, its meaning is the hint) and **＋ Line** (the whole line).
- **Context lines** on cards: "Lines before / after on cards" (default 1 before, 0 after), from the Game window's earlier lines.
- **Breakdown like Kotoba Mine**: notes that name a grammar form get a closed ▸ dropdown (meaning / how it's made / example), and
  when the breakdown's reading check disagrees with the furigana a bar offers **Fix this line / This game / Everywhere**. Fixes are
  saved in Kotoba Mine (its Fix readings), so they apply there too, and "Everywhere" fixes from Kotoba Mine apply here.

**1.8.1** (his asks):
- The 🃏 Cards menu opens centred under the bar and shrinks with the window (deck boxes wrap under the names), so it's never cut off
  when the Game window is a narrow strip beside the game.
- **Hide picture** button (key I, also popup → "Show the picture of the text box"): hides the copy of the text box, since you're
  already looking at the game. Hover the line text below instead.
- **Dictionary card opens**: On hover (default) or Only while holding Shift (popup → GAME WINDOW). With Shift, press it over a word
  or move over words while holding it; clicking a word still opens and pins it.

**1.9.0** (his asks):
- **Hover the text on the YouTube tab itself.** When the shared surface is a Chrome tab, the box drawn in the Game window is copied
  onto that tab (`vnlayer.js`): an invisible character is laid over each character in the video, sized to it, so you hover the game's
  own text there. The dictionary card (with ＋ Anki, Known, Learning) opens just above or below the text box, never over it; B opens
  the breakdown beside the box (✕ / Esc / B closes it). Clicking a character pins the card and doesn't reach the video player.
  The characters are plain page text, so Yomitan / Migaku can read them too. The layer follows the video (theater mode, fullscreen,
  a resized window) and tells the Game window, which reads the new place. The Game window keeps doing the reading, sound and cards.
  The tab is found by its capture handle (set by `vnlayer.js` on every page); a tab opened before Kotoba Manga loaded is found as
  the one tab playing sound. Setting: popup → "On a shared tab, hover the text there".
- **Thin strip** with the line just under the text box (above it if there's no room) on that tab: hover exact words there when a
  character on the video doesn't line up. Popup → "Thin strip with the line under the text": On / Off.
- **Sound switch in the bar**: 🔊 Auto (cut every line as in 1.8) · 🎙 Manual (● Rec / ■ Stop, key M: what you record is the audio
  of the line shown when you started, untrimmed, max 30 s) · 🔇 Off. Also in the popup ("Line audio").
- **⧉ Float over game removed** (it moved the box into a picture-in-picture window, which wasn't what he wanted).

**1.9.1** (his asks, after trying 1.9.0 on a browser VN in Helium split view, where the layer didn't appear):
- The shared tab is now also found when it was open before Kotoba Manga was (re)loaded (no capture handle): the visible tab whose
  shape matches the shared picture; its script is added then.
- **🔗 Page** button in the bar: green "🔗 On page" when the layer is on the shared tab; click it to pick the tab by hand or turn the
  layer off.
- **Faint outlines** around each word it read on the page (content words a little stronger), so you can see what was recognised.
  Popup → "Faint outline around each word read": On / Off.

**1.9.2** (his asks, after trying 1.9.1):
- **Pop-up next to the word's row**: with a tall box, the dictionary card now sits just above or below the row you hover,
  not below the whole box (which pushed it to the bottom of the screen).
- **Strip under the box is off by default** (it repeated the line). Popup → "Thin strip with the line under the text" turns it back on.
- **Faster fill**: each line of the box shows up as soon as it is read (top line first), and pieces of text already seen
  (same picture) come back from a cache at once. Less padding where a long line is cut into pieces, so fewer doubled characters.
- **Fixed as it goes**: after a line is read, its sentences are broken down quietly in the background (your Kotoba Mine AI),
  and the furigana is corrected from the breakdown's readings; a bar asks whether to keep a fix. Popup →
  "Breakdown every new line in the background (fixes furigana)" turns it off.
- **Breakdown per sentence**: B / ↑ breaks down the sentence you hovered last (or the last one), with one sentence before and
  one after as context (also across lines). Card pop-ups and ＋ Anki make cards from that sentence, with its neighbours as
  context; "＋ Line" is now "＋ Sentence".

**1.9.3** (found by looking at screenshots, the new UI check you asked for):
- With a tall box the breakdown on the page was squeezed into a thin scrolling strip under the box; it now opens beside the row
  you're reading (over the rest of the box) at full height, on a solid background.
- The "keep this furigana fix?" bar listed the same word twice when it appeared twice; it is listed once, and a fix you saved
  never asks again.
- Tests: `test/layout.js` checks the page layer (card next to the word, never over it, fully on screen, nothing spilling, breakdown
  readable) in 8 real-world layouts: 1080p, tall box, split view, split view + tall box, letterboxed video, strip on, small
  window, 4K. `test/sheet.js` puts the screenshots on one contact sheet (`sheet_layout.png`, `sheet_watch.png`) to look at
  before a PR.

**1.10.0**: immersion tracker. Lines read (manga bubbles read by OCR, and each new game line), words looked up (each once a day)
and game cards are sent to Kotoba Mine 0.38+ every 10 seconds; they show in the tracker on the Kotoba Mine companion page.
Test: `test/watch.js` (tracker line).

Limits: Chrome can't draw on top of other apps, so a real game (not a tab) only gets the Game window itself; that needs the Mac app;
character positions are spread evenly (good for the fixed-width fonts VNs use, rougher for proportional ones);
line audio needs a shared tab with sound (voice detection is loudness-based, so loud music or sound effects can be mistaken for
voice, and a line that moves on mid-sentence is cut there); stylised fonts may misread (manga-ocr is trained on manga).
Not tested against a real game yet: tests use a canvas "game" with a fake voice and music (`test/watch.js`).

## bettermelon.ru works for real, 1.19.1
1.19.0 showed no line on the real site. Looked at it in a real browser: bettermelon sends its subtitles through
Next.js server actions, the Japanese file gzipped inside the reply (`2:o<hex>,<bytes>`, JSON with `from` / `to` /
`content` + ruby furigana), the English as a plain row. `sub-hook.js` now unpacks those replies.
- The Japanese file is often well off this video (Attack on Titan ep 1–2: ~20 s); bettermelon moves it itself. We
  read its own (hidden) line while the video plays and move ours to match (note "timing matched to bettermelon");
  your own [ / ] shift for that episode wins. Shift limit there is ±300 s.
- Its own line (Japanese and English, `group/subtitles`) is hidden while ours show.
- Files belong to the page address they arrived with (no more mix-ups right after changing episode).
Test: `test/melon.js` (episode 3 = the real site's reply shapes and a 2 s offset). Parsing checked on the real
episode 2 data (314 Japanese, 293 English lines).

## bettermelon.ru, 1.19.0
Everything the YouTube subtitles do now works on bettermelon.ru too: our line over the video (furigana, colours,
pitch), hover card, Q card, B breakdown, G transcript (Mine / Queue tabs), English line, listening modes, timing keys,
comprehension bar, tracker time. Same settings as YouTube (popup YOUTUBE · BETTERMELON, or 字).
- `sub-hook.js` (page side, bettermelon only) passes on every subtitle file the site downloads: .vtt, .srt, .ass,
  or JSON with timed lines. Also read: the video's `<track>` files and text tracks, and JSON in the page.
  Japanese and English are told apart by their text; the English becomes the second line.
- 字 sits in the video's top-right corner (shows while the mouse moves over the video); the menu opens below it.
- The site's own subtitle line on the video is hidden while ours show (its transcript elsewhere stays).
- A new episode without a page reload loads its own subtitles. Cards say `bettermelon · <page title>`.
Test: `test/melon.js` (fake bettermelon page; sheet `sheet_bettermelon.png`). `test/youtube.js` still passes.

## Parts & pattern load when opened, 1.18.0
Like Kotoba Mine 0.44: a grammar chunk gets one closed toggle **Parts & pattern: …**; opening it asks for the details (`mm-deep`: Kotoba Mine AI via `km-deep`, or your Claude / OpenAI-compatible key) and shows Parts + Pattern open. Shorter breakdowns, so they come faster. Needs Kotoba Mine 0.44 for the Kotoba Mine AI route.
Test: `test/youtube.js` (screen `shot_yt_bd_grammar.png`).

## Parts and Pattern for grammar chunks, 1.17.0
Same as Kotoba Mine 0.43: a chunk whose meaning depends on grammar gets two closed toggles in a full-width row under it, **Parts** (each piece with its dictionary form, meaning and form name, plus a literal) and **Pattern** (what it does, politer / casual forms, one example). On YouTube B, the Game window, the manga pop-up and the text layer beside a played-back VN. lib/forms.js now also loads on pages (content scripts) for this.
Test: `test/youtube.js` (screen `shot_yt_bd_grammar.png`).

## Translation first, breakdown after, 1.16.0
His ask: breakdowns were too slow. With Kotoba Mine AI (or your Claude key) as the breakdown, B on YouTube, the Game window's breakdown and the manga pop-up now show the quick-model translation first (T row + "Adding the word by word…"), and the full breakdown replaces it. "Breakdown for every box" translates all boxes in one quick request first, then breaks them down one by one.
**AI speed** in the popup (Breakdown section, shown when Kotoba Mine AI is used) is Kotoba Mine's Settings › AI › Speed: Fastest / Balanced / Best. Needs Kotoba Mine 0.42.
Test: `test/youtube.js` (quick translation first, popup AI speed; screens `shot_yt_bd_quick.png`, `shot_popup_speed.png`).

## Kotoba Tutor: dictionary + Anki, 1.15.0

- Hover any word of Japanese in **Kotoba Tutor** (the claude.ai speaking tutor, `kotoba-tutor/`) → the Kotoba Mine dictionary card (pitch, 🔊, Known / Learning), with **＋ Anki**: a Kotoba Mine word card whose sentence, English and breakdown are the tutor's own (source "Kotoba Tutor · scene"). No sentence audio or picture on these cards yet.
- `tutor.js` runs in every frame (the tutor is a sandboxed frame on claude.ai) but does nothing unless the page is the tutor (`<meta name="kotoba-tutor">`). It never changes the tutor page; it draws its highlight and card in its own layer, and loads the card code into that frame only (`mm-tutor-libs`). Scrolling, Esc or a click elsewhere closes the card.
- Test: `node kotoba-manga/test/tutor.js` (tutor in an opaque-origin sandboxed frame, stub Claude, mock AnkiConnect). Not tested on the real claude.ai page.

## Cards always carry the AI breakdown, 1.14.1

Every card (YouTube Q, Mine Card, Queue Make all cards, Game window cards) now gets the line's AI breakdown first, even if you never pressed B on that line. If the AI can't make it (Kotoba Mine's AI companion not connected), a box asks: **Unable to create the AI breakdown** with the reason, then **Make the card anyway** (Enter; the card gets Google's word-by-word breakdown) or **Cancel** (Esc; no card). Make all cards asks once for the whole batch; Cancel stops it and the rest stay queued. The breakdown panel also shows why the AI failed when it fell back to Google.

## Hotkeys off on a site, 1.14.0

His ask: turn Kotoba Manga off for a site, because hotkeys can clash with the site's own. Popup: "Hotkeys on <site>" switch under the buttons (the HOTKEYS section lists the sites where they're off, with Turn on). On YouTube the same switch is in the 字 menu. Off = none of Kotoba Manga's keys (drawing, game layer, YouTube Q/A/D/S/K/W…) are taken on that site, so the site's own keys work; buttons, menus and the subtitles still work, and Esc still closes our panels. `settings.offSites` (hostnames), read by `lib/sitekeys.js` (`KMSiteKeys.off()`, first content script). Test: `test/youtube.js`.

## Per-line timing in the breakdown, 1.13.1

His ask: line timing per sentence in the breakdown ("-0.2 earlier or later"). Under ▶ Replay: Start −/+ and End −/+ (0.1 s steps, up to ±3 s) and Reset, for that line only; it plays again after a change. Saved per video (storage.local `ytLineFix` {vid: {line: [start, end]}}), applied on top of the whole-video shift; used for playing the line, card audio, the subtitle and the transcript time. D / A / S now cancel a line that was playing once (so they never stop at its old end). Test: `test/youtube.js`.

## YouTube: Mine and Queue tabs, breakdown replay, line timing, word-mark keys, 1.13.0

His asks: "add the Mine and Queue tab from Kotoba Mine", a replay button in the breakdown, a way to adjust line timing ("sometimes the time can be a little off"), and hotkeys on a hovered word for known / unknown / learning / ignore.

- **Tabs** in the transcript panel (G): Transcript · Mine · Queue (N). The chosen tab is remembered (`ytTxTab`).
- **Mine**: words known %, new words, i+1 lines; filters like Kotoba Mine's (Sentences ★ Recommended / i+1 / i+2 / i+3+, Word type and Level chips: once = only, twice = hide, three times = off, Katakana, Sort, Clear filters, Recommended preset; saved in `ytMineF`). Each new word shows its best line with the word marked, a short English gloss (quiet lookup, not counted in the tracker), i+N, type, rank/level, ×N; "+ Queue" and "Card". "Queue N" queues up to 50. Levels need a frequency list in Kotoba Mine (0.41 `km-freq` → `mm-freq`).
- **Queue** (saved per video in storage.local `ytQueue`): Make all cards (one after another, each line plays while its audio is recorded), Stop, ▶ Listen (the queued lines in a row), Clear; "Cards: types, decks, context" = Kotoba Mine's card types (lib/cardtypes.js, now also a content script) and context lines; per word: Lines (n) to pick another line (Use), Make anyway for words already in Anki, ×; Recently made (`ytQueueHist`) with Queue again.
- **Keys** on a hovered word: W queue, K known, L learning, U unknown, I ignore (again = unmark, via Kotoba Mine marks). K / L / I stay YouTube's when you aren't pointing at a word.
- **Breakdown**: ▶ Replay button, and S replays the line while it's open. A line played once stays the line (subtitle, breakdown) while paused at its end (`Y.hold`), so the breakdown no longer jumps to the next line.
- **Line timing** (字 menu › Line timing, popup): `[` / `]` move this video's subtitles 0.1 s earlier / later (saved per video, storage.local `ytShift`, Reset in the menu); "Lines start earlier by" / "Lines end later by" (`ytStartPad` / `ytStopPad`, −1…2 s) for playing a line and for card audio.

Test: `test/youtube.js`.

## Learning words / Words in Anki filters, Sync, 1.12.2

His asks: filter the transcript to lines with words he is reviewing, and "Sync should jump to that part of the transcript at once, and something should always be highlighted". The YouTube transcript filter (G) now also has **Learning words** (a word with Learning status, blue underline) and **Words in Anki** (a word with a card in Anki, from Kotoba Mine 0.40.2's Anki sync: `km-known` returns `anki`, `mm-status` returns `anki` per word, kept in `Y.inAnki`). Play in a row works on them like the other filters. Sync now jumps straight to the line (no smooth scroll) and a line is always highlighted: the one playing, between lines the one just said (lighter, `.r.cur.gap`), before the first line line 1, and in a filtered list the nearest line shown before it (`txHere`). Test: `test/youtube.js`.

## Open in Anki on the pop-up, 1.12.1

His ask: an "Open in Anki ↗" button for words that already have cards. The dictionary pop-up (YouTube, manga pages, Game window, game layer) asks Kotoba Mine 0.40.1 (`km-anki-find`, same search as Kotoba Mine's own pop-up: Kotoba Mine notes with that Word, or any note containing it) and shows the button when Anki has some; it opens Anki's browser on them (`km-anki-open`). It also appears right after you make a card (＋ Anki or Q). Off when Kotoba Mine's "Check Anki" setting is off. Test: `test/youtube.js`.

## YouTube: English line, playback modes, transcript tools, tracker time, 1.12.0

His ask: bring Kotoba Mine's dual subtitles, playback modes and transcript features to YouTube, and count YouTube time in the tracker.
- **English line** under the Japanese (or above: "English goes"). Source: English written by a person, else YouTube's own translation of the Japanese track (tlang=en, same timing), else auto-generated English. It is fetched with the token of the caption file the player already downloaded (no extra player load; if that fails, a plain request, then the player loads it and is switched back to the Japanese). Each Japanese line shows the English lines that overlap it (`enFor`). Same look as the Japanese (shadow, box); size = Kotoba Mine's English size (KM 0.40 `km-sub-style` subEnSize) while "Same as Kotoba Mine" is on, else "English size" % of the Japanese.
- **Show / blur / hide** for each line: E = English, Shift+J = Japanese (J is YouTube's). Blurred = hover to read.
- **Playback modes, like Kotoba Mine**: P = pause after each line (stops just before the next starts). N = listening mode Normal → **Prime** (each line's English first, the Japanese hidden and the video paused for "Prime: extra pause" (1 s) + reading time at 200 English words a minute, scaled to the new words; names said before, fillers and the last 40 words don't count; a line you go back to gets the full prime) → **Prime + i+1** (on a line with one word you don't know it stops on the Japanese with that word's card open, until you press play). A small tag top left of the video says which mode is on.
- **Transcript (G), like Kotoba Mine's**: All lines / Known lines / i+1 lines with a note; Skip names & sounds (= "AI skips names, sounds and fillers"); Test myself (Known lines: furigana hidden until you hover, Check shows the English or offers the breakdown); search (Japanese, kana reading, English; Enter plays the first match, Esc clears; typing fires no YouTube keys); ▶ Play in a row for a filtered / searched list (⋯: pause between lines, times per line, start over at the end; any jump of your own stops it); ⟳ Sync (follows the video; scrolling or clicking a line turns it off; on again when the transcript opens). Clicking a line plays it once (or plays on: "Click a transcript line").
- **Tracker**: time a video plays with these subtitles goes to Kotoba Mine's tracker as YouTube watching (tab in front) or listening (tab behind), plus words of the lines that played, lookups and cards (Kotoba Mine 0.40 keys `yt.*`). Sent about every 30 s and when the tab goes behind.
- All new settings are in the 字 menu and the popup. Test: `test/youtube.js` (English line, positions, E / Shift+J, P, prime, prime + i+1, filters, search, play in a row, Test myself, Sync, tracker counts).

## YouTube: transcript (G) and comprehension bar (Shift+X), 1.11.3

- **G** opens the transcript: beside the player when there's room, else over the right side of the video (the subtitle line and the bar then move left of it). Every line with its time, furigana / pitch colours / underlines, ✓ for lines you know every word of and +1 for i+1 lines. The line you're on is marked and kept in view (not for 4 s after you scroll it yourself). Click a line to jump there; hover words for the dictionary (Q / B work on them too). ✕ or G closes it.
- **Shift+X** shows / hides the comprehension bar at the top of the video (on by default): words known % (each time a word is said), learning %, lines known % (no unknown word), i+1 lines, new words, ignored. A coloured bar shows known / learning / new.
- **Ignored, not counted**: words IGNORED in Kotoba Mine / Migaku, interjections and fillers (part of speech), and what the AI calls a name, sound effect or cry/filler (background `mm-noise` → Kotoba Mine `km-ai`, the same question Kotoba Mine asks for episodes). Asked once per word per channel, kept in `storage.local ytNoise['yt:<channel>']`. Ignored words get no underline. Setting ytNoiseAI.
- All lines are split into words and checked at once after the video loads (`prepAll`: 60 lines per ask, one status ask for the whole video, pitch for all).
- Both switches are in the 字 menu and the popup (ytTranscript, ytStats). Test: `test/youtube.js`.

## YouTube: 字 settings menu, Kotoba Mine look, pop-up that stays, 1.11.2

- **字** in YouTube's player bar opens a settings menu on the video with every YOUTUBE setting: show / hide, which subtitles, look, furigana, pitch colours, underlines, pause, card audio / picture, lines before / after. Saved in the same place as the popup (both stay in sync). ✕, Esc or a click outside closes it; clicks in it never play / pause the video.
- **Look like Kotoba Mine**: "Same as Kotoba Mine" (on by default) takes Kotoba Mine's subtitle size, height, shadow / outline and dark box (KM 0.39.1 `km-sub-style`, re-read when the menu opens or you come back to the tab). Changing a look value in the menu or popup switches to your own values, starting from Kotoba Mine's. The line always stays above YouTube's control bar.
- **The pop-up stays while you move to it.** Passing over other words on the way to the dictionary pop-up (e.g. the line below) no longer switches it: `KMCard.intent()` (lib/card.js) waits while the mouse is heading for the open card and only switches if you stop on the other word. Used on YouTube, the breakdown chunks, manga pages, the Game window and the game layer on a tab.
- Test: `test/youtube.js` (menu, Kotoba Mine look, crossing a word on the way to the card, small window).

## YouTube: pitch colours and B breakdown, 1.11.1

- **Pitch colours** on the YouTube line, the same colours as Kotoba Mine (blue heiban, red atamadaka, orange nakadaka, green odaka). On by default; popup › YOUTUBE › Pitch colours: All words / Words you don't know / Off. Patterns come from Kotoba Mine (`km-pitch`, through background `mm-pitch`), asked once for every line that has its words.
- **B** opens Kotoba Mine's breakdown of the line above it (your breakdown setting, the line before and after as context), with the chunk of the word you're hovering marked. The chunks get furigana, pitch colours, underlines and the hover dictionary. The video waits while it's open; B or Esc closes it (and plays on), A / D move it to the other line. A card made after a breakdown carries it.
- Test: `test/youtube.js` (pitch on / new / off, B breakdown, placement, context).

## YouTube subtitles, 1.11.0
Japanese subtitles you can mine, right on YouTube (his ask: mine YouTube videos with Kotoba Mine; he turns Migaku off while using it).
- **Which subtitles**: the video's own captions. Japanese written by a person first; else **auto-generated Japanese** (on by default,
  popup → YOUTUBE); else, if you turn it on, another language **auto-translated to Japanese**. A note at the top says which one.
  The captions come from what YouTube's player downloads (`yt-hook.js` in the page passes them on); when a plain request comes back
  empty (YouTube signs its own requests), the player is asked to load the Japanese track, and YouTube's own caption box is hidden.
- **Over the video**: our line with furigana on words you don't know and an orange / blue underline on new / learning words
  (from Kotoba Mine). Hover a word → the Kotoba Mine card (pitch, dictionaries, audio, Known / Learning, ＋ Anki). Moving the mouse
  onto the line pauses the video; moving away plays on. Works in full screen. **字** in the player bar hides / shows it.
- **Cards**: Q on a hovered word (or ＋ Anki on the card) → a Kotoba Mine card with the line, its audio and a picture of the frame,
  your card types and decks, and lines before / after (Game window setting). The audio is kept from the video's sound as it plays
  (last ~2 minutes); a line you haven't heard yet is played once to record it, then the video goes back.
- **Keys** (only while our subtitles are on, so Kotoba Manga's S = draw waits): Q card · A / D previous / next line · S replay the line.
- Settings (popup → YOUTUBE): on / off, auto-generated, auto-translated, furigana, underline, pause on hover, size, line audio, picture.
- Not tested on real YouTube (the cloud can't reach it): `test/youtube.js` uses a fake watch page with YouTube's caption format
  (json3, auto-generated "append" events), an empty plain request and the player's signed one. Protected videos (films, some
  Premium) give no picture or audio. Next: side panel (transcript, breakdown, best lines) and YouTube time in the tracker.

## How it works
- **OCR**: `onnx-community/manga-ocr-base-ONNX` (8-bit encoder + decoder) run with onnxruntime-web (WASM, multi-threaded) in an
  offscreen page; vocab from `kha-white/manga-ocr-base`. Same preprocessing and greedy decoding as manga-ocr. "Full precision" = fp32 (460 MB).
  Shapes are cut from a tab screenshot, so it works on any site; circles and freehand shapes are masked to white outside the shape.
- **Translation** (setting): Auto = the browser's built-in on-device translator if it has one, else DeepL with your key.
  Also DeepL, Google (no key, sends text to Google), or Kotoba Mine AI. **Breakdown** output uses Kotoba Mine's AI route (companion or API key).
- **Words**: kuromoji + Kotoba Mine's word grouping, bundled.

## Files
`extension/` (manifest, background.js, offscreen.js/html, web.js (Translate / Read the page), lib/hotkeys.js (every hotkey), overlay.css, card.css, popup, lib/, dict/),
`watch.html/js/css` + `ticker.js` (Game window), `lib/card.js` (dictionary card, shared by web.js, yt.js, watch.js and tutor.js), `tutor.js` (Kotoba Tutor frames),
`test/web.js` (web pages),
`test/watch.js` (Game window, with a canvas game and a mock AnkiConnect; 34 checks), `yt.js` + `yt-hook.js` + `test/youtube.js` (YouTube subtitles), `test/env.js` (paths, fake model server).
