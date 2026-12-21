# Japanese Tools

Anthony's browser extensions for learning Japanese. This repo is the one master copy: change things here, then reload the unpacked extension.

| Folder | Extension | Load unpacked |
|---|---|---|
| `kotoba-mine/` | Kotoba Mine: local video sentence mining, dictionary, Anki | `kotoba-mine/extension` |
| `kotoba-everywhere/` | Kotoba Everywhere: your known words on every page (replaces Katakana Everything) | `kotoba-everywhere/extension` |
| `kotoba-manga/` | Kotoba Web (was Kotoba Manga): translate or read (parse) any page, YouTube / bettermelon subtitles, Game window | `kotoba-manga/extension` |
| `kotoba-tutor/` | Kotoba Tutor: say what you want to say, get natural Japanese with furigana, breakdown and audio (claude.ai page, not an extension) | open https://claude.ai/artifact/Et3LcJDnRNTK3dzCSVmqwn |
| `katakana-everything/` | Katakana Everything (retired, kept for reference) | `katakana-everything/extension` |

Kotoba Everywhere and Kotoba Web (kotoba-manga/) talk to Kotoba Mine through `kotoba-mine/extension/js/external.js` (fixed extension IDs).

## Anki audit: Sentence Cloze vs Word Audio

`tools/anki-audit/cloze_vs_word_audio.py` (Python 3, no installs; Anki must be open with AnkiConnect). The **Word Audio** deck is the source of truth: any note in **Sentence Cloze** whose word is not in Word Audio is listed. A word is matched after removing HTML, furigana and spaces; when a Word Audio note has the same reading but a different spelling, the report says so (often a wrong dictionary word).

```
python3 tools/anki-audit/cloze_vs_word_audio.py                   # report only, changes nothing
python3 tools/anki-audit/cloze_vs_word_audio.py --action tag      # tag them audit::no-word-audio
python3 tools/anki-audit/cloze_vs_word_audio.py --action suspend  # suspend their cards
python3 tools/anki-audit/cloze_vs_word_audio.py --action delete   # delete them (JSON backup first)
```

Decks are found by name (`…::Sentence Cloze`, `…::Word Audio`); pick others with `--cloze-deck` / `--audio-deck`. The report (and any backup) goes to `~/Desktop` (`--out`). Test: `python3 tools/anki-audit/test_cloze_vs_word_audio.py` (fake AnkiConnect).
