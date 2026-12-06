# Example: an artifact desktop app

A sample set in protocol form for a kit app (`templates/index.html`, `skills/feedback-controls/SKILL.md`, `skills/app-change-worker/SKILL.md`). The app name and the text are samples.

## What the surface stores today
- **Notes:** in `localStorage`, as `{text, where, pins, sels, size, at}`. There is no note id: the list order is the number. A sent note moves to `sent` with `b`, `done0`, and `no`.
- **Asks:** `<app folder>/ask/<id>.json` from `tools/ask.py`: `{id, text, point, choices, demo, request, created}`. The app adds `answer` and `answeredAt`.
- **Done:** rows in `changes.md` with the status words QUEUED, WORKING, NEEDS YOU, DONE, DROPPED.
- **What's new:** `WHATS_NEW` entries in `index.html` (`{v, name, date, items: [{sel, title, text, demo}]}`).

## How it maps
| Protocol field | Today |
|---|---|
| note.id | none today. This example uses `at`, which is unique per note. |
| note.created | `at` |
| part.selector | the `sels` entry |
| part.name | `humanName` of the element |
| part.location | `index.html` (the app has one page) |
| part.box | NOT stored today. The app reads `getBoundingClientRect` at point time and keeps only the pin point. |
| note.status | `waiting` = in `queue`; `sent` = in `sent`; the rest from the `changes.md` row (NEEDS YOU counts as `working`) |
| ask.timeout | the worker's `--wait 540` |
| ask.note | `request` (a row number) today |

## Where it differs from the protocol
- Delivery is push, as in the website.
- When a question times out, the app worker sets the row to NEEDS YOU and reads the answer later. The website worker assumes an answer. The protocol picks the website's form: assume, record it in `note.assumed`, and go on.
- The DONE stamp is matched by a count of DONE rows, not by note id.
- No state file. The worker stays in one session.
