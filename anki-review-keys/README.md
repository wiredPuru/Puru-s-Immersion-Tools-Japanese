# Kotoba Review Keys (Anki add-on)

Arrow keys while reviewing, in **every deck**:

| Key | Does |
| --- | --- |
| ↑ Up | Replay the **word** audio |
| ↓ Down | Replay the **sentence** audio |
| ← Left | **Again** (fail) |
| → Right | **Good** (pass) |

On the front of a card, ← / → first show the answer (like Space); press again to grade. Turn that off with `show_answer_first: false` in the add-on's Config to grade straight from the front.

Word audio = first of `WordSound`, `WordAudio`, `Word Audio`, `VocabAudio`, `ExpressionAudio` that holds audio. Sentence audio = `SentenceAudio`, `Sentence Audio`, `SentAudio`, `Audio`. That covers every Kotoba Mine note type (sentence cloze, listening cloze, word audio, …). Add other note types' field names in Tools → Add-ons → Kotoba Review Keys → Config. If a card has no such audio, a tooltip says so.

## Install

Double-click `kotoba-review-keys.ankiaddon` (or Tools → Add-ons → Install from file…), then restart Anki.

## Build and test

```
python3 test/test_addon.py          # fake-aqt tests, no Anki needed
cd addon && zip -r ../kotoba-review-keys.ankiaddon __init__.py config.json config.md manifest.json
```

## 1.0.0

First version: ↑ word audio, ↓ sentence audio, ← Again, → Good, all keys and field names configurable.
