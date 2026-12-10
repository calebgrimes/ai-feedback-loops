"""AI Feedback Loops for Blender: select objects, write a note, and the worker gets it with the object names.

A single-file add-on. It is the sensor of the "blender" surface (see README.md next to this file).
It writes <folder of the .blend>/.kit/notes.json in the form every surface writes, reads questions from
<folder>/ask/, and reads DONE from <folder>/changes.md (the row whose # column holds the note id).
Python standard library plus bpy only. Nothing here blocks the interface: one timer polls the files.
"""
bl_info = {
    "name": "AI Feedback Loops",
    "author": "ai-feedback-loops",
    "version": (0, 21, 0),
    "blender": (4, 2, 0),
    "location": "3D Viewport > Sidebar (N) > Feedback",
    "description": "Select objects, write a note, send it to an AI worker. See its questions and DONE stamps.",
    "category": "Interface",
}

import datetime
import json
import os
import pathlib
import re
import threading
import time
import urllib.request
import uuid

import bpy
from bpy.app.handlers import persistent

ADDON = __name__
WAIT = 20.0            # seconds after the last note (surface contract: debounce_seconds)
TEXT_MAX = 4000        # characters in one note
NOTE_MAX = 65536       # bytes of one note as JSON
PARTS_MAX = 30         # parts in one note (note.schema.json)
BLUE = (0.0, 0.447, 0.698, 1.0)    # #0072B2: the person, DONE
ORANGE = (0.902, 0.624, 0.0, 1.0)  # #E69F00: the agent, a wait
DEFAULTS = {"surface_id": "blender", "doorbell_url": "http://127.0.0.1:8787", "doorbell_name": "Blender",
            "doorbell_token": "", "agent": "claude"}
OVERRIDE = {}  # tests set values here; they win over the add-on preferences

DONE_SHOW = 8.0  # seconds a "✔ DONE" frame stays in the viewport, then it fades out by itself
S = {"done_seen": {}, "queue": [], "notes": [], "done": set(), "questions": [], "marks": {}, "asks": set(), "edit": None,
     "wait_left": None, "paused": False, "last": 0.0, "n": 0, "msg": "", "ring": {"state": "idle"},
     "unrung": 0, "draw_err": None, "err": None, "loaded": None}


# ---- small helpers ------------------------------------------------------------------------------

def cfg(name):
    if name in OVERRIDE:
        return OVERRIDE[name]
    try:
        return getattr(bpy.context.preferences.addons[ADDON].preferences, name)
    except (KeyError, AttributeError):
        return DEFAULTS[name]


def now_iso():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def project():
    """The folder of the .blend file, or None when the file is not saved."""
    return pathlib.Path(bpy.data.filepath).parent if bpy.data.filepath else None


def write_atomic(path, text):
    """A temp file, then a rename: a reader never sees half a file."""
    path = pathlib.Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".afl.tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def read_json(path, default):
    try:
        return json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def say(text):
    S["msg"] = text


# ---- parts --------------------------------------------------------------------------------------

def obj_id(obj):
    """A UUID in a custom property: it survives renames. A copy has the same value; the older object keeps it, the copy gets a new one."""
    cur = obj.get("afl_id")
    if cur and not any(o.get("afl_id") == cur and o.session_uid < obj.session_uid for o in bpy.data.objects):
        return cur
    obj["afl_id"] = str(uuid.uuid4())
    return obj["afl_id"]


def fit_box(points, vw, vh):
    """The 2D box of region points (origin bottom left), clamped into the region, as x, y (top left), w, h."""
    if not points:
        return None
    cl = lambda v, hi: min(max(v, 0.0), hi)
    x0, x1 = cl(min(p[0] for p in points), vw), cl(max(p[0] for p in points), vw)
    y0, y1 = cl(min(p[1] for p in points), vh), cl(max(p[1] for p in points), vh)
    return {"x": round(x0, 1), "y": round(vh - y1, 1), "w": round(x1 - x0, 1), "h": round(y1 - y0, 1)}


def screen_box(obj, region, rv3d):
    from bpy_extras.view3d_utils import location_3d_to_region_2d
    from mathutils import Vector
    pts = []
    for c in obj.bound_box:
        p = location_3d_to_region_2d(region, rv3d, obj.matrix_world @ Vector(c))
        if p is not None:
            pts.append((p.x, p.y))
    return fit_box(pts, region.width, region.height)


