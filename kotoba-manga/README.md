# Kotoba Manga

Read Japanese that only exists as pictures (manga pages, scans, screenshots, canvas readers).
Draw shapes around the text, press one key, and every shape is read with manga-ocr on your own
computer and covered with a readable translation. Hover the Japanese for the Kotoba Mine dictionary.

## Install (Helium / Chrome)
1. Unzip `kotoba-manga.zip`, open `chrome://extensions`, turn on Developer mode, **Load unpacked** → the `extension` folder.
2. Update Kotoba Mine to **0.19.0** (`kotoba-mine.zip`): it now answers Kotoba Manga too (dictionary, audio, known words, AI breakdown).
3. The first run downloads manga-ocr once from Hugging Face (117 MB, kept by the browser). After that OCR works offline.

## Use
| Key | What it does |
|---|---|
| S | start / stop drawing |
| R / C / F | rectangle / circle (ellipse) / freehand, while drawing |
| Z | undo the last unread shape · click a shape to select it: drag its handles to resize, drag inside to move, Delete removes it · Esc stops drawing |
| Shift+S | read + translate every new shape, in manga order (right → left, top → bottom) |
| J | English → Japanese → both, on every overlay |
| H | hide / show overlays |

All keys can be changed in the toolbar popup. Hover an overlay for: あ (switch language), Breakdown (Kotoba Mine T/L/chunks/N),
⧉ copy Japanese, ↻ read again, ✕ delete. In Japanese view each word is hoverable (click to pin) with pitch, audio,
your dictionaries and Known / Learning buttons; new words get a blue dotted underline, learning words yellow.

Shapes stick to the image they were drawn on (so they survive scrolling, resizing and inner scroll boxes) and are saved
per page for the last 50 pages (setting).

## Game window (visual novels), 1.7.0
For games and other apps outside the browser. Toolbar popup → **🎮 Game window** opens a page in a tab:
1. **Pick window**: choose the game's window in the browser's share prompt (the window, not the whole screen).
2. **Draw box**: drag over the game's text box. The box is remembered for that game.
3. Every time the text in the box changes and stops typing out, it's read with manga-ocr. The box shows live with an
   **invisible layer over each character**: hover a word for the Kotoba Mine dictionary card (click a word to keep it while
   you move to the card's buttons). The card has **＋ Anki** (Kotoba Mine 0.36+), Known and Learning.
4. **Breakdown** (B) shows T / L / chunks / N for the line, with hoverable words. Older lines are under "Earlier lines".
5. **⧉ Float over game** (F) moves the box into an always-on-top window. Lay it over the game's text box; the panel below it shows
   the dictionary and breakdown. Close it to put it back in the tab.

Keys on that page: ← / → older / newer line (◀ ▶ in the bar too) · ↑ or B breakdown · R read again · F float · P pause.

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

Limits: Chrome can't draw on top of other apps, so the floating window shows the box's live picture rather than being see-through;
character positions are spread evenly (good for the fixed-width fonts VNs use, rougher for proportional ones);
no sentence audio on cards (the game's sound isn't captured); stylised fonts may misread (manga-ocr is trained on manga).
Not tested against a real game yet: tests use a canvas "game" (`test/watch.js`).

## How it works
- **OCR**: `onnx-community/manga-ocr-base-ONNX` (8-bit encoder + decoder) run with onnxruntime-web (WASM, multi-threaded) in an
  offscreen page; vocab from `kha-white/manga-ocr-base`. Same preprocessing and greedy decoding as manga-ocr. "Full precision" = fp32 (460 MB).
  Shapes are cut from a tab screenshot, so it works on any site; circles and freehand shapes are masked to white outside the shape.
- **Translation** (setting): Auto = the browser's built-in on-device translator if it has one, else DeepL with your key.
  Also DeepL, Google (no key, sends text to Google), or Kotoba Mine AI. **Breakdown** output uses Kotoba Mine's AI route (companion or API key).
- **Words**: kuromoji + Kotoba Mine's word grouping, bundled.

## Files
`extension/` (manifest, background.js, offscreen.js/html, content.js, overlay.css, card.css from Kotoba Everywhere, popup, lib/, dict/),
`watch.html/js/css` + `ticker.js` (Game window), `lib/card.js` (dictionary card, shared by content.js and watch.js),
`test/run.js` (Playwright end-to-end with a tiny fake model; real model checked only for file names and inputs),
`test/watch.js` (Game window, with a canvas game and a mock AnkiConnect; 34 checks), `test/env.js` (paths, fake model server).
