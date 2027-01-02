# Kotoba Mine

A Chrome extension for sentence mining from **local Japanese videos**: load a video plus your own `.srt` / `.ass` subtitles, hover words for a pop-up dictionary with Migaku-style pitch accent colours, break sentences down with Claude, and press one key to make an Anki cloze card with a screenshot and the sentence audio.

## 0.68.1: the progress bar stays away while the mouse is still

Your report: the progress bar popped up while you weren't moving the mouse.

- The bar reacted to any mouse move the browser reported, even 1 pixel (a desk bump, a sensor twitch). Now the mouse has to move at least 6 pixels from where it rested.
- New in Settings › Player: "Progress bar and buttons show" when you move the mouse over the video (as before), or only when the mouse goes to the bottom of the video.
- Test: `test/barshow.js`.

## 0.68.0: translate on hover (Shift+V), and Shift+M opens the word by itself

Your asks: a mode that shows a line's English when you hover it, without English on screen all the time; and Shift+M popping the word up by itself, like prime + i+1 does.

- **Shift+V** turns "Translate on hover" on and off. It's also in the right-click menu and in Settings › Player. While it's on, the word pop-up has the line's English at the top. Hovering a word that has no pop-up (は, だ…) shows the English in V's small box instead.
- It's the same quick question as V, asked once per line, and only for a line you stay on. V still works as before.
- **Shift+M** opens the pop-up of the word it stopped for (the first one in the line that matches your Mine filters). With Shift+V on, the English is there too, and it's asked while the line plays so it's ready sooner.
- That pop-up stays until you press play, click the video (closes it and plays on) or press Esc. If you move the mouse onto it and away again, it closes, but the video stays paused until you press play. Prime + i+1 does the same now.
- Test: `test/autotr.js`.

## 0.67.2: the ⋮⋮ handle only shows with the timeline

Your ask: the handle that moves the subtitles was on screen nearly all the time, which is clutter.

- ⋮⋮ now comes and goes with the timeline: it shows when you move the mouse over the video and goes away about 2 seconds after you stop. Resting the mouse on the handle keeps both up, and it stays while you drag.
- Test: `test/subdrag.js`.

## 0.67.1: Shift+M shows the line again when you go back to it

Your report: with the Japanese hidden, Shift+M stopped on a line, you pressed play by accident, and going back to the line showed nothing.

- Once Shift+M has stopped on a line, going back to it shows the Japanese right away, while it plays and while it's paused. It stops at the line's end again too. After that line your subtitle setting is back.
- The first time through is as before: hidden while you listen, shown when it stops.
- Test: `test/minepause.js`.

## 0.67.0: the word pop-up goes away by itself

Your ask: no more clicking somewhere else to get rid of the pop-up.

- The pop-up stays while the mouse is on the word or on the pop-up. Once it has been off both for 1.5 seconds, it closes, and the video plays on if hovering had paused it. That leaves time to cross the gap between the word and the pop-up.
- Settings › Player › "Pop-up dictionary closes" has the old way too (only when you click somewhere else). The 1.5 seconds can be changed there.
- It doesn't close while a dialog is open. If you're in another window when it closes (Anki, say), the video stays paused.
- The pop-up that prime + i+1 opens by itself waits until the mouse has been on it once.
- Clicking elsewhere, clicking the word again and Esc still close it right away.
- Test: `test/popaway.js`.

## 0.66.0: quick translation (V)

Your ask: a key that only translates the sentence, a lighter version of the breakdown, for when you mostly know it and want a check.

- **V** shows just the English of the line you point at, in a small box beside it. It works on any word or part of the line, on the subtitle and in the transcript. With the mouse elsewhere it takes the line that's playing.
- The word pop-up has a **Translate (V)** button too.
- The box closes when you move away, press V or Esc, or click elsewhere, and the video goes on if it was playing. Pointing at another word brings its dictionary pop-up instead.
- It asks the fast model of Settings › AI › Speed one short question and remembers the answer. A line you already broke down shows its translation at once.
- Change the key in the hotkey list (?). If you already use V for something, that stays and this one has no key until you pick one.
- Test: `test/quicktr.js`. Not tried with the real Claude companion page.

## 0.65.1: subtitles stay exactly where you drop them

Your report: the progress bar got in the way while you moved the subtitles, and they ended up somewhere else once it went away.

- The progress bar and its buttons disappear while you drag the subtitles, and come back when you let go and move the mouse.
- The subtitles no longer jump up 64 px whenever the bar shows. They stay at the height you picked, on top of the bar. If they cover it, drag them up with ⋮⋮ (or the English line). The ⋮⋮ handle itself never sits on the play button or the bar.
- Test: `test/subdrag.js`.

## 0.65.0: your known words for the Verb form drill

- The Verb form drill page (`kotoba-drill/`) builds its sentences from your known words. When it's open on claude.ai in the same browser, Kotoba Mine sends it the list. Nothing else changes.
- Test: `kotoba-drill/test/run.js`.

## 0.64.0: works with Kotoba Builder

- The new sentence trainer (`kotoba-builder/`) can ask Kotoba Mine for your mature and known words, Claude, furigana and Anki cards. Only that extension's fixed ID gets this.
- Its cards go to `Kotoba Mine::My Sentences` (tag `km-own`): Sentence Cloze, plus Production if that type is on. Nothing else changes in Kotoba Mine.
- Test: `kotoba-builder/test/run.js`.

## 0.63.1: no more pinned tabs

Your report: Helium kept pinning the immersion tracker / companion page. That was Kotoba Mine, not Helium: it opened that page as a pinned tab in two places.

