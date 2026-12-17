# Kotoba Everywhere

Swaps English words on every web page for the Japanese words you already know in **Kotoba Mine**,
with furigana on top and the English on hover. It replaces **Katakana Everything** (its katakana mode
and wide spaces are built in), so remove that one.

## Install

1. Update **Kotoba Mine** to **0.18.0** (adds the private link this extension reads from). Reload it in `chrome://extensions`.
2. Unzip `kotoba-everywhere.zip`, then in the same browser as Kotoba Mine: `chrome://extensions` → Developer mode → **Load unpacked** → pick the `extension` folder.
3. Remove Katakana Everything.
4. Click the 言 icon: it should say **Connected · N words**. If it doesn't find Kotoba Mine, paste Kotoba Mine's ID under "Kotoba Mine connection".

Both must be in the same browser (Kotoba Mine lives in Helium for Migaku, so install this there too).

## What it does

- **Your words only.** Known words from Kotoba Mine (Migaku sync, Anki sync, your K marks). Learning words are off by default; turn them on in the popup.
- **Word types:** Nouns / Verbs / Adjectives / Adverbs toggles.
- **Furigana:** on top (default), on hover, or off. Hover a word for the dictionary card; the original English is in the card.
- **Verbs are conjugated to match:** ate → 食べた, is eating → 食べている, was eating → 食べていた, don't eat → 食べない,
  didn't write → 書かなかった, have eaten → 食べた, was written → 書かれた, eats → 食べる. する nouns work too (studies → 勉強する).
  な-adjectives get な before a noun (a quiet room → 静かな room).
- **Words with several meanings** ("bank", "light", "watch"…): it uses the words around them to tell nouns from verbs
  (my watch → 時計, I watch → 見る) and skips the rest. "Guess tricky words" makes it guess instead.
- **Picks the usual word:** an English word only maps to your Japanese word when that's one of its main meanings, and a more
  common Japanese word doesn't own that meaning (so "cry" won't become 叫ぶ if 泣く is the usual word). Frequency comes from
  your Kotoba Mine frequency list (JPDB) or the bundled JPDB ranks.
- **Hover card** (from Kotoba Mine): word with furigana, pitch graph and pattern colour, 🔊 word audio (JapanesePod101, else VOICEVOX;
  click or press **R**), Known / Learning / Anki status, frequency, your English and 国語辞典 dictionaries, plus
  **Mark known**, **Don't swap "word"** and **Hide 漢字**. Esc closes it.
- **Pitch accent colours** (optional): Kotoba Mine's Migaku colours on the words.
- **Katakana for everything else** (optional) and **wide spaces**: the old Katakana Everything.
- **Every site by default**, with "On for this site" to turn a site off (YouTube, etc.). Turned-off sites and hidden words are listed in the popup.
- Updates by itself when your words change in Kotoba Mine (and every 30 minutes); **Refresh** forces it.

Inputs, text boxes and code blocks are never touched.

## How the link works

Kotoba Mine 0.18 answers only this extension's fixed ID (`fkmgenhfagaepfodeafnomflnelmamjk`) with: your word list,
dictionary entries, pitch, frequency and word audio. Nothing leaves your browser.

## Files

- `extension/` — load this. `data/jmdict.json.gz` (JMdict slice + JPDB ranks), `data/katakana.tsv` (katakana mode).
- `build/build_jmdict.py` — rebuilds the JMdict slice: `python3 build/build_jmdict.py jamdict.db extension/data/jmdict.json.gz jpdb_freq.zip`
  (jamdict.db from the `jamdict-data` PyPI package; JPDB zip from Kuuuube/yomitan-dictionaries).
- `test/run.js` (end to end with both extensions), `test/quality_page.js` (5,000 known words on a sample page).

## Credits

JMdict (EDRDG, CC BY-SA 4.0), JPDB frequency list (jpdb.io via Kuuuube), CMU Pronouncing Dictionary (katakana mode).