def part_of(obj, region, rv3d):
    box = screen_box(obj, region, rv3d) if region is not None else None
    vw, vh = (region.width, region.height) if region is not None else (1920, 1080)
    box = box or {"x": 0, "y": 0, "w": 0, "h": 0}  # shortcut: no 3D view (or off screen) gives a zero box; upgrade if workers need it
    return {"id": obj_id(obj), "name": obj.name[:80], "kind": "object", "surface": cfg("surface_id"),
            "location": bpy.context.scene.name, "selector": "object:" + obj.name,
            "box": {**box, "unit": "surface-px", "viewport": {"w": vw, "h": vh}},
            "state": {"object_type": obj.type, "box_stored": region is not None and bool(box["w"] or box["h"])}}


# ---- stores -------------------------------------------------------------------------------------

def kit():
    return project() / ".kit"


def save_queue():
    write_atomic(kit() / "blender-queue.json", json.dumps({"queue": S["queue"]}, ensure_ascii=False, indent=1))


def read_ledger_done(p):
    """Ids of the changes.md rows (table under '## Rows') whose status starts with DONE."""
    try:
        lines = (p / "changes.md").read_text(encoding="utf-8").split("\n")
    except OSError:
        return set()
    out, on = set(), False
    for line in lines:
        if re.match(r"^##\s+Rows", line, re.I):
            on = True
        elif on and re.match(r"^##\s", line):
            break
        elif on and line.strip().startswith("|"):
            c = [x.strip() for x in re.sub(r"^\||\|$", "", line.strip()).split("|")]
            if len(c) >= 3 and c[2].upper().startswith("DONE"):
                out.add(c[0])
    return out


def read_questions(p):
    out = []
    for f in sorted((p / "ask").glob("*.json")) if (p / "ask").is_dir() else []:
        q = read_json(f, None)
        if isinstance(q, dict) and q.get("text") and q.get("answer") is None:
            out.append({**q, "id": f.stem})
    return out


def refresh():
    """Read every store once. Called by the timer and after each operator."""
    p = project()
    if p is None:
        S.update(queue=[], notes=[], done=set(), questions=[], marks={}, asks=set(), loaded=None)
        return
    if S["loaded"] != str(p):
        S["queue"] = read_json(p / ".kit" / "blender-queue.json", {}).get("queue", [])
        S["loaded"] = str(p)
        S["wait_left"] = WAIT if S["queue"] else None
    S["notes"] = read_json(p / ".kit" / "notes.json", {}).get("notes", [])
    S["done"] = read_ledger_done(p)
    S["questions"] = read_questions(p)
    marks, now = {}, time.monotonic()
    for n in S["notes"]:  # a later open note beats an earlier DONE one
        st = "done" if n.get("id") in S["done"] else "sent"
        if st == "done" and now - S["done_seen"].setdefault(n["id"], now) > DONE_SHOW:
            continue  # the stamp has shown; the note stays in the panel list
        for part in n.get("parts", []):
            if marks.get(part["id"]) != "sent":
                marks[part["id"]] = st
    for n in S["queue"]:
        for part in n["parts"]:
            marks[part["id"]] = "queued"
    S["marks"] = marks
    keys = {x for q in S["questions"] for x in [q.get("point")] if x}
    S["asks"] = {obj_id(o) for o in bpy.data.objects if o.name in keys or o.get("afl_id") in keys}


def object_state(obj):
    """The mark for one object: '◐ WAIT', '◐ SENT', '✔ DONE', or ''."""
    return {"queued": "◐ WAIT", "sent": "◐ SENT", "done": "✔ DONE"}.get(S["marks"].get(obj.get("afl_id")), "")


# ---- actions ------------------------------------------------------------------------------------

def refuse(reason):
    say("✖ " + reason)
    return False


