#!/usr/bin/env python3
"""Put the minimized feedback loop into a page, so every artifact has it.

  python3 embed_feedback.py PAGE.html          insert the block (or replace an old one); a page with the opt-out meta is left alone
  python3 embed_feedback.py --check PAGE.html  exit 0 if the page has the current block or opted out, 1 if not
  python3 embed_feedback.py --selftest [--break]

The block is templates/embed/feedback-embed.html: one <style>, markup, one <script>, all under #aflKit, between two
`<!-- telic:embed vN -->` comments. Opt out with: <meta name="telic" content="off">
"""
import re, sys, tempfile
from pathlib import Path

TEMPLATE = Path(__file__).resolve().parent.parent / "templates" / "embed" / "feedback-embed.html"
# Pages made before the rename carry the old name, ai-feedback-loops. Both names count, so no page gets a second block.
MARK = re.compile(r"<!-- (?:telic|ai-feedback-loops):embed v([\w.]+) -->")
FULL = re.compile(r"id=[\"']pointBtn[\"']")  # the app template and Site Review already carry the whole feedback loop
OFF = re.compile(r"<meta\b(?=[^>]*\bname=[\"'](?:telic|ai-feedback-loops)[\"'])(?=[^>]*\bcontent=[\"']off[\"'])[^>]*>", re.I)


def block():
    b = TEMPLATE.read_text(encoding="utf-8").strip() + "\n"
    ms = MARK.findall(b)
    if len(ms) != 2 or ms[0] != ms[1]:
        raise SystemExit(f"✖ {TEMPLATE} must start and end with the same embed marker")
    return b


def current_version():
    return MARK.search(block()).group(1)


def opted_out(html):
    return bool(OFF.search(html))


def state(html):
    """'off' (opted out), 'full' (has the whole loop of the app template), 'current', 'old', 'broken' (one marker only), or 'none'."""
    if opted_out(html):
        return "off"
    ms = list(MARK.finditer(html))
    if not ms:
        return "full" if FULL.search(html) else "none"
    if len(ms) != 2:
        return "broken"
    return "current" if ms[0].group(1) == current_version() and ms[0].group(1) == ms[1].group(1) else "old"


def embed(html):
    """Return (new html, what happened). Raises ValueError for a page with one stray marker."""
    s = state(html)
    if s == "off":
        return html, "opted out (meta telic = off): not changed"
    if s == "full":
        return html, "the page has the full feedback loop already: not changed"
    if s == "broken":
        raise ValueError("the page has one embed marker, not two: remove it by hand, then run again")
    b = block()
    if s in ("current", "old"):
        ms = list(MARK.finditer(html))
        new = html[: ms[0].start()] + b.rstrip("\n") + html[ms[1].end():]
        return new, ("already current: block replaced with the same text" if s == "current" else f"upgraded the block from v{ms[0].group(1)} to v{current_version()}")
    i = html.lower().rfind("</body>")
    if i < 0:
        return html.rstrip("\n") + "\n" + b, "no </body>: block added at the end of the page"
    return html[:i] + b + html[i:], "block added before </body>"


def main(argv):
    if "--selftest" in argv:
        return selftest("--break" in argv)
    check = "--check" in argv
    files = [a for a in argv if not a.startswith("--")]
    if len(files) != 1:
        print(__doc__, file=sys.stderr)
        return 2
    p = Path(files[0])
    try:
        html = p.read_text(encoding="utf-8")
    except OSError as e:
        print(f"✖ cannot read {p}: {e}", file=sys.stderr)
        return 2
    if check:
        s = state(html)
        print(f"{'✔' if s in ('current', 'off', 'full') else '✖'} {p}: {s}")
        return 0 if s in ("current", "off", "full") else 1
    try:
        new, what = embed(html)
    except ValueError as e:
        print(f"✖ {p}: {e}", file=sys.stderr)
        return 1
    if new != html:
        p.write_text(new, encoding="utf-8")
    print(f"✔ {p}: {what}")
    return 0


