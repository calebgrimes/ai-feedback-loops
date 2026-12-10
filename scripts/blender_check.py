"""Check for the Blender surface. Run it inside Blender, in the background, with a factory profile:

  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/blender_check.py
  ... --python scripts/blender_check.py -- --addon PATH/ai_feedback_loops.py    (to check another copy, for example a broken one)

It works only in a temp folder. It does not touch your real Blender profile or any real surface config.
Exit 0: all PASS. Exit 1: a FAIL.
"""
import atexit
import http.server
import importlib
import json
import os
import pathlib
import sys
import tempfile
import threading
import time

import bpy

ROOT = pathlib.Path(__file__).resolve().parent.parent
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ADDON = pathlib.Path(argv[argv.index("--addon") + 1]) if "--addon" in argv else ROOT / "templates" / "blender" / "ai_feedback_loops.py"
sys.path[:0] = [str(ROOT / "protocol"), str(ROOT / "mcp")]
import conformance  # noqa: E402
from adapters.blender import Blender  # noqa: E402
from adapters import registry  # noqa: E402

fails = []
finished = []


def _guard():
    # Blender exits 0 when a --python script raises. A script that did not reach its last line is a FAIL.
    if not finished:
        print("✖ FAIL the check stopped early (see the error above)")
        os._exit(1)


atexit.register(_guard)


def check(label, ok, detail=""):
    print(("✔ PASS " if ok else "✖ FAIL ") + label + ("" if ok else f"  {detail}"))
    if not ok:
        fails.append(label)


tmp = pathlib.Path(tempfile.mkdtemp(prefix="afl-blender-"))
proj, addons = tmp / "scene", tmp / "addons"
proj.mkdir()
addons.mkdir()
(addons / "ai_feedback_loops.py").write_text(ADDON.read_text())
sys.path.insert(0, str(addons))
import addon_utils  # noqa: E402

mod = addon_utils.enable("ai_feedback_loops", default_set=False, persistent=False)
check("the add-on enables in a factory profile", mod is not None and hasattr(bpy.ops, "afl") and hasattr(bpy.ops.afl, "send"))
afl = sys.modules["ai_feedback_loops"]
check("the adapter registry knows 'blender'", registry().get("blender") is Blender)

# a fake doorbell
rings = []


class Bell(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        rings.append((self.path, self.headers.get("Authorization"), self.rfile.read(int(self.headers["Content-Length"]))))
        self.send_response(202)  # the real doorbell answers 202
        self.end_headers()
        self.wfile.write(b"{}")

    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Bell)
threading.Thread(target=srv.serve_forever, daemon=True).start()
afl.OVERRIDE.update(doorbell_url=f"http://127.0.0.1:{srv.server_address[1]}", doorbell_token="t" * 20, doorbell_name="Blender")

# an unsaved file does nothing
wm = bpy.context.window_manager
wm.afl_text = "hello"
bpy.ops.afl.send()
check("an unsaved .blend says 'Save the file first' and writes nothing", "Save the file first" in afl.S["msg"] and not afl.S["queue"] and not (tmp / ".kit").exists())

bpy.ops.wm.save_as_mainfile(filepath=str(proj / "scene.blend"))
bpy.ops.mesh.primitive_cube_add()
cube = bpy.context.active_object
cube.name = "Chair leg"
bpy.ops.mesh.primitive_uv_sphere_add()
ball = bpy.context.active_object
ball.name = "Ball"
for o in bpy.data.objects:
    o.select_set(o in (cube, ball))

# a limit refusal keeps the words
wm.afl_text = "x" * 4001
bpy.ops.afl.send()
check("a note over 4000 characters is refused with ✖ and the text is kept", afl.S["msg"].startswith("✖") and wm.afl_text == "x" * 4001 and not afl.S["queue"])

# a note from the selection
wm.afl_text = "Make these thinner"
bpy.ops.afl.send()
q = afl.S["queue"]
check("Send queues one note and clears the field", len(q) == 1 and wm.afl_text == "")
check("the wait shows 20 s", afl.S["wait_left"] == 20)
check("the note is not in notes.json during the wait", not (proj / ".kit" / "notes.json").exists())
afl.tick(5)
check("the wait counts down", afl.S["wait_left"] == 15)
wm.afl_text = "typing"
afl.tick(5)
check("typing pauses the wait", afl.S["wait_left"] == 15)
wm.afl_text = ""
afl.tick(1)
check("leaving the comment box restarts the full wait", afl.S["wait_left"] == 19, afl.S["wait_left"])
bpy.ops.afl.edit(note_id=q[0]["id"])
afl.tick(30)
check("a note in edit pauses the wait", afl.S["wait_left"] == 19 and wm.afl_text == "Make these thinner")
wm.afl_text = "Make these a lot thinner"
bpy.ops.afl.save_edit()
check("Edit then Save changes the text and restarts the wait", q[0]["text"] == "Make these a lot thinner" and afl.S["wait_left"] == 20)
wm.afl_text = "Second note"
bpy.ops.afl.send()
bpy.ops.afl.delete(note_id=afl.S["queue"][1]["id"])
check("Delete removes a note", len(afl.S["queue"]) == 1)

