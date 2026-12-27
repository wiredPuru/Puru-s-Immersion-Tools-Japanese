# Japanese Tools - Project Overview

<!-- blueprint:source-hash 1993c0a2148cfeec244c8873ee94f3a6fa7f5fb69c65456091ed2787f8e5287b -->

> Browser extensions, a tutor page and an Anki script for learning Japanese by immersion.

## Problem

Learning from real Japanese (anime, YouTube, visual novels, web pages) means stopping to look up words, work out grammar
and make Anki cards by hand. These tools do that beside whatever is being watched, read or played.

## Users

- **The owner** - learns by immersion, with Anki and Migaku.
- **Friends** - install the same extensions from the public repo.

## Usage model

- Each person runs their own copy in their own browser. No server, no accounts of ours.
- Kotoba Mine answers only the fixed IDs of Kotoba Everywhere and Kotoba Web.
- Other people's APIs are never spammed.
- The repo is public; the Cure Dolly textbook stays out of it.

## Features

All built. New ones are added to `blueprint/build-plan.md` as unchecked lines.

1. **Katakana Everything** - English pages as katakana (retired, part of 8).
2. **Kotoba Mine: player and dictionary** (headline) - local video, subtitles, pop-up dictionary, pitch, furigana.
3. **Kotoba Mine: Anki cards** - one-key cards, card types, queue, cloze hints, examples.
4. **Kotoba Mine: AI breakdowns** - quick translation, then word by word, Parts and Pattern.
5. **Kotoba Mine: Migaku and Anki word sync** - known and learning words, comprehension, Mine filters.
6. **Kotoba Mine: Library** - episode folders, saved shows, subtitle search, continue watching.
7. **Kotoba Mine: clips and immersion videos** - episode to clips, a card per line, Clips tab.
8. **Kotoba Everywhere** - known words swapped into English pages.
9. **Kotoba Web: Game window** - live text, breakdown and cards for visual novels.
10. **Kotoba Web: YouTube** - subtitles on the video, transcript, Mine and Queue tabs, cards.
11. **Kotoba Web: bettermelon** - the YouTube features on bettermelon.ru.
12. **Kotoba Web: translate and read any page** - page translation or word by word reading.
13. **Kotoba Tutor** - spoken English to natural Japanese.
14. **Immersion tracker** - time, words and Anki counts, widget summary.
15. **Listening modes** - prime listening, pause on mined lines, skip silence.
16. **Shadowing** - record on Space, compare waveforms.
17. **Cure Dolly grammar style** - one style and lesson links everywhere.
18. **Kotoba helper** - AI through Claude Code on the Mac.
19. **Japanese dictionary meanings** - in English, for lookups or cards only.
20. **Anki audit script** - cloze notes missing from Word Audio.

## Data model

`kotoba-mine/ARCHITECTURE.md` ("Saved data") is the full list; these are the shapes other features depend on. Don't rename
them without moving the old data.

### Kotoba Mine, `chrome.storage.local`

- `settings` (object) - every setting; defaults in `DEFAULTS` (player.js)
- `wordMarks`, `migakuWords`, `ankiWords` - known and learning words by source, read together by `Migaku.combined()`
- `wordFixes` - reading fixes: global, per show, per line
- `mineQueue`, `minedWords` - words waiting for a card, and words mined
- `track` (day -> counts per source), `trackLogs`, `trackSync` - immersion tracker; a day ends at 4 AM
- `bdCache` - saved AI breakdowns

### Kotoba Mine, IndexedDB

- `kotoba-mine` - dictionaries and frequency lists
- `kotoba-lib` - opened episodes, by subtitle file name
- `kotoba-folders` - folder handles and saved shows

### Kotoba Web, `chrome.storage.local`

- `ytQueue`, `ytLineFix`, `ytShift` - per video: queue, line timing, subtitle shift
- `readFix` - reading fixes
- `vnBoxes` - Game window text areas

### Anki

- Note types named `Kotoba Mine ...`, created and updated through AnkiConnect (`kotoba-mine/extension/js/anki.js`)

## Tech stack

- **Manifest V3, plain JavaScript** - no framework or build step
- **kuromoji, lame, sql.js, jszip** - tokenizer, MP3, Migaku database, zips; bundled
- **AnkiConnect** - cards; **VOICEVOX, JapanesePod101** - word audio
- **Claude** - local helper, else companion page, else API key
- **Playwright** with mock servers - tests; **Python 3** - audit script and dictionary builds

## Monetization

None. Personal tools, shared for free.

## UI/UX

`UI.md` has every rule, `GRAMMAR-STYLE.md` the grammar style. Main screens: Kotoba Mine's `player.html`, Kotoba Web's
popup, on-video subtitles and Game window (`watch`), Kotoba Everywhere's popup, the tutor page.

## Deployment

Pull request to `main`, merge, pull on the Mac, reload the unpacked extension in Helium. Kotoba Mine's load path must never
change (its extension ID and data depend on it). Tutor and companion pages are republished as Claude artifacts.