- Sending your numbers to the tracker (at most once an hour) still opens the page in the background for a few seconds and closes it, but as a normal tab.
- When an AI question needs the companion page (Claude Code on the Mac isn't answering), it opens as a normal background tab and stays open, as before.
- After this update, companion tabs that are already pinned are unpinned once. If you pin one yourself later, it stays pinned.
- If Kotoba Mine is reloaded or stopped while it is sending, the tab it had opened used to stay behind. It's now closed the next time Kotoba Mine starts.

Tests: tracksync.js, companiontab.js.

## 0.63.0: shadowing records when you say so

Your ask: time to take in and read the line before the recording starts, with a button to start it and a button to stop it.

- After a line plays, shadowing waits as long as you like and records nothing. **Space** starts the recording, **Space** again stops it, then you hear the line and yourself in turn as before. A third Space goes on to the next line.
- The waveform panel has the same button: ● Record, then ■ Stop, then ↻ Again (records another try at once). A click on the badge or the video works too.
- While it waits, ↓ replays the line and → skips it without recording.
- Settings → Player → "Shadowing: record me": "When I press Space, until I press it again" (new default) or "Right away, when the line ends" (as it was).

Tests: shadowwave.js, shadowloop.js.

## 0.62.1: the transcript always shows where you are

Your ask: when they stop talking for a second, the transcript should still highlight the line you were last at.

- With a filter (Known, i+1, Learning words, Words in Anki), a search or a scene, the highlight disappeared whenever the current line wasn't in the list. Now the nearest line shown before it is highlighted.
- The highlight between lines was much fainter than during a line. It's now equally strong. Kotoba Web's transcript too (1.26.2).

Test: txfilters.js.

## 0.62.0: Japanese definitions on Anki cards only

Your ask: keep lookups fast with JMdict, and put the fuller Japanese definition, translated to English, on the Anki cards.

- Settings → Dictionaries → **Meanings from** has a third choice: "JMdict for lookups, Japanese dictionary (in English) on Anki cards". The other two work as before.
- Pop-up and word lists: JMdict straight away, no waiting for Claude. The Japanese entry is folded under it.
- Cards (Kotoba Web's too): the meaning and every sense come from the Japanese definition. It's translated in the question Claude already gets for each card, so cards take no extra step. JMdict fills in when the word has no Japanese entry or Claude can't answer.

Test: jadict.js.

## 0.61.0: meanings from the Japanese dictionary, in English

Your ask: use the monolingual Japanese dictionary instead of JMdict, with its meaning translated to English, as an option.

- Settings → Dictionaries → **Meanings from**: "English dictionary (JMdict)" (as before) or "Japanese dictionary, translated to English". It needs a Japanese dictionary: download Japanese Wiktionary under Manage dictionaries, or import your own Yomitan .zip. Settings says so when there is none.
- Pop-up: Claude's English of the Japanese entry on top (main sense, then every sense), the Japanese entry under it, the English dictionary folded. Only a word you stay on is sent to Claude, and each entry is translated once and saved.
- Cards (Kotoba Web's too): the top meaning and the English come from the Japanese definition; the JMdict text is left off.
- Word lists (Mine, Level, Queue) show the translated meaning once you've looked the word up, JMdict until then. They never ask Claude themselves.
- Keep JMdict installed: it fills in when the Japanese dictionary doesn't have the word, Claude can't answer, or AI is off. Mixed English subtitles still use it.

- Japanese Wiktionary has more "form of" rows (切ない = "imperfective negative of 切る") than real entries; those no longer show up as meanings. Claude only gets the senses, not the long example quotes.

Not changed: Kotoba Web's own pop-up. Checked against the real Japanese Wiktionary file: 49 of 50 common words have an entry. Not tested: Claude's real answers. Test: jadict.js.

## 0.60.3: Prime + i+1 shows the hidden line when it stops

Your asks:

- With the Japanese hidden or blurred, Prime + i+1 stopped on an i+1 line and opened the dictionary pop-up, but the line itself stayed hidden. Now the line shows while it's stopped and hides again when you press play or jump. If you have the subtitles on, nothing changes.
- The blue dot at the top left (pause on Mine filters, Shift+M) is gone. The tick in the Mine tab shows if it's on. Only S (stop at every line end) still has a dot.

Test: minepause.js.

## 0.60.2: no Z dot, and the banners moved to where you look

Your asks: the green dot for skip silence isn't needed now that the box says it while paused, and the little banners at the bottom right (card made and so on) were easy to miss.

- The green Z dot is gone. The box still shows while paused and for 2 seconds after a jump. S and Shift+M keep their dots.
- Banners now show at the top middle of the video, in bigger text, with a green background when something worked and a red one when it failed. They keep clear of the skip silence box. The cards for long jobs stay at the bottom left.

Tests: toasts.js, skipsilence.js, minepause.js.

## 0.60.1: the breakdown window no longer brings up the side panel

Your report: pressing B also opened the hidden side panel, under the video. An old layout rule opened the panel for every breakdown, from when breakdowns lived inside it. Now only the "side panel" breakdown setting does that; with the breakdown as a window, a hidden panel stays hidden and the video keeps its size. Test: bdhidden.js.

## 0.60.0: skip silence (Z) shows what it's doing

Your ask: make it more obvious that Z is on while paused, and show what it's doing. Before, there was only a small dot and a short note in the corner.

- **Paused**: a box at the top right of the video says "Skip silence is on" and what comes next: "Next: at 0:06, skips 7 s", "Press play: skips 7 s to 0:13", "You jumped into this quiet part, so it plays", or "Nothing left to skip".
- **When it jumps**: the same box shows for 2 seconds: "Skipped 7 s with no talking (0:06 → 0:13)". It replaces the note at the bottom right.
- **No subtitles**: it says so, and "4× speed" shows for as long as a quiet part is sped up.
- Nothing else is on the video while it plays. The Settings switch that hides the dots hides this too.

Test: skipsilence.js.

## 0.59.1: deleting a card deletes its files too

Undo and Remove from Anki deleted the card but left its picture and audio in Anki's media folder, where they kept syncing to AnkiWeb and the phone (1,443 of them had piled up). Now a deleted card's files go too: only files Kotoba Mine made, only when no other card uses them, and into Anki's media trash, so they can be restored. Same for Kotoba Web's undo and Remove.

Not covered: cards deleted inside Anki itself. For those, use Tools › Check Media › Delete Unused in Anki now and then. Test: delfiles.js.

## 0.59.0: the blank tells you the conjugation too

Your ask: the card また君と机を[to sit side by side]来てしまった hid 並べたくて, but its hint only gave the plain verb, so there was no way to know which form to say. The hint is now written for the exact text that is hidden, endings included: 並べたくて → "wanting to line up (and so…)", 食べられなかった → "couldn't eat", 行きました → "went (polite)". A short bracket carries an ending English can't show; Japanese form names are never used.

- Claude is told the hidden text, not only the dictionary form. Without a hint from Claude, the breakdown's meaning of exactly that text is used, then the meaning or the dictionary as before.
- If the same word is hidden in a context line in another form, that blank shows the word's plain meaning.
- The back is unchanged (general meaning on top, then HERE). Production cards' Hint now shows Word = general meaning, since the cloze hint is no longer about the dictionary form.
- Kotoba Web, YouTube and game cards get it through Kotoba Mine, no Kotoba Web update needed.

Tests: hints.js, wordcheck.js. Not tried against real claude.ai answers yet.

## 0.58.0: pause on the lines your Mine filters pick

Your ask: with the Mine tab on recommended sentences and N5, N4, N3 words, pause on those lines and show them if they're hidden, so you can read them before moving on.

- **Shift+M**, or "Pause the video on these lines" under the Mine filters, turns it on. It's also in the right-click menu (Pause on Mine filters) and Settings › Player. It stays on until you turn it off.
- The line plays, then the video stops at its end. Press play to go on. Lines that don't match play straight through.
- If the Japanese is hidden or blurred, it shows while the video is stopped and hides again when you press play. The English stays the way you have it.
- It uses the Mine filters as they are, and changing them counts right away. Every line with a matching word stops, not only the best one the list shows for that word.
- A small blue dot shows while it's on (Settings can hide the dots). It needs your known words, like the Mine tab.
- Also fixed for S (stop at every line end): jumping forward in the middle of a line no longer pulls you back to that line's end.

Test: minepause.js.

## 0.56.0: the word's meaning at a glance, and simple example sentences on cards

Your asks: one or two extra simple sentences on new cards, made of words you already know, so you see how else a word is used; and the 並べる card, whose top line said "to sit side by side (at desks)" although 並べる means "to line up".

- **Top of the back** (every card type): the word's **general meaning** in the yellow line (Claude's `meaning_core`, else the dictionary's first meaning), then a **HERE** line with what it means in this line. When a set phrase makes that meaning, the HERE line names it: 机を並べる *set phrase* = sit side by side at desks → study or work together. New note field `MeaningHere`.
- **Example sentences** at the very bottom of the back, shown open (his ask after the preview deck: too much at once near the top, and no toggle needed down there): Claude writes 4 short everyday sentences that use the word in other situations, built from a sample of your known words (Migaku, mature Anki cards, your marks); Kotoba Mine splits each one, counts the words you don't know yet and keeps the simplest. Furigana come from Claude's kana of each sentence (家 うち), the word is highlighted, with the English and a few words on what the sentence shows. Settings › Anki › Extra example sentences: 2 (default) / 1 / Off. Kotoba Web cards (Add to Anki) get the same.
- Sentences you add to a card from another video ("Add this sentence to it") show in the same place.
- `tools/preview-cards.js` copies some of your cards into a "Kotoba Mine Preview" deck with "(Preview)" note types, so the new layout can be tried without changing your real cards.

Tests: examples.js (prompt carries your known words, simplest 2 kept, kana furigana, Off / 1, Kotoba Web card, top-of-card meaning lines), hints.js updated. Not tried against real claude.ai answers yet.

## 0.55.1: "Kotoba Mine couldn't send: companion did not answer"

Your screenshot: the tracker page's Get from Anki said Kotoba Mine couldn't send. Two causes, both fixed:

- Kotoba Mine only tried the first tracker tab it found. If that one was an old or asleep copy, nothing got through, even though the page you pressed the button on was fine. Now it sends to the page that asked first, then tries every open tracker tab, and puts its link back into a page whose link was cut off by a Kotoba Mine reload.
- It gave the page 7 seconds to save. The page saves each changed day one after another, which can take longer on a slow connection, so a working save was reported as no answer. It now waits up to 45 seconds. The first send after this update covers at most the last 14 days.

Test: tracksync.js (a dead tab first in the list, and a save that takes 3 s per day).

## 0.55.0: the immersion tracker works without the companion tab

Your ask: since 0.54.0 you use Claude Code on the Mac and the companion tab stays closed, so the tracker stopped getting your numbers (time, words, Anki reviews and new cards). Kotoba Mine still counted them, but only the tracker page can save them to your Claude account, where your phone page and the iPhone widget read them, and Kotoba Mine only sent them to an open tab.

- When no tracker tab is open, Kotoba Mine opens the tracker page for a few seconds in a pinned background tab, sends the numbers, waits for the widget summary to save, and closes the tab. It does this at most once an hour, and only when something changed. It never takes you away from what you're on.
- Anki is checked every 15 minutes even when the player is closed, so Anki-only days reach the tracker too.
- It sends every day since the last one the tracker confirmed (up to 60 days), not only the last 3, so days with the tracker closed aren't lost.
- ↻ Update tracker in the player's tracker panel sends at once, also with no tracker tab open. The panel says when it last sent, or why it couldn't (for example, not signed in to Claude in this browser; it tries again after 3 hours).
- An open tracker tab is used as before and left open.

Needs one new permission (alarms, for the 15-minute check). Test: tracksync.js.

## 0.54.0: Claude Code on your Mac, no browser tab

Your ask: use your Claude subscription through Claude Code on the Mac instead of a browser tab, and no API key. The new **Kotoba helper** (`kotoba-mine/helper/`) is a small program that runs Claude Code for Kotoba Mine. Install it once with `bash kotoba-mine/helper/install.sh` (see helper/README.md); it starts at every login.

- AI route "Your Claude subscription" now uses Claude Code on this Mac whenever the helper runs, and the companion tab only when it doesn't. Nothing to keep open, nothing to reconnect.
- The Speed setting picks the model: quick → Haiku, balanced → Haiku then Sonnet, best → Sonnet then Opus.
- Kotoba Web's AI goes through Kotoba Mine, so it uses the helper too.
- The AI status says "Claude Code on this Mac · answered … ago". If Claude Code isn't signed in, it says so. Reconnect asks Claude Code a test question.
- Settings › AI › "Use Claude Code on this Mac when the Kotoba helper runs" (on) turns it off if you ever want the companion only.
- The helper only answers browser extensions and local programs, so a web page can't use your Claude.

Test: aihelper.js (with a stand-in for Claude Code).

## 0.53.1: Kotoba Mine re-attaches to the companion by itself, and the page shows the link live

Your AI log showed "status: silent": the companion page was fine (it said Connected), but Kotoba Mine's link into it was gone. That link is a small script Kotoba Mine puts inside the page. When Kotoba Mine is reloaded or updated, the copy in an already open page is cut off, and before this nothing reached the page until you refreshed it. The log also showed three reloads in the same second.

- When the page doesn't answer, Kotoba Mine first puts its link back into the open page (no reload, nothing lost). It only reloads the page if that doesn't help.
- One reload at a time, and a page still loading from the last reload isn't reloaded again.
- With several companion tabs open, Kotoba Mine uses the one that answers.
- The companion page has a new line under its tabs that shows Kotoba Mine's link live: green when Kotoba Mine reached it in the last minute, red when Kotoba Mine was reloaded and the page lost its link, or when Kotoba Mine's own status is red (Claude not answering through the page). "Connected to Claude" above it is about Claude only.
- The AI log notes what it found when the page didn't answer (the error, the page's frames, whether the link was put back).

Needs new permissions in the manifest (web navigation, and the claude.ai frame hosts) so Kotoba Mine can put its link back. Chrome may ask once when you reload it. The companion artifact is updated too. Test: aireattach.js.

## 0.53.0: the AI companion reconnects by itself

After 0.50.1 the companion still dropped and needed a refresh plus Connect by hand. The causes:

- Every time the companion artifact is updated, claude.ai reloads your open companion tab, and the reloaded page had forgotten that you pressed Connect (it kept that in page storage, which a claude.ai page may not keep). From then on Kotoba Mine was told "press Connect" and stopped asking.
- A reload under a running question looked like a dead page to Kotoba Mine, so it reloaded the tab once more on top.

What it does now:

- The companion page connects by itself every time it loads (one tiny question). No Connect press is needed after an update, a browser restart or a reload.
- A question cut off by a reload is simply asked again on the fresh page. Kotoba Mine doesn't reload the tab again for that.
- Kotoba Mine no longer reloads a quiet companion before asking (each reload was another chance to need you).
- If Claude really does want your OK (it says "not allowed", or the page's first question gets no answer for 10 seconds, which is what an unseen permission prompt looks like), the companion tab comes to the front by itself with its Connect button showing. After your one click the question goes on and you're taken back to the tab you were on. The companion page shows its Connect banner in that case too.
- A companion page that can't reach Claude at all after loading is reloaded by itself.
- New: Status panel › AI › **Copy AI log**. Kotoba Mine notes every drop and why (reloads and who did them, questions that failed, Claude's error codes, when the page needed you). If it ever drops again, paste the log to Claude and the cause is in it.

The companion artifact is updated too. Test: aireconnect.js.

## 0.52.0: a tidier Library and a Clips tab

Your ask: the Library was getting messy, and clips you made were hard to find.

- **Continue watching** folds: only the newest episode shows, with "· N more" beside the heading. Click the heading to see the rest (remembered, `settings.libFold.cont`). The same episode saved under two file names (two releases) shows once.
- **Episode folder** is one fold (`settings.libFold.folder`). Saved shows are no longer a fold inside it: they're chips with short names ("Oreimo S1", "Seitokai Yakuindomo S1"; full name on hover), the open one highlighted, × removes one. A search box appears when there are more than 8.
- New **Clips** side tab (My clips moved out of the Library; the Library's This episode has a "My clips ▸" button). Every clip you made, grouped by episode (newest first, the newest three open, folds remembered in `settings.clipFold`), each as a card with a picture, its label, times, card count and first line. ▶ (or a click on the picture) plays the clip: in the open episode it plays that range and stops at its end; otherwise its video file from your clips folder, or it opens the episode's video from a saved show. Anki ↗ shows the clip's cards; ▶ MP3 / ▶ Video play its files when your clips folder can reach them. Immersion videos and playlists are under the clips.
- Pictures: new clips get one when they're made (`ep.clips.made[key].thumb`, a 320 px JPEG, plus label, times, first line, file base name). Older clips get theirs the first time the Clips tab can reach a video: the clip's own video file, the open episode, or the episode's video in a saved show you've given access to. Then they're saved.
- Test: `test/libclips.js` (20 checks; screenshots `shot_lib_folded/lib_open/clips_tab/clips_tab_1024/lib_1024.png`). libsync, v028, immersion, immplay updated. Not tested on his Mac: pictures from real MKV files (H.264/HEVC through Chrome) and saved-show folders on an external drive.

## 0.51.0: skip silence

A new mode that jumps over the parts where nobody talks, so a long scene with no dialogue doesn't eat your listening time. It works on its own or together with Prime listening.

- **Z** turns it on and off. It's also in the right-click subtitle menu (Skip silence: Off / On) and in Settings › Player, with the length: "parts with no talking longer than" 3 s by default (1 to 10).
- **With subtitles** the lines say where the talking is. As soon as a line ends and the next one is more than 3 s away, it jumps to half a second before the next line, so you don't wait out the 3 s first. Gaps of 3 s or less play as normal. A short note says how much it skipped.
- A quiet part you go into yourself (scrub bar, A, the transcript) is left alone, and nothing is skipped after the last line (endings, next-episode previews).
- **Without subtitles** it listens to the sound instead: quiet for 3 s, it plays at 4× until there's sound again, then steps back a little and plays at your speed.
- A small teal dot top left shows it's on (next to S's dot). The "Show a small dot" setting hides both.
- It doesn't run during Play in a row, Play here, shadowing turns or recording.

Not tested on a real episode: the subtitle-gap part is exact, the no-subtitles part uses a fixed quiet level (about −45 dB), so background music between lines counts as sound there.
Test: `node test/run-tests.js skipsilence`.

## 0.50.1: the AI companion stays connected

The companion kept "disconnecting" because Kotoba Mine itself was reloading it. Every so often, and whenever an answer took more than 10 seconds, it sent the companion a tiny test question ("Reply with OK") and gave it 5 seconds. Claude answers one question at a time, so the test question waited behind your real ones (a breakdown, the card questions) or behind a slow first answer after a quiet spell, missed its 5 seconds, and the working tab was reloaded. That cut off every question in flight, and the status went red. Kotoba Web's AI goes through Kotoba Mine too, so either one could reload the tab under the other.

- While an answer is coming, Kotoba Mine no longer sends a test question. The companion page now says how many questions it is working on and when Claude last showed a sign of life (an answer starting or text streaming in). Only a page that is gone, lost the question, or heard nothing from Claude for 45 seconds counts as stuck.
- The every-10-minutes check only asks when the companion is idle, and waits 25 seconds. One slow answer isn't a disconnect: it asks again a minute later, and only two misses in a row reload the tab.
- At most 2 automatic reloads in 3 minutes, shared by the player, the other Kotoba Mine tabs and Kotoba Web, so there are no reload loops. Your Reconnect button always works and resets that count.
- If Claude still doesn't answer after Reconnect, the companion tab comes to the front, so you can see a Claude sign-in or permission prompt there (a pinned background tab hides it).
- The companion artifact is updated too (it reports how busy it is). An older companion page still works: Kotoba Mine falls back to one test question with 25 seconds to wait its turn.

Test: aidrop.js (Claude answering one question at a time, 4 card questions at once, a slow first answer, status checks during a long answer, a really stuck page reloaded once and no reload loop).

## 0.50.0: cards teach the word the sentence really uses

Some cards taught the wrong word: 放っておけ made a 放つ (to release) card instead of 放っておく (to leave alone), そこに立て a 立てる card instead of 立つ, 向いてる a 向う card instead of 向く, and おっと a 織る card. The word splitter picked a different dictionary word with the same written form.

- When a card is made, Claude now also says which word it is, as used in the sentence (same question as the hint, no extra wait). If that differs from the splitter's pick, the card uses Claude's word: its dictionary meaning, reading, pitch and word audio, and the blank covers all of it (放っておけ, not just 放っ). Player cards and Kotoba Web / YouTube / game cards (they're made by Kotoba Mine) both do this.
- The grammar pattern "potential form" no longer fires on くれる, 入れる, 忘れる, てる (= ている) or plain verbs like 食べる and 見せる (遊んでてくれる came out as potential form). A grammar card is still checked by Claude too.
- Short word recordings are kept: anything over 400 bytes counts (it was 2 KB, which threw away real short words like 向く).

## 0.49.9: cloze hints are short, whole, and about the hidden word only

The card お互い [a good thing for both; mutually]ってやつだ had two problems: the hint was cut after 6 words, and it described お互い, which was already showing. Now Claude writes a separate hint of 1 to 5 words for the hidden word only (ありがたい → "welcome; appreciated"). If there is no such hint (AI off), the meaning or the dictionary's first gloss is used: extra alternatives are dropped, but a phrase is never cut in the middle. The fuller "meaning here" stays on the back, uncut. Kotoba Web, YouTube and game cards do the same. Test: hints.js.

## 0.49.8: blurred subtitles can't be read

With subtitles on Blur you could still make out the characters, most of all at big sizes, because the blur was a fixed 7-8 px. It now grows with the subtitle size (.32em) and the blurred line is also see-through (60%), for Japanese and English. Hover still shows the line. Kotoba Web does the same.

## 0.49.7: the card splits a cut verb the way the breakdown does

The word splitter cut 生んでない into 生 + ん + で + ない, so on the card only 生 was the word (and ん looked like a word of its own) while the breakdown had 生んでないか. When the kana check finds such a cut verb (a kanji read う followed by ん, っ, い or し, and the dictionary has 生む うむ), it joins the pieces back into one word 生んでない, base 生む: the cloze, colours and hover cover the whole verb. Kotoba Web gets the join too and splits its subtitles the same way.

## 0.49.6: a card's sentence always reads the way its explanation does

A card for 生む showed 生(な)んでない in the sentence while the explanation under it said 生む (うむ). The word splitter had cut 生んでない into 生 (せい) + ん, and the breakdown's chunk 生んでないか, read on its own, came out as 生る (なる), which then "fixed" the line the wrong way.

Now, while a card is made (in the player or from Kotoba Web / YouTube / games), Claude writes every line on the card in kana at the same time as the other card questions, so it adds no waiting. Each word whose reading doesn't match is fixed before the card goes to Anki: the sentence and context lines, their furigana, the Word and Reading (生む【うむ】, not なる), the word audio and pitch, and the same word anywhere in the breakdown and notes. The fix is saved for that line, so the player's subtitles show it too, and Kotoba Web keeps it for its subtitles and transcript. Lines whose kana don't fit (Claude wrote something else) are left as they were. Settings › Cards › "Fix readings" turns it off along with the other reading fixes.

## 0.49.5: Settings never slides off the screen
If you scrolled down in Settings and the window then changed size (full screen, zoom, resizing), or you closed and reopened Settings while scrolled, it slid down by the scroll amount each time until it sat at the bottom of the screen. Its title had scrolled out of sight, so it couldn't be dragged back. Now the title, search box and tabs stay at the top while the settings scroll, so you can always grab it, and Settings always stays fully inside the window, even when dragged. Other windows keep the old rule (their title bar stays on screen), measured correctly now. Test: settingsfixed.js.

## 0.49.4: breakdowns say what the main word is

A chunk like 切ることになった used to get a note about the grammar only ("past tense, a decided outcome") and never said what 切る means. Now, when a chunk is a verb, adjective or noun with grammar attached, its note starts with the main word and its meaning, then the grammar, and names a set phrase it makes with a nearby chunk: "切る = to cut; スタートを切る = to make a start; past of 〜ことになる". The companion page's manual box uses the same rule.

## 0.49.3: Update the tracker page on demand

A claude.ai page can't reach Anki on your computer; Kotoba Mine can, so it collects the numbers and hands them to the companion page. Two buttons now make that happen right away instead of waiting:

- **↻ Get from Anki** on the companion's tracker tab (above the number tiles). Kotoba Mine asks Anki again (not its 5-minute copy) and sends the day to the page; the line beside it says when it last arrived. In the Claude app (no Kotoba Mine there) it says to open the page in Helium.
- **↻ Update tracker** in Kotoba Mine's tracker panel (top bar), next to Open tracker ↗.

## 0.49.2: Anki per-deck numbers actually arrive

The tracker never got per-deck Anki numbers on a real Anki (the deck list was empty every day, so the "By deck" button and the Anki-by-deck card stayed hidden). Cause: card ids were sent to AnkiConnect's `getReviewsOfCards` as strings, and real AnkiConnect then answers with empty review lists and no error. They are sent as numbers now. The test mock now behaves like the real one, so this can't come back unnoticed. Reload Kotoba Mine; per-deck numbers fill in within 5 minutes while Anki is open.

## 0.49.1: Anki numbers by deck on the tracker page

On the companion's tracker tab, hover (or tap, or tab to) the **New words** or **Anki reviews** tile, or a number in "Anki today", to see a small table of new cards and reviews per deck, with a total. A **By deck ↓** button on those tiles scrolls to the full Anki card. If Anki's own "new today" count differs from the deck total (Anki's day vs the 4 AM day), the pop-up says so.

## 0.49.0: Cure Dolly grammar style

AI breakdowns, Parts & pattern, card notes, grammar cards and the Level tab's Explain button all follow the Cure Dolly style (GRAMMAR-STYLE.md). The fixed form explanations (forms.js) were rewritten the same way, and "Passive" is now "Receptive (passive)". Grammar points and patterns link their Cure Dolly lesson (js/curedolly.js).

## 0.48.1: better grammar cards from Kotoba Web

`km-add-card` kind `grammar`: the AI checks the point and the hidden part (`gramCardPrompt` / `gramFix`), the part is wrapped in `.km-gram` (highlighted on the back), AIExplanation gets the point + what it does here, Examples gets 1–2 simple sentences with furigana and English, and the sentence audio is kept. The card back hides 【reading】 when a card has no reading.

## Install
1. Unzip `kotoba-mine.zip`.
2. Chrome → `chrome://extensions` → turn on Developer mode → **Load unpacked** → pick the `extension` folder.
3. Click the 言 toolbar icon to open the player.
4. Open **Dictionaries** and press both **Download** buttons (Japanese Wiktionary 日本語→日本語, and JMdict English). Any Yomitan-format `.zip` also imports.
5. Have Anki open with AnkiConnect. The first card creates the **Kotoba Mine** cloze note type and deck.

## AI (sentence breakdown, English of the Japanese definition)
Default route: the **Kotoba Mine companion** artifact (https://claude.ai/artifact/PvmDiPPGcMaBWDaEy58NME), which asks Claude on your subscription.
The extension opens it in a background tab; press **Connect** there once. Keep the tab open while watching.
If that route ever fails, Settings → AI → "Anthropic API key" works with a pay-per-use key. The companion page also has a paste-a-sentence box.

## Keys (change in Settings)
| Key | Action |
|---|---|
| Q | Card from the hovered word (sentence only) |
| [ / ] | Scene: mark the first line, then the last line (or drag across lines in the transcript) |
| ↑ or B | Sentence breakdown for the current line. If the video is playing, the line finishes, then it pauses there so the subtitle stays up |
| T | Show / hide the transcript |
| M | Show the Mine list |
| L | Show your level and what to learn next |
| E | English subtitles: show / blur / hide |
| C | Make card, choosing card types and decks for this one |
| ← / → | Previous / next line |
| ↓ | Repeat the current line |
| Space | Play / pause |
| A / D | Back / forward 5 s |
| , / . | Subtitle offset −/+ 0.1 s (saved per video) |
| P | Auto-pause at the end of each line |
| U | Undo the last card (deletes it from Anki) |
| K / I | Mark the hovered word known / ignored |
| W | Show the mining queue |
| H | Shadowing mode |
| R | Hear the hovered word on its own |
| ? | Hotkey list: see every key and change it on the spot |

## Card
Cards can come from a hovered word (Q) or from any chunk in the breakdown panel. The cloze brackets always hold an English meaning, and every card gets the line's full breakdown on the back.

Cloze note "Kotoba Mine": the sentence with the word clozed and a short English hint (`[feature]`), every word coloured by pitch accent, screenshot, sentence audio (MP3 with padding), word + reading + pitch graph, Japanese definition, English (AI translation of the Japanese definition + JMdict), sentence translation, a usage note, source and timestamp.

Pitch colours (Migaku scheme): heiban blue, atamadaka red, nakadaka orange, odaka green, kifuku (accented verbs/adjectives) purple.

## Word audio and pitch patterns
- **🔊 in the pop-up** (or **R**) says the word on its own, not the actor's line: a native-speaker recording from JapanesePod101 when there is one, otherwise VOICEVOX (free, if running) with the dictionary's pitch accent. By default it plays when the pop-up opens (Settings → Player to turn that off).
- The same audio goes on cards (WordSound field), and the **Word listening** card type (Settings → Card types) plays just the word on the front: recall which word it is and what it means.
On the back of each card, a closed "Word audio and pitch patterns" toggle holds:
- a native recording of the word from JapanesePod101's public audio archive (when it has one), and
- the word said in every possible pitch pattern (平板, 頭高, 中高, 尾高), followed by が so 平板 and 尾高 sound different. The word's real pattern is marked ✓.

The pitch clips are voiced by **VOICEVOX** (free app, voicevox.hiroshiba.jp) when it is running on your Mac; otherwise they fall back to a hummed melody that traces the pattern. Change the voice with Settings → VOICEVOX speaker id.

## MKV and furigana
- **Audio tracks**: when an MKV has more than one audio track, a 🔊 menu appears in the top bar. It starts on the Japanese track and remembers your choice per file. Tracks Chrome can't play (AC-3, DTS…) are greyed out. Cards, condensed audio and shadowing use the track you picked.
- **Subtitle tracks**: the embedded subtitles menu can load a track as the Japanese line or as the English line (dual subtitles).
- MKV files open directly. If the MKV has embedded text subtitles (ASS/SRT), the Japanese track loads automatically; other tracks are in the drop-down in the top bar. Picture-based subs (PGS) can't be used.
- Chrome plays H.264, HEVC (on Mac), VP9 and AV1 video with AAC, Opus, FLAC, Vorbis or MP3 audio. If a file has audio Chrome can't play (AC-3, E-AC-3, DTS, TrueHD), the player says so and gives a one-line ffmpeg command to copy, which converts only the audio.
- Furigana shows above kanji in the subtitles, transcript and card sentence, and on all Japanese on the back of cards (breakdown chunks, notes, the 国語 definition). Settings: always, only while hovering the line, or off; separate switch for cards.

## Migaku sync and what to mine
1. Load Kotoba Mine in the **same browser** where you're signed in to Migaku (Helium works: it's Chromium, so use Load unpacked at helium://extensions or chrome://extensions).
2. Open study.migaku.com once so Migaku saves your words in that browser, then press **Sync Migaku** in the player. It reads your word list from Migaku's local database in that tab; nothing in Migaku is changed. The button then shows your known count, and it remembers the list until you sync again.
- Subtitles and the transcript underline **new** words (red wave; not in Migaku or unknown) and **learning** words (yellow). Known and ignored words, names, numbers and particles aren't marked. The pop-up shows the word's Migaku status.
- **Mine** tab (M): how much of this episode you know, how well it fits your level, then each new word with its best sentence. Words with an i+1 line (only one new word in it) come first, then words that appear more often, then sentences closest to a comfortable length. The length is picked from your known word count, or set it in Settings → Migaku. Click a row to jump there, or **Card** to mine it. Transcript rows that are i+1 are tagged.
- Words you mine here count as learning straight away, until the next sync.
- Kotoba Mine joins words when Migaku knows them as one (気持ち + 悪い → 気持ち悪い), but its word splitting still differs from Migaku's now and then.

## Frequency lists and your level
- **Dictionaries → JPDB frequency list** (anime, dramas, novels, games) and **BCCWJ** (written Japanese). Any Yomitan frequency .zip can be imported too. The hover pop-up then shows each word's rank, coloured from very common (green) to rare (red), and cards get a Frequency line.
- **Level** tab (L), after Sync Migaku plus a frequency list: your Migaku words checked against the 30,000 most common words of the first frequency list. It shows how many you know, what share of words in typical content you'd recognise, a bar per 1,000 words, where your learning edge is, and a rough JLPT level from vocabulary size.
- **Words to learn next**: the most common words you don't have in Migaku yet. If one is in the open subtitles it's tagged; click it to jump there.
- **Grammar to learn next**: grammar points (N5 to N1) at your next level, the ones that appear in these subtitles first, with Examples (a drop-down of every matching line in the subtitles, click one to jump there), Explain (asks Claude) and I know this (hides it). Spotting uses simple patterns, so it can sometimes flag a line wrongly.

## Card types
Settings → Anki → Card types. Each mine makes one card of every ticked type, each in its own deck (empty deck box = your deck::Type). Default: Sentence cloze + Listening cloze.
- **Sentence cloze**: picture + sentence, recall the word (the original card).
- **Listening cloze**: the line plays; the sentence with the word hidden is blurred until you click it.
- **Listening**: audio only on the front; sentence, English and breakdown on the back.
- **Word recognition**: the word and its sentence (no furigana on the word); reading, pitch, meaning and audio on the back.
- **Production**: the English line (hint: the Japanese word); say it in Japanese.
- **Pitch accent**: word, reading and its audio; name the pattern. Needs pitch data and word or VOICEVOX audio.
Press **C** while hovering a word to choose the types and decks for just that mine (new decks are created). Cards are tagged km-<type>.

## Layout, dual subtitles, breakdown ahead
- Drag the left edge of the side panel to make it wider or narrower (double-click the edge to reset). The width is remembered.
- **Subs ▾** (or right-click the video) picks the Japanese and English subtitles: embedded tracks, files you used before for this episode, or Off, plus Import buttons for new files. Kotoba Mine remembers the choice per video and picks subtitles automatically next time (remembered choice → embedded Japanese/English tracks → earlier files with the same name). You can also select the video and its subtitle files together in Open video, or drop them all at once.
- English subtitles show under the Japanese. Drag the ⋮⋮ handle (bottom left of the video) or the English line to move the subtitles up or down. **Right-click the subtitles** for a quick menu with Japanese and English size, height, English show/blur/hide, above or below, English timing, furigana and pitch colours.
- Clicking a line in the transcript, Mine or Level plays just that line and stops at its end with the subtitle still on screen (Settings → Player can switch the transcript back to keep playing).
- In the breakdown panel, **Break down ahead** does the next 10/30/100 lines or the whole episode in the background. Breakdowns are saved, so reopening the episode is instant. Transcript rows that are ready get a blue edge.
- The word pop-up shows whether you have the word in Migaku (and whether Migaku has a card for it) and in Anki (Kotoba Mine cards and other notes). Click the Anki tag to open them in Anki's browser.
- Settings closes when you click outside it, and asks first if you changed something.

## Mine tab (v0.8)
- **Best sentences**: lines of 3–6 words with exactly one new word, preferring nouns and verbs (adjectives and adverbs rank lower). Lines with filler (えーと, interjections), names, sound effects or brackets are left out. Queue the top 20 in one click.
- **All new words**: the earlier per-word list.
- **Grammar**: grammar points in the episode you haven't marked known, closest to your level first, each with its clearest example line (Card makes a whole-line card).

## Anki + Migaku knowledge, queue, library (v0.7)
- **Sync** now reads Migaku *and* Anki (Settings → Migaku and Anki knowledge: which notes count and which fields hold the word). Anki interval ≥ 21 days = known, reviewed = learning. The button shows the combined known count; hover it for the breakdown. Words due today in Anki get a dotted underline.
- **K / I** marks the hovered word known or ignored right away. Known marks are queued for Migaku; they'll be written once write-back is set up (see Teach below).
- **Duplicate warning**: if you already have a Kotoba Mine card for the word, you can make one anyway, add this sentence to the existing card (it goes into a "More examples" section), open it in Anki, or cancel. **U** undoes the last card.
- **Mine tab** ranks the best line per word (i+1, short, clean audio gap, no bracketed sound effects) and has **+ Queue** per word plus **Queue all**. The **Queue** tab makes all cards in one go; duplicates and errors stay in the list.
- **Library tab**: every episode you open is saved. Add a folder of subtitle files to check comprehension (known %, i+1 lines, new words) before you watch, search a word or grammar point across all episodes, see your last 14 days (cards and minutes) and streak, and export **condensed audio** (just the spoken lines) of the current episode as MP3.
- **Shadowing (H)**: after each line it pauses so you can repeat, records you and plays you back (Settings → Player).
- The transcript always highlights a line; between lines it keeps the last one (dimmer).
- **Settings → Send changes to Migaku** pushes your K / I marks, Anki mature words (→ known) and Anki reviewed words (→ learning) into Migaku. Kotoba Mine closes nothing by itself: it asks you to close Migaku tabs, saves a backup, edits Migaku's word list in this browser the same way Migaku does, and Migaku's own app sends the changes to your account the next time it opens ("Open Migaku and check" confirms it). Words only move forward, except your own marks. **Restore a backup** undoes it locally. Try **Test with 1 word** first.
- **Settings → Teach Kotoba Mine to update Migaku** records what Migaku's page sends when you change a word's status, so write-back can be built and later fixed if Migaku changes. It reloads the Migaku tab itself and asks once for permission to read all sites, so it can also see requests Migaku makes from background workers. Your login is never saved in the capture.

## Notes
- Making a card replays the sentence silently in the background to capture audio, so it takes about as long as the line.
- Migaku cannot run inside another extension's page, so Migaku's own pop-up won't appear in this player.

## Credits
kuromoji.js (Apache-2.0), JSZip (MIT), lamejs (LGPL), pitch accents from Kanjium (CC BY-SA 4.0), Japanese Wiktionary via wiktionary-to-yomitan (CC BY-SA), JMdict (EDRDG licence, CC BY-SA).

## Troubleshooting: "Card failed: cannot create note for unknown reason"
Anki refuses a note when cloze markup ends up in a normal (non-cloze) note type, or a cloze note has no cloze. Since 0.9.2 cloze markup only goes to the cloze types; if a "Kotoba Mine …" note type in your collection is the wrong kind, a "… (fixed)" type is made next to it; and if one card type still fails, the others are still made and the toast names the one that failed.

## Scenes (0.10)
Mark a few minutes to study: press [ on the first line and ] on the last, or drag across lines in the transcript, then name it. Scenes are saved in the Library under their episode.
- The scene bar: Loop (starts over at the end), Line by line (pauses after each line for you to repeat, the H shadowing mode), Hide subs (hover the subtitle area to peek), Edit (rename, change first/last line, delete).
- (Scene → Anki cards is turned off for now.)
- Export pack: scene MP3, condensed MP3 (only the spoken lines), .ja.srt / .en.srt timed to the clip, and a video clip recorded in real time (subtitles burned in if you want; MP4 where Chrome can, else WebM). The ffmpeg command cuts the clip instantly with no quality loss and soft Japanese subtitles.

Word audio plays only when you click 🔊 in the pop-up (or press R). It never plays on hover.

## 0.11
- **Subtitle shadow:** right-click the subtitles (or Subs ▾) → "Shadow / outline" 0–10 and "Dark box behind" 0–90 %. Also in Settings.
- **X** hides / shows the top bar (a faint ☰ in the corner brings it back too).
- **Timing:** the top-bar − / + (and , .) moves only the Japanese. English has its own timing in the right-click menu and in Settings. Both are saved per video.
- **Listening modes (N, or the right-click menu):** Normal; Prime listening (each line's English shows first while paused, then the line plays); Prime listening + i+1 (same, but on i+1 lines it stops on the Japanese until you press play). Settings: how long the English shows, and an option to hide the Japanese while the line plays.
- **Episode folder (Library tab):** Open video folder, then Add subtitle folder. Episodes are listed in order and Japanese/English subtitles are matched by name (S01E05, - 05, E05, 第5話, [05], #05 …; language from the name or the text). Change any match from the dropdowns. Open / Previous / Next, and a "Next episode" prompt when one ends. Folders are remembered (Chrome asks once to reconnect after a restart).
- **0.11.1 pop-up:** the dictionary pop-up stays open when the mouse leaves the word, so you can reach 🔊 and its buttons. Close it by clicking the word again, clicking the video, or Esc (the video carries on if hovering had paused it).
- **0.11.2 cards:** word-audio cards show the word's English meaning in gold under the word on the back (new WordMeaning field). Word cards blur the sentence on the front (click to show); Settings → Anki → "Word cards: the sentence on the front" can remove it instead. Existing note types update on the next card.

## 0.12
- **Breakdown window:** the sentence breakdown opens as a window in the middle of the screen (Esc or click outside closes it). Settings → Player → "Sentence breakdown shows as" switches back to the side panel.
- **Settings:** tabs (Player, Subtitles, Cards, AI, Migaku / Anki, Hotkeys) and a search box. On the Subtitles tab the dialog moves aside and changes show on the video live; Cancel puts them back.
- **Status chip** (top right): Anki / AI / Migaku dots. Click for details and a fix button for each (check again, open companion, sync, dictionaries). Checked every minute.
- **Toasts:** bottom-right, at most 3, no repeats, success messages fade in ~2 s, × to dismiss.
- **Get set up checklist** on the start screen until dictionaries, Anki, AI, Migaku and an episode folder are done (× hides it).
- **0.12.1 AI English subtitles:** Subs ▾ (or right-click) → "✨ Generate English from the Japanese (AI)". Claude translates the episode 40 lines at a time, with the lines before as context, aiming for meaning and nuance rather than word for word. Lines appear as they're done; Stop keeps what's done and running it again finishes the rest. Saved per episode as "<video> [AI English]" and timed to the Japanese.

## 0.13
- **Fix readings and names** (唯 read ただ when it's Yui, ゆい): hover the word → ✎ Fix reading, or Subs ▾ → "✎ Fix readings and names…". A fix sets the furigana, pop-up, cards and pitch, for this show or every show. "✨ Find names with AI" lists the episode's names and readings for you to tick.
- **The breakdown checks readings:** Claude now adds an R: line (names and easy-to-misread words). If it differs from the furigana, a "Furigana looks wrong here" bar offers Fix for this show / Everywhere. Older breakdowns need "Ask again" to get the check.
- **Edit a subtitle line:** breakdown → ✎ Edit line (saved with the episode).
- **Prime listening** no longer misses lines when the page is busy, primes again after ← → ↓ and transcript jumps, and matches English lines by overlap.
- **Generate English:** batches of 20, keeps going past a failed batch, says what went wrong.

## 0.13.1
- Every card type now has a ▶ target-word audio button right under the word on the back (the same word recording 🔊 plays when mining). Nothing autoplays. Pitch-pattern clips stay in the collapsed "Pitch patterns" section.
- Existing Kotoba Mine note types update their templates the next time you make a card of that type.

## 0.14.0
- Top bar chip: % of this video's words you know (known + learning, counted every time they're said, particles left out) and how many lines have every word known, e.g. "95% words · 120/310 lines". Hover for the known / learning / new split and the i+1 count. Colour: green ≥ 90%, yellow ≥ 80%, red below.
- Transcript filter (row under the tabs): All lines / Known lines / i+1 lines. Clicking the chip jumps to Known lines (click again for all). Lines where you know every word get a small ✓.
- Test myself (with Known lines): furigana hidden until you hover a line, and each line has a Check button that shows the English (EN subs, or the breakdown translation, or a link to break it down).
- Needs Migaku/Anki sync so it knows your words.

## 0.14.1
- Responsive top bar: as the window narrows it first shortens labels, then hides the file names, then moves the least-used buttons (hotkeys, full screen, dictionaries, settings, breakdown, transcript…) into a ⋯ menu. Under 820 px wide the side panel moves below the video.
- Full screen: ⛶ button, F, or double-click the video. Subtitles, pop-up and breakdown keep working; Esc leaves.
- Level tab "Words to learn": an i+1 badge when the word's best line has only that one new word, an "Only words with an i+1 line" filter, and ×N ▾ opens every line with the word (time, i+1 marked) so you can jump to any of them.

## 0.15.0
- Mine tab: one filter panel instead of separate views and buttons. Views are now just "Words & sentences" and "Grammar".
  - Sentences: ★ Recommended (3–8 words, no filler / bracketed names / sound effects), i+1, i+2, i+3+ (any mix; none = any).
  - Word type: nouns, verbs, adjectives, adverbs, other.
  - Level: N5–N1 and Rarer, estimated from your frequency list's rank (N5 ≤ 800, N4 ≤ 1,500, N3 ≤ 3,750, N2 ≤ 6,000, N1 ≤ 10,000). Most common: top 1k–20k. Pick which frequency list if you have several.
  - Sort: best sentence, most common word, most times in episode, episode order. "Queue N" queues what's shown (up to 50). Filters are remembered. "Recommended preset" = ★ + i+1.
  - Each word shows its best line under the filters, with i+N, type, rank/level and ×count.

## 0.15.1
- Removed the JP timing control from the top bar. Timing lives in the Subs ▾ menu (Japanese and English separately); the , and . hotkeys still work and show a short toast.

## 0.15.2
- Fixed: top bar buttons stopped responding in 0.14.1–0.15.1. The bar-fitting code reacted to its own button moves and kept re-inserting every button each frame, so clicks never landed. It now runs only on resize or real content changes, and buttons return to their original spots.

## 0.16.0
- Video controls at the bottom of the video (show when you move the mouse, always while paused): scrub bar, play/pause, back/forward 5 s, time, speed (0.5×–2×), mute + volume, full screen. Works without subtitles.
- Top bar cleanup: Breakdown and full-screen buttons removed (B / ↑ and F still work; full screen is in the video controls). Dictionaries only shows in the top bar while none is installed; after that it's in Settings → Dictionaries → "Manage dictionaries…".

## 0.16.1
- Japanese on-screen subtitles: Show / Blur (hover to read) / Hide, in the Subs ▾ menu, with J, or the あ button in the video controls. The transcript is unaffected.
- Dialogs (Settings, Hotkeys, Dictionaries…) now have a single scroll bar.

## 0.16.2
- Shadowing (H) stops right at the end of each line with the subtitle still on screen.
- New setting (Settings → Player): "Shadowing: go to the next line" = When I press Space (default) or By itself after a pause. While it waits: Space or click the purple badge to continue, ↓ to hear the line again.

## 0.16.3
- Transcript "follow" is now a ⟳ Sync button. While synced, the line being played sits second from the top (the line before it stays visible). Scrolling the transcript or clicking a line un-syncs; click ⟳ Sync to jump back and follow again.
- Stronger highlight for the current line (gold), and a blue highlight on whatever you last clicked in Transcript, Mine, Level, Queue and Library.

## 0.16.4
- Prime + i+1: on an i+1 line the pop-up for the new word opens by itself; click the video to close it and keep playing.
- No more how-to badge during prime listening. The listening-mode badge (top right) only shows while the video is paused.
- Video controls only appear while you move the mouse over the video (hide after 2 s still, also when paused), and the subtitles lift above them while they're up.
- "Hide controls" / "Show controls" button top-left while paused turns the video controls off entirely (remembered).

## 0.16.5
- Shadowing: while it waits for you, jumping to another line (→ / ←, clicking a transcript line, the scrub bar) skips that line's turn (no playback of your recording) and carries on from where you jumped.

## 0.16.6
- Shadowing can always be skipped or stopped: Space (or clicking the badge) skips the wait or your playback; jumping lines skips the turn; H or the ✕ on the badge turns shadowing off immediately (stops recording/playback, stays paused). Shorter badge text, shorter on/off toast.

## 0.17.0
- Subs ▾ → 🔎 Find subtitles online…: search Jimaku (Japanese anime subs) or OpenSubtitles (Japanese or English) and load the file straight in. Show name and episode are guessed from the video file name. Zips are opened (a season pack picks the file for your episode, or lets you choose); .rar/.7z can't be opened in the browser.
- Each service needs your own free API key, pasted once in the dialog: Jimaku → jimaku.cc → Account; OpenSubtitles → opensubtitles.com → API consumers. OpenSubtitles limits downloads per day without signing in.
- New permissions: jimaku.cc and opensubtitles.com.

## 0.17.1
- Settings → Subtitles now has everything from the right-click subtitle menu: Japanese and English size, height on screen, Japanese / English show-blur-hide, English above or below, shadow, dark box, furigana, pitch colours, timing (listening mode is in Settings → Player). All preview live.

## 0.18.0
- Link for **Kotoba Everywhere** (the extension that shows your known words on every web page). `js/external.js`, loaded by the background,
  answers only Kotoba Everywhere's fixed ID with: your known/learning words (Migaku + Anki + marks), dictionary entries, pitch, frequency,
  word audio, and "mark known". It tells Kotoba Everywhere when your words change. Nothing else changed.

## 0.20.0
- Quick "is it on Jimaku?" check, no video needed:
  - Start screen: **Check Jimaku** box.
  - Address bar: type `jimaku`, press Space or Tab, then a show name. Suggestions show the matching shows; pick one to open it on jimaku.cc, or press Enter to see them in Kotoba Mine.
  - The Find subtitles dialog searches as you type (Jimaku), shows each show's file count and episode range (✓ 28 files · ep 1–28 / ✗ no files yet), and has a jimaku.cc ↗ link per show.
- Test: `test/jimakucheck.js` (mock Jimaku).

## 0.20.1
- Removed the "Hide controls" button (his ask). Subtitles now sit above the video controls and timeline, so if they cover the controls, drag them aside with the ⋮⋮ grip. Test: `test/subtop.js`.

## 0.20.2
- Every dialog: ✕ top-right, Esc or click outside closes it. Lone Close/Done buttons removed; button rows are Cancel + one action. Line edit and scene dialogs ask before throwing away what you typed. Rules for the whole repo: `UI.md`. Test: `test/dialogs.js`.
- Jimaku is no longer asked on every keystroke. The whole show list is downloaded once a day and searched locally while you type (also in the `jimaku` address-bar shortcut). If Jimaku won't give the whole list, typing sends nothing and Enter sends one search (each search kept for a day). File counts are saved when you open a show instead of being fetched for every result. Test: `test/jimakucheck.js`.

## 0.21.0
- **Episode → clips** (Library tab, or Settings → Clips): cuts the open episode into clips of N subtitle lines (default 10 in Settings → Clips, change it in the dialog for one episode; a leftover of a few lines joins the last clip). Every clip is listed with its time range, first line and known lines; tick the ones to make (clips already made are marked ✓ and unticked next time).
- For each picked clip:
  - **Anki**: its own deck, `Kotoba Mine::Clips::<Show> Ep 01::Clip 01`, one card per line in order (note type **Kotoba Mine Clip**). Front: the line (furigana, pitch colours). Back: line audio, picture, English, AI breakdown, and the whole clip with this line highlighted plus a ▶ Whole clip button. Tags `km-clip`, `clip::<show>`.
  - **Files**: audio MP3 (on by default), video (off by default; recorded in real time, Japanese/English subtitles burned in if ticked), Japanese .srt. Saved into a folder you pick (a `<Show> Ep 01` subfolder is made inside it; the folder is remembered) or Downloads, named `<Show> Ep 01 Clip 01.mp3`.
- Audio is cut from the decoded track (fast). Codecs Chrome can't decode (e.g. AC-3) fall back to recording in real time.
- Test: `test/clips.js` (needs `node test/servers.js`; mock Anki + stub AI). `test/servers.js` now writes next to itself instead of a fixed path.

## 0.22.0
- Clip cards (his ask): the front plays the line's audio with the sentence blurred (click to show). Lines with exactly one unknown word (i+1, from Migaku/Anki known words) become **listening cloze** cards on that word instead, in the same clip deck, with the clip on the back too. Lines with 0 or 2+ unknown words stay clip cards. Existing clip cards get the new front automatically (the note type's template is updated on the next clip run).
- Background jobs: clips, dictionary downloads, breakdowns ahead, AI English subtitles, condensed audio and scene exports show a status card at the bottom left (progress, Show, Stop). Closing their dialog (✕, Esc, click outside) keeps them running. Cards fold into a "N running" pill. `js/jobs.js`.
- Every dialog can be dragged by its title; double-click the title to put it back.
- Shift-click ticks or unticks a range in the clips list (and the "names Claude found" list).
- Tests: `test/clips.js` (i+1 → listening cloze; uses a fake Migaku result), `test/jobs.js` (shift-click, drag, close-keeps-running, dictionary job, fold). Not tested: real Migaku/Anki data, very long jobs.

## 0.22.1
- Clips dialog: ▶ on each clip plays it in a small player inside the dialog, with the current Japanese line next to it, and stops at the clip's end (■ or Stop to end early). It doesn't tick the clip; the main video stays paused. Test: `test/jobs.js`.

## 0.23.0
- Fixed: making clips from a long video (a movie) froze the computer. Clips decoded the WHOLE file's audio into memory first (a 2-hour movie is gigabytes once decoded). Now each clip reads only its own stretch of audio, from a hidden copy of the video played at 2× speed (pitch put back afterwards), and the per-line card audio is cut from that same capture. Card audio for a 10-line clip takes about 20 s.
- New default for audio/video files: **with ffmpeg**. "Make clips" copies a script (also shown, with Copy and Save as .sh) that you paste into Terminal in the folder with the video. It makes `<Episode>/<Episode> Clip NN.mp3`, `.mp4` (frame-accurate cut; Japanese/English subtitles burned in if ticked) and `.ja.srt`. Kotoba Mine then only makes the Anki cards. "Here in Kotoba Mine (slower)" is still there (dialog and Settings → Clips).
- Test: `test/clips.js` checks the 2× capture (length and a 440 Hz tone stay right) and runs the generated ffmpeg script for real (3 mp3 + 3 mp4 with burned subtitles + 3 srt).
- Still whole-file: Library → Condensed audio and the scene export's MP3s (they need the whole track by design). Don't use them on a full movie.

## 0.24.0
- The ffmpeg script now works from any Terminal folder. Browsers never tell a page where a file is on disk, so the script finds the video itself: the folder you pasted into **Video folder** (a folder, or a file path from Finder's ⌥⌘C; remembered per video), else Spotlight (`mdfind`), else a search of your home folder. Clips go in a folder named after the episode next to the video, and Finder opens it at the end. The script runs in a subshell, so an error never closes your Terminal window.
- Video options (clips dialog and Settings → Clips): subtitles in the picture = None / Japanese / **Japanese with furigana** (default) / Japanese + English / furigana + English / English; size Original / 1080p / 720p / 480p; a Japanese subtitle track you can turn on and off. Furigana is drawn as positioned .ass lines (libass has no ruby), measured with Hiragino Sans so each reading sits over its kanji; the in-browser recorder draws furigana too.
- Test: `test/clips.js` runs the generated script from `/` with a pasted path, checks 9 files, the soft subtitle track, and renders a furigana frame.

## 0.25.0
- Fixed "No option name near 'km_clipNN.ass'": Homebrew's plain `ffmpeg` is built without libass, so it can't burn subtitles. The script now uses Homebrew's `ffmpeg-full` when it's installed (`brew install ffmpeg-full`; keg-only, found at /opt/homebrew/opt/ffmpeg-full), checks for the `ass` filter, and if it's missing says so once and makes each video with a Japanese subtitle track instead of failing.
- Duplicates: before carding a clip, its Anki deck is checked and lines already there (clip or listening-cloze cards) are skipped. Files already there are kept: the script skips existing .mp3/.mp4/.srt, and in-browser saving checks the chosen folder (or what was saved to Downloads before). "Replace files that already exist" turns that off. The clip list says how many picked clips were made before.
- The commands shown in the dialog update while you type in Video folder.
- The script ends with exit status 0 on non-Macs (was 1 from the Finder step).
- Test: `test/clips.js` (re-made clip adds no cards; re-run keeps 6 files; a fake ffmpeg without libass gets the message and a subtitle track).

## 0.26.0
- **Open folder** in the top bar (next to Open video): pick the folder with your episodes. The Library tab opens on it, and a switcher appears in the top bar (`1 · Show - 01 ▾`) to jump between its episodes. Previous / Next and the episode table in Library → Episode folder still work.
- With a folder open, the Library's list and **Check comprehension** are that folder's episodes (Known %, i+1 lines, new words per episode). The list of every subtitle file you've ever opened folds away underneath.
- Subtitles you attached to a video are remembered and come back when you switch to it again, and the folder table shows them. They win over the folder's name match; attaching by hand also replaces an earlier pick in the folder table.
- The Episode → clips window follows the video: switching episodes (or loading other subtitles) refreshes the name, line count and clip list, and the window shows which video and subtitles it's using. Opening a video whose subtitles aren't known clears the previous video's lines instead of keeping them. Episode names like "Welcome to the N.H.K. - 03" become "Welcome to the NHK Ep 03".
- Test: `test/folderlib.js` (folder picker stood in by OPFS: switcher, remembered subtitles, clips window follows, folder comprehension, stale subtitles cleared).

## 0.26.1
- The clips window no longer reuses a name saved with the subtitles before 0.26 when it belongs to another show (e.g. "Welcome to the N H K -" next to Yagate lines, saved while the old video's subtitles were stuck). A saved name is reused only for the video it was made for; older saves only if the show title matches. Otherwise the name comes from the video ("Yagate Kimi ni Naru Ep 06").
- Test: `test/folderlib.js` (stale saved name is replaced).

## 0.27.0
- **Ranges you mark with [ and ] are clips.** Press `[` on the first line and `]` on the last (or drag across lines in the transcript), name it, and the scene bar now has **Make clips…**. It opens Episode → clips with your range first (marked ★, the only one ticked). The same dialog and options as the per-line clips: one card per line (i+1 lines as listening cloze), AI breakdown, audio, video, .srt, the ffmpeg commands, duplicate checks, ▶ preview. Marks snap to whole subtitle lines.
- Each range gets its own deck, `<root>::<episode>::My clips::<name>`, and files named `<episode> <name>.mp3`/`.mp4`/`.ja.srt`. Every saved range also shows in Library → Episode → clips (★, in front of the auto-split clips) with its made marks.
- The loop, line-by-line and hide-subtitles scene tools are unchanged.
- ffmpeg script: newer ffmpeg builds print `[mp4] Application provided duration … is invalid` for the subtitle track of each video. The videos were fine; that one line is now hidden (other errors still show). Not reproducible with the ffmpeg 6 used for testing here, so this hides the message rather than changing the subtitle timing.
- Test: `test/markclips.js` (mark with the keys, ★ row, deck and file names, cards, audio, ffmpeg commands, reopening from the Library).

## 0.27.1
- Shadowing with recording: after your turn, Kotoba Mine plays back **all** of what you said (it used to stop after about the line's length) and repeats it until you press Space, then the video goes on. With "advance automatically" it plays your recording once, in full.
- Decks: nothing goes straight into the parent deck any more. Sentence cloze cards now go to `<deck>::Sentence Cloze` (like Listening Cloze, Words …). When Anki connects, Kotoba Mine cards sitting directly in the parent deck are moved to their type's deck once, with a message saying how many. A deck you set yourself in Settings → Card types still wins. "Clips" never had cards of its own: Anki's counts on a parent deck include its subdecks.
- Test: `test/shadowloop.js` (fake microphone: repeat until Space, auto plays once, parent-deck clean-up).

## 0.28.0
- **Picked line follows you across tabs.** Click a line or word in Transcript, Mine, Level or Queue, switch tabs, and the same line (or word) is picked there, scrolled into view. Coming back, it's still picked.
- **Library → Episode folder:** "Add subtitle folder" is gone. **Import subtitles** (or drop subtitle files / a folder on the episode list) reads them into Kotoba Mine and places each one: by its episode number first, then the AI matches the rest from the file names (names only are sent). Anything it can't place stays blank. Change any of them in the table (imported files are under "Imported" in each list). They're remembered per video, so you don't need to keep the files.
- **Saved shows:** ☆ Save show keeps the folder in your list. The search box at the top of Episode folder finds a saved show as you type; click it to open it again with its subtitles. "Forget folders" is now "Close folder".
- **Study calculator** (Level tab): for this episode or the whole show, learning words or sentences, N new cards a day, a goal of X% of the words (or of the lines with every word known), and days for a card to mature (30 by default). It shows where you are now, how many cards and days until the goal, when the last of them matures, and a table for 50–100%. Words are learnt most frequent first; sentences i+1 first. It's an estimate: it assumes you study daily and keep what you learn.
- Settings → Subtitles: the whole list scrolls again (the live-preview window cut off the bottom).
- Dictionaries: rows line up (fixed kind column, centered ↑ and × of one size), every button in "Get free dictionaries" is the same width and nothing runs past the edge.
- Test: `test/v028.js` (import + AI matching, saved shows, picked line across tabs, calculator, settings scroll, dictionaries).

## 0.28.1
- The pop-up dictionary waits until you've stayed on a word for **1 second** (Settings → Player → "Pop-up dictionary opens after…", 0 = right away). Passing over words opens nothing. Once a pop-up is open, moving to another word switches right away.
- Level tab: Words to learn, each Grammar section and the Study calculator fold open and closed (click the title); what you fold stays folded.
- Queue: Lines ▾ stays open while you click lines to hear them; **Use** on a line makes it the card's line (the current one says "card line"). Lines ▴ closes the list.
- Tests: `test/popdelay.js`, `test/v0281.js`.

## 0.29.0
- **Play in a row** (Transcript → Known lines or i+1 lines): ▶ Play in a row plays every line in that list one after another, each pausing on its subtitle for a moment before the next. It starts at the picked line (or the next one from where the video is). The button shows "■ Stop · 3/42"; click it to stop. Clicking a line, the arrows, the scrub bar or changing the filter also stops it. Space during the pause goes straight to the next line.
- ⋯ next to it: pause between lines (1 s), play each line 1–5 times, start over at the end. The same three are in Settings → Player.
- Test: `test/playrow.js`. (`test/playonce.js` and `test/sync.js` paths fixed.)

## 0.29.1
- **S** = stop at the end of this line: the line that's playing finishes, then the video pauses on it with the subtitle still up. Press S again before it ends to keep playing. Between lines it pauses right away. It also stops Play in a row. Change the key in the hotkey editor (?) under Playback.
- Test: `test/stopend.js`.

## 0.29.2
- The breakdown reads each chunk on its own, so it can get a word right that the subtitle line got wrong (あたしも行った: line おこなった, breakdown いった). Now the breakdown compares the two and shows "The subtitle reads this differently" with **Fix this line**, **This show** or **Everywhere**. The fix keeps the word's dictionary form (行く), so look-ups, pitch and cards still work.
- Fixes can now be for one line only (`wordFixes.lines[line text]`); they win over show and global fixes.
- Test: `test/fixline.js` (+ `test/v013.js` paths fixed).

## 0.29.3
- Study calculator: three boxes at the top show where you are now: different words known (of all in this episode or show), % of the words said, and lines where you know every word (count and %). Known = known or learning, the same as the top-bar chip.
- Fixed: changing a calculator field could throw an error when the field lost focus (it redrew itself inside the change event).
- Test: `test/v028.js`.

## 0.29.4
- **S is now a toggle**: while it's on, every line stops at its end with the subtitle still up; press play (Space) for the next line. S again plays straight through. A small, slow-blinking amber dot (top-left of the video) shows it's on; Settings → Player can hide the dot. ↓ replays the line and stops at its end again. Turning it on ends Play in a row; it doesn't act during shadowing.
- Line-end stops (S, play once, Play in a row) are also checked on a 40 ms timer, not only every frame, so a slow frame can't run past the end of a line.
- **Transcript search**: a search box in the filter row matches the Japanese, its kana reading (がっこう finds 学校) or the English line. Works with Known / i+1 lines; Enter plays the first match, Esc clears; Play in a row plays the results.
- **Match timings** (Subs ▾ and Settings → Subtitles): "English → Japanese" shifts the English so its lines start with the Japanese ones; "Japanese → English" does the reverse. It finds the best shift (±30 s) from the line starts and says how many lines line up; it won't move anything when there's no clear match.
- Play in a row: own seeks are recognised by position (no timing window), so clicking another line always stops it.
- Settings label "Play in a row: times to play each line".
- Tests: `test/stopend.js`, `test/v0294.js` (+ `clips_en_late.srt`), `test/playrow.js`; `shadow.js`, `primepop.js` paths fixed.

## 0.29.5
- **Episode → clips: word cards for new words.** A new checkbox makes a word card for every new word in each clip (word recognition by default, or word listening), in its own deck beside the clip's: `…::Clip 01 · Words` (never inside the clip deck, so parent decks still hold no cards). A word new in clip 1 isn't carded again in a later clip, and words that already have a Kotoba Mine card are skipped. Works with or without the per-line clip cards. Default in Settings → Clips.
- The new words are worked out when you press Make (from your Migaku/Anki sync), so cards made during the run don't change the list.
- Test: `test/clipwords.js`.

## 0.29.6
- **Cards fix a word's reading before they go to Anki.** When the dictionary or the AI breakdown reads a word differently from the subtitle line (台詞: the line said だいし, the dictionary and the word audio say せりふ), the line is fixed first, so the card's sentence furigana, pitch colours and reading all agree. The fix is saved for that line only, so the subtitle shows it too.
  - The breakdown wins: its R: readings and its chunks read on their own. The dictionary is used for the card's own word when none of its entries has the subtitle's reading. One-kanji words (何, 方) are left to the breakdown, since they depend on context.
  - Only fixes that cover exactly one word of the line are made automatically; the breakdown's "The subtitle reads this differently" bar still offers the rest.
  - Clip cards get the breakdown fixes too.
  - The pop-up now prefers the dictionary entry that matches the subtitle's reading when a word has several.
  - On by default; turn off in Settings → Cards.
- Test: `test/autofix.js`.

## 0.29.7
- **Prime listening pauses only as long as the line needs.** The English now shows for a short extra pause (default 1 s) plus reading time, timed either by the English words at your English reading speed (default 200 words a minute) or by the new Japanese words at your Japanese speed (default 120). Settings → Player.
- **Words you've just heard don't count.** Words said in the last 40 words (changeable; 0 = count everything), names already said earlier in the episode, うん / えっと-type interjections and suffixes like さん are left out. In English mode the English reading time is scaled to the part of the line that's new.
- **A line with nothing left to count just plays**, with no pause (for example a name that was just said).
- Test: `test/primewait.js`.

## 0.29.8
- **×N badges list every line.** Hovering a ×N badge in Mine → Grammar, Mine → Words & sentences and the Level tab (grammar "×N here", words "×N ▾") shows every line it comes up in, with times and i+1 marks; the best line's time is gold. Click a line to play it. Clicking the badge keeps the list open (Esc or a click elsewhere closes it); in Level → Words a click still opens the list inline as before.
- Test: `test/xnhover.js`.

## 0.30.0 — pitch accent training
- **Pitch curves while shadowing (H).** While it waits for you, a small panel (top right of the video) draws the line's pitch curve (gold), read from the episode audio. After you speak, your curve (pink) is laid over it, matched in time, with a match score and your average over the last 10 lines. Voices are compared by shape, so a higher or lower voice than the actor's doesn't count against you; if you say the line more than once, your longest try is used. Hides when the video plays on; ✕ hides it; Settings → Player turns it off. `js/pitch.js` (YIN pitch tracker + DTW).
- **Pitch quiz: "Hear the pattern"** (G, or Level tab → Pitch accent → Start pitch quiz). A word from this episode is played, you pick 平板 / 頭高 / 中高 / 尾高 (verbs and adjectives: 平板 / 起伏), keys 1–4, R again, Space next. After answering: the pitch graph and a button to hear the word in its line.
  - Sound: the word on its own with が after it (VOICEVOX; without it, JapanesePod101's recording, where heiban and odaka both count since they sound the same without a particle; else a hummed melody), or its line in the episode.
  - Words: all in the episode, or only ones you know / are learning; nouns only or all kinds. Names, interjections and words with more than one listed pattern are left out.
  - A missed word comes back a few words later, and words you miss more come up more often. Scores per pattern are kept and shown in the Level tab.
- Tests: `test/pitchshadow.js` (fake mic plays `pitch_you.wav`), `test/pitchquiz.js`.

## 0.30.1
- **Mine filters: on, off, or hide.** Word type, Level and the new **Katakana** chip cycle: click once = only these (green), again = hide these (red, struck through), again = no filter. Katakana = words written only in katakana, mostly loanwords. Clear filters / Recommended preset reset them.
- **"Add this sentence to it"** (when a word already has a card) now applies the same reading fixes as new cards (breakdown first, then the dictionary) before the sentence goes to Anki, and fixes the line in the episode.
- Test: `test/mfilter.js`.

## 0.30.2
- **Mark words from the pop-up.** Unknown / Learning / Known / Ignore buttons under the word's status. The current status is lit; clicking your own mark again removes it. Marks count everywhere (subtitle colours, Mine, Level, i+1) and go on the "to send to Migaku" list like K / I.
- **Sync reminder.** Every 10 new cards (Settings → Migaku / Anki, 0 = never) a note offers "Sync now". The count resets after a sync.
- **Migaku known → mature in Anki.** After a sync, Kotoba Mine cards in Anki whose word Migaku says you know but whose interval is under 21 days are listed with "Make mature" (Anki's set due date `21!`: next review in 21 days, interval 21), "Show in Anki" or "Not now". Settings → Migaku / Anki: ask (default), do it by itself, or leave Anki alone.
- Test: `test/marksync.js` (mock AnkiConnect logs setDueDate to out_due.log).

## 0.30.3
- **Pitch training removed for now** (his ask: not working as intended). The pitch quiz (G, Level → Pitch accent) and the shadowing pitch curves are gone from the UI, and their settings are hidden. The code (`js/pitch.js`, `openPitchQuiz`, `showPitchPanel`) stays; `PITCH_TRAINING = true` in player.js plus the hotkey/Settings rows from 0.30.0 bring it back. Shadowing itself is unchanged.
- Test: `test/nopitch.js`.

## 0.30.4
- **Speaker names hidden.** Subtitles that start lines with who's talking — （桐乃）, (京介), ＜あやせ＞, 【…】, [..], 桐乃： — are spotted when they load (a short tag at a line start that comes back on several lines; no AI needed). By default they're hidden right away (subtitles, transcript, breakdowns, Mine/Level, English track too) and a note asks once per show: **Hide everywhere** / **Hide, keep on cards** (the card sentence starts with a faded （桐乃）) / **Show them**. The answer is remembered for that show.
- Change it any time in Subs ▾ → Speaker names (Hide · Cards only · Show). Settings → Subtitles sets what happens for a new show: ask (default), always hide, always hide but keep on cards, always show.
- Test: `test/speaker.js` (+ speaker.srt).

## 0.30.5
- **Speaker names: no question.** Hidden by default (subtitles and cards). One setting for every show, in Settings → Subtitles and Subs ▾ (right-click the subtitles) → Speaker names: Hide · Cards only · Show. The per-show question and memory are gone.

## 0.48.0 — Grammar points for Kotoba Web's Mine tab

- `km-grammar`: the grammar points (js/grammar.js, N5–N1) in a video's lines, with where each one is in the line, and the ones you marked "I know this". `km-grammar-ai`: Claude checks every line once (40 lines per question, 3 at a time) and the result is saved per video (`grammarAI`). `km-grammar-known` marks / unmarks a point.
- Grammar cards (`km-add-card` kind `grammar`): sentence cloze only, no audio or word cards, deck "Kotoba Mine::Grammar" (setting `ctDeck_grammar` to change), tag km-grammar.

## 0.47.0 — Tracker: Anki new words and reviews per deck, on-track goals

- **Anki today** on the tracker page (replaces "Anki by deck"): new words, new cards, reviews and time in Anki, then a table by card type and one by deck (New / Reviews / Time, with an All row). A card is new when its first answer ever was today; reviews are the other cards answered today.
- **New words count a word once**: Kotoba Mine makes a sentence cloze and a word audio card from one word, so 24 new cards of 12 words = 12 new words. The daily goal is now "New words a day".
- **Goals start with "on track"**: immersion (your last 14 days against your daily goal, and what's left today), new words (same), and the total-hours goal (date at your pace and at your goal). Each says On track / Close / Behind.
- **Last 18 weeks** always fits its card (no sideways scroll, the selected day's ring isn't cut off), with month names on top and Mon / Wed / Fri on the side. The week and 18-week charts say they show immersion time.
- Days before 0.47 only have Anki's total reviews and new cards; per deck detail starts the next time Kotoba Mine reads Anki.

## 0.46.0 — Jimaku subtitles for Kotoba Web (bettermelon)
Kotoba Web can ask Kotoba Mine for one episode's Japanese subtitles from Jimaku (`km-jimaku-subs`), using your saved
Jimaku key: show by AniList number (else title), the episode's files (a season .zip is opened if there's no single
file), best file first (.srt > .ass, not [cc]). File lists kept a day (`jimakuEp`). The service worker now also loads
`lib/jszip.min.js` and `js/folders.js` for that. Test: `kotoba-manga/test/melon.js`.

## 0.45.0 — See your shadowing: waveforms of the line and of you
His ask: hear the native line and himself back and forth, and see how the waves differ.
- **Shadowing (H) with recording** now opens a panel (top right of the video) while it waits for you: the line's waveform (gold, read from the episode audio) on top, yours (pink) under it after you speak. Both start where the voice starts (silence trimmed) and share one time scale, so you can see where your loud parts, pauses and length differ. Each voice is scaled to its own loudest part, so a quieter mic doesn't count against you. Under it: "2.2 s vs 2.6 s · you slower".
- After your try it plays **the line, then you, again and again** (a white line moves across the wave that's playing) until you press Space. **▶ Native** / **▶ You** play only that one on repeat, **⇄ Both** goes back and forth, **↻ Again** records another try. The pick is remembered.
- Settings → Player: "Shadowing: show the waveforms" (on) and "Shadowing: after my try, play" (the line then me / only me / only the line). Off = the old playback of you on repeat. With "go to the next line: by itself", you see the waves and it plays you once, then moves on.
- Waveforms, not pitch: they show loudness over time (rhythm, pauses, stressed parts, length). Background music in the episode shows up in the native wave.
- `js/wave.js` (`Wave.analyse` / `draw` / `play`), panel `#wavePanel`, `waveOpen` / `waveLoop` / `wavePlay` in player.js.
- Test: `node test/run-tests.js shadowwave` (fake mic plays `pitch_you.wav`; screens `shot_wave_rec.png`, `shot_wave_nat.png`, `shot_wave_you.png`); the panel is in `uiaudit.js` at all 4 sizes. Not tested with real anime audio or a real mic.

## 0.44.0 — Parts & pattern load only when you open them
He found breakdowns still slow. Timing the extension's own steps (fake Claude answering in 0.3 s) showed about 4 ms of overhead: the wait is Claude writing the answer, which grows with its length. So the breakdown now only names a grammar chunk's pattern (#4, a few characters), and its Parts + Pattern are asked when you open **Parts & pattern: …** under the chunk (`AI.deep` → `deepPrompt`, Speed's breakdown model). The answer is kept with the breakdown (`bdCache`) and shows both toggles open; opening it again asks nothing. Cards: an unopened pattern is named on the card; once opened, Parts + Pattern go on cards too (`Forms.deep(..., card)`). `km-deep` does the same for Kotoba Manga. 0.43 breakdowns (with #4–#6 already in them) still show as they were.
Test: `node test/run-tests.js quickbd` (screens `shot_grammar_closed.png`, `shot_grammar_loading.png`, `shot_grammar_open.png`).

## 0.43.0 — Parts and Pattern for grammar chunks
His ask (with 話してもらえますか as the example): a note like "polite request: te-form + もらえますか" didn't show what the pieces are. The breakdown rules now ask, only for chunks whose meaning depends on grammar, for three extra lines: #4 the parts (piece = dictionary form (meaning), form name), #5 a word-for-word literal, #6 the pattern (what it does | other forms and how they differ | one example). `AI.parseBreakdown` puts them on the chunk as `parts`, `lit`, `pattern {name, use, variants, example}`.
They show as two closed toggles under the chunk, **Parts** and **Pattern: …** (`Forms.deep`), in the breakdown panel and on cards (Breakdown field, also cards from Kotoba Manga). The fixed form list (0.32) still shows when the AI gave no pattern, so older saved breakdowns look as before. Plain words keep their one-line row. Kotoba Manga's lib/breakdown.js and lib/forms.js are copies; the companion's paste box uses the same rules.
Test: `node test/run-tests.js quickbd` (parser, panel, card; screens `shot_grammar_closed.png`, `shot_grammar_open.png`).

## 0.42.0 — Translation first, breakdown after (faster AI)
You said breakdowns took too long. Now each breakdown asks two things at once: a quick model for just the translation, and the full word-by-word breakdown. The translation shows in a second or two with "Adding the word by word…" under it, and the full breakdown replaces it when it comes. If the quick step fails nothing changes; the breakdown still comes.
Settings › AI › **Speed** picks the models (same names as Kotoba Tutor): Fastest (quick model for both), Balanced (quick translation, default model for the breakdown; the default), Best (default model for the translation, strongest for the breakdown). With an API key, the quick step uses Claude Haiku 5.5.
Kotoba Manga gets the same: `km-quick` (translation only), `km-ai-speed` (read / change Speed from its popup; one setting for both), `km-breakdown` uses Speed's breakdown model, and its page translations (`km-ai` with `step: 'translate'`) use the quick one.
The companion page passes the model tier on (`req.tier`), so **republish the companion artifact** with this version. An older companion still works, just without the speed-up.
Test: `node test/run-tests.js quickbd` (screens `shot_quick_pending.png`, `shot_quick_modal.png`, `shot_settings_ai.png`). Not tested against real Claude: whether the quick tier is actually faster for him has to be seen on his account.

## 0.41.0 — Frequency ranks for Kotoba Manga

`km-freq` {words} → {ranks, dict}: ranks from the first rank-based frequency list, for the Level filter in Kotoba Manga's YouTube Mine tab.

## 0.40.2 — Learning words / Words in Anki filters, Sync jumps

Transcript filter adds **Learning words** (lines with a word you're learning) and **Words in Anki** (lines with a word that has an Anki card; needs the Anki sync). Play in a row works on both, so you can listen to the lines of the words you're reviewing. The Sync button now jumps to the current line at once (also to the nearest shown line when the current one is filtered out), and before the first line line 1 is highlighted. `km-known` also returns `anki` (forms with Anki cards) for Kotoba Manga's YouTube filter. Test: `test/txfilters.js`.

## 0.40.1 — Open in Anki for Kotoba Manga

`km-anki-find` {word} → {mine, other} and `km-anki-open` {word} (Anki's browser on those notes) for Kotoba Manga's pop-up "Open in Anki ↗" button. Same search as this player's pop-up (`Anki.findWord`); nothing when Settings "Check Anki" is off.

## 0.40.0 — YouTube time in the tracker

Kotoba Manga 1.12.0 counts the time you watch YouTube with its Japanese subtitles. The tracker takes it as `yt.activeSec` (tab in front: watching) and `yt.passiveSec` (tab behind: listening), plus `yt.words`, `yt.lookups` and `yt.cards` (cards whose source is YouTube). The top-bar chip adds the YouTube time; the tracker page counts it in Watching / Listening, adds an "On YouTube" tile and puts its words, lookups and cards in the totals and the widget summary. `km-sub-style` also gives the English size (subEnSize) for the English line on YouTube. Test: `test/tracker.js`.

## 0.39.1 — Your subtitle look on YouTube too

Kotoba Manga 1.11.2 asks Kotoba Mine for its subtitle look (`km-sub-style`: Japanese size, height on screen, shadow / outline, dark box behind), so YouTube subtitles look like the player's while "Same as Kotoba Mine" is on (the default, in the 字 menu on the video).

## 0.39.0 — Continue watching and auto next episode

- **Continue where you left off.** Kotoba Mine remembers where you stopped in every video (saved every few seconds, on pause and when you switch). Opening it again jumps there with a "Continuing at 12:34 · Start over" note. Not when there's under 20 s watched or under 45 s left.
- **Continue watching** list at the top of the Library tab and on the start screen: your last 5 shows, one row each, with the episode, time left and a progress bar. Continue ▶ reopens the saved show folder (asks for permission if the browser needs it) and the episode at that spot; a finished episode offers Next episode ▶.
- **Auto next episode.** At the end of an episode in a folder: "Next: <episode> in 10 s · Play now · Cancel". Pressing play or seeking cancels it. Settings → Player: "When an episode ends" = play the next one after 10 s (default) / ask / do nothing, and "Continue where I left off" (on).
- Saved in `watchPos`. Test: `test/continue.js` (real 90 s video made with ffmpeg). Not tried on his Mac with a real show folder.

## 0.38.2 — What-if splits known (mature) and still-learning words

- The tracker now also saves how many words are still learning (Anki interval under 21 days / Learning in Migaku), next to known words.
- "At your pace" shows Known (mature) words and Still learning. "What if" starts from those counts and shows, for your date: Known (mature) words, Still learning, and All words met. A word takes about a month of reviews (30 days) to reach Anki's 21-day "mature", so today's learning words mature over the next month and the last month's new words are still learning on that date. New words per new card are measured from your own history (one word can have several cards), else 1 per card. Assumes you keep passing cards.

## 0.38.1 — Anki time by deck, goal forecast, iPhone widget, no overlapping UI

- **Nothing overlaps any more.** The status panel's AI row ("Companion tab connected") now puts its buttons on their own line when there's no room, and the Settings search box no longer runs under the ✕. `test/uiaudit.js` now measures every text line and control in every panel and dialog (including the status panel and tracker panel) at 4 screen sizes and fails on any overlap; the tracker test does the same for the tracker page on desktop and phone.
- **Anki time per deck.** Every few minutes Kotoba Mine reads today's Anki reviews (after 4 AM) and adds up the answer time per deck (each answer capped at 60 s, like Anki). The tracker shows an "Anki by deck" card, slowest decks first: reviews, time, and seconds a card, so you can see clips/production decks cost more than audio word decks. Anki time is shown next to your immersion time; tick "Count Anki time toward the daily goal" in Goals if you want it to count.
- **Goal forecast.** Under Goals: your pace over the last 14 days (minutes a day, new cards a day, words, days the goal was met) and the date you'd reach 1,000 hours at that pace. "What if": type minutes a day, new cards a day and a date (default a month out) and it shows total hours, new cards, estimated known words and the date for 1,000 h at that rate.
- **iPhone widget.** The tracker writes a small `summary` (today, goal, streak, week, 18 weeks, Anki) to its database; a scheduled Claude run copies it into the "Immersion today" widget 4 times a day.
- Not tested for real: AnkiConnect `getReviewsOfCards` on his Anki (mocked), the claude.ai database (faked in tests), the widget on a real iPhone.

## 0.38.0 — Immersion tracker

- New **tracker chip** in the top bar (▶ 1h 20m / 2h): today's immersion against your daily goal. Click it for:
  - **Video counts as Active / Passive**: video time counts as watching (active) or background listening (passive). Immersion playlists (▶ Play here) always count as passive. Also in Settings → Player.
  - **Freeform stopwatch**: for a podcast, a book or a call. While it runs the video isn't counted twice; a red dot blinks in the chip.
  - **Log time**: minutes + type (watching, listening, reading, speaking, other) + an optional note.
  - Today's words read, look-ups, cards and Anki reviews, and **Open tracker ↗**.
- What it counts: time by mode; **words read** (the Japanese words of each line that plays, once until another line plays); **look-ups** (each word once a day); **cards mined**; shadowing turns. Anki reviews and new cards today (all decks, AnkiConnect) and your known-word count are added every 15 seconds while you use it.
- Kotoba Everywhere 1.3 sends words shown and hovered on pages. Kotoba Manga 1.10 sends lines read (manga bubbles and game lines), look-ups and game cards.
- A day ends at 4 AM.
- **The tracker page is the companion artifact** (its new first tab). It saves your numbers to your Claude account, private to you, so you can open it on your phone. There you can see today's time, a progress bar, your streak and progress toward 1,000 hours, and log time (+15m / +30m / +1h, or a stopwatch that logs itself when you stop it). You can fix or delete entries, see the last 7 days as bars and the last 18 weeks as a calendar (tap a day to open it), all-time totals, and set goals (minutes a day, new cards a day, total hours).
- Your friends each get their own private tracker on the same page. If a view can't save to the account (signed out or view-only), it keeps the numbers in that browser and says so.
- Kotoba Mine's own Stats tab stays as it was.
- Untested for real: the Claude database on claude.ai (tests use a stand-in), AnkiConnect's review count on a real Anki, and friends' view-only access.
- Tests: `test/tracker.js`, Kotoba Everywhere `test/run.js`, Kotoba Manga `test/watch.js`.

## 0.37.2 — The companion reconnects by itself

- No more "connected" while it isn't. A stuck companion tab (lost its link to Claude), one Chrome put to sleep, or one quiet for over 30 minutes is reloaded by itself and the request is asked again, so you shouldn't need to refresh it by hand.
- The companion tab is kept awake (Chrome's memory saver can't unload it).
- If it still doesn't answer after that, the AI status dot turns red ("Companion stopped answering") and both the status panel and the error show a **Reconnect** button. AI status is also checked every minute.
- The companion artifact now reports when it last got an answer (already published; reload its tab once).
- Test: `test/aiheal.js`.

## 0.37.1 — API model is a list

- Settings › AI › **API model** is now a dropdown of the models your API key can use (asked from Anthropic's model list when you open Settings or change the key, cached a day; only the last 6 characters of the key are kept with the cache). Without a key it lists Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5. Your saved model stays selected even if it isn't in the list, and "Other (type a model id)…" takes any id.
- Test: `test/apimodels.js`.
## 0.37.0 — Game cards: line audio, chunk and line cards, context, Undo

- Kotoba Manga 1.8's Game window can send the line's **voice** (cut from a shared Chrome tab): it goes in the Audio field as MP3, so
  **Listening cloze** and **Listening** cards are made for those lines too. Lines without voice skip them, as before.
- `km-add-card` takes `kind`: word (as before), chunk (a breakdown chunk clozed, its meaning as the hint) or line (the whole line
  clozed; no word / word-audio cards). `before` / `after` context lines go into the sentence (`km-ctx`, like the player's context).
  The card's breakdown gets the grammar form dropdowns (js/forms.js, now also loaded by the service worker).
- New Kotoba Manga-only requests: `km-card-types` / `km-card-types-set` (the same ct_* / ctDeck_* settings as Settings › Cards),
  `km-undo-card` (deleteNotes + forget the word as mined), `km-open-note`, `km-fixes` / `km-fix-save` (Fix readings; a game's
  fixes are kept under the show key `game: <window name>`). Settings and fix writes are queued so quick changes don't undo each other.
- Test: `kotoba-manga/test/watch.js`.

## 0.36.1 — Game cards get furigana and pitch colours

- Cards from Kotoba Manga's Game window now look like your other cards: furigana on the sentence, the breakdown, the 国語辞典 meaning and the note, and pitch colours on the sentence's words (Settings › Cards: furigana on cards / colour cards still apply).
- How: this service worker has no tokenizer, so it asks Kotoba Manga (`mm-furi`) to split the Japanese; Kotoba Manga also sends the line's words. Without Kotoba Manga 1.7.1 the text stays plain.
- Test: `kotoba-manga/test/watch.js`.

## 0.36.0 — Cards from games (Kotoba Manga › Game window)

- Kotoba Manga's new **Game window** (visual novels) can now press **＋ Anki** on a word: Kotoba Mine makes the card with your dictionaries, pitch, word audio, frequency, your card types and decks, plus a picture of the game and the line's breakdown if you opened it. Tagged `km-game`; source = the window's name.
- No sentence audio (the game's sound isn't recorded), so Listening types are skipped for these; Pitch patterns audio is left out too. The duplicate check works the same (press again to add anyway).
- New request `km-add-card` in js/external.js (Kotoba Manga only); background.js now also loads js/anki.js.
- Test: `kotoba-manga/test/watch.js` (mock AnkiConnect).

## 0.35.1 — Names, sound effects and cries don't count

- **Skip names & sounds** (transcript filter row and Settings › Migaku / Anki, on by default): once per episode the AI looks at the episode's new words and picks out names, sound effects (ドン, ガタッ) and cries / fillers (ええっ, うわあ). They aren't underlined and don't count for i+1, Known lines, Mine or Level. Kept per show; Settings › "Skipped in this show" lists them (× to count one again, "Ask AI again").
- Names (found by AI, or any word you fix as a name in the breakdown / Fix readings) are marked **Ignored** and queued for Migaku. A word fixed as a name never counts as new.
- Test: `test/noise.js`.

## 0.35.0 — ▶ Play your lines back to back here (no file needed)

- The immersion window (Queue › **▶ Listen…**, Queue › Recently made, Library › My clips, Settings › Clips) now has **Lines: Cards I made / My queue (this episode)** and two buttons: **▶ Play here** and **Make script (MP4 / MP3)**.
- ▶ Play here plays each line (with the line before and after, on by default) the set number of times with the gap, back to back, in the player. A small bar shows "name · 3/15" with ⏭ and ■ Stop; Space during a gap goes on; seeking elsewhere stops it. Prime listening and S stop-at-line-end pause while it plays.
- Lines from another episode: Kotoba Mine opens that video if it can reach it through a saved show folder (Library › Episode folder › Save show), the episode folder or the clips folder; otherwise those lines are skipped and it says how many.
- Every ▶ Play here is saved as a playlist in Library › My clips (▶ Play again, × remove).
- Test: `test/immplay.js`.

## 0.34.1 — Immersion video: choose where it's saved

- Immersion window has a **Save to** folder (default `~/Movies/Kotoba Mine/Immersion`; paste any path, e.g. from Finder with ⌥⌘C, also an external drive under /Volumes). Remembered, also in Settings › Clips.
- Clearer: the button is "Make script", and the window says the files are made on your Mac by the pasted Terminal script, not inside Kotoba Mine. My clips shows where each one was saved and finds files in any folder you chose there.

## 0.34.0 — Immersion videos from your mined lines + My clips

- Every card you make now logs its line (where it is in the video, Japanese + English, the lines around it).
- Queue › Recently made › **Immersion video…** (also Library › My clips, Settings › Clips): pick Today / 2 days / 7 / 30 / everything, how many times each line plays (2), the gap after each (1 s), extra before/after (0.5 s), the lines around it, shuffle, and Video (MP4) and/or Audio (MP3). It makes an ffmpeg script (paste into Terminal) that finds each episode's video and saves `Immersion <date>.mp4/.mp3/.ja.srt/.en.srt` in Movies › Kotoba Mine › Immersion. The MP4 has Japanese and English tracks to toggle (MPV: `j`). Your choices are the defaults next time.
- Lines you queued before this version count too when their episode is open.
- Library › **My clips** lists your immersion videos and the episodes you cut into clips. Choose your clips folder once (e.g. Movies › Kotoba Mine) and ▶ plays them here with their subtitles.
- Test: `test/immersion.js` (runs the real ffmpeg script and checks tracks, cue timings and playback).

## 0.33.7 — English .srt next to each clip

- New checkbox in Episode → clips (and Settings → Clips): "English subtitles (.srt) next to each clip", on by default, greyed out until English subtitles are loaded. It works on its own, without the Japanese .srt or video.
- The temporary English subtitle file is now cleaned up after the script runs. Test: `test/clipentrack.js` (real ffmpeg run checks the .en.srt file).

## 0.33.6 — Clips window remembers your choices

- Whatever you change in Episode → clips (lines per clip, cards, breakdown, word cards, audio, video, hard-coded subs, size, subtitle tracks, .srt, ffmpeg/browser, decks) is the default the next time it opens. Name and "Replace files" stay per run.
- "Subtitles in the picture" is now called "Hard-coded subs". Test: `test/clipdefaults.js`.

## 0.33.5 — English subtitle track in clip videos

- With "Subtitle tracks you can turn on and off" ticked and English subtitles loaded, each clip video (ffmpeg) now has TWO subtitle tracks: Japanese (on by default) and English. In MPV press `j` to cycle them, or pick in the menu.
- "Subtitle files" also saves a `.en.srt` beside the `.ja.srt` when English is loaded (both the ffmpeg and in-browser ways).
- No English loaded = Japanese track only, as before. Test: `test/clipentrack.js` (runs the real ffmpeg script when ffmpeg is installed).

## 0.33.4 — Nothing spills out, at 720p, 1080p and 4K

- A button that sits alone in a settings row now uses the whole row (the "Show the Get set up checklist" button no longer spills out).
- Settings rows go to one column when the window is narrow; Subs ▾ menu rows and their option buttons wrap instead of getting cut off.
- Any button, tab, heading or badge whose words don't fit shrinks its text (down to 9 px), and only wraps to a second line if it still doesn't fit. This re-checks when a window opens, a panel shows or the window is resized.
- New test `test/uiaudit.js` opens every side tab, every Settings tab, the Subs ▾ menu and the main dialogs at 1280×720, 1920×1080, 3840×2160 and 1024×600 and fails on anything cut off or sticking out.

## 0.33.3 — Add card types to cards you already made + queue history

- Settings → Cards → "Add card types to cards you already made…" (also in the Queue tab under "Recently made"): pick a deck (e.g. Kotoba Mine::Word Audio) and how recent, Find cards, tick the types to add (e.g. Sentence cloze) and their decks. Each new card is made from the note already in Anki (same sentence, picture, audio, breakdown; the cloze goes on the word that was highlighted, with its hint). No video needed. Cards that already have that type are skipped, so running it twice is safe.
- Queue tab → "Recently made": words the queue turned into cards (last 300), "Queue again" one or all (for the episode that's open).
- Real AnkiConnect untested for this (tested with a fake Anki).

## 0.33.2 — Line start and end padding

- Settings → Player: "Line start padding (ms)" (a line you play starts this much earlier, never inside the line before) and "Line end padding (ms)" (when a line stops at its end, by S, a line click, Play in a row or a breakdown, the audio runs on this much, never into the next line). Both default 0.
- During the end padding the subtitle stays up; after the pause the video steps back onto the line so it's still on screen.

## 0.33.1 — No more cut-off buttons in the side panel

- Side panel tab row never wraps or spills: if the tabs don't fit, the row scrolls sideways (mouse wheel works) and the open tab stays in view. When the panel is narrow the tabs get tighter and Sync shows just ⟳.
- Transcript filter row (Known lines / Test myself / Search / Play in a row ⋯) moves controls to a second line instead of cutting them off.
- New check `test/sideoverflow.js`: every tab of the side panel at 300–560 px, the top bar at 820–1200 px windows and every Settings tab — nothing sticks out or is cut off.

## 0.33.0 — Known Japanese words inside the English subtitles

- Subs ▾ → "Known words in English" (Off / Known / + Learning), also in Settings → Subtitles: the English line shows the Japanese words you know in place of their English ("I will 行く to 学校 tomorrow."). Furigana on those words: on / hover / off. Hover a swapped word to see the English it replaced.
- Only words that are in the matching Japanese line are used, in the form they were said, and matched through your English dictionary's meanings (needs an English dictionary, e.g. JMdict). Grammar words are never swapped.
- `js/english.js` is a copy of Kotoba Everywhere's English lemmatizer.
- Untested: real shows with loose official translations (fewer swaps when the English isn't literal).

## 0.32.6 — Library and Subs ▾ stay in sync; saved shows fold away

- Picking Japanese or English subtitles in the Library table for the episode that's open applies them right away (same as Subs ▾). Picking subtitles at the top (Subs ▾ / Open subtitles) updates the Library table.
- Saved shows are one collapsible "Saved shows (N)" section with a search box; the list scrolls instead of growing the page, however many you save. Open/closed is remembered.

## 0.32.5 — Settings window stays put

- Settings keeps one size and one place on every tab. The Subtitles tab no longer jumps to the corner and shrinks; its backdrop is still light so you can see the subtitles (drag the window aside if needed).
- Dragging any window: its title bar always stays fully inside the browser window (also after resizing), so it can't get stuck where you can't grab it. Double-click the title to put it back in the middle.

## 0.32.4 — Queue shows and changes the card types

- Queue tab: "Cards: Word listening · with context lines" shows what "Make all cards" will make. Open it to tick card types, change decks and the extra-context-lines box right there. These are the same saved defaults as the Make card window (C) and Settings → Cards.

## 0.32.3 — No more Shift+Q

- Shift+Q (card with extra context lines) and the pop-up's "With context" button are gone. Whether cards get the extra context lines is now a saved default: the checkbox in the Make card window (C) or Settings → Cards ("Include the extra context lines"). Q and "Add card" follow it.

## 0.32.2 — Make card (C) remembers your card types

- The card types, decks and "extra context lines" you pick in the Make card window become the defaults: the next mine (hotkey or C) uses them, and Settings → Cards shows the same ticks. Sentence cloze + listening cloze is only the first-time default.

## 0.32.1 — Prime listening: lines you go back to get the full prime

- When you jump back (← / ↓ / transcript click / scrubbing), every line up to the furthest one you'd reached primes in full: no words skipped (the last-40-words rule, names already said, うん/えっと), normal reading time, and even short lines pause for their English.
- Once you're past the furthest line you'd reached, the usual skip rules apply again.

## 0.32.0 — Grammar forms explained in the breakdown

- When a breakdown note names a form (non-past, past, te-form, negative, passive, causative, potential, volitional, conditionals, 〜ている, 〜てしまう, polite, honorific/humble, contractions...), a closed ▸ toggle appears under it: what the form means, how it's made, and an example. Click to open.
- The same toggles are on cards (Breakdown field). The list lives in `js/forms.js` (no AI call); Claude is asked to use these common form names in its notes.

## 0.31.10 — Hotkey list fix + developer setup

- Fix: Settings → Hotkeys stopped part-way (the removed pitch quiz had no key), so the keys after it were missing. All keys show again.
- For developers: `ARCHITECTURE.md` maps the files, saved data and main flows. `npm install && npx playwright install chromium`, then `npm test` runs every test with fresh mocks (`node test/run-tests.js <name>` for one). Print-only scripts live in `test/probes/`.

## 0.31.9 — Friendlier first run

- Start screen "Get set up": Connect Claude (opens the companion; the friend signs in with their OWN Claude account and presses Connect, no API key), Connect Anki (AnkiConnect link + code 2055492159), dictionaries; optional rows for episode folder, Jimaku key and Migaku. Each open row has a one-line how-to.
- "Quick tour (1 minute)" under it, with the user's own hotkeys.
- Claude counts as done only after the companion has connected once (setting aiConnectedOnce).
- Settings → Player: "Show the Get set up checklist + quick tour again".
- Test: test/setup.js.

## 0.31.8 — Card making never hangs

- Episode → clips with word cards could stop forever on one word ("word card 5 of 17"). Every step that waits now has a limit: picture grab (15 s load / 10 s seek → card without picture), line audio (stops if playback stalls 8 s), AnkiConnect (1 minute, with a message to close open Anki windows or wait for a sync), JapanesePod101 (10 s) and VOICEVOX (15–20 s).
- In the clips job a word card that still takes over 2.5 minutes is skipped (counted as failed) and the job goes on.
- Test: test/stalls.js.

## 0.31.7 — Subtitles for a whole folder from Jimaku

- Library → episode folder: **Find subtitles online** opens the Jimaku search with the show's name, and **✨ Auto-fill subtitles** does it all: searches Jimaku, AI picks the right show/season, then every episode WITHOUT Japanese subtitles (none attached, no folder file, no track inside the video) gets one.
- Find subtitles online → pick a show: with a folder open, **Get for all episodes** does the same for that show.
- How files are chosen: by episode number first (.srt over .ass, CC versions last), then season packs (.zip), then AI matches the rest by name (specials, odd numbering). Only the files needed are downloaded; they're placed like Import subtitles and show in the table.
- Test: test/foldersubs.js (mock Jimaku + stub AI).

## 0.31.6 — Check card audio + pictures in Anki

- Settings → Cards: **Check card audio + pictures in Anki** reads your last 400 Kotoba Mine notes, lists every [sound:…] / <img src> file and asks AnkiConnect (getMediaFilesNames) whether each is in Anki's media folder. All there → the cards are fine and a phone/AnkiWeb without audio or pictures means Anki's media sync is off or unfinished (steps shown). Some missing → it names them.
- Why: cards store media with AnkiConnect storeMediaFile (real MP3 / JPEG, plain kotobamine_… names, [sound:] and <img src>), which AnkiWeb syncs like any media, as long as media sync is on and finishes.
- Test: test/mediacheck.js.

## 0.31.5 — Tidier subtitle lists; clip names

- Episode folder dropdowns: subtitles with this episode's number come first ("Episode 5" group), then the folder's other files and the imported ones, each in episode order. Names are tidied ([JPN], Netflix ja[cc], 1080p… removed); hover shows the full name.
- Clips cut from an episode show which clip they are: "OreImo · S1 E01 · Clip 2".
- The # column only shows a season when the folder really has more than one.
- Tests: test/prettyname.js, test/folderlib.js.

## 0.31.4 — Short episode names in the Library; no leftover brackets

- With AI connected, the Library (episode folder table, folder title, subtitle history) and the top-bar episode switcher show short names like **OreImo · S1 E04** instead of the whole file name. AI gives each show's short title once; it's saved (storage showTitles). Hover a name to see the full file name.
- Without AI, file names are just tidied (release group, 1080p, codecs and hashes removed).
- Speaker names: a bracket left over after a name is removed (like ）京ちゃんに… when the name was split over two lines) is now dropped.
- Tests: test/prettyname.js, test/speakerai.js.

## 0.31.3 — Speaker names found by AI

- Kotoba Mine now asks AI (once per show, remembered) which texts in brackets are the name of who's speaking: （京介）, 〈店員〉, ［母］, 【桐乃】, 《…》, 〔…〕 and 名前： at a line start. Sound effects like （ドアの音） and readings like （きょうは） stay.
- Names on their own line (（京介） then the dialogue on the next line) are removed too; before, they were missed.
- The quick check without AI still runs first, so names hide right away.
- Subs ▾ shows the names found, with **Find with AI** to ask again. Settings → Subtitles: "Find speaker names with AI" (on by default).
- Test: test/speakerai.js (+ speakerai.srt).

## 0.31.2 — Open in Anki from the pop-up

- When the word you hover already has a card in Anki (a Kotoba Mine card or any other note with the word), the pop-up shows an **Open in Anki ↗** button. It opens Anki's card browser on those cards (AnkiConnect guiBrowse). The "Anki: N cards" label is still clickable too.
- Test: test/openanki.js.

## 0.31.1 — Episode folder shows embedded subtitles; two speakers in one line

- Library → episode folder: MKV episodes now show the subtitle tracks inside them (e.g. "embedded · Japanese", "embedded · English") instead of "embedded / none". Only the file header is read, so it's quick.
- Check comprehension reads those embedded Japanese tracks too, and remembers them, so opening the episode uses the same lines.
- Japanese and English subtitle choices saved at the same moment no longer overwrite each other.
- Speaker names in the middle of a line, like （京介）した（桐乃）で？: new setting "Two speakers in one line" (Settings → Subtitles and Subs ▾). Stack (default) puts each speaker's part on its own line; One line just removes the names.
- Tests: test/foldermkv.js, test/speaker.js.

## 0.31.0 — Stats tab
- New **Stats** side tab (Library → Today → "All stats ▸" also opens it). Range: 7 days / 30 days / 90 days / All.
  - Tiles: day streak (and your best), time watched + cards today, words known (and the change over the range).
  - Minutes watched per day and cards made per day (bars; hover a bar for the day and value).
  - Words known over time (a line; each Sync records the count for that day).
  - Activity calendar for the last 18 weeks (darker = more minutes).
  - All time: time watched, cards, lines shadowed, active days, longest streak, average on an active day.
- An active day = 1+ minute watched, a card made or a line shadowed. Today not done yet doesn't break the streak.
- Now logged too: words known (on each Sync), lines shadowed. The Library's 14-day bars moved here.
- Test: `test/stats.js`.

## Remove from Anki for Kotoba Web, 0.45.1
- New requests from Kotoba Web: `km-anki-notes` {word} lists the Kotoba Mine notes for a word with their decks and sentence;
  `km-anki-delete` {word, ids} deletes only those of them (other notes are never deleted). When none are left the word's Migaku "mined" mark is cleared.

## Remove from Anki in the pop-up, 0.45.2
- When the word already has Kotoba Mine cards, the pop-up's Anki row has **🗑 Remove** next to "Open in Anki ↗".
  It lists the cards by deck (with their sentence); tick the decks and press **Delete N**. Notes not made by Kotoba Mine are never deleted.
  When no card is left, the word stops counting as mined.
- Same code as Kotoba Web's card button (`Anki.wordNotes` / `Anki.deleteWordNotes` in js/anki.js).
- Test: test/rmanki.js (mock AnkiConnect notes tagged `rmtest` get real ids, decks and deletes).

## Companion: honest status, no long hangs, 0.45.3
- His ask: it said "connected" when it wasn't, he kept reconnecting by hand, and waits of 2 minutes.
- Why: "connected" only meant the companion tab was open and Connect had been pressed once (remembered in the page), not that it could still reach Claude. A stale link just hung until the 2-minute timeout.
- Now: no answer after **10 s** → a tiny test question ("Reply with OK", quick model, 5 s). If it answers, Claude is only busy with a long answer and we keep waiting (up to 90 s). If not, the link is stale: the companion tab is reloaded and the question asked again at once. The quick translation gives up after 10 s.
- The AI status is checked **every 5 s** while the player is open: "Connected · Claude answered N min ago" only when Claude really answered. At most every 10 min a test question keeps the link fresh; a dead link is reloaded by itself. Red with Reconnect when it still fails (then it tests again once a minute, not every 5 s). Reconnect now also asks the test question before saying it worked.
- Hidden settings: aiWatchMs (10000), aiTimeoutMs (90000).
- Test: test/aiheal.js (stuck link found in seconds; a slow but alive answer is not cut off).

## Smoother resize and fullscreen, 0.45.4

- Fitting button and tab text (fitText) now reads every size first and changes them after, instead of forcing the page to lay out again for each button. It runs 250 ms after the last resize (was 120 ms). Tests: uiaudit, sideoverflow.

## Grammar explained on every card, Kotoba Web cards like the player's, 0.45.5

- The breakdown names common N5 to N2 grammar points (#4 〜ように, 〜ほうがいい, 〜より…); the Pattern example is now super short and basic.
- Every card fills in Parts + Pattern of its grammar chunks first (`AI.fillGrammar`, player cards, clip cards and Kotoba Web cards), so the Breakdown field explains them instead of only naming them.
- Breakdown panel: "Explain grammar (N)" opens all grammar points at once (Forms.grammarButton, also in Kotoba Web).
- Kotoba Web cards (`km-add-card`) now get the same AI card note as the player's (meaning here + note, English definition) when Settings › AI on cards is on.
- Tests: forms, quickbd, autofix, clips; Kotoba Web youtube.js covers the card path.

## Names in kana on the R: line, 0.45.6
- The breakdown's R: line now lists every name, in kanji OR kana (without ちゃん/さん/くん), e.g. `しずか=しずか(name)`.
  The parser keeps kana-only entries when they are marked (name). Kotoba Web 1.22 uses them to re-split the line.
