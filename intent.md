# Intent: ai-feedback-loops (the plugin)
Status: draft.
Written 2026-12-06.

## Purpose
A feedback loop for any surface. A person points at a part, leaves a note, and an AI worker changes it, asks on the same screen, and marks it done.

## Audience
People who build an app, a website, or a screen with an AI worker, and the AI workers themselves.

## In scope
- The page templates for an app and for Site Review, with Point and comment.
- The protocol, the surface contract, and the conformance checks.
- The MCP server, the doorbell, and the scaffold and review scripts.
- The skills and commands that make an app or a review page and that guide the worker.
- The intent system (the `intent` skill and the intent board), so each project stays in scope.

## Out of scope (until the person says yes)
- A hosted service, an account, or a paid API.
- Private data in a published page or in this repo.
- A second worker on the same surface at the same time.

## Constraints
- Python standard library only for scripts. Node only for the click tests.
- Each status has a shape and a word first. Color is the third signal. Blue means good, orange means bad. Never red with green.
- Each new check is proven able to fail.
- Docs use short sentences. This repo is public: no private names or paths.

## How we will know it works
- `node templates/qa/clicks.mjs` and `node scripts/site_clicks.mjs`: 0 FAIL.
- `python3 scripts/site_review.py --selftest`, `python3 scripts/intents.py --selftest`, `python3 scripts/doorbell.py --selftest`: 0 FAIL.
- `python3 mcp/selftest.py` and `--break`, `python3 protocol/conformance.py --selftest` and `--examples`: all pass.
- `python3 scripts/intents.py --check`: PASS.

## Open questions
- The owner has not yet accepted this root intent. Ask in the app or in chat.

## Change log
- 2026-12-06: written (draft) from README.md.
