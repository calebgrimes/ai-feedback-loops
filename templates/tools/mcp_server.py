#!/usr/bin/env python3
"""{{APP_NAME}} MCP server (Connect Claude): the person's own Claude reads the app, points at its parts, and asks questions in it.

The person's Claude client (Claude Code or Claude Desktop) starts this file and talks to it over stdio
(newline-delimited JSON-RPC 2.0, the MCP stdio transport). Standard library only; python3 3.9 or newer.

  Claude Code:     claude mcp add {{APP_SLUG}} -- /usr/bin/python3 <app folder>/tools/mcp_server.py
  Claude Desktop:  "mcpServers": {"{{APP_SLUG}}": {"command": "/usr/bin/python3", "args": ["<that path>"]}}

How it reaches the app: the running Mac app writes <app folder>/.connect.json (mode 600) with a port on 127.0.0.1 and
a random token. Every call goes to that port with the token. The app checks the token, the tool name and its
"Allow changes" switch (off by default), and runs the call in the page.
If the app is not open, app_status and get_requests read the app folder; the other tools answer "Open the app first."
The server never runs a shell command and reads no file outside the app folder.
To give Claude more tools, add them to APP_TOOLS in index.html. Claude calls them with app_call.
"""
import json, re, sys, urllib.error, urllib.request
from pathlib import Path
import os

APP_NAME = "{{APP_NAME}}"
APP = Path(os.path.expanduser("{{APP_DIR}}"))  # from APP_DIR, not this file
CONNECT = APP / ".connect.json"
NOT_OPEN = f"Open {APP_NAME} first."
VERSION = "1.0.0"


def schema(props=None, required=None):
    s = {"type": "object", "properties": props or {}}
    if required:
        s["required"] = required
    return s


# name, description, input schema, works when the app is closed
TOOLS = [
    ("app_status", "Is the app open, and its state: open questions, the comment queue, Allow changes, and the app's own tools (call them with app_call).", schema(), True),
    ("get_requests", "The change requests (rows of changes.md) with their status.", schema(), True),
    ("show", "Draw a dashed outline and a label on a part of the app for the person (a CSS selector like \"#reqBtn\"). Needs Allow changes.",
     schema({"selector": {"type": "string"}, "label": {"type": "string"}, "seconds": {"type": "number", "minimum": 1, "maximum": 30}}, ["selector"]), False),
    ("ask_user", "Ask the person one short question in the app (25 words at most), with 2 to 4 choices or a text box. Returns the answer, or \"waiting\" and an id: call again with only that id to read the answer later. Needs Allow changes.",
     schema({"question": {"type": "string"}, "choices": {"type": "array", "items": {"type": "string"}},
             "point": {"type": "string", "description": "CSS selector of the part the question is about"},
             "demo": {"type": "object", "description": "Optional small animation of the idea: a ghost of the pointed part moves by dx, dy and grows by dw, dh pixels", "properties": {k: {"type": "number"} for k in ("dx", "dy", "dw", "dh")}},
             "wait": {"type": "number", "minimum": 0, "maximum": 50, "description": "Seconds to wait for the answer (default 20)"},
             "id": {"type": "string"}}), False),
    ("app_call", "Call one of the app's own tools (app_status lists them). A tool that changes something needs Allow changes.",
     schema({"tool": {"type": "string"}, "args": {"type": "object"}}, ["tool"]), False),
]


# ---------- the app channel ----------
def app_call(tool, args):
    """The app's answer as a dict, or None if the app is not running (no file, or nothing listens on the port)."""
    try:
        c = json.loads(CONNECT.read_text())
        port, token = int(c["port"]), str(c["token"])
    except (OSError, ValueError, KeyError, TypeError):
        return None
    req = urllib.request.Request(f"http://127.0.0.1:{port}/call", data=json.dumps({"tool": tool, "args": args}).encode(),
                                 headers={"Content-Type": "application/json", "X-App-Token": token}, method="POST")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # never send this through a proxy
    try:
        with opener.open(req, timeout=100) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read())
        except ValueError:
            return {"error": f"The app answered {e.code}."}
    except (urllib.error.URLError, OSError, ValueError):
        return None  # a closed app can leave .connect.json behind: nothing listens, so it counts as closed


# ---------- files (the app is closed) ----------
def requests_rows():
    rows, on = [], False
    try:
        md = (APP / "changes.md").read_text()
    except OSError:
        raise ValueError("changes.md is not in the app folder.")
    for line in md.split("\n"):
        if re.match(r"^##\s+Rows", line, re.I):
            on = True
            continue
        if on and re.match(r"^##\s", line):
            break
        if not on or not line.strip().startswith("|"):
            continue
        c = [x.strip() for x in re.sub(r"^\||\|$", "", line.strip()).split("|")]
        if len(c) < 3 or re.fullmatch(r"-+", re.sub(r"[:\s]", "", c[0])) or c[0] == "#":
            continue
        rows.append({"n": c[0], "text": c[1], "status": c[2], "where": c[3] if len(c) > 3 else ""})
    return rows


def offline(tool):
    if tool == "app_status":
        return {"running": False, "app": APP_NAME, "message": f"{APP_NAME} is not open. get_requests still works."}
    if tool == "get_requests":
        return {"rows": requests_rows()}
    return {"error": NOT_OPEN}


def call_tool(tool, a):
    """(result dict, is_error)."""
    if tool not in {t[0] for t in TOOLS}:
        return {"error": f"No tool named {tool}"}, True
    r = app_call(tool, a)
    if r is None:
        try:
            r = offline(tool)
        except (ValueError, OSError) as e:
            return {"error": str(e)}, True
    return r, isinstance(r, dict) and "error" in r


# ---------- MCP over stdio ----------
def reply(mid, result=None, error=None):
    msg = {"jsonrpc": "2.0", "id": mid}
    msg["error" if error else "result"] = error or result
    sys.stdout.write(json.dumps(msg, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def handle(m):
    if not isinstance(m, dict):
        return
    mid, method, p = m.get("id"), m.get("method"), m.get("params") or {}
    if mid is None:  # a notification (notifications/initialized and so on): never answered
        return
    if method == "initialize":
        reply(mid, {"protocolVersion": p.get("protocolVersion") or "2025-06-18", "capabilities": {"tools": {}},
                    "serverInfo": {"name": "{{APP_SLUG}}", "version": VERSION},
                    "instructions": f"Tools for {APP_NAME}, a Mac app on this computer. app_status and get_requests work when the app is closed; the others need it open, and show, ask_user and changing app tools need its Allow changes switch on."})
    elif method == "ping":
        reply(mid, {})
    elif method == "tools/list":
        reply(mid, {"tools": [{"name": n, "description": d, "inputSchema": s} for n, d, s, _ in TOOLS]})
    elif method == "tools/call":
        args = p.get("arguments") or {}
        if not isinstance(args, dict):
            return reply(mid, error={"code": -32602, "message": "arguments must be an object"})
        r, bad = call_tool(str(p.get("name")), args)
        reply(mid, {"content": [{"type": "text", "text": json.dumps(r, ensure_ascii=False, indent=1)}], "isError": bad})
    else:
        reply(mid, error={"code": -32601, "message": f"Method not found: {method}"})


def main():
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            m = json.loads(line)
        except ValueError:
            reply(None, error={"code": -32700, "message": "Parse error"})
            continue
        try:
            handle(m)
        except Exception as e:  # one bad call must not end the server
            if isinstance(m, dict) and m.get("id") is not None:
                reply(m["id"], error={"code": -32603, "message": str(e)})


if __name__ == "__main__":
    main()
