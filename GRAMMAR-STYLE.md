# Grammar style: Cure Dolly

The owner's rule (2026-12-18): every grammar explanation in every tool (Kotoba Mine, Kotoba Web, Kotoba Tutor, Anki cards)
follows the way **Cure Dolly's "Organic Japanese"** lessons explain Japanese, and points back to the lesson that covers it.

## Where things are

- **`kotoba-mine/extension/js/curedolly.js`** is the master copy. It holds:
  - `CureDolly.STYLE`, the style paragraph every AI prompt gets: breakdowns, Parts & Pattern, card notes, grammar cards, the player's Explain button, and the tutor.
  - `CureDolly.LESSONS`, all 90 lessons plus a few extra videos. Each has a title, its YouTube video and its pages in the PDF.
  - `CureDolly.find(text)` maps a grammar point to its lessons. The text can be a grammar.js name, a breakdown pattern like `〜てしまう`, or a form name like "causative".
  - `CureDolly.linkHTML(text, cls, max)` builds the "📺 Cure Dolly · Lesson N" link.
- **Copies.** `node tools/sync-curedolly.js` copies the master to `kotoba-manga/extension/lib/curedolly.js` and into `kotoba-tutor/index.html` (between the `CUREDOLLY` markers). Run it after every edit to the master.
- **The book.** The book itself is a fan-made PDF of Cure Dolly's video transcripts, and it is **not** in this repo, because the repo is public. It lives in the project files:
  - `/mnt/project-files/Cure Dolly Textbook.pdf` (516 pages)
  - `/mnt/project-files/cure-dolly/index.json` (lesson → pages, video, section titles)
  - `/mnt/project-files/cure-dolly/lessons/lesson-NN.txt` (each lesson's text, for looking things up)

## The style, in short (our own summary)

1. **The core sentence.** Every sentence has a subject marked by が and an "engine": a verb, the copula だ, or an い-adjective. The subject can be unsaid. When it is, it's the invisible **zero pronoun** ("I" by default, otherwise taken from context). Say who it is.
2. **は is not the subject.** It only flags the topic ("as for X"). The logical particles が, を, に, で and へ decide who does what to whom. Moving は changes the emphasis, not the logic.
3. **No "conjugation".** Describe a verb as a stem plus helpers:
   - Helper adjectives: ない and たい. They change like い-adjectives.
   - Helper verbs: ます, the potential る/られる ("is possible"), the receptive れる/られる, and the causative せる/させる.
4. **Say "receptive", not "passive".** The が-subject receives the action ("got scolded"), and the doer takes に.
5. **Adjectives.** い-adjectives already contain "is" (赤い = "is-red", with no だ needed). な-words are adjectival nouns.
6. **Japanese logic first, then natural English.**
   - 好き = "is liked" (the liked thing takes が)
   - 分かる = "becomes clear"
   - ほしい = "is wanted"
   - できる = "is possible"
7. **Plain, short and friendly.** Don't force English structure onto Japanese.

## When you change things

- **New grammar points or forms.** When you add one to `grammar.js` or `forms.js`, check that `CureDolly.find(name)` points to the right lesson. If none fits, return no lesson rather than a wrong one: the first rule in `MAP` lists those look-alikes.
- **New AI prompts.** Any new prompt that explains grammar appends `CureDolly.STYLE`.
- **Checking a claim.** Before saying how Cure Dolly explains something, look it up in `/mnt/project-files/cure-dolly/lessons/`.
