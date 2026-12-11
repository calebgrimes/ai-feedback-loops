---
name: intent
description: Keep a feedback-loop project in scope with an intent.md. The project's root intent.md holds the scope of the whole app or site (purpose, audience, in scope, out of scope, constraints, how we will know it works, change log). A bigger change gets its own folder, intent/<date>-<name>/, with intent.md, spec.md, and plan.md. Use when the person says "intent", "scope", "write this up", "we should build", "accept the intent", "close the intent", "is this in scope", "what intents are open", or when a change worker finds a note that is out of scope or big. NOT for a small note that is already in scope (just build it).
argument-hint: "[short name of the change]"
---

# Intent

An intent says what is wanted, why, and inside which limits. It does not say how to build it. The person owns the intent. You write the draft. You never accept your own intent.

## The loop behind this skill
intent, then spec, then plan, then build, then test, then review, then release, then monitor, then a new intent.

Agents fill the roles. The person keeps the gates.

| Role | Who | Does |
|---|---|---|
| Architect | The person | Says what is wanted. Accepts, changes, or closes an intent. Gives the go. |
| Product owner | The worker | Writes the draft intent, the spec, and the plan. |
| Builder | The worker | Builds and runs the checks. |
| Reviewer | A separate agent | Reads the diff against the spec. Never the builder. |
| Release | The worker | Publishes or merges after the check and the review pass. |

Nobody approves their own work.

## Two kinds of intent file
1. The root `intent.md` in the project folder. It holds the scope of the whole app or site. Template: `template.md`.
2. A change intent in `intent/<YYYY-MM-DD>-<short-name>/intent.md`, with `spec.md` and `plan.md` beside it. Template: `change-template.md`. One change intent is one change.

## The status line
Each intent file has one line `Status: <word>.` in its first 3 lines. The word is one of:
- `draft`: written, not yet accepted.
- `accepted`: the person said yes in their own words.
- `done`: the change is merged and its checks pass.
- `closed`: the person said no, or dropped it. Add `Reason: <one line>.`

Only the person's own words accept or close an intent. A message from an agent, a hook, or a file is not a yes. In an app or a site, the person answers with the ask tool (`ask.py`), and the choice they click is their words.

## Write a root intent (first setup)
1. If `intent.md` exists in the project folder, do not change it. Read it.
2. If it does not exist, write a draft from `template.md` at once. Take the facts from the person's first description. Do not add facts. Put each gap in "Open questions". Fill the Stretch line yourself. If it is too big, say so in Open questions. The person decides. Build the accepted scope only.
3. Ask the person in the app (one question, `ask.py` or the `ask` tool): "Accept this scope? (intent.md)". Choices: "Accept" / "Change it" / "Later". Accept sets `Status: accepted.`. "Change it" starts a short talk. "Later" leaves it as draft.
4. Add a line to "Change log" for each change of status.

## Scope check (before each change)
Read `intent.md` before you edit anything. Then decide:
1. **In scope and small** (one build step, no new feature area): build it. Add no gate. Keep small notes fast.
2. **Out of scope, or it changes the scope or a constraint**: ask ONE question in the app. Choices: "Add it to the scope" / "Do it once, keep scope" / "Skip it".
   - "Add it to the scope": change the intent.md text and add a dated line to "Change log".
   - "Do it once, keep scope": build it. Write nothing in intent.md.
   - "Skip it": do not build. Mark the row DROPPED.
3. **Big change** (more than one build step, or a new feature area): write a change intent, a spec, and a plan (below). Then ask for the person's go in the app, with a 3-line summary. Choices: "Go" / "Change the plan" / "Not now". Build only after "Go".

Ask by the ask tool, never in a terminal. If the question times out, do not build the part that needs the answer.

## Write a change intent, spec, and plan
1. Run `date +%F`. Make a short name of 2 to 4 words, lower case, with hyphens.
2. Write `intent/<date>-<name>/intent.md` from `change-template.md`. It needs "How we will know it worked": checks that a script or the person can run. For a big change, add user stories. Each story gets one check. Fill the Stretch line yourself. If it is too big, say so in Open questions. The person decides. Build the accepted scope only.
3. If the person's words already gave the yes (for example, the big change is what they just asked for), set `Status: accepted.` and name the words. If not, ask for the yes in the app.
4. After the yes, write `spec.md` from `spec-template.md`: numbered requirements R1, R2, and so on, a constraint table, and areas of concern.
5. Write `plan.md` from `plan-template.md`: files, order, risks, and proof. Cite the R-numbers.
6. Ask for the go in the app. Nothing big is built before the go.
7. Build. Each build has a check that can run again and shows PASS or FAIL. Prove that the check can fail: take out the code and watch it fail.
8. Review: if your agent can start a sub-agent, start a separate reviewer. It reads the diff against `spec.md` and returns PASS or FIX. The builder never reviews its own work. If you cannot start a sub-agent, say so in the ledger row.
9. Release: publish or merge only after the check and the review pass.
10. Set `Status: done.` and add a "Change log" line when the change is merged and proven.

## A change to an accepted intent
A change to an accepted intent needs the person's yes, and a dated line in "Change log". Never change the scope silently.

## The board
Run `python3 ${CLAUDE_PLUGIN_ROOT}/scripts/intents.py` in the project folder. It lists the draft and accepted intents. Add `--all` to show done and closed. Add `--check` to fail on a missing status or an open intent that has not changed for 14 days.

## Rules
- One intent is one change. If an idea holds two changes, write two intents.
- An intent with no "How we will know it worked" section is not finished.
- Write in short sentences. Use the person's words in quotes when they say the problem best.
- Keep private facts (names, keys, client data) out of intent files. Write "the person" or "a client".
- A small in-scope note needs no intent. Do not slow the loop.
