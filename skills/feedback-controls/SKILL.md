---
name: feedback-controls
description: Add or repair the built-in feedback loop in an existing artifact desktop app or kit Mac app - "Point and comment" (click any element, type a note), a saved comment queue (Add to queue / Send queue), right-click "Change this app…", the artifact comments hook (onSendToClaude), ONE reusable Claude Code change worker, a "Requests" popup that reads changes.md, the "Claude asks" card (questions from the worker, with an outline on the part), Claude's arrow (#claude-cursor), the What's new tour (ring, nav bar, demos, catch-up list, Guide), and, on request, the Mac app shell and Connect Claude. Use when someone says "add feedback controls", "let me point at the app to change it", "add Claude asks", "add the What's new tour", "make it a Mac app", "the Send queue button does nothing", "comments don't reach Claude Code", or runs /artifact-app-kit:feedback. NOT for a new app from nothing (use new-artifact-app), NOT for doing a change request itself (use app-change-worker), and NOT for pages that are not installed as desktop apps.
---

# Feedback controls

The feedback loop lets the person change their app from inside it. Every path ends at ONE Claude Code background session, named "<App name> change", that edits the app folder by the ledger rules. The worker asks its questions inside the app, and the person learns about each change from a What's new tour.

The reference code is in `${CLAUDE_PLUGIN_ROOT}/templates/index.html`: the script between the markers `---- feedback: start ----` and `---- feedback: end ----`, the section "What's new tour, catch-up list, and Guide", and the HTML for `#pointBtn`, `#reqBtn`, `#qSend`, `#qBtn`, `#askBtn`, `#qPop`, `#reqPop`, `#pop`, `#hl`, `#chgDlg`, `#askPanel`, `#cnPanel`, the `#gd*` tour parts, and `#claude-cursor`.

## What each part does
| Part | What the person does | What the page does |
|---|---|---|
| Point and comment | Clicks the button, clicks a part, writes a note | Adds `{text, where}` to the saved queue and drops a numbered pin |
| Send queue (N) | Clicks it | Sends every queued note as ONE "Batch of N change requests" |
| ✎ | Clicks it | Lists the queue, with ✕ remove and Clear queue |
| Right-click > Change this app… | Writes a change | Send now, or Add to queue |
| Artifact comment > Send to Claude | Writes a comment in the artifact's composer | `onSendToClaude` sends it to the change worker and answers `{handled: true}`; on failure it answers `{handled: false}`, so the comment goes to Claude the normal way |
| Requests | Clicks it | Reads `changes.md` from the app folder and lists the Rows table, each with a shape and a word |
| ◆ Questions (Claude asks) | Answers with a button or a few words; Q opens and closes the card | Reads `<app>/ask/*.json` every second, opens the card at the bottom left, outlines the `point` part (dashed orange, blue label), counts open questions on a badge, groups them by request row, and writes the answer into the same file (a temp file, then a rename) |
| Claude's arrow | Watches it | `#claude-cursor` is one overlay arrow, not the real mouse. The tour and `tools/app_drive.py cursor` move it |
| What's new | Opens the app after an update, or ⚙ › What's new | One tour engine: a fixed nav bar (version · step · title, ‹ › Close; ← → Esc), a blue ring that dims the rest, a card beside the part, a glide-and-ripple demo that presses nothing, Show it for hidden parts (`GD_NEED`), the catch-up list (unseen count on ⚙, Play all unseen, Mark all as seen), the Guide (?), and reduced-motion support |
| Connect Claude (Mac app, optional) | ⚙ › Connect Claude…, then turns on Allow changes | Shows the setup line for `tools/mcp_server.py` and the last calls. Allow changes starts off |

## How the worker is started or reused
1. Find the CLI: `~/.local/bin/claude`, `/opt/homebrew/bin/claude`, `/usr/local/bin/claude`, then `zsh -lic 'command -v claude'`. The app's PATH often lacks it.
2. Run `claude agents --json` and look for a live session with the exact name `<App name> change` (not stopped, not failed).
3. If one runs: read `~/.claude/sessions/<pid>.json`. If its status is `waiting`, do not type into it (Enter would pick a menu choice). Keep the queue and tell the person to answer it with `claude attach <id>`.
4. If one runs and does not wait: open a short `claude attach <id>` terminal (`D.pty.spawn`), wait until its screen draws, write the request as a bracketed paste with Esc removed (`"\x1b[200~" + text + "\x1b[201~"`), wait 300 ms, write `"\r"`, then close the terminal.
5. If none runs: `claude --bg -n "<App name> change" "<brief>"` with the app folder as the working folder. Read the id from `claude attach <id>` in the output. Show the full error text if it fails. The usual one is "Workspace not trusted": the person must run `claude` once in the app folder.
6. Clear the queue only after a send worked, and only the items that went.

