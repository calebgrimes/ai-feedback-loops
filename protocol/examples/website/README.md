# Example: a website (Site Review)

A sample set in protocol form for the Site Review page (`templates/site-review/review.html`, `scripts/site_review.py`, `skills/site-review/SKILL.md`). The text and names are samples.

## What the surface stores today
- **Notes:** in the page's `localStorage`, as `{no, text, where, page, pins, sels, parts, size, at}`. With full access the page also saves them to `<work folder>/.kit/notes.json` (`notes.json` here is a sample of that file: `{surface, updated, notes}`). `where` is the "Pointed at" text, for example `<h2#team.big> "Team"`. `pins` are `[x, y]` points in the page. `sels` are short CSS selectors. A sent note moves to a second list (`sent`) and keeps `b` (the send time) and `done0` (the DONE count at the send).
- **Asks:** one file per question in `<review folder>/ask/<id>.json`: `{id, text, point, choices, demo, request, created}`. The page adds `answer` and `answeredAt`.
- **Done:** rows in `changes.md` (`| # | Request | Status | Where |`). The status text is `WORKING`, then `DONE <commit>` or `DONE (assumed: ...)`.
- **Meta:** tool notes in `localStorage` and in `<review folder>/kit-notes.md`, as `[Part: ...] [State: ...] text`.

## What the worker adds
`collect_notes` adds an optional `history` to each note it returns: the earlier notes on the same part (same part id or selector), newest first, at most 5, as `{id, text, status}`. The page does not write it. See the Grow stage in `protocol/README.md`.

## How it maps
| Protocol field | Today |
|---|---|
| note.id | `no` (the note number), as a string |
| note.created | `at` |
| note.parts[] | one part for each entry of `sels` |
| part.selector | the `sels` entry |
| part.name | `humanName` of the element (the page shows it in the box header) |
| part.location | `page`, as a path (`/about/`) |
| part.box | `getBoundingClientRect` in the frame at point time, cut to the frame (0.10). |
| part.box.viewport | the size of the review frame (0.10). |
| note.status | `waiting` = in `queue`; `sent` = in `sent` with no DONE; `working` / `done` / `dropped` = the `changes.md` row status |
| note.commit, note.assumed | parsed from the row's status text |
| ask.answered_at | `answeredAt` |
| ask.note | `request` (a row number) today; the protocol uses the note id |
| ask.part | `point` is text today; the protocol stores the full part |
| ask.timeout | the brief's `--wait 540` |

## Where it differs from the protocol
- Delivery is both: the page still puts the note text into the worker's brief (push), and with full access it saves `.kit/notes.json`, so `collect_notes` can pull it (0.10). The server records what it handed out in `.kit/collected.json`.
- The DONE stamp is matched by a count of DONE rows, not by note id.
- No What's new tour.
- No state file. The worker stays in one session.
