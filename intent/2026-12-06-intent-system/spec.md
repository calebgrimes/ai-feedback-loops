# Spec: Build the intent.md system into the plugin
From: intent.md (accepted by the owner, 2026-12-06). Status: ready for the owner's go.

## Requirements
- R1. A skill `skills/intent/` has `SKILL.md`, `template.md`, `change-template.md`, `spec-template.md`, and `plan-template.md`.
- R2. `scripts/intents.py` lists the intent files of a project or a parent folder. It has `--all`, `--check`, and `--selftest`. The check fails on a missing status and on an open intent that is 14 days old. It uses only the standard library.
- R3. The skills `app-change-worker` and `site-review` tell the worker to read `intent.md` before a change, and to follow the three-way scope check: build, ask ONE question in the app, or write a change intent, spec, and plan and ask for the go.
- R4. The worker asks in the app with the choices "Add it to the scope", "Do it once, keep scope", and "Skip it". On "Add it to the scope", it writes a dated line in the Change log.
- R5. Before release, a separate reviewer agent reads the diff against the spec, where the agent can start one. The builder never reviews its own work.
- R6. `scripts/site_review.py make` writes a draft `intent.md` (Status: draft) into a new review folder, and never changes an existing one. `--selftest` proves both.
- R7. The skill `new-artifact-app` and `templates/intent.md` give a new app a draft `intent.md`, and the skill asks the owner in the app to accept it the first time.
- R8. `protocol/README.md` has a Scope section: where `intent.md` sits in the stages, and the role map. `protocol/surface-contract.md` says the worker MUST read `intent.md` before a change when it exists.
- R9. The briefs say "Read intent.md first; out-of-scope or big changes ask in the app before building." in both page templates, in `doorbell.py`, and in the MCP server instructions.
- R10. `read_state` returns the Status and title of `intent.md` when the project has one. `mcp/selftest.py` has a row for it, and `--break` shows the row fail.
- R11. The README has a "Scope (intent.md)" section.
- R12. The version is 0.13.0 in `plugin.json`, `marketplace.json`, `KIT_VERSION`, and `site_clicks.mjs`, with a CHANGELOG entry.

## Design
- The skill holds the rules once. The worker skills and the briefs point at it.
- The board skips worktree copies and template files with `{{placeholders}}`.
- The draft intent is built from the skill's `template.md` by `intents.draft_root`.

## How each constraint in the intent is met
| Constraint | Met by |
|---|---|
| No gate for a small in-scope note | R3: "in scope and small: build it" |
| Only the owner accepts | R3, R4, R7: the answer in the app is the owner's word; the skill says so |
| Public repo, no private names | A text scan of the diff before commit |
| Standard library only | R2, R6, R10 use no other package |

## Open questions from the intent
None.

## Areas of concern
1. The review folder holds the Site Review `intent.md`, not the work folder, so a plain static site does not publish it. Owner: the owner.
2. A worker that cannot start a sub-agent cannot do the separate review. The skill tells it to say so in the ledger.
