#!/usr/bin/env python3
"""Conformance check for a feedback loop adapter. Read protocol/README.md and surface-contract.md.

  conformance.py <folder>            check surface.json, notes.json, asks.json in the folder
  conformance.py --examples          check every folder in protocol/examples/
  conformance.py --selftest          good and bad samples; each bad sample must fail
  conformance.py --selftest --break  take each rule out and show that its bad sample then passes

The folder holds surface.json (one manifest), notes.json (a list of notes, or {surface, updated, notes} as the Site Review page saves it), asks.json (a list of asks).
Each file is checked against its schema, then against the rules R1 to R8 below.
Python 3 standard library only. The validator knows only the schema keywords that the schemas use;
an unknown keyword is an error, so the schemas and this checker cannot drift apart without a sign.
"""
import copy
import json
import pathlib
import re
import sys

HERE = pathlib.Path(__file__).resolve().parent
KNOWN = {"$schema", "$id", "$ref", "title", "description", "type", "required", "additionalProperties", "properties",
         "items", "enum", "minLength", "maxLength", "minimum", "maximum", "minItems", "maxItems", "pattern"}
TYPES = {"object": dict, "array": list, "string": str, "boolean": bool}
_cache = {}


def schema(name):
    if name not in _cache:
        _cache[name] = json.loads((HERE / name).read_text())
    return _cache[name]


def validate(value, sch, path="$"):
    """Returns a list of error strings. Supports only the keywords in KNOWN."""
    errs = []
    unknown = set(sch) - KNOWN
    if unknown:
        return [f"{path}: the schema uses unknown keywords {sorted(unknown)}"]
    if "$ref" in sch:
        return validate(value, schema(sch["$ref"]), path)
    t = sch.get("type")
    if t == "integer":
        ok = isinstance(value, int) and not isinstance(value, bool)
    elif t == "number":
        ok = isinstance(value, (int, float)) and not isinstance(value, bool)
    elif t:
        ok = isinstance(value, TYPES[t]) and not (t != "boolean" and isinstance(value, bool))
    else:
        ok = True
    if not ok:
        return [f"{path}: must be {t}"]
    if "enum" in sch and value not in sch["enum"]:
        errs.append(f"{path}: {value!r} is not one of {sch['enum']}")
    if isinstance(value, str):
        if len(value) < sch.get("minLength", 0):
            errs.append(f"{path}: too short")
        if "maxLength" in sch and len(value) > sch["maxLength"]:
            errs.append(f"{path}: longer than {sch['maxLength']}")
        if "pattern" in sch and not re.search(sch["pattern"], value):
            errs.append(f"{path}: does not match {sch['pattern']}")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in sch and value < sch["minimum"]:
            errs.append(f"{path}: below {sch['minimum']}")
        if "maximum" in sch and value > sch["maximum"]:
            errs.append(f"{path}: above {sch['maximum']}")
    if isinstance(value, list):
        if len(value) < sch.get("minItems", 0):
            errs.append(f"{path}: needs at least {sch['minItems']} items")
        if "maxItems" in sch and len(value) > sch["maxItems"]:
            errs.append(f"{path}: more than {sch['maxItems']} items")
        if "items" in sch:
            for i, v in enumerate(value):
                errs += validate(v, sch["items"], f"{path}[{i}]")
    if isinstance(value, dict):
        props = sch.get("properties", {})
        for k in sch.get("required", []):
            if k not in value:
                errs.append(f"{path}: missing {k}")
        for k, v in value.items():
            if k in props:
                errs += validate(v, props[k], f"{path}.{k}")
            elif sch.get("additionalProperties") is False:
                errs.append(f"{path}: unknown field {k}")
    return errs


# ---- note rules shared with the MCP server: id form, size, unknown fields, safe resend ----
NOTE_MAX_BYTES = 65536
NOTE_TEXT_MAX = 4000
UUID_RE = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
LEGACY_ID_RE = re.compile(r"\S{1,80}")  # an id from an older page (a number or a time) or a ledger row: no spaces; still accepted and still marked done by id
VOLATILE = {"status", "commit", "assumed", "history"}  # these change in a note's life; the rest is its content


