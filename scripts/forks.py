#!/usr/bin/env python3
"""Fork watch: list forks of this repo that are ahead of upstream, and report new commits.

  python3 scripts/forks.py [--repo OWNER/NAME] [--state FILE] [--out FILE] [--all]
  python3 scripts/forks.py --selftest [--break]

Stdlib only. Token: GITHUB_TOKEN, GH_TOKEN, or `gh auth token`; works without one at low limits.
State file keeps the commits already reported, so each run lists only new ones (--all lists every
commit that is ahead, and does not change the state file).
"""
import argparse, json, os, shutil, subprocess, sys, urllib.request, urllib.error

REPO = "calebgrimes/ai-feedback-loops"
API = "https://api.github.com"


def token():
    t = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if not t and shutil.which("gh"):
        r = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True)
        t = r.stdout.strip() if r.returncode == 0 else None
    return t


def http_get(path):
    h = {"Accept": "application/vnd.github+json", "User-Agent": "fork-watch"}
    t = token()
    if t:
        h["Authorization"] = "Bearer " + t
    try:
        with urllib.request.urlopen(urllib.request.Request(API + path, headers=h), timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"GitHub API error {e.code} for {path}: {e.read()[:200]!r}")


def list_forks(api, repo, depth=2):
    """All forks of repo; forks of forks one level deep."""
    out, page = [], 1
    while True:
        batch = api(f"/repos/{repo}/forks?per_page=100&page={page}")
        out += batch
        if len(batch) < 100:
            break
        page += 1
    if depth > 1:
        for f in list(out):
            if f.get("forks_count"):
                out += list_forks(api, f["full_name"], depth - 1)
    return out


def scan(api, repo):
    """Return [{name, branch, ahead, behind, commits, files}] for forks that are ahead."""
    base = api(f"/repos/{repo}")["default_branch"]
    found = []
    for f in list_forks(api, repo):
        owner, branch = f["owner"]["login"], f["default_branch"]
        c = api(f"/repos/{repo}/compare/{base}...{owner}:{branch}")
        if c["ahead_by"] == 0:
            continue
        commits = [{"sha": x["sha"], "msg": x["commit"]["message"].splitlines()[0][:100],
                    "author": x["commit"]["author"]["name"], "date": x["commit"]["author"]["date"]}
                   for x in c["commits"]]
        found.append({"name": f["full_name"], "branch": branch, "ahead": c["ahead_by"],
                      "behind": c["behind_by"], "commits": commits,
                      "files": [x["filename"] for x in c.get("files", [])]})
    return found


def report(found, seen, all_, brk=False):
    lines, n_new = [], 0
    for f in found:
        old = set() if brk else set(seen.get(f["name"], []))  # --break: forget the seen list
        show = f["commits"] if all_ else [c for c in f["commits"] if c["sha"] not in old]
        if not show:
            continue
        n_new += len(show)
        url = "https://github.com/" + f["name"]
        lines += [f"## [{f['name']}]({url})", f"Branch `{f['branch']}`: {f['ahead']} ahead, {f['behind']} behind upstream.", ""]
        lines += [f"- [`{c['sha'][:7]}`]({url}/commit/{c['sha']}) {c['msg']} ({c['author']}, {c['date'][:10]})" for c in show]
        lines += ["", "Files changed in this fork (all its ahead commits): " + ", ".join(f"`{x}`" for x in f["files"]), "",
                  "```", f"git fetch {url}.git {f['branch']}"]
        lines += [f"git cherry-pick {c['sha']}" for c in show] + ["```", ""]
    head = "# Fork watch\n\n" + (f"{n_new} commit(s) in forks." if n_new else "No new changes in forks.") + "\n\n"
    return head + "\n".join(lines), n_new


def run(api, repo, state_path, all_, brk=False):
    state = json.load(open(state_path)) if os.path.exists(state_path) else {"seen": {}}
    found = scan(api, repo)
    text, n = report(found, state["seen"], all_, brk)
    if not all_:
        for f in found:
            state["seen"][f["name"]] = sorted({c["sha"] for c in f["commits"]} | set(state["seen"].get(f["name"], [])))
        os.makedirs(os.path.dirname(state_path) or ".", exist_ok=True)
        json.dump(state, open(state_path, "w"), indent=1, sort_keys=True)
    return text, n


# ---- selftest: canned API, no network ----
def fake(forks, compares):
    def api(path):
        p = path.split("?")[0]
        if p.endswith("/forks"):
            return forks.get(p.split("/")[2] + "/" + p.split("/")[3], [])
        if "/compare/" in p:
            return compares[p.split(":")[-1] and p.split("...")[1]]
        return {"default_branch": "main"}
    return api


def fork(owner, n=0):
    return {"full_name": f"{owner}/ai-feedback-loops", "owner": {"login": owner}, "default_branch": "main", "forks_count": n}


def cmp_(ahead, behind, shas):
    return {"ahead_by": ahead, "behind_by": behind, "files": [{"filename": "README.md"}] if ahead else [],
            "commits": [{"sha": s * 40, "commit": {"message": "Change " + s + "\n\nbody", "author": {"name": "Ann", "date": "2026-12-01T00:00:00Z"}}} for s in shas]}


def selftest(brk):
    import tempfile
    R = "calebgrimes/ai-feedback-loops"
    st = os.path.join(tempfile.mkdtemp(), "state.json")
    res = []

    def check(what, ok):
        res.append(ok)
        print(("✔ PASS  " if ok else "✖ FAIL  ") + what)

    t, n = run(fake({}, {}), R, st, False)
    check("0 forks: no new commits, clean report", n == 0 and "No new changes" in t)
    api = fake({R: [fork("ann"), fork("bob")]}, {"ann:main": cmp_(2, 1, ["a", "b"]), "bob:main": cmp_(0, 3, [])})
    t, n = run(api, R, st, False, brk)
    check("1 fork ahead: 2 new commits, cherry-pick + fetch lines", n == 2 and f"git cherry-pick {'a'*40}" in t
          and "git fetch https://github.com/ann/ai-feedback-loops.git main" in t)
    check("1 fork behind only: not in report", "bob" not in t)
    t, n = run(api, R, st, False, brk)
    check("second run, nothing new: 0 commits", n == 0)
    t, n = run(api, R, st, True)
    check("--all lists seen commits again", n == 2)
    return all(res)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default=REPO)
    ap.add_argument("--state", default=".github/fork-watch-state.json")
    ap.add_argument("--out")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--selftest", action="store_true")
    ap.add_argument("--break", dest="brk", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        ok = selftest(a.brk)
        if a.brk:
            print(("✔ PASS  " if not ok else "✖ FAIL  ") + "with the seen-list broken, at least one check fails")
            sys.exit(0 if not ok else 1)
        sys.exit(0 if ok else 1)
    text, _ = run(http_get, a.repo, a.state, a.all)
    if a.out:
        open(a.out, "w").write(text)
    else:
        print(text)


if __name__ == "__main__":
    main()
