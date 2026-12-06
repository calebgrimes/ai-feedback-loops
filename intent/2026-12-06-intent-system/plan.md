# Plan: Build the intent.md system into the plugin (from intent.md and spec.md)
Status: approved by the owner's request of 2026-12-06 ("I want all of that ... built into this as well").

## Files that change
- `skills/intent/` (new: 5 files) (R1)
- `scripts/intents.py` (new) (R2)
- `skills/app-change-worker/SKILL.md`, `skills/site-review/SKILL.md` (changed) (R3, R4, R5)
- `skills/new-artifact-app/SKILL.md`, `templates/intent.md` (changed) (R7)
- `scripts/site_review.py` (changed: draft intent and selftest rows) (R6)
- `protocol/README.md`, `protocol/surface-contract.md` (changed) (R8)
- `templates/index.html`, `templates/site-review/review.html`, `scripts/doorbell.py`, `mcp/server.py` (changed: brief lines, version) (R9, R12)
- `mcp/server.py`, `mcp/selftest.py` (changed: read_state intent) (R10)
- `README.md`, `CHANGELOG.md`, `.claude-plugin/*.json`, `scripts/site_clicks.mjs` (changed) (R11, R12)
- `intent.md`, `intent/2026-12-06-intent-system/` (new)

## Order of work
1. Skill and board (R1, R2).
2. Worker skills, setup, and the draft in `site_review.py` (R3 to R7).
3. Protocol, briefs, MCP (R8 to R10).
4. README, version, changelog (R11, R12).
5. Run every check. Take out each new rule and watch its check fail.

## Risks
- Another change edits the same two page templates. This change touches only the brief text lines and the version constant.
- A brief line could break a click test that matches brief text. The click tests run before commit.

## Proof
- `python3 scripts/intents.py --selftest` (R2).
- `python3 scripts/site_review.py --selftest` (R6).
- `python3 mcp/selftest.py` and `--break` (R9, R10).
- `python3 scripts/doorbell.py --selftest` (R9).
- `node templates/qa/clicks.mjs`, `node scripts/site_clicks.mjs` (R9, R12).
- `python3 scripts/intents.py --check` on this repo.