def note_problems(n, new=False):
    """Problems with one note at a trust boundary. new=True is for a note being created now: its id MUST be a UUID."""
    if not isinstance(n, dict):
        return ["a note must be an object"]
    out, nid = [], n.get("id")
    allowed = set(schema("note.schema.json")["properties"])
    out += [f"unknown field {k}" for k in sorted(set(n) - allowed)]
    if not isinstance(nid, str) or not (UUID_RE.fullmatch(nid) if new else UUID_RE.fullmatch(nid) or LEGACY_ID_RE.fullmatch(nid)):
        out.append(f"id {nid!r} is not a UUID" + ("" if new else " or a legacy id (no spaces)"))
    if isinstance(n.get("text"), str) and len(n["text"]) > NOTE_TEXT_MAX:
        out.append(f"text is longer than {NOTE_TEXT_MAX} characters")
    size = len(json.dumps(n, ensure_ascii=False).encode("utf-8"))
    if size > NOTE_MAX_BYTES:
        out.append(f"the note is {size} bytes; the limit is {NOTE_MAX_BYTES}")
    return out


def same_content(a, b):
    strip = lambda n: {k: v for k, v in n.items() if k not in VOLATILE}
    return strip(a) == strip(b)


def merge_notes(existing, incoming, new=False):
    """Safe resend. Returns (notes, rejected). A note whose id exists with the same content returns the existing note
    (no duplicate, no error). The same id with different content is a conflict. A bad note is rejected with its reason."""
    notes, rejected = list(existing), []
    for n in incoming:
        bad = note_problems(n, new)
        if bad:
            rejected.append({"id": n.get("id") if isinstance(n, dict) else None, "error": "; ".join(bad)})
            continue
        old = next((x for x in notes if x.get("id") == n["id"]), None)
        if old is None:
            notes.append(n)
        elif not same_content(old, n):
            rejected.append({"id": n["id"], "error": "conflict: this id is used by a note with other content"})
    return notes, rejected


# ---- the rules (small functions, so --break can take each one out) ----

def r1_debounce(s, notes, asks):
    """R1: the manifest names its debounce wait."""
    v = s.get("debounce_seconds")
    return [] if isinstance(v, int) and not isinstance(v, bool) and v >= 1 else ["R1 surface.json has no debounce_seconds"]


def r2_worker(s, notes, asks):
    """R2: the manifest names its one worker."""
    return [] if str(s.get("worker", "")).strip() else ["R2 surface.json has no worker name"]


def r3_done_proof(s, notes, asks):
    """R3: a done note has a commit or an assumed answer."""
    return [f"R3 note {n.get('id')} is done with no commit and no assumed answer"
            for n in notes if n.get("status") == "done" and not n.get("commit") and not n.get("assumed")]


def parts_of(notes, asks):
    for n in notes:
        for p in n.get("parts", []):
            yield f"note {n.get('id')}", p
    for a in asks:
        if isinstance(a.get("part"), dict):
            yield f"ask {a.get('id')}", a["part"]


def r4_box_in_view(s, notes, asks):
    """R4: each part box lies inside the viewport it was measured in."""
    out = []
    for where, p in parts_of(notes, asks):
        b = p.get("box", {})
        v = b.get("viewport", {})
        try:
            inside = b["x"] >= 0 and b["y"] >= 0 and b["x"] + b["w"] <= v["w"] and b["y"] + b["h"] <= v["h"]
        except (KeyError, TypeError):
            inside = False
        if not inside:
            out.append(f"R4 {where}: the box of part {p.get('id')} is not inside its viewport")
    return out


def r5_same_surface(s, notes, asks):
    """R5: every part names this surface."""
    return [f"R5 {where}: part {p.get('id')} names surface {p.get('surface')!r}, not {s.get('id')!r}"
            for where, p in parts_of(notes, asks) if p.get("surface") != s.get("id")]


def r6_ask_shape(s, notes, asks):
    """R6: a question has 25 words or fewer, and an answer has its time."""
    out = []
    for a in asks:
        if len(str(a.get("text", "")).split()) > 25:
            out.append(f"R6 ask {a.get('id')} has more than 25 words")
        if a.get("answer") is not None and not a.get("answered_at"):
            out.append(f"R6 ask {a.get('id')} has an answer with no answered_at")
    return out


