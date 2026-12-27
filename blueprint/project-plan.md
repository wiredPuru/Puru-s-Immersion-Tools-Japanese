# Project Plan

> The what and why. Written on adoption (2026-12-26) from the code, the READMEs and UI.md. The owner of the repo edits this file.
> After changing it, run `/overview`.

**Requirements source:** none

**Earlier plans:** none

## 1. Problem - What problem are we solving?

Learning Japanese from real material (anime, YouTube, visual novels, web pages) means stopping all the time to look words
up, work out grammar and make Anki cards by hand. These tools do that next to whatever is being watched, read or played.

## 2. Users - Who is this for?

The owner, learning Japanese by immersion with Anki and Migaku. The repo is public so friends can install the extensions too.

## 3. Features - What does it do?

- **Kotoba Mine**: local videos with subtitles, pop-up dictionary, AI breakdowns, one-key Anki cards, Library, clips, shadowing, immersion tracker.
- **Kotoba Web** (folder `kotoba-manga/`): translate or read any page, YouTube and bettermelon subtitles, Game window for visual novels.
- **Kotoba Everywhere**: known Japanese words swapped into English pages, katakana mode.
- **Kotoba Tutor**: say it in English, get natural Japanese with audio and a breakdown.
- **Anki audit**: a script that keeps the Sentence Cloze deck in line with the Word Audio deck.
- **Katakana Everything**: retired, kept for reference.

## 4. Data - What are we storing?

Everything stays in the browser, except what is sent on purpose to Anki, Claude, Migaku or the tracker page.

- Settings, known and learning words, reading fixes, mining queue, tracker counts, AI answers (cache)
- Dictionaries, frequency lists, opened episodes and their subtitles, saved folders
- Anki notes with sentence, reading, meaning, breakdown, audio and picture

Exact keys and stores: `kotoba-mine/ARCHITECTURE.md`, "Saved data".

## 5. Tech - What stack are we using?

- Chrome extensions (Manifest V3), plain JavaScript, HTML and CSS. No framework, bundler or build step.
- kuromoji, lame, sql.js and jszip, bundled in the extension
- AnkiConnect for cards; VOICEVOX and JapanesePod101 for word audio
- Claude through a local helper (Claude Code on the Mac), else the companion page, else an API key
- Playwright with mock servers for tests; Python 3 for the audit script and dictionary builds

## 6. Monetize - How will this make money?

It doesn't. Personal tools, shared for free.

## 7. UI/UX - How should this look and feel?

`UI.md` holds every rule. `GRAMMAR-STYLE.md` holds how grammar is explained (Cure Dolly).

## 8. Deployment - Where and how will this ship?

Pull requests to `main`. The browser (Helium) loads each `extension/` folder unpacked, so shipping is: merge, pull on the
Mac, reload the extension. Kotoba Mine's load path must never change, because its extension ID and saved data depend on it.
The tutor and companion pages are Claude artifacts, republished from this repo.

## 9. Usage model and constraints (optional)

- Each person runs their own copy in their own browser. There is no server and there are no accounts of ours.
- Kotoba Mine answers only the fixed IDs of Kotoba Everywhere and Kotoba Web.
- Other people's APIs are never spammed (UI.md, "Network").
- The Cure Dolly textbook is not in this repo, because the repo is public.
