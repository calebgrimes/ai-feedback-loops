# Intent: ai-feedback-loops (the plugin)
Status: accepted.
Written 2026-12-06.

## Purpose
A feedback loop for any surface and any AI agent. A person points at a part, leaves a note, and an AI worker changes it, asks on the same screen, and marks it done. The worker can be Claude, Codex, Gemini, or another agent.

The loop also grows. When the worker lacks the words, skills, or tools for a request, it asks to research them. It saves what it learns in a local library. Each later round starts from more than the last one. A simple note goes in; a lot of work happens in the background.

## Audience
People who build an app, a website, or a screen with an AI worker, and the AI workers themselves.

## In scope
- The page templates for an app and for Site Review, with Point and comment.
- The protocol, the surface contract, and the conformance checks.
- The MCP server, the doorbell, and the scaffold and review scripts.
- The skills and commands that make an app or a review page and that guide the worker.
- The intent system (the `intent` skill and the intent board), so each project stays in scope.
- The Grow stage and the local library (`.kit/library/`): notes, skills, and tools that later workers read first.
- The two design cues. Back and forth on one thing: the worker adds a control for it. Repeated "more X": the worker asks in the app to research X.
- A shared library of adapters for many kinds of surfaces (website, TV, app, and others). People fork the repo, add theirs, and send them back.
- Gathering improvements from forks and from partners' own feedback systems (the weekly fork watch).
- Auto update for people who install the plugin.

## Out of scope (until the person says yes)
- A hosted service, an account, or a paid API.
- Private data in a published page or in this repo.
- A second worker on the same surface at the same time.
- Building the person's app or site for them outside the loop. The plugin is a loop, not a general builder.

## Constraints
- Python standard library only for scripts. Node only for the click tests.
- Each status has a shape and a word first. Color is the third signal. Blue means good, orange means bad. Never red with green.
- Each new check is proven able to fail.
- Docs use short sentences. This repo is public: no private names or paths.
- Downloads, installs, and paid tools need the person's yes in the app first.

## How we will know it works
- `node templates/qa/clicks.mjs` and `node scripts/site_clicks.mjs`: 0 FAIL.
- `python3 scripts/site_review.py --selftest`, `python3 scripts/intents.py --selftest`, `python3 scripts/doorbell.py --selftest`: 0 FAIL.
- `python3 mcp/selftest.py` and `--break`, `python3 protocol/conformance.py --selftest` and `--examples`: all pass.
- `python3 scripts/intents.py --check`: PASS.
- A real-world check: a note from a real surface reaches a worker, the worker makes the change, and the surface shows DONE, with no help from the person after the note.

## Open questions
None.

## Change log
- 2026-12-06: written (draft) from README.md.
- 2026-12-06: the owner asked for four additions: purpose (any agent, the loop grows), in scope (Grow, design cues, adapter library, forks, auto update), out of scope (no general builder), and a real-world check.
- 2026-12-06: the owner accepted this intent in chat ("yes").