def add_note(text, objs, region=None, rv3d=None):
    """Put one note in the queue. A refusal keeps the text (the caller leaves the field alone)."""
    if project() is None:
        return refuse("Save the file first")
    text = text.strip()
    if not text:
        return refuse("Write a note first")
    if not objs:
        return refuse("Select at least one object first")
    if len(text) > TEXT_MAX:
        return refuse(f"The note has {len(text)} characters. {TEXT_MAX} at most. Your words are kept")
    if len(objs) > PARTS_MAX:
        return refuse(f"{len(objs)} objects are selected. {PARTS_MAX} at most. Your words are kept")
    note = {"id": str(uuid.uuid4()), "text": text, "parts": [part_of(o, region, rv3d) for o in objs],
            "created": now_iso(), "status": "waiting"}
    size = len(json.dumps(note, ensure_ascii=False).encode("utf-8"))
    if size > NOTE_MAX:
        return refuse(f"The note is {size} bytes. {NOTE_MAX} at most. Your words are kept")
    S["queue"].append(note)
    try:
        save_queue()
    except OSError as e:
        S["queue"].pop()
        return refuse(f"The note was not saved: {e}. Your words are kept")
    S["wait_left"] = WAIT
    say(f"◐ Note added. It goes in {int(WAIT)} s")
    refresh()
    return True


LEDGER_SEED = """# Blender change ledger

One row for each note from the Blender add-on. The worker adds the row when it collects the note,
with the note id in the # column, and calls the mark_done tool when the change is made.
The add-on shows "✔ DONE" on the objects of each row whose Status starts with DONE.

## Rows
| # | Request | Status | Where |
|---|---|---|---|
"""


def send_now():
    """Write the queued notes to notes.json whole (status waiting, wait ended), then ring the doorbell."""
    if project() is None:
        return refuse("Save the file first")
    if S["ring"]["state"] == "sending":
        return refuse("A send is still running. Wait for it")
    if not S["queue"]:
        if S["unrung"]:
            return ring(S["unrung"])
        return refuse("No note is waiting")
    f = kit() / "notes.json"
    cur = read_json(f, {"notes": []})
    notes = cur.get("notes", []) if isinstance(cur, dict) else []
    try:
        write_atomic(f, json.dumps({"surface": cfg("surface_id"), "updated": now_iso(), "notes": notes + S["queue"]},
                                   ensure_ascii=False, indent=1))
    except OSError as e:
        return refuse(f"Not sent: {e}. The notes are kept")
    led = project() / "changes.md"
    if not led.exists():  # mark_done needs this ledger; without it the worker must invent one
        try:
            write_atomic(led, LEDGER_SEED)
        except OSError:
            pass  # the notes are sent; the worker can still make the ledger
    n = len(S["queue"])
    S["queue"], S["wait_left"] = [], None
    try:
        save_queue()
    except OSError:
        pass  # the notes are in notes.json already; a stale queue file only repeats them as a conflict-free resend
    refresh()
    return ring(n)


def ring(count):
    """Ring the doorbell in a thread: the surface id and a count only, never note text."""
    token = cfg("doorbell_token")
    if not token:
        S["unrung"] = 0
        say(f"◐ {count} note(s) saved in .kit/notes.json. No doorbell token in the add-on settings, so the worker is not rung")
        return True
    S["ring"], S["unrung"] = {"state": "sending"}, count
    body = json.dumps({"surface": cfg("doorbell_name"), "count": count}).encode()
    req = urllib.request.Request(cfg("doorbell_url").rstrip("/") + "/ring", data=body, method="POST",
                                 headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})

    def run():
        try:
            with urllib.request.urlopen(req, timeout=8) as r:
                S["ring"] = {"state": "ok" if 200 <= r.status < 300 else "fail", "err": f"HTTP {r.status}"}
        except Exception as e:  # any failure shows in the panel; the notes stay saved
            S["ring"] = {"state": "fail", "err": str(e)[:120]}
    threading.Thread(target=run, daemon=True).start()
    say(f"◐ {count} note(s) sent. Ringing the worker")
    return True


def finish_ring():
    r = S["ring"]
    if r["state"] == "ok":
        S["unrung"] = 0
        say("✔ Sent. The worker was rung")
    elif r["state"] == "fail":
        say(f"✖ The doorbell did not answer: {r['err']}. The notes are saved. Click Send now to ring again")
    else:
        return
    S["ring"] = {"state": "idle"}


