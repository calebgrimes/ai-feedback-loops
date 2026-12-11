#!/usr/bin/env python3
"""SessionStart hook: print one line if a newer Telic version exists. Silent otherwise.

  python3 scripts/update_check.py
  python3 scripts/update_check.py --selftest [--break]

Runs at most once per 24 h (cache: ~/.cache/telic/update-check). One GET of the public
plugin.json on GitHub, 3 s timeout. Sends no id and no user data. Opt out: TELIC_NO_UPDATE_CHECK=1 (the old name ARTIFACT_APP_KIT_NO_UPDATE_CHECK=1 still works).
"""
import json, os, sys, tempfile, time, urllib.request

URL = "https://raw.githubusercontent.com/calebgrimes/telic/main/.claude-plugin/plugin.json"
DAY = 86400


def fetch():
    with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": "telic"}), timeout=3) as r:
        return json.load(r)["version"]


def ver(s):
    return tuple(int(x) for x in s.split("."))


def check(root, cache, fetch=fetch, now=time.time, brk=False):
    """Return the one line to print, or None."""
    try:
        if not brk and os.path.exists(cache) and now() - os.path.getmtime(cache) < DAY:
            return None
        os.makedirs(os.path.dirname(cache), exist_ok=True)
        open(cache, "w").close()  # stamp first: a failed fetch also waits a day
        have = json.load(open(os.path.join(root, ".claude-plugin", "plugin.json")))["version"]
        new = fetch()
        if ver(new) > ver(have):
            return (f"Telic {new} is available (you have {have}). Turn on auto-update in "
                    "/plugin > Marketplaces, or run /plugin marketplace update telic.")
    except Exception:
        pass
    return None


def selftest(brk):
    d = tempfile.mkdtemp()
    root = os.path.join(d, "root")
    os.makedirs(os.path.join(root, ".claude-plugin"))
    json.dump({"version": "0.6.0"}, open(os.path.join(root, ".claude-plugin", "plugin.json"), "w"))
    n = [0]

    def f(v):
        def g():
            n[0] += 1
            if v is None:
                raise OSError("no network")
            return v
        return g

    def run(v, name, **k):
        return check(root, os.path.join(d, name), f(v), **k)

    r = []

    def ck(what, ok):
        r.append(ok)
        print(("✔ PASS  " if ok else "✖ FAIL  ") + what)

    ck("newer version: one line naming both versions", "0.7.0 is available (you have 0.6.0)" in (run("0.7.0", "a") or ""))
    ck("same version: silent", run("0.6.0", "b") is None)
    ck("older version: silent", run("0.5.0", "c") is None)
    ck("network error: silent", run(None, "d") is None)
    run("0.7.0", "e", brk=brk)
    n[0] = 0
    out = run("0.7.0", "e", brk=brk)
    ck("second call within 24 h: no fetch, silent", n[0] == 0 and out is None)
    t = time.time() + DAY + 5
    ck("after 24 h: checks again", "0.7.0" in (run("0.7.0", "e", now=lambda: t) or ""))
    return all(r)


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        ok = selftest("--break" in sys.argv)
        if "--break" in sys.argv:
            print(("✔ PASS  " if not ok else "✖ FAIL  ") + "with the 24 h cache broken, a check fails")
            sys.exit(0 if not ok else 1)
        sys.exit(0 if ok else 1)
    if "1" in (os.environ.get("TELIC_NO_UPDATE_CHECK"), os.environ.get("ARTIFACT_APP_KIT_NO_UPDATE_CHECK")):
        sys.exit(0)
    root = os.environ.get("CLAUDE_PLUGIN_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    line = check(root, os.path.expanduser("~/.cache/telic/update-check"))
    if line:
        print(line)
