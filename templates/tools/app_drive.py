"""Drive the running {{APP_NAME}} Mac app from Claude, through its debug port on 127.0.0.1.

Needs Python with Playwright (pip install playwright). The Mac app must be open; it listens on port {{DEBUG_PORT}}.

  app_drive.py shot PATH [--dark|--light]    save a screenshot of the window as PNG
  app_drive.py eval "JS"                     run JavaScript in the page and print the result as JSON
  app_drive.py click "CSS"                   click the first element that matches
  app_drive.py mark "CSS" [LABEL] [--secs N] draw a dashed orange outline (and a blue label) on a part for N seconds (default 4)
  app_drive.py cursor X Y | cursor "CSS"     glide Claude's arrow (an overlay, not the real mouse) to a spot; it fades after 3 s

Options: --port N (or APP_DEBUG_PORT) picks another port.
"""
import json, os, sys
from playwright.sync_api import sync_playwright

MARK_JS = """([sel, label, secs]) => {
  const e = document.querySelector(sel); if (!e) return "no element matches " + sel;
  e.scrollIntoView({block: "nearest", inline: "nearest"});
  const r = e.getBoundingClientRect(), box = document.createElement("div");
  box.className = "claude-mark";
  Object.assign(box.style, {position: "fixed", left: r.left - 4 + "px", top: r.top - 4 + "px", width: r.width + 8 + "px", height: r.height + 8 + "px",
    outline: "3px dashed #FF9F0A", background: "rgba(255,159,10,.16)", borderRadius: "10px", pointerEvents: "none", zIndex: 2147483646});
  if (label) { const t = document.createElement("div"); t.textContent = "◆ " + label;
    Object.assign(t.style, {position: "absolute", left: "0", top: r.top > 30 ? "-28px" : "calc(100% + 4px)", background: "#FF9F0A", color: "#10141C",
      font: "800 11px system-ui", padding: "2px 8px", borderRadius: "12px", whiteSpace: "nowrap"}); box.append(t); }
  document.body.append(box); setTimeout(() => box.remove(), secs * 1000);
  return "marked " + sel + " at " + [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(",");
}"""

# Claude's arrow: the page's own #claude-cursor overlay glides from its last spot and fades 3 s after it stops.
CURSOR_JS = """([x, y, sel]) => {
  if (sel) { const e = document.querySelector(sel); if (!e) return "no element matches " + sel;
    e.scrollIntoView({block: "nearest", inline: "nearest"}); const r = e.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
  const c = document.getElementById("claude-cursor"); if (!c) return "this page has no #claude-cursor (add it from the kit's index.html)";
  c.style.opacity = "1"; c.dataset.x = Math.round(x); c.dataset.y = Math.round(y); c.style.left = x + "px"; c.style.top = y + "px";
  clearTimeout(c._fade); c._fade = setTimeout(() => { c.style.opacity = "0"; }, 3700);
  return "cursor at " + Math.round(x) + "," + Math.round(y);
}"""


def app_page(pw, port):
    browser = pw.chromium.connect_over_cdp(f"http://127.0.0.1:{port}")
    pages = [p for c in browser.contexts for p in c.pages if p.url.startswith("file:") and "index.html" in p.url]
    if not pages:
        sys.exit(f"✖ No app page on port {port}. Is the Mac app open?")
    return browser, pages[0]


def main(argv):
    port = os.environ.get("APP_DEBUG_PORT", "{{DEBUG_PORT}}")
    if "--port" in argv:
        i = argv.index("--port"); port = argv[i + 1]; del argv[i:i + 2]
    if not argv:
        sys.exit(__doc__)
    cmd, args = argv[0], argv[1:]
    with sync_playwright() as pw:
        browser, pg = app_page(pw, port)
        if cmd == "shot":
            scheme = "dark" if "--dark" in args else "light" if "--light" in args else None
            path = [a for a in args if not a.startswith("--")][0]
            if scheme:
                pg.emulate_media(color_scheme=scheme); pg.wait_for_timeout(300)
            pg.screenshot(path=path)
            if scheme:
                pg.emulate_media(color_scheme=None)
            print("saved " + path)
        elif cmd == "eval":
            print(json.dumps(pg.evaluate(args[0]), ensure_ascii=False, default=str))
        elif cmd == "click":
            pg.click(args[0], timeout=5000)
            print("clicked " + args[0])
        elif cmd == "mark":
            secs = 4.0
            if "--secs" in args:
                i = args.index("--secs"); secs = float(args[i + 1]); del args[i:i + 2]
            print(pg.evaluate(MARK_JS, [args[0], args[1] if len(args) > 1 else "", secs]))
        elif cmd == "cursor":
            xy = len(args) == 2 and all(a.lstrip("-").replace(".", "", 1).isdigit() for a in args)
            print(pg.evaluate(CURSOR_JS, [float(args[0]), float(args[1]), None] if xy else [0, 0, args[0]]))
        else:
            sys.exit(__doc__)
        # No browser.close(): leaving the block only drops the connection, and the app keeps running.


if __name__ == "__main__":
    main(sys.argv[1:])
