#!/usr/bin/env python3
"""The intent board: lists the intent.md files of a project, or of a folder of projects.

Usage:
  python3 intents.py [--root FOLDER] [--all] [--check]
  python3 intents.py --selftest

--root is a project folder or a parent of project folders (default: the current folder).
It finds the root intent.md and each intent/<date>-<name>/intent.md. It skips .git, .kit, .claude (worktrees),
node_modules, _archive, _backups, and a file that still has {{placeholders}} in its first 3 lines (a template).
The status is the first word after "Status:" in the first 3 lines: draft, accepted, done, or closed.
An open intent (draft or accepted) whose file is unchanged for 14 days is shown as STALE.
By default it shows open intents only; --all adds done and closed.
--check exits 1 on a missing status or a stale open intent.
Python 3 standard library only.
"""
import argparse
import os
import pathlib
import re
import sys
import tempfile
import time

SHAPES = {"draft": "◐ DRAFT", "accepted": "✔ ACCEPTED", "closed": "✖ CLOSED", "done": "● DONE"}
OPEN = {"draft", "accepted"}
SKIP = {".git", ".kit", ".claude", "_archive", "_backups", "node_modules"}
STALE_DAYS = 14


def read(path):
    """(title, status) from the first 3 lines. A template with {{placeholders}} gives status 'template'."""
    lines = pathlib.Path(path).read_text(encoding="utf-8", errors="replace").splitlines()[:3]
    if any("{{" in l for l in lines):
        return "", "template"
    title = next((re.sub(r"^#\s*(Intent:\s*)?", "", l).strip() for l in lines if l.startswith("# ")), pathlib.Path(path).parent.name)
    m = next((re.search(r"Status:\s*(\w+)", l) for l in lines if "Status:" in l), None)
    return title, (m.group(1).lower() if m else "unknown")


def rows(root, show_all=False, now=None, skip=SKIP):
    root = pathlib.Path(root).expanduser().resolve()
    now = now or time.time()
    out = []
    for dirpath, dirs, names in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in skip)
        if "intent.md" not in names:
            continue
        path = pathlib.Path(dirpath, "intent.md")
        title, status = read(path)
        if status == "template":
            continue
        parts = path.relative_to(root).parts[:-1]
        i = parts.index("intent") if "intent" in parts else len(parts)
        project = "/".join(parts[:i]) or root.name
        change = "/".join(parts[i + 1:]) or "(root)"
        stale = status in OPEN and now - path.stat().st_mtime > STALE_DAYS * 86400
        if show_all or status not in SHAPES or status in OPEN:
            out.append((status, stale, project, change, title))
    return out


def problems(found):
    return [f"{p}/{c}: status '{s}'" for s, _, p, c, _ in found if s not in SHAPES] + \
           [f"{p}/{c}: open and unchanged for {STALE_DAYS}+ days" for s, st, p, c, _ in found if st]


def show(found):
    if not found:
        print("No open intents.")
    for status, stale, project, change, title in found:
        label = "◷ STALE" if stale else SHAPES.get(status, "? " + status.upper())
        print(f"{label:<12} {project:<18} {change:<34} {title}")


TEMPLATE = pathlib.Path(__file__).resolve().parent.parent / "skills" / "intent" / "template.md"


def draft_root(name, purpose, in_scope, open_questions, date, template=TEMPLATE):
    """The text of a draft root intent.md, from the plugin's template. Each section body is one <...> line there."""
    text = pathlib.Path(template).read_text(encoding="utf-8")
    text = text.replace("<name of the app or site>", name).replace("<YYYY-MM-DD>", date)
    body = {
        "Purpose": purpose,
        "Audience": "Not said yet. See Open questions.",
        "In scope": "\n".join(f"- {x}" for x in in_scope),
        "Out of scope (until the person says yes)": "- Anything the person has not asked for. The worker asks before it builds it.",
        "Constraints": "- Not said yet. The worker records each limit the person gives.",
        "How we will know it works": "- The worker's own checks pass, and the person sees each change on the screen.",
        "Open questions": "\n".join(f"- {x}" for x in open_questions),
    }
    for head, value in body.items():
        text = re.sub(rf"(## {re.escape(head)}\n)<[^\n]*>\n", lambda m: m.group(1) + value + "\n", text, count=1)
    return re.sub(r"\nStretch \(optional\): <[^\n]*>\n", "", text)  # optional line: a draft starts without it


