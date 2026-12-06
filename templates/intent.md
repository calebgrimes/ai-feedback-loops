# Intent: {{APP_NAME}}
Status: draft.
Written {{DATE}}.

## Purpose
{{APP_PURPOSE}}

## Audience
{{APP_USERS}}

## In scope
<!-- artifact -->
- One Claude artifact with the `desktop` capability. The person installs it from the Claude desktop app ("Install as app"). It gets its own window and Dock icon.
<!-- /artifact -->
<!-- mac -->
- A Mac app of its own (Electron, in `electron/`). It opens `index.html` from this folder and reloads when that file changes. No claude.ai page and no publish.
<!-- /mac -->
- What it shows: {{APP_DATA}}
<!-- artifact -->
- Source: `index.html` in this folder. The published artifact is the app. The link is in README.md.
- Built-in feedback: Point and comment, a comment queue, right-click "Change this app…", and artifact comments. Each one goes to ONE Claude Code change worker that edits this folder.
<!-- /artifact -->
<!-- mac -->
- Source: `index.html` in this folder. The Mac app runs it directly.
- Built-in feedback: Point and comment, a comment queue, and right-click "Change this app…". Each one goes to ONE Claude Code change worker that edits this folder.
<!-- /mac -->
- Claude asks: the worker asks short questions in the app (`tools/ask.py`), and points at the part with a dashed outline.
- What's new: a tour after each change, with a blue ring and Claude's arrow. ⚙ › What's new lists what the person has not seen yet.

## Out of scope (until the person says yes)
- Any cloud service, paid API, or account other than Claude.
- Private data inside the published page. The app reads data at run time on this computer.
- (Add more lines here. A worker asks before it builds anything on this list.)

## Constraints
- State marks have a shape and a word first; color is the third signal. Blue means good, orange means bad. Never red with green.
- One change worker at a time, named "{{APP_NAME}} change".

## How we will know it works
- `python3 verify.py --selftest`: 0 FAIL. Each page check is proven to fail on a broken page.
- `node qa/clicks.mjs`: the feedback controls, with the fake desktop layer. 0 FAIL.
- `python3 qa/build_preview.py`, then screenshots at desktop and phone width, light and dark (`node qa/desk.mjs --hash dark shot=/tmp/dark.png`).
<!-- mac -->
- `python3 qa/mac_app.py`: the real Mac app with a temp HOME (needs `npm install` in electron/ and Python with Playwright). 0 FAIL.
<!-- /mac -->
<!-- artifact -->
- The person installs the app and clicks Allow themselves. A worker never clicks a permission dialog.
<!-- /artifact -->

## Open questions
- (none yet)

## Change log
- {{DATE}}: written (draft), scaffold from ai-feedback-loops.
