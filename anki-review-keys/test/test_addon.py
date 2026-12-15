"""Runs the add-on against a fake aqt (no Anki needed): python3 test/test_addon.py"""
import importlib.util, os, sys, types

played, tips, answered = [], [], []
hooks = types.SimpleNamespace(state_shortcuts_will_change=[])

class Note(dict):
    def keys(self): return list(super().keys())
class Card:
    def __init__(self, f): self._n = Note(f)
    def note(self): return self._n
class Reviewer:
    state = "question"; card = None
    def onEnterKey(self): self.state = "answer"
    def _showAnswer(self): self.state = "answer"
    def _answerCard(self, ease): answered.append(ease); self.state = "question"

mw = types.SimpleNamespace(reviewer=Reviewer(), addonManager=types.SimpleNamespace(getConfig=lambda n: None))
aqt = types.ModuleType("aqt"); aqt.gui_hooks = hooks; aqt.mw = mw
snd = types.ModuleType("aqt.sound"); snd.av_player = types.SimpleNamespace(play_file=played.append)
ut = types.ModuleType("aqt.utils"); ut.tooltip = tips.append
sys.modules.update({"aqt": aqt, "aqt.sound": snd, "aqt.utils": ut})

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("kotoba_review_keys", os.path.join(here, "..", "addon", "__init__.py"))
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)

# Kotoba Mine sentence cloze / word listening card fields
km = {"Text": "{{c1::猫}}がいる", "WordSound": "[sound:ep1_00123_word.mp3]",
      "WordAudio": '<span class="km-pa"><audio src="ep1_00123_word.mp3" preload="none"></audio></span>',
      "Audio": "[sound:ep1_00123.mp3]"}
mw.reviewer.card = Card(km)

sc = [("r", "replay"), ("Left", "old")]
hooks.state_shortcuts_will_change[0]("review", sc)
keys = dict(sc)
assert set(["Up", "Down", "Left", "Right"]) <= set(keys), keys
assert keys["Left"] != "old" and sum(1 for k, _ in sc if k == "Left") == 1
other = [("r", "x")]; hooks.state_shortcuts_will_change[0]("deckBrowser", other); assert other == [("r", "x")]

keys["Up"](); keys["Down"]()
assert played == ["ep1_00123_word.mp3", "ep1_00123.mp3"], played

# Other note types: names with spaces / case, and <audio src> only
mw.reviewer.card = Card({"Front": "x", "Sentence Audio": "[sound:s.mp3]", "word audio": '<audio src="../w.mp3">'})
keys["Up"](); keys["Down"]()
assert played[-2:] == ["w.mp3", "s.mp3"], played  # basename only, never a path
mw.reviewer.card = Card({"Front": "x"})
keys["Up"](); assert tips[-1] == "No word audio on this card."

# Left/Right: front shows the answer first, then grades
r = mw.reviewer; r.state = "question"
keys["Right"](); assert r.state == "answer" and answered == []
keys["Right"](); assert answered == [3]
keys["Left"](); keys["Left"](); assert answered == [3, 1]
mw.addonManager.getConfig = lambda n: {"show_answer_first": False}
keys["Right"](); assert answered == [3, 1, 3]
print("all add-on tests passed")
