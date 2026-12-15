# Kotoba Tutor

A side-panel Japanese speaking tutor. Say (or type) what you want to say, optionally describe the scene, and it shows how a native would naturally say it: furigana, read aloud, a word-by-word breakdown and other ways to say it.

**Open it:** https://claude.ai/artifact/Et3LcJDnRNTK3dzCSVmqwn (a claude.ai page, so it runs on your Claude subscription; no API key). Put it in a narrow window or split view beside whatever you're doing. Works in Helium/Chrome on Mac and Windows.

This folder is the master copy of the page (`index.html`). After changing it, republish it to the same artifact (slug `70672cfd-6ebb-4eea-8b11-909c670707a9`). The page declares `sample` (Claude), `dictation` (mic → text), `tts` (Claude voice) and `ui`.

## Use

- **Scene**: e.g. "Valorant match, my teammate". Kept until you change it. You can also just say the scene in the same breath: "in a Valorant match, how would I say there's a guy behind you".
- **Auto / Casual / Polite / Keigo**: how polite the answer should be (Auto = what fits the scene).
- **Talk**: 🎙 or the mic key (default `` ` ``, change it in ⚙). Press again to stop; it sends by itself. Esc stops without sending. Or type and press Enter.
- **Answer**: the Japanese with furigana, read aloud by itself (🔊 again, 🐢 slow, Copy), why it's said that way, breakdown (chunk / meaning / short note, Kotoba Mine style), literal + feel, 1–2 other ways with their own 🔊.
- **Ask about it**: follow-up on the current answer ("what if it's a stranger in ranked?"), sent with the earlier answer as context.
- **Earlier**: your last 50 answers, saved in this browser; click one to reopen it (no new request).
- ⚙: mic key, furigana on / hover / off, Claude voice or the computer's Japanese voice, speed, read aloud by itself, send when the mic stops.
- The dot by the title: green = Claude connected; hover for mic / voice status.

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
- Not yet: pop-up dictionary and Add to Anki (plan: reuse Kotoba Manga inside this page).
