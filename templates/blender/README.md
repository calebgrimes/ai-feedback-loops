# The Blender surface

Select objects in the 3D viewport, write a note, and an AI worker gets it with the object names. The worker asks questions that show in Blender. It makes changes and marks the notes done. Blender then shows "✔ DONE" on those objects.

Needs Blender 4.2 or newer (tested in 5.3).

## Install
1. In Blender: Edit > Preferences > Add-ons > the menu (top right) > Install from Disk. Pick `ai_feedback_loops.py` from this folder. Turn it on.
2. Open the add-on's preferences. Set the doorbell token and the doorbell surface name (see Doorbell below).
3. Save your .blend file. The add-on works in the folder of that file, and it does nothing in an unsaved file ("✖ Save the file first").
4. Add the surface to `~/.config/ai-feedback-loops/surfaces.json`:
   ```json
   {"id": "blender", "name": "Blender", "adapter": "blender", "agent": "claude",
    "worker": "Blender change", "project": "~/3d/my-scene"}
   ```
   `project` is the folder of the .blend file. The worker uses the Blender MCP server it already has to change the scene.

## Doorbell
The add-on rings the doorbell (`scripts/doorbell.py`) when notes go. The doorbell does not read `surfaces.json`, so add the surface to `~/.config/ai-feedback-loops/doorbell.json` too:
```json
{"name": "Blender", "worker": "Blender change", "project": "~/3d/my-scene",
 "allow": ["127.0.0.1"], "token": "<long random text>"}
```
Put the same `name` and `token` in the add-on's preferences. The ring carries the surface name and a count. It never carries note text.

## Use it
1. Press N in the 3D viewport. Open the "Feedback" tab.
2. Select one or more objects. Write the note. Press Send.
3. Wait 20 s, or press Send now. A new note restarts the wait. Typing or editing pauses it.
4. The panel shows "◐ SENT" until the worker marks the note DONE. Then it shows "✔ DONE". The same marks show on the objects in the viewport.
5. A question from the worker shows in the panel. Press a choice, or type an answer.

## Files the add-on writes
- `<folder>/.kit/blender-queue.json`: notes that wait.
- `<folder>/.kit/notes.json`: sent notes, in the same form as Site Review.
- `<folder>/ask/<id>.json`: it adds `answer` and `answeredAt` to a question.
The worker marks a note done by writing the note id and `DONE` in a row of `<folder>/changes.md`. The `mark_done` tool does it.

## Check it
```
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/blender_check.py
```
It uses a temp folder and a temp profile. It does not touch your real Blender settings.

## Limits
- The part id is the custom property `afl_id` on the object. A copied object gets a new id.
- One send at a time. A failed ring keeps the notes saved. Press Send now to ring again.
- Edit works for a note that has not gone yet. Delete works for any note.
- The overlay draws only in a visible 3D viewport.
