#!/usr/bin/env python3
"""Site Review: a private artifact page that shows copies of a static site's pages, with Point and comment on top.

Usage:
  python3 site_review.py make --site <served folder> --name "<site name>" --out <review folder> [--repo <folder>] [--exclude <glob>]...
  python3 <review folder>/site_review.py check      # PASS if every page in review.html has its file in the site folder
  python3 <review folder>/site_review.py files      # the publish list: [{"as", "path"}], review.html as index.html, site files under site/
  python3 site_review.py --selftest                 # builds a fake site in a temp folder and proves check can fail

make writes review.html (from templates/site-review/), a copy of this script, and README.md (only if missing) into --out.
--site is the folder whose files the site serves (for example public/ or dist/, or the repo for a plain static site).
--repo is the folder the change worker works in; changes.md lives there. Default: the git root of --site, else --site.
Put --out outside the folder that you deploy, so the review page never goes live. It never publishes anything.
Pages: every index.html (key "dir/") and every other .html file (key "name.html"). Dotfiles, .git, node_modules,
__pycache__, the review folder, and each --exclude glob (matched on the path inside --site) stay out.
"""
import argparse, fnmatch, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATE = HERE.parent / "templates" / "site-review" / "review.html"
LINE = re.compile(r"/\* SITE START \*/.*?/\* SITE END \*/", re.S)
SKIP_DIRS = {".git", "node_modules", "__pycache__"}
MAX_FILES = 256  # one publish call takes at most 256 files

README = """# {name}: Site Review

A private artifact that shows copies of every page of {name}, with Point and comment on top (from artifact-app-kit).
Point at a part, write a note, and Send queue hands the notes to ONE Claude Code worker named "{name} change" in {repo}.
Requests reads changes.md in that folder.

- Link: {{{{ARTIFACT_URL}}}}
- The page: review.html. The site files are published beside it under site/.
- Send queue works only in the installed app (Install as app, then full access). Elsewhere, Copy all puts the notes on the clipboard.

## Republish after a site change
1. Run `python3 {review}/site_review.py check`. It must show PASS.
2. Run `python3 {review}/site_review.py files`. It prints the file list.
3. Publish with that list to the link above. Omit capabilities, so the page keeps desktop.

## Known limits
- Forms, spam checks, embeds, and anything that needs the real domain or a server do not work in the copy.
- Links to other sites open in a new tab. Pages that are not in the page list open the home page.
- The worker does not ask questions in the page. It takes the most likely reading and marks the row "DONE (assumed: ...)".
"""


def tilde(p: Path) -> str:
    home = Path.home().resolve()
    return "~/" + str(p.relative_to(home)) if home in p.parents else str(p)


def expand(p: str) -> Path:
    return Path(os.path.expanduser(p)).resolve()


def site_files(site: Path, exclude, review: Path):
    """Every file the copy needs, as paths inside site, sorted. Skips dotfiles, tool folders, the review folder, and excludes."""
    out = []
    for root, dirs, names in os.walk(site):
        r = Path(root)
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d not in SKIP_DIRS and (r / d).resolve() != review)
        for n in sorted(names):
            rel = (r / n).relative_to(site).as_posix()
            if n.startswith(".") or any(fnmatch.fnmatch(rel, g) for g in exclude):
                continue
            out.append(rel)
    return sorted(out)


def pages_of(site: Path, files):
    pages = []
    for rel in files:
        if not rel.endswith(".html"):
            continue
        key = rel[: -len("index.html")] if rel == "index.html" or rel.endswith("/index.html") else rel
        m = re.search(r"<title[^>]*>(.*?)</title>", (site / rel).read_text(errors="replace"), re.S | re.I)
        title = re.sub(r"\s+", " ", m.group(1)).strip() if m else ""
        pages.append([key, title[:60] or ("Home" if key == "" else key)])
    pages.sort(key=lambda p: (p[0] != "", p[0]))  # home first
    return pages


def read_site(page: Path):
    m = re.search(r"/\* SITE START \*/ const SITE = (.*?); /\* SITE END \*/", page.read_text())
    if not m:
        raise SystemExit(f"✖ FAIL {page} has no SITE line. Run make again.")
    return json.loads(m.group(1))


def make(o):
    site, out = expand(o.site), expand(o.out)
    if not (site / "index.html").is_file():
        raise SystemExit(f"✖ {site} has no index.html. --site must be the folder the site serves.")
    name = o.name.strip()
    if not name or len(name) > 50 or re.search(r'["\\<>{}`$]', name):
        raise SystemExit('✖ The name must be 1-50 characters, without " \\ < > { } ` $.')
    if o.repo:
        repo = expand(o.repo)
    else:
        g = subprocess.run(["git", "-C", str(site), "rev-parse", "--show-toplevel"], capture_output=True, text=True)
        repo = Path(g.stdout.strip()).resolve() if g.returncode == 0 else site
    if out == site or site in out.parents:
        print(f"◆ NOTE {out} is inside the served folder. Exclude it from your deploy, or the review page goes live.", file=sys.stderr)
    files = site_files(site, o.exclude, out)
    top = sorted({f.split("/")[0] for f in files})
    data = {"name": name, "dir": tilde(repo), "site": tilde(site), "review": tilde(out), "exclude": o.exclude,
            "pages": pages_of(site, files), "top": "|".join(re.escape(t) for t in top)}
    js = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")  # a page title must not close the script tag
    text = TEMPLATE.read_text()
    if not LINE.search(text):
        raise SystemExit("✖ FAIL the template has no SITE line.")
    text = LINE.sub(lambda _: f"/* SITE START */ const SITE = {js}; /* SITE END */", text)
    out.mkdir(parents=True, exist_ok=True)
    (out / "review.html").write_text(text)
    if Path(__file__).resolve() != (out / "site_review.py").resolve():
        shutil.copy2(__file__, out / "site_review.py")
    if not (out / "README.md").exists():
        (out / "README.md").write_text(README.format(name=name, repo=tilde(repo), review=tilde(out)))
    print(f"✔ Site Review written to {out}: {len(data['pages'])} pages, {len(files)} files")
    return 0