Because the worker asks with `tools/ask.py` and not in its terminal, it seldom waits on a terminal question, so later notes still reach it.

## Steps to add or repair
1. Read the app's `index.html`, `intent.md`, and `changes.md`. If `changes.md` does not exist, copy `${CLAUDE_PLUGIN_ROOT}/templates/changes.md` and fill the app's name.
2. Copy the feedback block and its HTML from the template. Keep the app's own code. Set `APP_NAME`, `APP_DIR`, and `KEY` at the top of the script.
3. Check that the manifest tag lists `"full-access"` and that the page reaches the desktop API with `claude.use("desktop")`.
4. Call `setupFeedback()` after full access is granted, not on load.
5. Make sure the brief in `changeBrief(text, where, mac)` holds the ledger rules: one worker edits the page at a time; a WHATS_NEW entry with a demo for every visible change; `verify.py --selftest` 0 FAIL; questions in the app with `tools/ask.py`, one at a time, 10 to 20 words, `--point` for a part. For the artifact: merge main and read the live artifact before publishing, and batch changes into one publish. For the Mac app: do not publish.
6. Add a `WHATS_NEW` entry, with a `demo`, that explains the new controls.
7. If the app has no `verify.py`, `qa/`, or `tools/ask.py`, copy them from the templates and fill `{{APP_NAME}}`, `{{APP_DIR}}`, `{{APP_SLUG}}` (see the verify-artifact-app skill). Then run `python3 verify.py --selftest` and `node qa/clicks.mjs`. Both must show 0 FAIL.
8. Artifact: publish once to the same link, with `{"desktop": {}, "comments": {"composer_only": true}}` if the artifact lacks `comments`; otherwise omit capabilities. Mac app: nothing to publish.

## Add the 0.2 parts to an app made with kit 0.1
1. From the template `index.html`, copy the CSS for `.winb`, `.badge`, `#askPanel` and `.ask*`, `#claude-cursor`, `#gd*`, `body.touring`, the reduced-motion block, and `#cnPanel`.
2. Copy the markup for `#winBtns`, `#askBtn`, `#gdBadge`, the Settings links (`#tourBtn`, `#guideBtn`, `#cnBtn`), `#askPanel`, `#cnPanel`, and the tour block (`#gdRing` to `#claude-cursor`).
3. Copy the script sections "What's new tour, catch-up list, and Guide", "Claude asks", "Connect Claude", `setupWindowButtons`, and the new `boot()` and `startApp()`.
4. Remove the old tour (`#tour`, `#tourArrow`, `showTour`, `placeTour`, `maybeTour`).
5. Turn each old `WHATS_NEW` entry into `{ v, name, date, items }`. Items keep `sel`, `title`, `text`. Seen state carries over: the old saved version number marks those items as seen.
6. Copy `tools/ask.py` and fill its placeholders. Add `ask/` to `.gitignore`.
7. Run the checks. Both must show 0 FAIL.

## Turn an artifact app into a Mac app
Do this only when the person asks for it.
1. Copy `electron/`, `tools/app_drive.py`, and `qa/mac_app.py` from the templates.
2. Fill `{{APP_NAME}}`, `{{APP_DIR}}`, `{{APP_SLUG}}`, and `{{DEBUG_PORT}}` (a free port from 9400 to 9899).
3. For Connect Claude, also copy `tools/mcp_server.py`.
4. Add `electron/node_modules/` and `.connect.json` to `.gitignore`.
5. Follow Step 5b of the new-artifact-app skill.

The page needs no change. It finds `window.claude.isMacApp` and switches its brief and its window buttons by itself.

## Rules
- Build every element with text only (`textContent`). Never `innerHTML`.
- Ask for permissions only from a click. Never click a permission dialog for the person.
- A rejected comment write is not proof that nothing was written. Do not retry in a loop.
- Do not start a second change worker while one runs.
- A tour demo only moves Claude's arrow. It never clicks, types, or changes data.
- Connect Claude: keep Allow changes off by default. Keep the channel on 127.0.0.1, with its token check and the refusal of web pages. Never let the app edit a Claude config file.

## NOT for
- A new app: use new-artifact-app.
- Doing the change a note asks for: that is the change worker's job (app-change-worker).
- A page that is not installed as an app: there is no desktop API there, so the worker cannot start.
