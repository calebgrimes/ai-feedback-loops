# Changelog

## 0.4.1 (2026-12-03)
Two fixes from the end-to-end test.

- **Every note is sized before it goes.** A note added before full access now gets its small or large mark before the send, in the app and in Site Review. Before, the first batch went with no marks.
- **Site Review reads the site from your Mac.** With full access, the page loads each page, its CSS, images, and fonts from the site folder, and reloads when a file or `changes.md` changes. The worker no longer republishes after each batch, because a new version turns full access off and stopped the auto-send. It republishes only when you ask.
- **Known limit:** the app template still publishes a new version for each change, so after a change click the chip once to send.

## 0.4.0 (2026-12-03)
One Send button. Your notes go by themselves, and Claude asks before a large change. Both the app and the Site Review page.

- **No queue button.** The comment box and the Change dialog have one Send. The note waits in a saved list. The chip in the bar counts down, and 20 seconds after the last note every note goes to the worker as one batch. The wait stops while the list or a comment box is open.
- **The list stays yours.** Click the chip to edit a note, delete it (its pins go with it), delete all, or send now. A failed send holds the notes, shows why, and does not try again by itself. One send at a time, so the timer and a click never start two workers.
- **Size check.** A quick Haiku call (no tools, settings, or MCP servers) marks each note small or large. The batch puts large notes first, and a note marked large makes the worker ask one question in the app, with its plan, before it builds.
- **Drag select and group select.** In pointing mode, drag a frame over parts: each part gets its own select box with corner handles. Shift-click builds a group. One note for the whole group, with a pin on each part.
- **Claude asks back with a highlight and a small animation.** Claude's arrow glides from the card to the part, the outline pulses, and `ask.py --demo "dx,dy,dw,dh"` (and `demo` in `ask_user`) shows a ghost of the part that moves or grows.
- **Site Review gets the whole loop,** and Claude asks in the page: `make` copies `ask.py` into the review folder, and the page reads `ask/` after full access. Until full access, the chip asks for one click ("● Click to send").
- **Site Review fixes.** `make` prints the one-time trust step with the exact folder, and keeps `ask/` out of git. `files` never lists `changes.md`. A page with full access from an earlier visit connects at load, so the size check and Claude asks work at once.
- **Drag on a link.** While pointing, a drag that starts on a link or an image draws the frame; the native drag is off.
- **Tests.** New click tests for the timer, the stop while the list is open, Edit, Delete, the size mark, a held note, drag select, a nested part, and group select (`qa/clicks.mjs`). New page checks with breaks in `verify.py`. `desk.mjs` gets `drag`, `shiftclick`, `frame:` selectors, and `--url`. New `scripts/site_clicks.mjs` with `--break`.

## 0.3.0 (2026-12-03)
A second use of the loop: review a whole static website, not only an app.

- **Site Review.** New skill `site-review` and command `/artifact-app-kit:site-review`. A private artifact shows copies of every page of a static site in a same-origin frame, with the Page menu, Point and comment, numbered pins, the queue, Send queue to ONE worker named "<site name> change", and Requests from `changes.md`. Root links point at the copies under `site/`.
- **`scripts/site_review.py`.** `make` fills `templates/site-review/review.html` from a site folder (pages from each `index.html` and `.html` file, titles from `<title>`), and copies itself and a `README.md` into the review folder. `check` fails when a page has no file. `files` prints the publish list and skips dotfiles, `.git`, `node_modules`, `__pycache__`, and `--exclude` globs. `--selftest` proves each check can fail.

## 0.2.0 (2026-12-01)
The whole loop now runs inside the app: point, send, Claude asks, the change lands live, a tour shows it, and Requests shows ✔ DONE.

- **Claude asks.** The change worker asks short questions inside the app with `tools/ask.py` (`ask`, `answers`, `show`, `--wait`). A card opens at the bottom left with buttons or a text box. The part the question is about gets a dashed orange outline with a blue label. A badge counts open questions, Q opens and closes the card, and questions group into one thread per request. The worker brief now tells the worker to ask one 10 to 20 word question at a time, with `--point`.
- **Claude's pointer.** One overlay arrow, `#claude-cursor`. The tour moves it, and in the Mac app `tools/app_drive.py` (shot, eval, click, mark, cursor) drives it over a debug port on 127.0.0.1.
- **What's new tour.** One engine for every tour: a fixed nav bar (version · step · title, ‹ › Close, ← → Esc), a blue ring that dims the rest, a card beside the part, a glide-and-ripple demo that presses nothing, Show it for hidden parts, a catch-up list (unseen count on ⚙, Play all unseen, Mark all as seen), a Guide (?), and reduced-motion support. It replaces the 0.1 tour bubbles; the seen state of a 0.1 app carries over.
- **Mac app target.** `scaffold.py --target mac` adds `electron/`: a frameless window with its own close, minimize, and full-screen buttons, a `window.claude` desktop shim (fs, child processes, a terminal through `/usr/bin/script`, notifications), live reload when `index.html` changes, and `npm run package`. Pick it for the mic or the camera, no claude.ai, or a native window. Electron and the packager are pinned exactly.
- **Connect Claude (optional, Mac app).** `scaffold.py --connect` adds `tools/mcp_server.py` (standard library MCP over stdio) with `app_status`, `get_requests`, `show`, `ask_user`, and `app_call` for the app's own `APP_TOOLS`. The app listens on 127.0.0.1 on a random port with a random token in `.connect.json` (mode 600). Web pages and wrong tokens are refused. "Allow changes" starts off.
- **Checks.** `verify.py` has a check and a break for each new part, plus file checks for the Mac app (debug port, isolation, channel rules, pinned versions). `qa/clicks.mjs` tests the ask card and the tour. New `qa/mac_app.py` tests the real Mac app end to end with a temp HOME.

## 0.1.2
- Clean the test Chrome profile on Ctrl-C and on a kill too.

## 0.1.1
- Delete the temp Chrome profile after each test run.

## 0.1.0
- First release: the artifact app with Point and comment, the comment queue, Change this app…, Requests, and a What's new tour.
