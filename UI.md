# UI rules (all extensions)

Every change to any extension in this repo follows these. If a new feature can't, ask the owner first.
Each rule says where it came from, so nobody "fixes" it back.

## Dialogs / modals
- ✕ in the top-right corner, Esc, or a click outside closes it. Kotoba Mine adds the ✕ to every `<dialog>` automatically (player.js, "every dialog behaves the same").
- No lone **Close** / **Done** buttons. A button row only exists for real actions: **Cancel** + one primary verb ("Save", "Make cards", "Export").
- If you typed or changed something, closing asks first: Keep editing / Discard / Save. (Settings has its own version of this.)
- One scroll area per dialog.
- Dialogs can be dragged by their title (double-click the title puts it back).
- Closing a dialog never stops work it started: long jobs keep running in the background with a status card (bottom left, `js/jobs.js` in Kotoba Mine: progress, Show, Stop, foldable into a "N running" pill). Any new long task (download, export, AI batch) must use `Jobs.start`.
- Lists of checkboxes support shift-click to tick or untick a range (add `data-multi` to the list).
  _Why: owner's ask, 2026-12-05 and 2026-12-08 ("it doesn't need that close button")._

## Screen
- No how-to badges or tooltips sitting on the video or page. Hotkeys are listed in the hotkey editor (?) instead.
- Every option reachable from a right-click menu is also in Settings. Options never live in only one place.
- Subtitles sit on top of the video controls (z-index) and never move by themselves when the controls show; you drag them aside (no "hide controls" button). While you drag them, the controls are hidden. _Why: owner's ask, 2027-01-02, they landed somewhere else than where they were dropped._
- The timeline only reacts to a mouse move of 6 px or more from where it rested, never to a twitch or a page change under a still mouse. _Why: owner's report, 2027-01-01._
- The ⋮⋮ handle that moves the subtitles shows only while the timeline shows, never by itself. _Why: owner's ask, 2027-01-01, clutter._
- Hotkeys are Shift+letter by default, and every action takes two key combinations (Kotoba Web `lib/hotkeys.js`, edited in the popup). New hotkeys go in that list, never hard-coded. _Why: owner's ask, 2026-12-16._
- A pop-up (dictionary card) never covers an open breakdown or the panel it came from: it goes beside it. Breakdown panels can be dragged and stay put until closed; a click outside closes them. _Why: owner's ask, 2026-12-16._
- The word pop-up stays while the mouse is on the word or the pop-up, and closes by itself once it has been off both for a moment (Kotoba Mine: 1.5 s, changeable; "only when you click" is a setting). _Why: owner's ask, 2027-01-02._
- Quick translation (V / Shift+V) is the light version of the breakdown: only the English, in a small box beside the line, nothing else in it. _Why: owner's ask, 2027-01-02._
- A line's English never stays on screen unasked: V shows it once, Shift+V (Kotoba Mine) shows it whenever a line is hovered, inside the word pop-up. Modes that stop on a word (prime + i+1, Shift+M) open its pop-up by themselves. _Why: owner's ask, 2027-01-01._
- Short banners (toasts: card made, errors) show at the top middle of the video in Kotoba Mine, never in a corner. _Why: owner's ask, 2026-12-23, the bottom right was easy to miss._
- Keep the top bar slim: new things go into an existing menu before they get a new button.
  _Why: his asks in Kotoba Mine 0.15.1, 0.16.4, 0.17.1, 0.20.1._

## Words and labels
- Short, plain labels; verbs on buttons. Status in a few words ("✓ 28 files · ep 1–28"), no paragraphs on screen.
- Word audio only plays when you click 🔊 or press R, never on hover.

## Network
- Don't spam other people's APIs. Download a list once and search it locally; cache answers (a day is fine);
  never send a request per keystroke; fetch details only when he opens something.
  _Why: owner's ask, 2026-12-08, about Jimaku._

## Before saying it's done
- Add or update a Playwright test in `<extension>/test/` and run it. Note in the extension's README what changed and what couldn't be tested.
- **Look at it.** A test that checks numbers only proves the rule you wrote, not that it looks right (a card pushed to the bottom of the screen passed "doesn't cover the box"). For every UI change: screenshot each changed state, including the awkward cases (tall box, narrow window, split view, letterboxed video, 4K), put them on one contact sheet (`kotoba-manga/test/sheet.js`), open the sheet and look before opening a PR; fix what looks off.
- Layout rules are tests too: a pop-up opens next to what you pointed at, never covers it, stays fully on screen, and nothing spills out of it or needs scrolling when there's room. Kotoba Manga checks these in `test/layout.js` (contact sheet `sheet_layout.png`); add a case for every layout the owner reports a problem in.
  _Why: owner's ask, 2026-12-14._
- **Nothing overlaps.** No text or control may sit on top of another one (text running under buttons, a search box under the dialog ✕). Rows with text + buttons wrap the buttons onto their own line when there's no room. Kotoba Mine's `test/uiaudit.js` measures every visible text line and control in every panel and dialog at 720p, 1080p, 4K-zoomed and 4K and fails on any overlap; `test/tracker.js` does the same for the tracker page (desktop + phone). Add every new panel or dialog to the audit.
  _Why: owner's ask, 2026-12-14 (status panel "Companion tab connected" under the buttons)._
- The transcript always highlights one line, just as strongly while nobody is talking: the line playing, else the last one; with a filter on, the nearest line shown before it. _Why: owner's ask, 2026-12-26._
- The picked row (blue) is shared by every side tab: picking a line or word in one tab picks it in the others (`S.pick`, `applyPick`).
- Buttons that sit in a column of rows (e.g. Download / Choose .zip) share one fixed width; icon buttons in a row are the same square size and centered.
- A mode that changes playback (like S, stop at every line end) shows a small, subtle status dot while it's on, never a text badge, and Settings can hide it. _Why: owner's ask, 2026-12-09._ Exceptions: pause on Mine filters (Shift+M) has no dot (_owner's ask, 2026-12-24_); skip silence (Z) has no dot either, it says what it's doing in a box while the video is paused and for 2 s after a jump. _Why: owner's ask, 2026-12-23._
- Dialogs keep one size and place while you switch tabs inside them (no growing, shrinking or jumping). A dragged dialog's title bar must always stay fully inside the window, so it can always be grabbed again (double-click the title resets it). Settings stays fully inside the window and its title stays showing while it scrolls, so it is never out of view. _Why: owner's ask, 2026-12-19, Settings got stuck at the bottom._
- Nothing may spill out of its box or get cut off at any panel/window width: rows wrap to a second line, the side-panel tab row scrolls sideways (open tab kept in view), long labels shorten (e.g. Sync → ⟳ when narrow). Kotoba Mine checks this in `test/sideoverflow.js`; extend it when adding a panel. _Why: owner's ask, 2026-12-13._
- It must look right at 1280×720, 1920×1080 (also 4K zoomed to 1080p size) and 3840×2160, and stay usable at 1024×600. Words that don't fit their button/tab/heading shrink (minimum 9 px), then wrap; never spill. A lone control in a two-column row spans the row. Kotoba Mine checks every panel, Settings tab, menu and dialog in `test/uiaudit.js`; add new dialogs to it. _Why: owner's ask, 2026-12-13._
