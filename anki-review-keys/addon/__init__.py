"""Kotoba Review Keys: arrow keys while reviewing, in every deck.

  Up    = replay the word audio
  Down  = replay the sentence audio
  Left  = Again (fail)
  Right = Good (pass)

On the front of a card, Left/Right first show the answer (like Space);
press again to grade. Keys and field names live in the add-on's Config.
"""
import os
import re

from aqt import gui_hooks, mw
from aqt.sound import av_player
from aqt.utils import tooltip

SOUND_RE = re.compile(r"\[sound:([^\]]+)\]")
SRC_RE = re.compile(r"""<(?:audio|source)\b[^>]*\bsrc\s*=\s*["']([^"']+)["']""", re.I)

DEFAULTS = {
    "word_audio_key": "Up",
    "sentence_audio_key": "Down",
    "again_key": "Left",
    "good_key": "Right",
    "show_answer_first": True,
    # First field that holds audio wins. Matched without case or spaces.
    "word_audio_fields": ["WordSound", "WordAudio", "Word Audio", "VocabAudio",
                          "Vocab Audio", "ExpressionAudio", "Expression Audio"],
    "sentence_audio_fields": ["SentenceAudio", "Sentence Audio", "SentAudio",
                              "Audio"],
}


def config():
    c = dict(DEFAULTS)
    try:
        c.update(mw.addonManager.getConfig(__name__) or {})
    except Exception:
        pass
    return c


def _norm(name):
    return re.sub(r"\s+", "", name).lower()


def audio_files(html):
    """Audio file names in a field: [sound:x] tags first, then <audio src>."""
    files = SOUND_RE.findall(html or "") + SRC_RE.findall(html or "")
    out = []
    for f in files:
        f = os.path.basename(f.strip())  # collection names only, never paths
        if f and f not in out:
            out.append(f)
    return out


def pick_audio(fields, wanted, skip=()):
    """fields: {name: html}. Return the files of the first wanted field with audio."""
    by_norm = {_norm(k): v for k, v in fields.items()}
    for name in wanted:
        n = _norm(name)
        if n in skip:
            continue
        files = audio_files(by_norm.get(n, ""))
        if files:
            return files
    return []


def note_fields(card):
    note = card.note()
    return {k: note[k] for k in note.keys()}


def play(kind):
    r = mw.reviewer
    if not r or not r.card:
        return
    c = config()
    fields = note_fields(r.card)
    if kind == "word":
        files = pick_audio(fields, c["word_audio_fields"])
    else:
        # A field named for the word never counts as the sentence.
        word_names = {_norm(n) for n in c["word_audio_fields"]}
        files = pick_audio(fields, c["sentence_audio_fields"], skip=word_names)
    if not files:
        tooltip("No %s audio on this card." % ("word" if kind == "word" else "sentence"))
        return
    av_player.play_file(files[0])


def grade(ease):
    r = mw.reviewer
    if not r or not r.card:
        return
    if r.state == "question":
        if config()["show_answer_first"]:
            r.onEnterKey()  # same as Space: show the answer
            return
        r._showAnswer()
    if r.state == "answer":
        r._answerCard(ease)


def on_shortcuts(state, shortcuts):
    if state != "review":
        return
    c = config()
    ours = [
        (c["word_audio_key"], lambda: play("word")),
        (c["sentence_audio_key"], lambda: play("sentence")),
        (c["again_key"], lambda: grade(1)),
        (c["good_key"], lambda: grade(3)),
    ]
    keys = {k for k, _ in ours if k}
    # Ours win over any built-in key that is the same.
    shortcuts[:] = [s for s in shortcuts if s[0] not in keys]
    shortcuts.extend((k, fn) for k, fn in ours if k)


gui_hooks.state_shortcuts_will_change.append(on_shortcuts)
