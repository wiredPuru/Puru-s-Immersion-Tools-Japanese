# Kotoba Tutor

A side-panel Japanese speaking tutor. Say (or type) what you want to say, optionally describe the scene, and it shows how a native would naturally say it: furigana, read aloud, a word-by-word breakdown and other ways to say it.

**Open it:** https://claude.ai/artifact/Et3LcJDnRNTK3dzCSVmqwn (a claude.ai page, so it runs on your Claude subscription; no API key). Put it in a narrow window or split view beside whatever you're doing. Works in Helium/Chrome on Mac and Windows.

This folder is the master copy of the page (`index.html`). After changing it, republish it to the same artifact (slug `70672cfd-6ebb-4eea-8b11-909c670707a9`). The page declares `sample` (Claude), `dictation` (mic → text), `tts` (Claude voice) and `ui`.

## Use

- **Scene**: e.g. "Valorant match, my teammate". Kept until you change it. You can also just say the scene in the same breath: "in a Valorant match, how would I say there's a guy behind you".
- **Auto / Casual / Polite / Keigo**: how polite the answer should be (Auto = what fits the scene).
- **Talk**: 🎙 or the mic key (default `` ` ``, change it in ⚙); `\` / the small 🎙 by Scene talks into the Scene. Each press starts that box from scratch. Press again to stop; it sends by itself. Esc stops without sending. Or type and press Enter.
- **Answer**: the Japanese with furigana, read aloud by itself (🔊 again, 🐢 slow, Copy), why it's said that way, breakdown (chunk / meaning / short note, Kotoba Mine style), literal + feel, 1–2 other ways with their own 🔊.
- **Ask about it**: follow-up on the current answer ("what if it's a stranger in ranked?"), sent with the earlier answer as context.
- **Earlier**: your last 50 answers, saved in this browser; click one to reopen it (no new request).
- ⚙: mic key, furigana on / hover / off, Claude voice or the computer's Japanese voice, speed, read aloud by itself, send when the mic stops.
- The dot by the title: green = Claude connected; hover for mic / voice status.

## 0.5.1: notes say what the main word is

A breakdown chunk that is a word plus grammar now has a note that starts with the main word and its meaning (切る = to cut; スタートを切る = to make a start), then what the grammar adds.

## 0.5.0: explains grammar the Cure Dolly way

The tutor's breakdown explains grammar in Cure Dolly's "Organic Japanese" style (see GRAMMAR-STYLE.md), and each ▸ Pattern links its Cure Dolly lesson video.

## 0.4.0 — richer breakdown for grammar chunks

- His format (agreed in the "Speed up AI breakdowns" thread, same for every Kotoba tool): short words keep the one-line row; a chunk whose grammar is the hard part (e.g. 話してもらえますか) also gets two folded sections:
  - ▸ **Parts**: each piece = dictionary form (meaning), form name; plus "Literally: …".
  - ▸ **Pattern: 〜てもらえますか**: what it does, politer / casual variants, how it differs from a similar form, one example with furigana.
- This loosens the old "no grammar lessons" rule, only for those chunks. Anki cards get the pattern in the chunk note (parts/pattern are passed along to Kotoba Mine too).

## 0.3.2 — you can see it working on a new line

- The moment a line is sent (mic stopped or Teach me), the old answer is replaced by a "thinking" card: what you said, pulsing placeholder lines and "Finding the natural Japanese…"; the 🎙 button glows amber until the sentence arrives. Any old audio stops. (His ask: before, the old answer stayed and nothing seemed to happen.)

## 0.3.1 — each mic press starts from scratch

- Pressing `` ` `` (or 🎙) clears what you say before listening; `\` (or the Scene 🎙) clears the Scene the same way. No separate clear key needed (his ask).

## 0.3.0 — faster: sentence first, details after

- Two steps: a fast model gives just the sentence (furigana + English), shown and spoken right away; then a stronger model adds why / breakdown / other ways ("Adding the breakdown…"). If it finds the fast sentence wrong or unnatural it swaps in a better one, marked "refined" (not re-spoken).
- ⚙ Speed: Fastest (quick + quick), Balanced (quick + default, default), Best (default + complex, slower). Follow-ups use the details model in one step.
- You can send the next line while the details are still coming; late answers for an older line are dropped.

## 0.2.1 — Claude voice only for auto-read, furigana in the breakdown

- Auto-read plays ONLY the Claude voice (his rule). If it can't play, it stays quiet; it never falls back to the computer voice, and the computer voice never plays on top of it. 🔊 taps fall back to the computer voice only where there is no Claude voice at all (e.g. some phones).
- Breakdown chunks get furigana, taken from the sentence's own readings.
- The tutor talks to Claude by itself; it does not need the Kotoba Mine companion artifact.

## 0.2.0 — scene mic key, voice reads the furigana, names list, Kotoba Manga dictionary

- **Two mic keys**: `` ` `` (what to say, sends when you stop) and `\` (adds what you say to the Scene, sends nothing). Small 🎙 by Scene does the same. Both keys change in ⚙; picking a key the other one uses swaps them.
- **Voice reads the furigana**: 🔊 / auto-read speak the readings shown (すいのそら), so the voice can't misread kanji (it said みず for 水 before).
- **Names & titles** (⚙): one per line, e.g. `終ノ空 = Tsui no Sora (visual novel)`; sent with every request so they're always spelled right. Claude is also told the mic garbles romaji names, to match them to real titles and say when it isn't sure.
- **Computer voice** picker (⚙): your Mac's Japanese voices, best first. Download Kyoko (Premium) / Otoya (Enhanced): System Settings → Accessibility → Spoken Content → System voice → Manage Voices → Japanese.
- **Pop-up dictionary + ＋ Anki** come from Kotoba Manga 1.15 (hover any word in the sentence, the other ways or the breakdown). The page marks its Japanese `[data-kt-ja]` and keeps sentence/English/breakdown in `#ktData` for it.
- Tested: `test/run.js` (scene key, key swap, spoken kana, Kotoba Manga hooks) and `kotoba-manga/test/tutor.js`.

## 0.1.1 — 🔊 on phones

- If the Claude voice isn't available or fails (e.g. on a phone), 🔊 now plays the device's Japanese voice. Before, iPhone blocked that backup because it started a moment after the tap; the tap now unlocks it first.
- When sound fails, the status line says why ("Claude voice: … · using device voice", "No Japanese voice on this device") instead of staying silent.
- Tip for iPhone: turn off silent mode; web speech is muted there.
- Tested with a stub voice that fails (`test/run.js`); not tested on a real phone.

## 0.1.0 — first version (2026-12-15)

- Everything above.
- Tested (`node kotoba-tutor/test/run.js`) with a stub Claude: mic key → text → answer, furigana, breakdown, alternatives, auto-read + slow, follow-up context, history, settings, reload, no sideways spill at 420/720 px, light + dark, and the no-Claude message.
- Not tested yet: real Claude answers, the real mic and the Claude voice speaking Japanese (only work on claude.ai).
- Mic key only works while the page has focus. A Mac-wide hotkey needs the page installed as a desktop app from the Claude app; next step.
- Pop-up dictionary and Add to Anki: done in 0.2.0 via Kotoba Manga.
