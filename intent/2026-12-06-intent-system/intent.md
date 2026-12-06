# Intent: Build the intent.md system into the plugin
Status: accepted.
Author: the owner (idea). Written 2026-12-06.
Accepted by the owner on 2026-12-06, in his own words: "The feedback loop plugin should also include the intent.md system so that it stays scoped correctly as the user builds... I want all of that, those best practices in that system built into this as well."

## Problem
A project that uses the feedback loop can drift. Each note is a small change, and nothing says what the project is for or what it must not become. A big change can start with no plan. An agent can accept its own work.

## Proposed outcome
Every project that uses the loop has an `intent.md` that holds its scope. The worker reads it before each change. A small in-scope note is built at once. An out-of-scope note, or a change to a constraint, gets one question in the app. A big change gets an intent, a spec, and a plan, and the owner's go in the app before the build. A separate reviewer agent reads the diff before release where the agent can start one. The owner keeps the gates. No agent approves its own work.

## User stories
- As an owner, I want the worker to ask before it builds something out of scope, so that my app does not grow in ways I did not choose. Check: the worker skills tell it to ask ONE question with three choices.
- As an owner, I want a short plan and my go before a big change, so that a large build never starts without me. Check: the skills and the protocol say so, and the skill has spec and plan templates.
- As an owner, I want a new app or review page to start with a draft scope, so that I do not write one from nothing. Check: `site_review.py --selftest` shows a new review folder gets a draft and an existing one is kept.
- As an owner, I want to list my open intents, so that I see what waits for me. Check: `python3 scripts/intents.py --selftest` passes, and `--check` fails on a missing status.
- As a worker, I want to see the intent status when I read state, so that I know if the scope is accepted. Check: `mcp/selftest.py` has a read_state row for it, and `--break` shows it fail.

## Constraints
- A small in-scope note has no extra gate.
- Only the owner's own words accept, change, or close an intent.
- The repo is public: no private names, no private paths.
- Standard library only for scripts.

## Out of scope
- A hook or a script that accepts an intent.
- A hosted board.
- Changes to the Settings and Look code of the pages (another change owns them).

## How we will know it worked
- All checks in the root `intent.md` pass.
- `python3 scripts/intents.py --check` passes on this repo.
- Each new check fails when its code is taken out (shown in the commit report).

## Open questions
None.

## Change log
- 2026-12-06: written and accepted.
