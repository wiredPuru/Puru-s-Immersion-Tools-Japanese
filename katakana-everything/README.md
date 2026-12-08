# Katakana Everything (Chrome extension)

Turns the English on every web page into katakana loanword spellings
(computer → コンピューター, coffee → コーヒー). Hover any converted word to see the original English.

## Install (Load unpacked)
1. Unzip `katakana-everything.zip` somewhere you'll keep it (Chrome loads it from that folder).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the unzipped `extension` folder (the one with `manifest.json`).
4. Pin the red カ icon from the puzzle-piece menu. Reload any tabs that were already open.

## Using it
- Every page converts automatically. Hover a katakana word for its English.
- Click the カ icon to turn it off everywhere, or just for the current site.
- **Wide spaces between words** (on by default) puts clear gaps between words, and words never break across lines.
- The popup has a box for converting any word or sentence.
- Code blocks, text boxes, and ALL-CAPS acronyms are left alone.

## How the conversion works
- `build/overrides.tsv`: hand-picked real loanword spellings (always used first). Add your own here.
- Everything else comes from the CMU Pronouncing Dictionary (~124k words) run through
  pronunciation → katakana rules in `build/build_dict.py`.
- Unknown plurals and -ed/-ly/-er forms are built from their stem at runtime.
- Works fully offline; nothing leaves your browser.

To rebuild after editing overrides: `python3 build/build_dict.py`, then click the reload icon
on the extension in `chrome://extensions`.
