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