def rows():
    """Run every row against the module as it is now. Returns [(name, ok)]."""
    import contextlib, io
    out = []
    row = lambda name, ok: out.append((name, bool(ok)))
    page = "<!doctype html><title>T</title><body><h1>Hi</h1></body>"
    n1, _ = embed(page)
    row("insert: the block is added once, before </body>", n1.count("<!-- telic:embed v") == 2 and n1.rfind("</body>") > n1.rfind("<!-- telic:embed") and state(n1) == "current")
    n2, _ = embed(n1)
    row("idempotent: a second run gives the same page", n2 == n1)
    old = n1.replace("embed v" + current_version() + " -->", "embed v0 -->").replace('id="aflKit"', 'id="aflKit" data-old="1"')
    row("an old block counts as old, not current", state(old) == "old")
    n3, what = embed(old)
    row("upgrade: an old block is replaced by the current one", n3 == n1 and "upgraded" in what)
    off = page.replace("<title>", '<meta name="telic" content="off"><title>')
    n4, what = embed(off)
    row("opt-out: a page with the off meta is not changed", n4 == off and "opted out" in what and state(off) == "off")
    row("opt-out also works with the attributes in the other order", state(page.replace("<title>", "<meta content='off' name='telic'><title>")) == "off")
    full = page.replace("<body>", '<body><button id="pointBtn"></button>')
    n6, what = embed(full)
    row("a page with the full app loop (pointBtn) gets no second loop, and --check accepts it", n6 == full and state(full) == "full" and "full feedback loop" in what)
    row("a meta with another content does not opt out", state(page.replace("<title>", '<meta name="telic" content="on"><title>')) == "none")
    legacy = n1.replace("telic:embed", "ai-feedback-loops:embed")
    n7, _ = embed(legacy)
    row("a block under the old name (ai-feedback-loops) counts as current: no second block", state(legacy) == "current" and n7 == n1)
    row("the old opt-out meta (ai-feedback-loops) still opts out", state(page.replace("<title>", '<meta name="ai-feedback-loops" content="off"><title>')) == "off")
    frag = "<h1>Fragment</h1><p>no body tag</p>"
    n5, _ = embed(frag)
    row("page without </body>: the block is added at the end", n5.startswith(frag) and state(n5) == "current")
    try:
        embed(MARK.sub("", n1, count=1)); row("one stray marker is refused", False)
    except ValueError:
        row("one stray marker is refused", True)
    with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        f = Path(d) / "p.html"; f.write_text(page)
        c1 = main(["--check", str(f)]); main([str(f)]); c2 = main(["--check", str(f)])
    row("--check: exit 1 before the insert, exit 0 after", c1 == 1 and c2 == 0)
    row("the block holds no </body> text and one </script>, so it cannot cut the page", "</body>" not in block().lower() and block().lower().count("</script>") == 1)
    return out


def selftest(brk):
    global embed, state, OFF, FULL, MARK
    if not brk:
        res = rows()
        for n, ok in res: print(("✔ PASS " if ok else "✖ FAIL ") + n)
        bad = [n for n, ok in res if not ok]
        print(f"{'✖' if bad else '✔'} {len(res) - len(bad)} PASS, {len(bad)} FAIL")
        return 1 if bad else 0
    # --break: damage the module in one place at a time. The named row must then FAIL.
    real_embed = embed
    def no_op(h): return h, "x"
    def always_append(h): return h.replace("</body>", block() + "</body>"), "x"
    def lax_state(h): return "current" if MARK.search(h) else "none"
    def no_raise(h):
        try: return real_embed(h)
        except ValueError: return h, "x"
    breaks = [("embed does nothing", {"embed": no_op}, "insert: the block is added once, before </body>"),
              ("embed ignores an old block", {"embed": always_append}, "idempotent: a second run gives the same page"),
              ("state sees any marker as current", {"state": lax_state}, "an old block counts as old, not current"),
              ("opt-out ignored", {"OFF": re.compile(r"(?!x)x")}, "opt-out: a page with the off meta is not changed"),
              ("opt-out needs name before content", {"OFF": re.compile(r"<meta[^>]*name=.telic.[^>]*content=.off.[^>]*>")}, "opt-out also works with the attributes in the other order"),
              ("any content opts out", {"OFF": re.compile(r"<meta[^>]*name=.telic.[^>]*>")}, "a meta with another content does not opt out"),
              ("a stray marker is accepted", {"embed": no_raise}, "one stray marker is refused"),
              ("state is always current", {"state": lambda h: "current"}, "--check: exit 1 before the insert, exit 0 after"),
              ("only the new marker counts", {"MARK": re.compile(r"<!-- telic:embed v([\w.]+) -->")}, "a block under the old name (ai-feedback-loops) counts as current: no second block"),
              ("only the new opt-out counts", {"OFF": re.compile(r"<meta\b(?=[^>]*\bname=[\"']telic[\"'])(?=[^>]*\bcontent=[\"']off[\"'])[^>]*>", re.I)}, "the old opt-out meta (ai-feedback-loops) still opts out"),
              ("the full loop is not seen", {"FULL": re.compile(r"(?!x)x")}, "a page with the full app loop (pointBtn) gets no second loop, and --check accepts it")]
    bad = 0
    for what, patch, name in breaks:
        g = globals(); old = {k: g[k] for k in patch}; g.update(patch)
        try: res = dict(rows())
        except Exception: res = {name: False}  # a crash also counts as the row failing
        finally: g.update(old)
        ok = res.get(name) is False
        bad += not ok
        print(f"{'✔ PASS' if ok else '✖ FAIL'} break \"{what}\" makes \"{name}\" fail")
    print(f"{'✖' if bad else '✔'} {len(breaks) - bad} PASS, {bad} FAIL")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
