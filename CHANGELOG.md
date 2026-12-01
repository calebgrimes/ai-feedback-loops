# Changelog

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
