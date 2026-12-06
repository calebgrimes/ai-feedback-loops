# Example: a website (Site Review)

A sample set in protocol form for the Site Review page (`templates/site-review/review.html`, `scripts/site_review.py`, `skills/site-review/SKILL.md`). The text and names are samples.

## What the surface stores today
- **Notes:** in the page's `localStorage`, as `{no, text, where, page, pins, sels, size, at}`. `where` is the "Pointed at" text, for example `<h2#team.big> "Team"`. `pins` are `[x, y]` points in the page. `sels` are short CSS selectors. A sent note moves to a second list (`sent`) and keeps `b` (the send time) and `done0` (the DONE count at the send).
- **Asks:** one file per question in `<review folder>/ask/<id>.json`: `{id, text, point, choices, demo, request, created}`. The page adds `answer` and `answeredAt`.
- **Done:** rows in `changes.md` (`| # | Request | Status | Where |`). The status text is `WORKING`, then `DONE <commit>` or `DONE (assumed: ...)`.
- **Meta:** tool notes in `localStorage` and in `<review folder>/kit-notes.md`, as `[Part: ...] [State: ...] text`.

## How it maps
| Protocol field | Today |
|---|---|
| note.id | `no` (the note number), as a string |
| note.created | `at` |
| note.parts[] | one part for each entry of `sels` |
| part.selector | the `sels` entry |
| part.name | `humanName` of the element (the page shows it in the box header) |
| part.location | `page`, as a path (`/about/`) |
| part.box | NOT stored today. The page knows the box at point time (`getBoundingClientRect` in the frame) and keeps only the pin point. The values here are what the page would write. |
| part.box.viewport | NOT stored today: the size of the review frame. |
| note.status | `waiting` = in `queue`; `sent` = in `sent` with no DONE; `working` / `done` / `dropped` = the `changes.md` row status |
| note.commit, note.assumed | parsed from the row's status text |
| ask.answered_at | `answeredAt` |
| ask.note | `request` (a row number) today; the protocol uses the note id |
| ask.part | `point` is text today; the protocol stores the full part |
| ask.timeout | the brief's `--wait 540` |

## Where it differs from the protocol
- Delivery is push: the page puts the note text into the worker's brief. The protocol's default is pull (see `protocol/README.md`, stage 4).
- The DONE stamp is matched by a count of DONE rows, not by note id.
- No What's new tour.
- No state file. The worker stays in one session.