def delete_note(nid):
    p = project()
    if p is None:
        return refuse("Save the file first")
    S["queue"] = [n for n in S["queue"] if n["id"] != nid]
    if S["edit"] == nid:
        S["edit"] = None
    f = p / ".kit" / "notes.json"
    cur = read_json(f, None)
    try:
        save_queue()
        if isinstance(cur, dict) and any(n.get("id") == nid for n in cur.get("notes", [])):
            cur["notes"] = [n for n in cur["notes"] if n.get("id") != nid]
            write_atomic(f, json.dumps(cur, ensure_ascii=False, indent=1))
    except OSError as e:
        return refuse(f"Not deleted: {e}")
    refresh()
    if not S["queue"]:
        S["wait_left"] = None
    return True


def delete_all():
    """Every note that is not DONE, with its marks."""
    for n in [*S["queue"], *[n for n in S["notes"] if n.get("id") not in S["done"]]]:
        if not delete_note(n["id"]):
            return False
    say("◐ All open notes deleted")
    return True


def answer(qid, text):
    p = project()
    if p is None:
        return refuse("Save the file first")
    text = text.strip()
    f = p / "ask" / (qid + ".json")
    q = read_json(f, None)
    if not text or not isinstance(q, dict):
        return refuse("Write an answer first" if not text else "The question is gone")
    q["answer"], q["answeredAt"] = text[:400], now_iso()
    try:
        write_atomic(f, json.dumps(q, ensure_ascii=False, indent=1))
    except OSError as e:
        return refuse(f"The answer was not saved: {e}")
    say("✔ Answer sent")
    refresh()
    return True


# ---- the timer ----------------------------------------------------------------------------------

def tick(dt=1.0):
    """Called every second: the wait, the ring result, and (every 2 s) the files. Never raises."""
    try:
        finish_ring()
        S["n"] += 1
        if S["n"] % 2 == 0 or S["loaded"] is None:
            refresh()
        paused = S["edit"] is not None or bool(getattr(bpy.context.window_manager, "afl_text", ""))
        if S["paused"] and not paused and S["queue"]:
            S["wait_left"] = WAIT  # the full wait starts again when the person leaves that view
        S["paused"] = paused
        if S["queue"] and S["wait_left"] is not None and not paused and S["ring"]["state"] != "sending":
            S["wait_left"] -= dt
            if S["wait_left"] <= 0:
                send_now()
        S["err"] = None
    except Exception as e:
        S["err"] = str(e)
    for w in bpy.context.window_manager.windows:
        for a in w.screen.areas:
            a.tag_redraw()
    return 1.0


def timer():
    return tick()


# ---- the overlay --------------------------------------------------------------------------------

def draw_cb():
    try:
        import blf
        import gpu
        from gpu_extras.batch import batch_for_shader
        ctx = bpy.context
        region, rv3d = ctx.region, ctx.region_data
        if rv3d is None or not S["marks"] and not S["asks"]:
            return
        shader = gpu.shader.from_builtin("UNIFORM_COLOR")
        for o in bpy.data.objects:
            aid = o.get("afl_id")
            kind = "ask" if aid in S["asks"] else S["marks"].get(aid)
            if not kind or not o.visible_get():
                continue
            b = screen_box(o, region, rv3d)
            if not b:
                continue
            x0, y0, x1, y1 = b["x"], region.height - b["y"] - b["h"], b["x"] + b["w"], region.height - b["y"]
            col = BLUE if kind == "done" else ORANGE if kind in ("queued", "sent", "ask") else BLUE
            word = {"queued": "◐ WAIT", "sent": "◐ SENT", "done": "✔ DONE", "ask": "? ASKS"}[kind]
            shader.bind()
            shader.uniform_float("color", col)
            gpu.state.line_width_set(2.0)
            for prim, pts in (("LINE_LOOP", [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]),
                              ("LINE_STRIP", [(x0 + 4, y1 + 9), (x0 + 9, y1 + 3), (x0 + 18, y1 + 16)]) if kind == "done" else
                              ("LINE_LOOP", [(x0 + 11, y1 + 3), (x0 + 18, y1 + 10), (x0 + 11, y1 + 17), (x0 + 4, y1 + 10)])):
                batch_for_shader(shader, prim, {"pos": pts}).draw(shader)
            blf.size(0, 14)
            blf.color(0, *col)
            blf.position(0, x0 + 24, y1 + 6, 0)
            blf.draw(0, f"{word}  {o.name}")
    except Exception as e:
        S["draw_err"] = str(e)[:120]  # shown in the panel; one bad frame must not spam the console