def selftest():
    fails = 0

    def expect(label, ok):
        nonlocal fails
        print(("✔ PASS " if ok else "✖ FAIL ") + label)
        fails += not ok

    def put(root, rel, text, age_days=0):
        p = pathlib.Path(root, rel)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
        if age_days:
            t = time.time() - age_days * 86400
            os.utime(p, (t, t))

    with tempfile.TemporaryDirectory() as t:
        proj = pathlib.Path(t) / "proj"
        put(proj, "intent.md", "# Intent: Proj\nStatus: accepted.\n")
        put(proj, "intent/2026-12-06-add-search/intent.md", "# Intent: Add search\nStatus: draft.\n")
        put(proj, "intent/2026-11-01-old/intent.md", "# Intent: Old change\nStatus: done.\n")
        put(proj, "intent/2026-11-02-no/intent.md", "# Intent: Dropped\nStatus: closed. Reason: no.\n")
        put(proj, ".claude/worktrees/w/intent.md", "# Intent: Worktree copy\nStatus: draft.\n")
        put(proj, "templates/intent.md", "# Intent: {{APP_NAME}}\nStatus: draft.\n")
        found = rows(proj)
        names = sorted(c for _, _, _, c, _ in found)
        expect("open intents are listed: the root and one change", names == ["(root)", "2026-12-06-add-search"])
        expect("done and closed are hidden by default, shown with --all",
               len(rows(proj, True)) == 4)
        expect("the project name is the folder name", {p for _, _, p, _, _ in found} == {"proj"})
        expect("a worktree copy and a {{placeholder}} template are skipped",
               not any("Worktree" in x[4] or "APP_NAME" in x[4] for x in rows(proj, True)))
        expect("a clean board passes --check", problems(found) == [])
        # A parent folder of projects.
        parent = pathlib.Path(t)
        expect("a parent folder shows the project name", {p for _, _, p, _, _ in rows(parent)} == {"proj"})
        d = draft_root("Demo", "A demo site.", ["Change the pages."], ["Who is the audience?"], "2026-12-06")
        expect("a draft root intent has the status in line 2, the name, and no <placeholder> left",
               d.splitlines()[1] == "Status: draft." and "# Intent: Demo" in d and "A demo site." in d
               and not re.search(r"<[^>\n]+>", d.replace("<YYYY", "")))
        # Breaks that the check must catch.
        put(proj, "intent/2026-12-06-bad/intent.md", "# Intent: No status here\n\nBody.\n")
        bad = problems(rows(proj))
        expect("a missing status fails --check", any("status 'unknown'" in b for b in bad))
        (proj / "intent/2026-12-06-bad/intent.md").unlink()
        put(proj, "intent/2026-11-20-slow/intent.md", "# Intent: Slow\nStatus: draft.\n", age_days=20)
        stale = problems(rows(proj))
        expect("an open intent unchanged for 14+ days fails --check", any("unchanged" in b for b in stale))
        (proj / "intent/2026-11-20-slow/intent.md").unlink()
        expect("(break) without the skip rule, the worktree copy would show",
               any("Worktree" in x[4] for x in rows(proj, True, skip=set())))
    print("✔ selftest: 0 FAIL" if not fails else f"✖ selftest: {fails} FAIL")
    return 1 if fails else 0


def main(argv=None):
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # a Windows console cannot print the status shapes by default
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["--selftest"]:
        return selftest()
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=".", help="a project folder or a parent of projects (default: here)")
    ap.add_argument("--all", action="store_true", help="also show done and closed intents")
    ap.add_argument("--check", action="store_true", help="exit 1 on a missing status or a stale open intent")
    o = ap.parse_args(argv)
    found = rows(o.root, o.all)
    show(found)
    if o.check:
        bad = problems(found)
        print("\n".join(["", "✖ FAIL"] + bad) if bad else "\n✔ PASS")
        return 1 if bad else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
