# Japanese Tools

Anthony's browser extensions for learning Japanese. This repo is the one master copy: change things here, then reload the unpacked extension.

| Folder | Extension | Load unpacked |
|---|---|---|
| `kotoba-mine/` | Kotoba Mine: local video sentence mining, dictionary, Anki | `kotoba-mine/extension` |
| `kotoba-everywhere/` | Kotoba Everywhere: your known words on every page (replaces Katakana Everything) | `kotoba-everywhere/extension` |
| `kotoba-manga/` | Kotoba Manga: draw around text in images, manga-ocr + translation overlay | `kotoba-manga/extension` |
| `katakana-everything/` | Katakana Everything (retired, kept for reference) | `katakana-everything/extension` |
| `anki-review-keys/` | Kotoba Review Keys: Anki add-on, arrow keys for word/sentence audio and Again/Good in every deck | Anki: double-click `anki-review-keys/kotoba-review-keys.ankiaddon` |

Kotoba Everywhere and Kotoba Manga talk to Kotoba Mine through `kotoba-mine/extension/js/external.js` (fixed extension IDs).
