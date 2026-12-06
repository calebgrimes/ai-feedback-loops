"""The TV home screen surface: runs `python3 <project>/tools/tv_notes.py` (collect, ask, answers, done) and maps its output.

Config field: project (the folder with tools/tv_notes.py). That script talks to the TV; this file only runs it.
collect reads the batch file that tv_notes.py names ("saved batch-....json"), not the printed lines, because
note text can hold a " | ". The TV does not store part boxes, so each part gets a zero box (marked in its state).
"""
import datetime
import json
import pathlib
import re
import subprocess
import sys

from . import Adapter, ToolError, now_iso, unknown_box

VIEWPORT = (1920, 1080)
KEY = re.compile(r"[\w:.\-]+")  # the form tv_notes.py accepts for a part key


class FireTV(Adapter):
    name = "fire-tv"

    def run(self, args, timeout=120):
        script = pathlib.Path(self.s["project"]) / "tools" / "tv_notes.py"
        if not script.is_file():
            raise ToolError(f"There is no tools/tv_notes.py in {self.s['project']}.")
        try:
            r = subprocess.run([sys.executable, str(script), *args], cwd=self.s["project"], stdin=subprocess.DEVNULL,
                               capture_output=True, text=True, timeout=timeout)
        except subprocess.TimeoutExpired:
            raise ToolError(f"tv_notes.py {args[0]} did not finish in {timeout} s.")
        if r.returncode != 0:
            why = (r.stderr.strip() or r.stdout.strip() or f"exit {r.returncode}").splitlines()[-1]
            raise ToolError(f"tv_notes.py {args[0]} failed: {why}")
        return r.stdout

    def part(self, key, name):
        return {"id": key, "name": (name or key)[:80], "kind": "tile" if key.startswith("tile:") else "region",
                "surface": self.s["id"], "location": "home", "box": unknown_box(*VIEWPORT, "surface-px"),
                "selector": key, "state": {"box_stored": False}}

    def collect(self):
        out = self.run(["collect"])
        m = re.search(r"saved (batch-[\w-]+\.json)", out)
        if not m:
            if re.search(r"^ready 0\b", out, re.M):
                return {"notes": []}
            raise ToolError("tv_notes.py collect gave no batch file: " + out.strip()[:200])
        ready = json.loads((pathlib.Path(self.s["project"]) / "tv-notes" / m.group(1)).read_text())
        notes = []
        for n in ready:
            if not str(n.get("text", "")).strip():
                continue
            keys = [k.strip() for k in str(n.get("key", "")).split(" + ") if k.strip()] or ["page"]
            names = [x.strip() for x in str(n.get("name", "")).split(" + ")]
            names += [""] * (len(keys) - len(names))
            at = n.get("at")
            created = datetime.datetime.fromtimestamp(at / 1000, datetime.timezone.utc).isoformat(
                timespec="seconds").replace("+00:00", "Z") if isinstance(at, (int, float)) else now_iso()
            notes.append({"id": str(n["id"]), "text": str(n["text"])[:4000], "created": created, "status": "sent",
                          "parts": [self.part(k, nm) for k, nm in zip(keys, names)][:30]})
        return {"notes": notes, "batch": m.group(1)}

    @staticmethod
    def parse_answers(out):
        return [{"id": i, "answer": a.strip()} for i, a in re.findall(r"^✔ ANSWER (\d+) \| (.*)$", out, re.M)]

    def ask(self, question, choices, part, wait):
        if part and not KEY.fullmatch(part):
            raise ToolError(f"On the TV, part is a part key from a note (letters, digits, : . -), not {part!r}.")
        args = ["ask", question, "|".join(choices), part or ""]
        if wait:
            args += ["--wait", str(wait)]
        out = self.run(args, timeout=wait + 120)
        m = re.search(r"^◆ ASKED (\d+)", out, re.M)
        if not m:
            raise ToolError("tv_notes.py ask did not say ASKED: " + out.strip()[:200])
        got = self.parse_answers(out)
        mine = [a for a in got if a["id"] == m.group(1)]
        others = [a for a in got if a["id"] != m.group(1)]
        r = {"id": m.group(1), "answer": mine[0]["answer"]} if mine else {"id": m.group(1), "timed_out": True}
        if others:
            r["other_answers"] = others  # tv_notes.py took these off the TV too; do not lose them
        return r

    def answers(self):
        return {"answers": self.parse_answers(self.run(["answers"]))}

    def mark_done(self, ids, commit, assumed, summary):
        bad = [x for x in ids if not x.isdigit()]
        if bad:
            raise ToolError(f"TV note ids are numbers. Refused: {', '.join(bad)}")
        out = self.run(["done", ",".join(ids)])
        m = re.search(r"DONE reported for (\d+) notes", out)
        if not m:
            raise ToolError("The TV did not confirm the DONE report: " + out.strip()[:200])
        return {"done": ids, "reported": int(m.group(1)),
                "shown": "the TV stamps DONE on each part; write the commit and any assumption in changes.md"}

    def whats_new(self, title, text):
        r = self.unsupported("What's new store the server can write")
        r["message"] += " Its tour entries are in the app's code (News.java): add one there in the change."
        return r


ADAPTER = FireTV