# ---- the interface ------------------------------------------------------------------------------

def view_ctx(context):
    a = context.area
    if a is not None and a.type == "VIEW_3D" and context.space_data is not None:
        for r in a.regions:
            if r.type == "WINDOW":
                return r, context.space_data.region_3d
    return None, None


class AFL_OT_send(bpy.types.Operator):
    bl_idname = "afl.send"
    bl_label = "Send"
    bl_description = "Add a note about the selected objects. It goes after the wait"

    def execute(self, context):
        wm = context.window_manager
        region, rv3d = view_ctx(context)
        if add_note(wm.afl_text, list(context.selected_objects), region, rv3d):
            wm.afl_text = ""
            S["paused"] = False
        return {"FINISHED"}


class AFL_OT_send_now(bpy.types.Operator):
    bl_idname = "afl.send_now"
    bl_label = "Send now"
    bl_description = "End the wait and send the notes at once"

    def execute(self, context):
        send_now()
        return {"FINISHED"}


class AFL_OT_edit(bpy.types.Operator):
    bl_idname = "afl.edit"
    bl_label = "Edit"
    note_id: bpy.props.StringProperty()

    def execute(self, context):
        n = next((n for n in S["queue"] if n["id"] == self.note_id), None)
        if n is None:
            refuse("Only a note that has not gone yet can be edited")
        else:
            S["edit"], context.window_manager.afl_text = n["id"], n["text"]
        return {"FINISHED"}


class AFL_OT_save_edit(bpy.types.Operator):
    bl_idname = "afl.save_edit"
    bl_label = "Save edit"

    def execute(self, context):
        wm = context.window_manager
        n = next((n for n in S["queue"] if n["id"] == S["edit"]), None)
        text = wm.afl_text.strip()
        if n is None or not text or len(text) > TEXT_MAX:
            refuse("The edit was not saved. Write 1 to %d characters. Your words are kept" % TEXT_MAX)
            return {"FINISHED"}
        n["text"] = text
        try:
            save_queue()
        except OSError as e:
            refuse(f"The edit was not saved: {e}")
            return {"FINISHED"}
        S["edit"], wm.afl_text, S["wait_left"] = None, "", WAIT
        say("◐ Note changed")
        return {"FINISHED"}


class AFL_OT_cancel_edit(bpy.types.Operator):
    bl_idname = "afl.cancel_edit"
    bl_label = "Cancel"

    def execute(self, context):
        S["edit"], context.window_manager.afl_text, S["wait_left"] = None, "", WAIT
        return {"FINISHED"}


class AFL_OT_delete(bpy.types.Operator):
    bl_idname = "afl.delete"
    bl_label = "Delete"
    note_id: bpy.props.StringProperty()

    def execute(self, context):
        delete_note(self.note_id)
        return {"FINISHED"}


class AFL_OT_delete_all(bpy.types.Operator):
    bl_idname = "afl.delete_all"
    bl_label = "Delete all"
    bl_description = "Delete every note that is not DONE"

    def execute(self, context):
        delete_all()
        return {"FINISHED"}


class AFL_OT_answer(bpy.types.Operator):
    bl_idname = "afl.answer"
    bl_label = "Answer"
    qid: bpy.props.StringProperty()
    choice: bpy.props.StringProperty()  # empty: use the text field

    def execute(self, context):
        wm = context.window_manager
        if answer(self.qid, self.choice or wm.afl_answer) and not self.choice:
            wm.afl_answer = ""
        return {"FINISHED"}


class AFL_Prefs(bpy.types.AddonPreferences):
    bl_idname = ADDON
    surface_id: bpy.props.StringProperty(name="Surface id", default=DEFAULTS["surface_id"],
                                         description="The id in surfaces.json")
    doorbell_url: bpy.props.StringProperty(name="Doorbell address", default=DEFAULTS["doorbell_url"])
    doorbell_name: bpy.props.StringProperty(name="Doorbell surface name", default=DEFAULTS["doorbell_name"],
                                            description="The name field of this surface in doorbell.json")
    doorbell_token: bpy.props.StringProperty(name="Doorbell token", subtype="PASSWORD",
                                             description="The token of this surface in doorbell.json")
    agent: bpy.props.StringProperty(name="AI agent", default=DEFAULTS["agent"])

    def draw(self, context):
        for k in ("surface_id", "doorbell_url", "doorbell_name", "doorbell_token", "agent"):
            self.layout.prop(self, k)


