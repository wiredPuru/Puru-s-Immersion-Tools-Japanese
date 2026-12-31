# Verb form drill

Super simple sentences for getting verb forms into your mouth: read the English, say the Japanese out loud, check, mark it.

**Open it:** https://claude.ai/artifact/QRua7yL8wzPBnQmDqB6ivt (a claude.ai page, works on the phone too). `index.html` here is the master copy: after changing it, republish it to the same artifact (slug `bdbc700d-f448-4e2c-b279-25974cce4461`). It declares `db`, `user`, `tts` and `sample`.

- **Forms:** 4 basic, 9 or all 16, casual, polite or both. Drill a mix, the forms you miss, one verb, or one form over many verbs.
- **Marks:** Missed it comes back after 2 cards, Had to think after 5. Forms you miss come up more. Results are saved per form in the page's private database.
- **Keys:** Space shows the answer, then 1 / 2 / 3 (or Space for "Just knew it"), R hear it, B breakdown.
- **Break it down:** the core sentence, then the verb as a stem plus helpers, the Cure Dolly way (GRAMMAR-STYLE.md), with lesson links. The first line says whether the verb is ichidan or godan and how to tell. When a godan verb changes its last kana, it says which helper picked the row and shows what goes on all five rows. Fixed rules in the page, no AI call.
- **Your words:** opened in the browser with Kotoba Mine 0.65.0+, the page gets your known words and saves which ones it can use, so the phone has them too. Only known verbs and nouns are used (これ when no known noun fits). Before that it uses the built-in starter verbs.
- **Verbs that aren't built in:** "Add more of your verbs" asks Claude for 15 at a time (English and fitting nouns). The page builds the forms itself.

How the words get here: the page posts `{km: 'words'}`, Kotoba Mine's `bridge.js` asks its background (`km-drill-words`, only on claude.ai) and answers `{km: 'words-res', known}`.

Test: `node kotoba-drill/test/run.js` (real Kotoba Mine; Claude, the voice and the database are stand-ins).
