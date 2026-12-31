# Japanese Tools

Browser extensions for learning Japanese. This repo is the one master copy: change things here, then reload the unpacked extension.

| Folder | Extension | Load unpacked |
|---|---|---|
| `kotoba-mine/` | Kotoba Mine: local video sentence mining, dictionary, Anki | `kotoba-mine/extension` |
| `kotoba-everywhere/` | Kotoba Everywhere: your known words on every page (replaces Katakana Everything) | `kotoba-everywhere/extension` |
| `kotoba-manga/` | Kotoba Web (was Kotoba Manga): translate or read (parse) any page, YouTube / bettermelon subtitles, Game window | `kotoba-manga/extension` |
| `kotoba-tutor/` | Kotoba Tutor: say what you want to say, get natural Japanese with furigana, breakdown and audio (claude.ai page, not an extension) | open https://claude.ai/artifact/Et3LcJDnRNTK3dzCSVmqwn |
| `kotoba-builder/` | Kotoba Builder: make your own sentences with words you know, get them checked, send them to Anki (needs Kotoba Mine) | `kotoba-builder/extension` |
| `kotoba-drill/` | Verb form drill: super simple sentences from your known words, every verb form, Cure Dolly breakdowns (claude.ai page, not an extension) | open https://claude.ai/artifact/QRua7yL8wzPBnQmDqB6ivt |
| `katakana-everything/` | Katakana Everything (retired, kept for reference) | `katakana-everything/extension` |

Kotoba Everywhere, Kotoba Web (kotoba-manga/) and Kotoba Builder talk to Kotoba Mine through `kotoba-mine/extension/js/external.js` (fixed extension IDs).

## Planning (AI Blueprint)

Bigger features are planned with [AI Blueprint](https://ai-blueprint.dev) (1.19.1), a set of Claude Code commands that keep plans and specs in this repo. It doesn't touch the extensions.

- `blueprint/build-plan.md`: what is built and what comes next. Add a line for something new.
- In Claude Code, in this folder: `/feature` writes a spec for you to approve, `/implement` builds it, `/check` tests it, `/complete` files it away and offers a pull request. `/blueprint-status` says where things stand.
- Small asks don't need any of this. `AGENTS.md` has the rules for this repo.
- Update: `npx create-ai-blueprint@latest update`. Read-only dashboard: `npx create-ai-blueprint@latest dashboard`.

## Anki audit: Sentence Cloze vs Word Audio

`tools/anki-audit/cloze_vs_word_audio.py` (Python 3, no installs; Anki must be open with AnkiConnect). The **Word Audio** deck is the source of truth: any note in **Sentence Cloze** whose word is not in Word Audio is listed. A word is matched after removing HTML, furigana and spaces; when a Word Audio note has the same reading but a different spelling, the report says so (often a wrong dictionary word).

```
python3 tools/anki-audit/cloze_vs_word_audio.py                   # report only, changes nothing
python3 tools/anki-audit/cloze_vs_word_audio.py --action tag      # tag them audit::no-word-audio
python3 tools/anki-audit/cloze_vs_word_audio.py --action suspend  # suspend their cards
python3 tools/anki-audit/cloze_vs_word_audio.py --action delete   # delete them (JSON backup first)
```

Decks are found by name (`…::Sentence Cloze`, `…::Word Audio`); pick others with `--cloze-deck` / `--audio-deck`. The report (and any backup) goes to `~/Desktop` (`--out`). Test: `python3 tools/anki-audit/test_cloze_vs_word_audio.py` (fake AnkiConnect).