def check(out: Path):
    data = read_site(out / "review.html")
    site = expand(data["site"])
    have = set(site_files(site, data["exclude"], out))
    want = [k for k, _ in data["pages"]]
    miss = [k or "(home)" for k in want if (k + "index.html" if k == "" or k.endswith("/") else k) not in have]
    if miss:
        print("✖ FAIL missing pages: " + ", ".join(miss) + ". Run make again if you removed them.")
        return 1
    print(f"✔ PASS {len(want)} pages, {len(have)} files")
    return 0


def files(out: Path):
    data = read_site(out / "review.html")
    site = expand(data["site"])
    rels = site_files(site, data["exclude"], out)
    items = [{"as": "index.html", "path": str(out / "review.html")}] + [{"as": "site/" + r, "path": str(site / r)} for r in rels]
    if len(items) > MAX_FILES:
        print(f"◆ NOTE {len(items)} files: one publish takes {MAX_FILES}. Send the rest in later publishes, or add --exclude globs.", file=sys.stderr)
    print(json.dumps(items, indent=1))
    return 0


def selftest():
    """Build a fake site, then prove check passes, then breaks it two ways and proves check fails."""
    fails = 0
    def expect(label, ok):
        nonlocal fails
        print(("✔ PASS " if ok else "✖ FAIL ") + label)
        fails += not ok
    with tempfile.TemporaryDirectory() as t:
        site, out = Path(t) / "site", Path(t) / "review"
        for rel, body in {"index.html": '<title>Home</title><a href="/about/">About</a><link href="/style.css">',
                          "about/index.html": "<title>About us</title>", "notes.html": "<title>Notes</title>",
                          "style.css": "body{background:url(/bg.png)}", ".env": "SECRET=1", "node_modules/x.js": "",
                          "drafts/a.html": "<title>Draft</title>"}.items():
            (site / rel).parent.mkdir(parents=True, exist_ok=True)
            (site / rel).write_text(body)
        args = ["make", "--site", str(site), "--name", "Test Site", "--out", str(out), "--repo", str(site), "--exclude", "drafts/*"]
        expect("make runs", main(args) == 0)
        data = read_site(out / "review.html")
        expect("pages are home, about/, notes.html", [k for k, _ in data["pages"]] == ["", "about/", "notes.html"])
        expect("page titles come from <title>", data["pages"][1][1] == "About us")
        rels = site_files(site, data["exclude"], out)
        expect("dotfiles, node_modules, and excludes stay out", rels == ["about/index.html", "index.html", "notes.html", "style.css"])
        expect("review.html has no template sample left", "Example Site" not in (out / "review.html").read_text())
        expect("README.md and the script copy exist", (out / "README.md").is_file() and (out / "site_review.py").is_file())
        expect("check passes on the fake site", check(out) == 0)
        node = shutil.which("node")
        if node:
            js = re.search(r"<script>\n(.*?)</script>", (out / "review.html").read_text(), re.S).group(1)
            (Path(t) / "page.js").write_text(js)
            expect("the page script parses (node --check)", subprocess.run([node, "--check", str(Path(t) / "page.js")]).returncode == 0)
        else:
            print("◆ NOTE node not found: the page script parse check did not run")
        # Break 1: a page goes away, so check must fail.
        (site / "about/index.html").unlink()
        expect("check fails when a page file is gone", check(out) == 1)
        # Break 2: the SITE line is gone, so check must fail.
        p = out / "review.html"
        p.write_text(LINE.sub("", p.read_text()))
        try:
            check(out)
            expect("check fails when the SITE line is gone", False)
        except SystemExit as e:
            expect("check fails when the SITE line is gone", str(e).startswith("✖ FAIL"))
    print("✔ selftest: 0 FAIL" if not fails else f"✖ selftest: {fails} FAIL")
    return 1 if fails else 0


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["--selftest"]:
        return selftest()
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = a.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("make", help="write review.html, this script, and README.md into --out")
    m.add_argument("--site", required=True, help="the folder whose files the site serves")
    m.add_argument("--name", required=True, help="the site's name, for example its domain")
    m.add_argument("--out", required=True, help="the review folder (outside the deployed folder)")
    m.add_argument("--repo", help="the folder the change worker works in (default: the git root of --site)")
    m.add_argument("--exclude", action="append", default=[], help="a glob of site paths to leave out; repeat it")
    for c in ("check", "files"):
        s = sub.add_parser(c)
        s.add_argument("--out", default=str(HERE), help="the review folder (default: this script's folder)")
    o = a.parse_args(argv)
    if o.cmd == "make":
        return make(o)
    return (check if o.cmd == "check" else files)(expand(o.out))


if __name__ == "__main__":
    sys.exit(main())
