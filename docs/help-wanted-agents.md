# Help wanted: run this loop with Codex or Gemini

This note is for the first person who runs the feedback loop with Codex CLI or Gemini CLI.
Give this file to your AI agent. It tells the agent what to fix, on your machine.

## Why
The loop was built and tested with Claude Code. Two parts are not tested with other agents:
- the wake start command (how the server starts your agent), and
- the quick step (one cheap model call that groups notes and sizes them).

Nobody ran them with Codex or Gemini, so `confirmed` is `false` for both. We need one person to run them and send the fix.

## Instructions for the AI agent
1. Read `mcp/README.md` and `protocol/surface-contract.md` (section "Wake").
2. Troubleshoot the wake start command. Make it work on this machine:
   - The config gives `agent.start`: an argv list with `{brief}`. Example shape: `{"id": "codex", "start": ["<command>", "<flags>", "{brief}"]}`. Find the real command and flags in your own CLI's `--help`. Do not guess flags.
   - Call the `wake` tool. Check that the agent starts once, in the project folder, reads the brief, and that a second `wake` starts no second copy (`<project>/.kit/agent.pid`).
3. Troubleshoot the quick step. Make it work or skip it cleanly:
   - The QUICK table is in `templates/site-review/review.html` and in `templates/index.html`. A row is `{cmd, args, model}`.
   - Gemini: `model` is empty, so the quick step is skipped. Find a model name that works on this machine, and set it in the page's `data-quick-model`.
   - Codex: the row is `null` (skipped). Find a command that returns the JSON the page expects (`parseQuick` shows the form), or leave it `null`.
4. Run these tests. All must pass:
   - `python3 mcp/selftest.py`
   - `python3 mcp/selftest.py --break`
   - `python3 protocol/conformance.py --selftest`
   - `python3 protocol/conformance.py --examples`
   - `python3 scripts/doorbell.py --selftest`
5. Fork `calebgrimes/ai-feedback-loops` and open a pull request with the fix.

## Which fields and files to fill
- `mcp/surfaces.example.json`: the `agent` object for your agent (`id`, `start`).
- `protocol/examples/<surface>/surface.json`: `agent.start`, `agent.wake`, `agent.mark`, and `agent.quick` (`cli`, `args`, `model`).
- The QUICK table in `templates/site-review/review.html` and `templates/index.html`.
- `protocol/README.md`: the line "Quick step by agent".

## The rule for `confirmed`
- Set `confirmed` to `true` only for the part you ran end to end on your machine.
- If you ran the start command but not the quick step, set only the start `confirmed` to `true`.
- Say in the pull request what you ran, the command, and the version of your CLI.
- Do not write a token, a password, or a full personal path in any file.