def r7_whats_new(s, notes, asks):
    """R7: a website or app surface says where its What's new entries go: the file .kit/whats-new.json (the server writes it)."""
    if s.get("kind") in ("website", "app") and "whats-new.json" not in str(s.get("done", {}).get("whats_new", "")):
        return ["R7 done.whats_new does not name .kit/whats-new.json"]
    return []


def r8_notes(s, notes, asks):
    """R8: each note has a UUID or legacy id, stays within 65,536 bytes and 4,000 characters of text, and has no unknown field; an id is not used by two different notes."""
    out = [f"R8 note {n.get('id')}: {e}" for n in notes for e in note_problems(n)]
    _, rej = merge_notes([], notes)
    return out + [f"R8 note {r['id']}: {r['error']}" for r in rej if r["error"].startswith("conflict")]


RULES = {"R1": r1_debounce, "R2": r2_worker, "R3": r3_done_proof, "R4": r4_box_in_view, "R5": r5_same_surface, "R6": r6_ask_shape, "R7": r7_whats_new, "R8": r8_notes}


def check(s, notes, asks, rules=None):
    errs = [f"surface.json {e}" for e in validate(s, schema("surface.schema.json"))]
    if not isinstance(notes, list) or not isinstance(asks, list):
        return errs + ["notes.json and asks.json must each be a list"]
    for i, n in enumerate(notes):
        errs += [f"notes.json[{i}] {e}" for e in validate(n, schema("note.schema.json"))]
    for i, a in enumerate(asks):
        errs += [f"asks.json[{i}] {e}" for e in validate(a, schema("ask.schema.json"))]
    if errs:
        return errs  # the rules expect valid shapes; fix the schema errors first
    for name, rule in (rules or RULES).items():
        errs += rule(s, notes, asks)
    return errs


def load(folder):
    f = pathlib.Path(folder)
    s, n, a = [json.loads((f / x).read_text()) for x in ("surface.json", "notes.json", "asks.json")]
    if isinstance(n, dict) and "notes" in n:  # the file a review page saves: {"surface", "updated", "notes": [...]}
        n = n["notes"]
    return [s, n, a]


def report(folder):
    name = pathlib.Path(folder).name
    try:
        errs = check(*load(folder))
    except (OSError, ValueError) as e:
        errs = [f"cannot read the sample files: {e}"]
    for e in errs:
        print(f"✖ FAIL {name}: {e}")
    print(f"✔ PASS {name}" if not errs else f"✖ FAIL {name}: {len(errs)} problems")
    return 1 if errs else 0


# ---- selftest ----

def good():
    return load(HERE / "examples" / "website")


def bad_samples():
    """(label, the rule that must catch it or None for a schema error, mutate)"""
    def m_debounce(s, n, a): s.pop("debounce_seconds")
    def m_worker(s, n, a): s["worker"] = " "
    def m_done(s, n, a):
        d = next(x for x in n if x["status"] == "done")
        d.pop("commit", None); d.pop("assumed", None)
    def m_box(s, n, a): n[0]["parts"][0]["box"]["x"] = n[0]["parts"][0]["box"]["viewport"]["w"]
    def m_surface(s, n, a): n[0]["parts"][0]["surface"] = "another-surface"
    def m_words(s, n, a): a[0]["text"] = " ".join(["word"] * 26) + "?"
    def m_whatsnew(s, n, a): s["done"]["whats_new"] = "none today"
    def m_status(s, n, a): n[0]["status"] = "finished"
    def m_noparts(s, n, a): n[0]["parts"] = []
    def m_choices(s, n, a): a[0]["choices"] = ["Only one"]
    def m_agent(s, n, a): s["agent"].pop("mark")
    def m_extra(s, n, a): n[0]["parts"][0]["colour"] = "blue"
    def m_big(s, n, a): n[0]["history"] = [{"id": "9", "text": "x" * 70000, "status": "done"}]
    def m_badid(s, n, a): n[0]["id"] = "has a space"
    def m_conflict(s, n, a): n.append({**n[0], "text": "Another text with the same id."})
    def m_topextra(s, n, a): n[0]["colour"] = "blue"
    return [
        ("no debounce_seconds", "R1", m_debounce),
        ("an empty worker name", "R2", m_worker),
        ("a done note with no commit and no assumed answer", "R3", m_done),
        ("a part box outside its viewport", "R4", m_box),
        ("a part that names another surface", "R5", m_surface),
        ("a question of 26 words", "R6", m_words),
        ("a website that says no What's new store", "R7", m_whatsnew),
        ("a note over 65,536 bytes", "R8", m_big),
        ("a note id that is neither a UUID nor a legacy id", None, m_badid),
        ("one id used by two notes with different content", "R8", m_conflict),
        ("a status word the protocol does not know", None, m_status),
        ("a note with no parts", None, m_noparts),
        ("a question with one choice", None, m_choices),
        ("an agent with no mark", None, m_agent),
        ("a part with an unknown field", None, m_extra),
        ("a note with an unknown top-level field", None, m_topextra),
    ]