class AFL_PT_panel(bpy.types.Panel):
    bl_label = "Feedback"
    bl_idname = "AFL_PT_panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Feedback"

    def draw_header(self, context):
        a = cfg("agent")
        self.layout.label(text=("✳ Claude" if a.lower() == "claude" else a))

    def draw(self, context):
        lay, wm = self.layout, context.window_manager
        if project() is None:
            lay.label(text="✖ Save the file first")
            return
        if S["err"]:
            lay.label(text="✖ Add-on error: " + S["err"])
        if S["draw_err"]:
            lay.label(text="✖ Overlay failed: " + S["draw_err"])
        sel = [o.name for o in context.selected_objects]
        lay.label(text=("Selected: " + ", ".join(sel[:3]) + (f" +{len(sel) - 3}" if len(sel) > 3 else "")) if sel
                  else "Select objects in the viewport")
        lay.prop(wm, "afl_text", text="")
        row = lay.row(align=True)
        if S["edit"]:
            row.operator("afl.save_edit", text="Save edit")
            row.operator("afl.cancel_edit", text="Cancel")
        else:
            row.operator("afl.send", text="Send")
        if S["queue"]:
            left = "paused" if S["paused"] else f"{max(0, int(S['wait_left'] or 0))} s left"
            lay.label(text=f"◐ {len(S['queue'])} note(s) wait, {left}")
        if S["msg"]:
            lay.label(text=S["msg"])
        for q in S["questions"]:
            box = lay.box()
            box.label(text="? " + q["text"])
            choices = q.get("choices") or []
            for c in choices:
                op = box.operator("afl.answer", text=c)
                op.qid, op.choice = q["id"], c
            if not choices:
                box.prop(wm, "afl_answer", text="")
                op = box.operator("afl.answer", text="Answer")
                op.qid, op.choice = q["id"], ""
        box = lay.box()
        box.label(text="Notes")
        row = box.row(align=True)
        row.operator("afl.send_now")
        row.operator("afl.delete_all")
        for n in [*S["queue"], *S["notes"]]:
            st = "◐ WAIT" if n in S["queue"] else "✔ DONE" if n.get("id") in S["done"] else "◐ SENT"
            r = box.row(align=True)
            names = ", ".join(p["name"] for p in n.get("parts", [])[:2])
            r.label(text=f"{st}  {n['text'][:28]}  [{names}]")
            if n in S["queue"]:
                r.operator("afl.edit", text="Edit").note_id = n["id"]
            r.operator("afl.delete", text="Delete").note_id = n["id"]


CLASSES = (AFL_Prefs, AFL_OT_send, AFL_OT_send_now, AFL_OT_edit, AFL_OT_save_edit, AFL_OT_cancel_edit,
           AFL_OT_delete, AFL_OT_delete_all, AFL_OT_answer, AFL_PT_panel)
_handle = None


@persistent
def on_load(_):
    S["loaded"] = None
    S["msg"] = ""


def register():
    global _handle
    for c in CLASSES:
        bpy.utils.register_class(c)
    bpy.types.WindowManager.afl_text = bpy.props.StringProperty(name="Note", description="Your note about the selected objects")
    bpy.types.WindowManager.afl_answer = bpy.props.StringProperty(name="Answer")
    bpy.app.handlers.load_post.append(on_load)
    bpy.app.timers.register(timer, first_interval=1.0, persistent=True)
    try:
        _handle = bpy.types.SpaceView3D.draw_handler_add(draw_cb, (), "WINDOW", "POST_PIXEL")
    except Exception as e:
        S["draw_err"] = str(e)[:120]


def unregister():
    global _handle
    if _handle is not None:
        bpy.types.SpaceView3D.draw_handler_remove(_handle, "WINDOW")
        _handle = None
    if bpy.app.timers.is_registered(timer):
        bpy.app.timers.unregister(timer)
    if on_load in bpy.app.handlers.load_post:
        bpy.app.handlers.load_post.remove(on_load)
    del bpy.types.WindowManager.afl_text, bpy.types.WindowManager.afl_answer
    for c in reversed(CLASSES):
        bpy.utils.unregister_class(c)


if __name__ == "__main__":
    register()