## 1.0.1
- Fixed lines being cut off in boxes that clip text (YouTube titles show 2 lines, then cut). Furigana there now floats above
  the word instead of making the line taller, and the box gets a little room on top for the first line's furigana. Test: `test/clamp.js`.

## 1.1.0
- **No more doubled furigana, split verbs or extra spaces** (seen on YouTube comments). Another extension that reads Japanese
  on the page (Migaku-style parsers) was finding the swapped words and adding its own furigana, underlines and padding on top,
  splitting 見|せる, 取|る and 近|づく. The swapped words are now drawn inside a closed shadow root that page parsers can't see.
  Test: `test/parser.js` (YouTube-style comment + a fake page parser; `shot_parser_before.png` shows the old bug).
- Long furigana no longer spreads the kanji apart (勉 強する → 勉強する).
- **Fewer wrong-meaning swaps:** a known word whose reading doesn't match the dictionary entry is skipped
  (歳 read さい was being treated as とし "age; years", so "2 years ago" became 2 歳 ago). About 250 common English words now only
  swap to a word whose main meaning they are ("one single aspect" no longer becomes 独身 "unmarried"; "soon" no longer もう).
  "a balanced approach" is read as a noun (no more 近づく), and "it takes" isn't 取る.
- Not tested on the real YouTube page with Migaku installed (the cloud can't reach YouTube); the test copies its layout.

## 1.1.1
- **YouTube playlist thumbnails no longer collapse to thin strips.** Swapping the "11 videos" badge made the thumbnail count as a
  text box that clips, and the room added above it for furigana replaced the padding YouTube uses to keep the picture's shape.
  That room is now only added to plain text boxes (no picture inside, no padding of their own). Test: `test/clamp.js` (thumb).
- "View full playlist" no longer becomes "View たっぷりな playlist": "full" is now a tricky word (only swapped with "Guess tricky words"),
  and "top" no longer becomes 上.

## 1.2.0
- **Common nouns** (popup → Words → Common nouns): shows the most common Japanese nouns in Japanese even if you don't know them yet,
  for constant exposure. Pick how many: top 1k / 2k (default) / 5k / 10k most common words (JPDB rank), which gives about
  75 / 200 / 550 / 940 plain nouns. Only one-meaning nouns are used: the English word is the noun's first meaning, no more common
  word owns it, it isn't also a common English verb or adjective ("work", "answer", "best"), and many-use single kanji (者, 方, 彼)
  are left out. Your own known words still win. The hover card says "New · common noun"; Mark known adds it to Kotoba Mine.
- "My family lives in…" no longer reads "lives" as the plural of life (命).
- Test: `test/common.js`.

## 1.3.0

- Immersion tracker: the words swapped on pages ("words on pages") and the ones you hover ("hovered on pages") are counted and sent to Kotoba Mine 0.38+ in small batches (every 10 s, and when you leave the page). They show in the tracker on the Kotoba Mine companion page. Nothing else leaves the browser; older Kotoba Mine versions just ignore it.
- Test: `test/run.js` (last line).


## 1.4.0

- **Go through the words with the keyboard.** **Shift+C** (or **Shift+→**) opens the card for the next swapped word, **Shift+Z**
  (or **Shift+←**) the previous one, in reading order (top to bottom, left to right as the page is written; hidden words skipped).
  With no card open it starts at the first word on screen (previous: the last one). The page scrolls to the word, and the word
  gets a red outline so you see where you are. On the last word it stays put.
- While a card is open: **R** plays the word, **Shift+K** marks it known in Kotoba Mine, **Esc** or a click anywhere else closes it.
- While you use the keys, a mouse resting on another word doesn't pull the card back; move the mouse and hover works as before.
- All keys are in the popup under **Hotkeys**, two per action, same editor as Kotoba Web (click a key, press the new one; it refuses
  a key that's already used). The defaults stay off Kotoba Web's keys (Shift+T / Shift+R).
- Shift+← / → still extend a text selection you're making, and keys typed into boxes are never taken.
- Test: `test/hotkeys.js` (contact sheet `test/sheet_keys.png`). Not tried on real sites with Kotoba Web also running.