# rename keeps the id; a copy gets a new one
pid = cube["afl_id"]
cube.name = "Chair leg renamed"
dup = cube.copy()
bpy.context.collection.objects.link(dup)
check("the part id survives a rename", cube["afl_id"] == pid and afl.obj_id(cube) == pid)
check("a copied object gets a new part id", afl.obj_id(dup) != pid)
bpy.data.objects.remove(dup)
box = afl.fit_box([(-50, -20), (3000, 400)], 1000, 600)
check("the box is clamped inside the viewport (R4)", box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["w"] <= 1000 and box["y"] + box["h"] <= 600, box)

# end the wait: the send
replaced = []
real_replace = os.replace
afl.os.replace = lambda a, b: (replaced.append(str(b)), real_replace(a, b))[1]
afl.tick(60)
t0 = time.time()
while not rings and time.time() - t0 < 5:
    afl.tick(0)
    time.sleep(0.05)
afl.os.replace = real_replace
check("the notes file is written with a temp file and a rename", any(r.endswith("notes.json") for r in replaced), replaced)
check("the doorbell got one ring with the surface name and a count only",
      len(rings) == 1 and rings[0][0] == "/ring" and rings[0][1] == "Bearer " + "t" * 20
      and json.loads(rings[0][2]) == {"surface": "Blender", "count": 1} and b"thinner" not in rings[0][2], rings)
afl.tick(0)
check("a good ring shows ✔ Sent", afl.S["msg"].startswith("✔ Sent"), afl.S["msg"])
saved = json.loads((proj / ".kit" / "notes.json").read_text())["notes"]
check("notes.json holds one note with status waiting", len(saved) == 1 and saved[0]["status"] == "waiting")
n = saved[0]
sf = json.loads((ROOT / "protocol" / "examples" / "blender" / "surface.json").read_text())
errs = conformance.check(sf, saved, [])
check("the saved note passes protocol/conformance.py (schema, UUID id, size, R4, R5)", not errs and conformance.note_problems(n, new=True) == [], errs)
check("the parts are the selected objects, kind object, with stable ids", {p["name"] for p in n["parts"]} == {"Chair leg", "Ball"}
      and all(p["kind"] == "object" for p in n["parts"]) and {p["id"] for p in n["parts"]} == {cube["afl_id"], ball["afl_id"]})
check("a sent note shows ◐ SENT on its objects", afl.object_state(cube) == "◐ SENT" and afl.object_state(ball) == "◐ SENT")

# the adapter
ad = Blender({"id": "blender", "name": "Blender", "project": str(proj)})
got = ad.collect()
check("the adapter's collect returns the note with its object parts",
      len(got["notes"]) == 1 and got["notes"][0]["id"] == n["id"] and len(got["notes"][0]["parts"]) == 2 and not got.get("rejected"), got)
check("collect returns each note once", ad.collect()["notes"] == [])
check("the first send makes changes.md with an empty Rows table", (proj / "changes.md").is_file() and "## Rows" in (proj / "changes.md").read_text())
(proj / "changes.md").write_text((proj / "changes.md").read_text() + f"| {n['id']} | {n['text']} | WORKING | |\n")  # the worker adds the row
afl.tick(0)
afl.refresh()
check("a WORKING row is not DONE", afl.object_state(cube) == "◐ SENT")
ad.mark_done([n["id"]], "abc1234", None, "Legs are thinner")
afl.refresh()
check("after the adapter's mark_done the add-on shows ✔ DONE on both objects", afl.object_state(cube) == "✔ DONE" and afl.object_state(ball) == "✔ DONE")
for k in afl.S["done_seen"]:
    afl.S["done_seen"][k] -= afl.DONE_SHOW + 1  # as if the stamp landed long ago
afl.refresh()
check("a ✔ DONE frame fades out by itself after DONE_SHOW seconds", afl.object_state(cube) == "" and afl.object_state(ball) == "")

# questions
r = ad.ask("Thinner by half, or a quarter?", ["Half", "A quarter"], "Ball", 0)
check("the add-on shows an open question", r.get("timed_out") and (afl.refresh() or True) and len(afl.S["questions"]) == 1)
check("the question's object is marked", ball["afl_id"] in afl.S["asks"])
bpy.ops.afl.answer(qid=afl.S["questions"][0]["id"], choice="Half")
ans = ad.answers()["answers"]
check("the adapter's answers returns what the add-on wrote", len(ans) == 1 and ans[0]["answer"] == "Half" and ans[0]["answered_at"], ans)
check("an answered question leaves the panel", afl.S["questions"] == [])
check("no temp file is left behind", not list(proj.rglob("*.afl.tmp")))

# a failed ring keeps the notes
afl.OVERRIDE["doorbell_url"] = "http://127.0.0.1:1"
wm.afl_text = "Third"
bpy.ops.afl.send()
bpy.ops.afl.send_now()
t0 = time.time()
while afl.S["ring"]["state"] == "sending" or time.time() - t0 < 0.3:
    afl.tick(0)
    time.sleep(0.05)
    if time.time() - t0 > 5:
        break
afl.tick(0)
saved = json.loads((proj / ".kit" / "notes.json").read_text())["notes"]
check("a failed ring says ✖ and keeps the note in notes.json", afl.S["msg"].startswith("✖") and any(x["text"] == "Third" for x in saved), afl.S["msg"])

srv.shutdown()
print(f"\n{'✖ FAIL' if fails else '✔ PASS'}: {len(fails)} failed")
finished.append(1)
sys.exit(1 if fails else 0)
