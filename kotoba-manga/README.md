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

## How it works
- **OCR**: `onnx-community/manga-ocr-base-ONNX` (8-bit encoder + decoder) run with onnxruntime-web (WASM, multi-threaded) in an
  offscreen page; vocab from `kha-white/manga-ocr-base`. Same preprocessing and greedy decoding as manga-ocr. "Full precision" = fp32 (460 MB).
  Shapes are cut from a tab screenshot, so it works on any site; circles and freehand shapes are masked to white outside the shape.
- **Translation** (setting): Auto = the browser's built-in on-device translator if it has one, else DeepL with your key.
  Also DeepL, Google (no key, sends text to Google), or Kotoba Mine AI. **Breakdown** output uses Kotoba Mine's AI route (companion or API key).
- **Words**: kuromoji + Kotoba Mine's word grouping, bundled.

## Files
`extension/` (manifest, background.js, offscreen.js/html, content.js, overlay.css, card.css from Kotoba Everywhere, popup, lib/, dict/),
`test/run.js` (Playwright end-to-end with a tiny fake model; real model checked only for file names and inputs).
