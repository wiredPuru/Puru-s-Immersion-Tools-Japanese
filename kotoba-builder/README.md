# Kotoba Builder

Practise making your own Japanese sentences with words you already know. It shows a sentence with one blank, you put your own meaning in, Claude checks the whole sentence, and you can send the finished one to Anki.

A separate extension that gets everything (your words, Claude, furigana, Anki cards) from **Kotoba Mine 0.64 or newer**. **Kotoba Web** splits sentences into words: without it, new words aren't filtered out.

**Load it:** extensions page > Developer mode > Load unpacked > `kotoba-builder/extension`. Click its icon to open it. Reload Kotoba Mine after updating it.

## Use

- **Level**: Simple (where, when, who, what, why, how), Everyday, Longer, Harder, Native.
- **Words**: Mature in Anki (interval of 21 days or more, from Kotoba Mine's last Anki sync) or All I know (plus Migaku and your own marks). Under 30 mature words it uses all known words and says so.
- **Type** romaji or Japanese and press Enter. Romaji turns into kana in the blank. A lone `wa`, `o` or `e` between spaces is the particle.
- **Correct**: Enter for the next one, or Send card to Anki, Try it again, Breakdown.
- **Correct, but people say it differently**: shows the natural version, and that one goes on the card.
- **Not quite** or **I'm stuck**: say in English what you wanted. It shows the Japanese in the same pattern, or in another one that fits better. Try it again then practises that sentence.
- **Send card to Anki**: a Sentence Cloze card (plus a Production card if you have that type on) in `Kotoba Mine::My Sentences`, with the full breakdown. The part you filled in is the blank. Undo takes it back.

## 0.1.0: first version (2026-12-28)

- Everything above. Sentences come in batches of 8, so the next one is usually ready at once; they are kept between visits.
- If Claude reads something other than what you typed (a typo it repaired), the result says so.
- Asks for the "management" permission, only to find Kotoba Mine (its ID depends on where it was loaded from).
- Test: `node kotoba-builder/test/run.js` (real Kotoba Mine and Kotoba Web; Claude and Anki are stand-ins).
- Not tested yet: real Claude sentences and corrections, and a real Anki.
- Not in this version: speaking, pitch feedback, audio on the card, starting from a line you mined.
