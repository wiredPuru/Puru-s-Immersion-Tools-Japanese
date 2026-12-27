# Coding Standards

> What the code in this repo does. `CLAUDE.md`, `UI.md` and `GRAMMAR-STYLE.md` win if they disagree with this file.

## JavaScript

- Plain JavaScript in classic scripts. No TypeScript, modules, framework, bundler or runtime npm packages.
- Kotoba Mine: each `extension/js/*.js` file is an IIFE that defines one global (`const Tracker = (() => { ... })()`).
  `player.js` holds the app logic, in sections marked `// ---------- name ----------`. Keep those markers: they are its table of contents.
- `const` / `let`, `async` / `await`, short names, compact lines. Match the file you are in; don't reformat it.
- Third-party code goes in `extension/lib/`, bundled, never loaded from the network.

## Extensions

- Manifest V3. The background is a service worker that can stop at any time: use alarms for anything that repeats, and keep state in storage.
- No DOM in the background; code shared with it must work without one.
- Kotoba Mine has no manifest key, so its load path must never change. Kotoba Web and Kotoba Everywhere have fixed keys; don't touch them.
- Other extensions reach Kotoba Mine only through `kotoba-mine/extension/js/external.js`.
- Never open pinned tabs.
- Ask for a new permission only when a feature needs it, and say so in the README.

## Saved data

- Settings are one `settings` object in `chrome.storage.local`, with defaults in `DEFAULTS` (player.js).
- Big data goes in IndexedDB. Never drop or rename a key or store without moving the old data.
- List new keys in `kotoba-mine/ARCHITECTURE.md`.

## Shared copies

- `kotoba-mine/extension/js/curedolly.js` is the master; run `node tools/sync-curedolly.js` after editing it.
- `kotoba-mine/extension/js/english.js` is a copy of `kotoba-everywhere/extension/lib/english.js`.

## Errors

- Tell the user what failed and what to do, in one short line (a toast or the status panel).
- An empty `catch` is fine only where failing doesn't matter, such as a tab that is already gone.

## Every change

- Bump that extension's `manifest.json` version and add a section to its README.
- Update `kotoba-mine/ARCHITECTURE.md` for a new file, storage key or flow.
- UI change: take screenshots of the changed states and look at them (UI.md, "Before saying it's done").

## Testing

Tests are Playwright scripts in `<extension>/test/` that print `PASS` / `FAIL` lines; commands are in `AGENTS.md`.

- Add or extend a test for each change, and run the ones it affects. The whole Kotoba Mine suite runs only when needed.
- Anki, the companion page, Migaku, YouTube and other sites are mocked. Say in the README what couldn't be tested for real.
- There is no single `Verify` command and no CI.

## Comments

Write code that explains itself; comment only what the code cannot say.
Over-commenting is a common AI tell, so resist it.

- Comment the **why**, not the **what**. Delete any comment that restates the code.
- No step-by-step narration of obvious code. Section markers in `player.js` and a test's opening comment stay.
- A comment earns its place only when it captures something the code can't: a
  non-obvious decision, a gotcha or workaround, why a value is what it is, or a
  link to a spec or issue.
- Prefer self-documenting names and small functions over explanatory comments.
- Keep doc comments minimal: a one-line purpose on an exported type or function is
  plenty; don't write JSDoc that just repeats the signature.
- When the owner asked for a behaviour, say so with the version (`// 0.63.1, his ask: never pinned`), so nobody undoes it.
- When in doubt, leave the comment out.

## Writing

- No em dashes (U+2014) in generated content: docs, comments, commit messages,
  READMEs, specs. They read as AI-generated.
- Use a hyphen for `term - description` separators; rephrase prose with commas,
  parentheses, or a colon. Avoid en dashes and the ellipsis character too.