def selftest(brk=False):
    fails = 0

    def expect(label, ok):
        nonlocal fails
        print(("✔ PASS " if ok else "✖ FAIL ") + label)
        fails += not ok

    if brk:
        # Take each rule out. Its bad sample must then pass the check: proof that only the rule catches it.
        broke = 0
        for label, rule, mutate in bad_samples():
            if not rule:
                continue
            s, n, a = copy.deepcopy(good())
            mutate(s, n, a)
            rest = {k: v for k, v in RULES.items() if k != rule}
            caught = bool(check(s, n, a, rest))
            print(("✖ FAIL " if not caught else "✔ PASS ") + f"(break {rule}) {label} is rejected")
            broke += not caught
        print(f"◆ {broke} checks fail when their rule is taken out" + (" (expected: 9)" if broke != 9 else ""))
        return 0 if broke >= 2 else 1

    s, n, a = good()
    expect("the website example passes", not check(s, n, a))
    for label, rule, mutate in bad_samples():
        s, n, a = copy.deepcopy(good())
        mutate(s, n, a)
        errs = check(s, n, a)
        hit = [e for e in errs if e.startswith(rule)] if rule else errs
        expect(f"{label} is rejected" + (f" by {rule}" if rule else " by the schema"), bool(hit))
    u = "0b9f6c1e-3d4a-4f5b-8c7d-9e0a1b2c3d4e"
    one = {**copy.deepcopy(good()[1][0]), "id": u}
    expect("a UUID id is a good new note id, a legacy id is not a new id but still loads", not note_problems(one, True) and note_problems({**one, "id": "7"}, True) and not note_problems({**one, "id": "7"}))
    got, rej = merge_notes([one], [copy.deepcopy(one)])
    expect("safe resend: the same id with the same content gives one note and no error", len(got) == 1 and not rej)
    got, rej = merge_notes([one], [{**one, "text": "Other words"}])
    expect("the same id with other content is a conflict", len(got) == 1 and len(rej) == 1 and "conflict" in rej[0]["error"])
    got, rej = merge_notes([one], [{**one, "status": "sent"}])
    expect("a status change on the same id is not a conflict", len(got) == 1 and not rej)
    expect("an unknown schema keyword is an error", bool(validate("x", {"type": "string", "format": "email"})))
    expect("an integer is not a boolean", bool(validate(True, {"type": "integer"})))
    for ex in sorted(p for p in (HERE / "examples").iterdir() if p.is_dir()):
        expect(f"example {ex.name} passes", not check(*load(ex)))
    print("✔ selftest: 0 FAIL" if not fails else f"✖ selftest: {fails} FAIL")
    return 1 if fails else 0


def main(argv):
    if argv[:1] == ["--selftest"]:
        return selftest("--break" in argv)
    if argv[:1] == ["--examples"]:
        return max(report(p) for p in sorted((HERE / "examples").iterdir()) if p.is_dir())
    if len(argv) == 1:
        return report(argv[0])
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
