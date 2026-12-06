// clicks.mjs: click tests for the feedback controls, with the fake desktop layer. No real worker starts.
// Run: node qa/clicks.mjs   Done means 0 FAIL.   node qa/clicks.mjs --break proves the look checks can fail.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { lookSteps, LOOK_NAMES } from "./look_steps.mjs";
import { quickSteps, QUICK_NAMES } from "./quick_steps.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const check = (name, js) => `eval=(() => { try { return (${js}) ? "✔ PASS ${name}" : "✖ FAIL ${name}"; } catch (e) { return "✖ FAIL ${name} (" + e.message + ")"; } })()`;
const steps = [
  check("the app starts inside the fake desktop app", `!document.getElementById("app").hidden && !document.getElementById("pointBtn").hidden`),
  check("the bar shows no words by default: only icons, counts, and numbers", `["pointBtn", "reqBtn", "gearBtn"].every((id) => !/[A-Za-z]{3,}/.test(document.getElementById(id).innerText))`),
  `eval=__app.sendWait = 1500, window.__haiku = '{"notes":[{"n":1,"size":"large"}],"groups":[[1]]}', "ok"`,
  "clicktext=Point and comment",
  "click=#starter h2",
  "type=#pop-text::Make the title bigger",
  check("the comment box names the part in plain words, no code", `(() => { const t = document.getElementById("pop-what").textContent; return t.length > 0 && !t.includes("<") && !t.includes("#") && document.getElementById("pop").dataset.what.startsWith("<h2") && !!document.querySelector(".pcout.pcx") && !!document.querySelector(".gpill") && document.querySelector(".gpill").textContent === "1 part"; })()`),
  check("the hover box is hidden once the comment box opens", `getComputedStyle(document.getElementById("hl")).display === "none"`),
  check("Cancel and Send are round 34px icon buttons with an aria-label, a title, and an icon", `["pop-cancel", "pop-go"].every((id) => { const b = document.getElementById(id); return b.offsetWidth >= 34 && b.offsetWidth <= 36 && b.offsetHeight === b.offsetWidth && !!b.querySelector("svg") && !b.querySelector(".lb").offsetWidth && b.getAttribute("aria-label") === (id === "pop-cancel" ? "Cancel" : "Send") && b.title.length > 5; }) && document.getElementById("pop-go").getAttribute("aria-keyshortcuts") === "Meta+Enter Control+Enter"`),
  check("the comment field stays inside the card, with short text", `(() => { const a = document.getElementById("pop-text").getBoundingClientRect(), b = document.getElementById("pop").getBoundingClientRect(); return a.width > 0 && a.right <= b.right + .5 && a.left >= b.left - .5; })()`),
  check("the comment field grows with its text and shrinks back", `(() => { const t = document.getElementById("pop-text"), v = t.value, h0 = t.offsetHeight; t.value = v + "\\nline two\\nline three"; t.dispatchEvent(new Event("input")); const h1 = t.offsetHeight; t.value = v; t.dispatchEvent(new Event("input")); return h1 > h0 + 30 && h1 <= 131 && t.offsetHeight === h0; })()`),
  "click=#pop-go",
  check("the hover box stays hidden after Send", `getComputedStyle(document.getElementById("hl")).display === "none"`),
  check("Send shows ◐ SENT (Cancel hidden) in a copy of the box, while the real box is already closed", `(() => { const c = document.querySelector(".pcsent"); return !!c && c.textContent.includes("◐ SENT") && c.querySelector(".ghost").hidden && document.getElementById("pop").hidden; })()`),
  check("one Send: the note waits while Point is on (the chip says ⏸), and a pin shows", `document.getElementById("qSend").title === "⏸ 1 note wait" && document.querySelectorAll(".pin").length === 1 && __bg.length === 0 && !document.getElementById("c-queue")`),
  "wait=1800",
  check("Point is on, so the wait is over its 1.5 s and still nothing starts, and no quick call runs while notes only wait", `__bg.length === 0 && __sizeAsks.length === 0 && document.getElementById("qSend").title === "⏸ 1 note wait"`),
  "key=Escape", "wait=300",
  check("when Point ends, the chip counts down again", `/^◐ 1 note · send in \\d s$/.test(document.getElementById("qSend").title) && __bg.length === 0`),
  check("the notes chip is an icon with the count, no countdown and no words", `/^◐ 1$/.test(document.getElementById("qSend").innerText.trim()) && !/[A-Za-z]{3,}/.test(document.getElementById("qSend").innerText)`),
  check("each icon button has an aria-label and a title with the full words", `["pointBtn", "reqBtn", "askBtn", "qSend", "gearBtn"].every((id) => { const b = document.getElementById(id); return (b.getAttribute("aria-label") || "").length > 2 && (b.title || "").length > 2; })`),
  "clicktext=Point and comment",
  // a second note, then the list: edit one, delete one. The wait stops while the list is open.
  "click=#starter p", "type=#pop-text::Delete me", "click=#pop-go",
  "click=#qSend", "wait=2500",
  check("the wait stops while the list is open", `__bg.length === 0 && document.getElementById("qSend").title === "⏸ 2 notes wait"`),
  `click=[aria-label="Delete note 2"]`,
  check("✕ Delete removes the note and its pin", `__app.notes.list().length === 1 && document.querySelectorAll(".pin").length === 1 && !document.getElementById("qList").textContent.includes("Delete me")`),
  `click=[aria-label="Edit note 1"]`,
  `eval=document.querySelector("#qList textarea").value = "Make the title much bigger", "ok"`,
  `click=[aria-label="Edit note 1"]`, "wait=300",
  check("Edit saves the new text", `__app.notes.list()[0].text === "Make the title much bigger" && __sizeAsks.length === 0`),
  "key=Escape", "wait=2300",
  check("20 s after the last note (here 1.5 s) the notes go by themselves to ONE new worker, after ONE quick call", `__runs.filter((r) => r.startsWith("claude --bg -n " + document.title + " change")).length === 1 && __sizeAsks.length === 1 && __runs.filter((r) => r.startsWith("claude -p --model haiku --tools  --no-session-persistence")).length === 1`),
  check("the brief carries the ledger rules", `["One worker edits the page at a time", "Merge main into your branch and read the live artifact", "WHATS_NEW", "Batch changes into one publish", "verify.py --selftest"].every((t) => __bg[0].includes(t))`),
  check("the brief says to edit changes.md in the app's folder, not in a worktree", `__bg[0].includes("Edit changes.md in the app's folder itself, never a copy inside a git worktree")`),
  check("the brief holds the note, what it pointed at, and the large-change rule", `__bg[0].includes("(large) Pointed at: <h2") && __bg[0].includes("Make the title much bigger") && __bg[0].includes("ask the person one question in the app") && !__bg[0].includes("Delete me")`),
  check("the list clears after the send, and the pin keeps ◐ until the change is DONE", `document.getElementById("qSend").hidden && document.querySelectorAll(".pin").length >= 1 && [...document.querySelectorAll(".pin")].every((p) => p.querySelector("i")?.textContent === "◐")`),
  // The worker marks its row DONE: the stamp lands on the part, then the marks fade.
  `eval=window.__ledger += "| 2 | Make the title much bigger | DONE abc1234 | |\\n", "ok"`, "wait=1600",
  check("when the change is DONE, a tilted ✔ DONE stamp lands on the changed part", `(() => { const s = document.querySelector(".pcstamp"); return !!s && s.textContent === "✔ DONE" && getComputedStyle(s).borderTopColor === "rgb(255, 255, 255)" && s.getBoundingClientRect().height > 0; })()`),
  "wait=2400",
  check("then the stamp and the pins are gone", `!document.querySelector(".pcstamp") && !document.querySelector(".pin") && !document.querySelector(".pcout")`),
  // A worker by that name now runs: the next notes go into it, not into a new one.
  `eval=window.__agents = [{ id: "f0f0f0f0", pid: 4242, name: document.title + " change", state: "working" }], window.__haiku = "", "ok"`,
  "key=Escape",
  "rightclick=#starter p",
  check("right-click offers Change this app…", `(__menu || []).some((i) => i.label === "Change this app…")`),
  `eval=__menu.find((i) => i.label === "Change this app…").click(), "ok"`,
  "type=#c-text::Add a search box",
  "click=#c-go",
  check("the Change dialog has one Send, and its note waits in the same list", `!document.getElementById("chgDlg").open && __app.notes.list().length === 1 && __ptySpawns === 0`),
  "wait=4500",
  check("a second batch reuses the running worker (no second --bg)", `__runs.filter((r) => r.includes("--bg")).length === 1 && __ptySpawns === 1`),
  check("it types the batch as one bracketed paste, then Enter", `__pty[0].startsWith("\\x1b[200~") && __pty[0].includes("Add a search box") && __pty[0].endsWith("\\x1b[201~") && __pty[1] === "\\r"`),
  // A worker that waits on a question gets nothing typed into it, and the timer does not try again by itself.
  `eval=window.__waiting = true, "ok"`,
  "clicktext=Point and comment", "click=#starter h2", "type=#pop-text::Another change", "click=#pop-go", "key=Escape",
  "wait=2500",
  check("the ◐ SENT picture closes after about 1 s", `document.querySelectorAll(".pcsent").length === 0`),
  check("a failed send holds the note and shows why", `__ptySpawns === 1 && document.getElementById("qSend").title === "✖ 1 note not sent" && document.getElementById("qErr").textContent.includes("waits on a question")`),
  `eval=window.__n = __runs.length, "ok"`, "wait=2500",
  check("a held note is not sent again by the timer", `__runs.length === __n`),
  "click=#qClear",
  check("Delete all empties the list", `!__app.notes.list().length && document.getElementById("qSend").hidden`),
  // Drag select and group select: each part gets a select box; one note for the group.
  "clicktext=Point and comment",
  "drag=#starter h2::#starter p.muted",
  check("drag select picks each part inside the frame (not the card around them)", `document.querySelectorAll(".selbox").length === 3 && document.getElementById("pop-what").textContent.startsWith("3 parts") && document.querySelector(".gpill").textContent === "3 selected"`),
  check("each select box sits on its part, with EIGHT handles (4 corners, 4 sides)", `(() => { const b = document.querySelector(".selbox").getBoundingClientRect(), t = document.querySelector("#starter h2").getBoundingClientRect(); return Math.abs(b.left - t.left) <= 4 && Math.abs(b.top - t.top) <= 4 && [...document.querySelectorAll(".selbox")].every((x) => x.querySelectorAll("i").length === 8); })()`),
  "click=#pop-cancel",
  check("Cancel clears the select boxes", `!document.querySelector(".selbox") && document.getElementById("pop").hidden`),
  "drag=#legend",
  check("a part inside a picked part is not picked again (the list, not each of its items)", `document.querySelectorAll(".selbox").length === 1 && document.getElementById("pop").dataset.what.startsWith("<ul#legend") && document.getElementById("pop-what").textContent === "State marks this app uses"`),
  "click=#pop-cancel",
  "shiftclick=#starter h2", "shiftclick=#legend",
  check("Shift-click builds a group, with an outline on each part, a Group of 2 pill, and no comment box yet", `document.querySelectorAll(".pcout.pcx").length === 2 && document.querySelector(".gpill").textContent === "Group of 2" && document.getElementById("pop").hidden`),
  "click=#starter p.muted",
  check("a plain click on the last part opens one comment box for the group", `!document.getElementById("pop").hidden && document.getElementById("pop-what").textContent.startsWith("3 parts")`),
  "type=#pop-text::Line these up", "click=#pop-go",
  check("the group note names every part and drops a pin on each", `(() => { const n = __app.notes.list()[0]; return n.where.split(" + ").length === 3 && n.where.includes("<ul#legend") && document.querySelectorAll(".pin").length === 3; })()`),
  `eval=document.getElementById("qClear").click(), "ok"`, "key=Escape",
  `eval=window.__waiting = false, "ok"`,
  "clicktext=Requests", "wait=300",
  check("Requests lists the rows of changes.md", `document.querySelectorAll("#reqList li").length >= 1 && !document.getElementById("reqErr").textContent`),
  "key=Escape",
  "click=#gearBtn", "click=#tsUp",
  check("the text size control changes and saves the size", `document.documentElement.style.getPropertyValue("--scale") === "1.05"`),
  `eval=(document.getElementById("themeSel").value = "dark", document.getElementById("themeSel").dispatchEvent(new Event("change")), "ok")`,
  check("the theme control sets dark", `document.documentElement.dataset.theme === "dark"`),
  "key=Escape",
  // Claude asks: a question file (as tools/ask.py writes it) shows in the card, with the outline on its part.
  `eval=__put(__app.askDir() + "/q-1.json", JSON.stringify({ id: "q-1", text: "Should Requests move to the left?", point: '<button#reqBtn.btn.ghost> "Requests"', choices: ["Move it", "Keep it"], demo: { dx: -60, dy: 0, dw: 0, dh: 0 }, request: 1, created: "2026-01-01T00:00:00Z" })), "ok"`,
  `eval=__put(__app.askDir() + "/broken.json", "{not json"), "ok"`,
  "wait=1500",
  check("a question shows in the Claude asks card, and a broken file is skipped", `!document.getElementById("askPanel").hidden && document.querySelectorAll("#askList [data-q]").length === 1 && document.getElementById("askList").textContent.includes("Should Requests move")`),
  check("the pointed part gets the dashed outline and label", `(() => { const m = [...document.querySelectorAll(".claude-mark")].pop(), t = document.getElementById("reqBtn").getBoundingClientRect(); if (!m) return false; const r = m.getBoundingClientRect(); return Math.abs(r.left - t.left) <= 6 && Math.abs(r.top - t.top) <= 6 && m.textContent.includes("◆"); })()`),
  check("Claude's arrow goes to the part, and a ghost shows the idea", `document.getElementById("claude-cursor").style.opacity === "1" && !!document.querySelector(".claude-ghost") && document.querySelector(".claude-mark").classList.contains("pulse")`),
  `eval=(window.__th = document.documentElement.dataset.theme, document.documentElement.dataset.theme = "light", "ok")`,
  check("Claude's arrow is ORANGE in light mode and carries a Claude tag", `getComputedStyle(document.querySelector("#claude-cursor path")).fill === "rgb(255, 159, 10)" && document.querySelector("#claude-cursor span").textContent === "Claude"`),
  check("the asked part has the orange long-short dash outline", `(() => { const d = document.querySelector(".claude-mark .pcout.claude .dash"); return !!d && getComputedStyle(d).strokeDasharray.split(/[ ,]+/).length === 4 && getComputedStyle(d).stroke === "rgb(255, 159, 10)"; })()`),
  `eval=(document.documentElement.dataset.theme = window.__th, "ok")`,
  check("the badge counts one open question", `document.getElementById("askBadge").textContent === "1" && !document.getElementById("askBadge").hidden`),
  "clicktext=Move it", "wait=500",
  check("a choice is written into the same question file", `JSON.parse(__mem[__app.askDir() + "/q-1.json"]).answer === "Move it" && !(__app.askDir() + "/q-1.json.page.tmp" in __mem)`),
  check("the badge goes away when no question is open", `document.getElementById("askBadge").hidden`),
  `eval=__put(__app.askDir() + "/q-2.json", JSON.stringify({ id: "q-2", text: "What should the empty list say?", created: "2026-01-01T00:01:00Z" })), "ok"`,
  "wait=1500",
  "type=#askList [data-q=q-2] .askt::Nothing yet", "key=Enter", "wait=500",
  check("a typed answer is written into the question file", `JSON.parse(__mem[__app.askDir() + "/q-2.json"]).answer === "Nothing yet"`),
  "click=#askX",
  check("✕ closes the card", `document.getElementById("askPanel").hidden`),
  "key=q",
  check("Q opens the card again", `!document.getElementById("askPanel").hidden`),
  "key=q",
  `eval=(document.getElementById("lblChk").click(), "ok")`,
  check("the toggle shows the words: Show word labels puts a word beside each icon", `document.body.classList.contains("labels") && document.getElementById("pointBtn").innerText.includes("Point and comment") && document.getElementById("reqBtn").innerText.includes("Requests") && document.getElementById("askBtn").innerText.includes("Questions")`),
  `eval=(document.getElementById("lblChk").click(), "ok")`,
  check("and turning it off takes the words away again", `!document.body.classList.contains("labels") && !/[A-Za-z]{3,}/.test(document.getElementById("pointBtn").innerText)`),
  // The What's new tour: nav bar, ring, Claude's arrow, keys, Show it, the catch-up list, and the Guide.
  check("every item starts unseen, and the gear shows the count", `__app.guide.unseen().length === __app.guide.newest().length && document.getElementById("gdBadge").textContent === String(__app.guide.newest().length)`),
  `eval=__app.guide.start({ items: __app.guide.newest() }), "ok"`,
  "wait=1700",
  check("the nav bar shows the version and the step", `!document.getElementById("gdNav").hidden && document.getElementById("gdTag").textContent.startsWith("v1 · 1 of ")`),
  check("the blue ring surrounds the part", `(() => { const a = document.getElementById("gdRing").getBoundingClientRect(), t = document.getElementById("pointBtn").getBoundingClientRect(); return !document.getElementById("gdRing").hidden && a.left <= t.left && a.top <= t.top && a.right >= t.right && a.bottom >= t.bottom; })()`),
  check("the card does not cover the part", `(() => { const c = document.getElementById("gdCard").getBoundingClientRect(), t = document.getElementById("pointBtn").getBoundingClientRect(); return c.right <= t.left || c.left >= t.right || c.bottom <= t.top || c.top >= t.bottom; })()`),
  check("Claude's arrow glides through the demo and nothing is pressed", `document.getElementById("claude-cursor").style.opacity === "1" && !document.body.classList.contains("pointing")`),
  `eval=window.__nav = JSON.stringify(document.getElementById("gdNav").getBoundingClientRect()), "ok"`,
  "key=ArrowRight", "wait=300",
  check("→ goes on, and the nav bar stays in one place", `document.getElementById("gdTag").textContent.includes("2 of ") && JSON.stringify(document.getElementById("gdNav").getBoundingClientRect()) === __nav`),
  `eval=__app.guide.start({ items: __app.guide.newest(), ix: __app.guide.newest().length - 1 }), "ok"`, "wait=300",
  check("a hidden part gets a Show it button", `!document.getElementById("gdShow").hidden && !document.getElementById("gdMiss").hidden`),
  "click=#gdShow", "wait=600",
  check("Show it opens the panel that holds the part, and the ring finds it", `!document.getElementById("gearPop").hidden && !document.getElementById("gdRing").hidden`),
  "key=Escape", "wait=200",
  check("Esc ends the tour and puts the panel back", `document.getElementById("gdNav").hidden && document.getElementById("gearPop").hidden`),
  check("seen steps leave the count", `__app.guide.unseen().length < __app.guide.newest().length`),
  `eval=__app.guide.list(), "ok"`, "wait=200",
  check("the catch-up list offers Play all unseen", `!!document.getElementById("gdPlayAll")`),
  "click=#gdMarkAll",
  check("Mark all as seen clears the count", `__app.guide.unseen().length === 0 && document.getElementById("gdBadge").hidden`),
  "key=Escape", "key=?", "wait=200",
  check("? opens the Guide", `!document.getElementById("gdGuide").hidden && document.querySelectorAll("#gdChaps details").length >= 2`),
  // Command+Enter and Ctrl+Enter send a comment. Plain Enter is a new line.
  "key=Escape", `eval=window.__n0 = __app.notes.list().length, "ok"`,
  "clicktext=Point and comment", "click=#starter h2", "type=#pop-text::Key test", "key=Enter",
  check("plain Enter does not send: the box stays open and the note count is the same", `!document.getElementById("pop").hidden && __app.notes.list().length === __n0 && document.getElementById("pop-text").value.includes("\\n")`),
  `eval=(document.getElementById("pop-text").value += "W".repeat(400), "ok")`,
  check("the comment field stays inside the card, with very long text", `(() => { const a = document.getElementById("pop-text").getBoundingClientRect(), b = document.getElementById("pop").getBoundingClientRect(); return a.width > 0 && a.right <= b.right + .5 && a.left >= b.left - .5; })()`),
  "key=Meta+Enter",
  check("Command+Enter in the comment box sends the note", `document.getElementById("pop").hidden && __app.notes.list().length === __n0 + 1 && !!document.querySelector(".pcsent")`),
  "click=#starter p", "type=#pop-text::Ctrl key test", "key=Control+Enter",
  check("Ctrl+Enter in the comment box sends the note", `document.getElementById("pop").hidden && __app.notes.list().length === __n0 + 2`),
  // The whole page can be picked; its name must not carry the page's style text.
  `eval=(document.documentElement.prepend(Object.assign(document.createElement("style"), { textContent: ".zzmark{color:red}" })), "ok")`,
  `eval=(document.getElementById("hl").style.display = "block", document.documentElement.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 })), "ok")`,
  check("the hover box is hidden once the comment box opens, even with no scroll", `getComputedStyle(document.getElementById("hl")).display === "none"`),
  check("a picked page keeps its style text out of its name", `(() => { const w = document.getElementById("pop").dataset.what; return !document.getElementById("pop").hidden && w.includes("<html") && !w.includes("zzmark"); })()`),
  "type=#pop-text::Page note", "click=#pop-go",
  check("a picked page gets a valid selector: html", `(() => { const q = __app.notes.list().at(-1).sels[0]; return q === "html" && document.querySelector(q) === document.documentElement; })()`),
  // The hover box follows the pointer over a part, and goes when the pointer leaves the page.
  `eval=(document.querySelector("#starter h2").dispatchEvent(new PointerEvent("pointermove", { bubbles: true })), "ok")`,
  check("the hover box shows over a part while pointing", `getComputedStyle(document.getElementById("hl")).display === "block"`),
  `eval=(document.documentElement.dispatchEvent(new Event("mouseleave")), "ok")`,
  check("the hover box hides when the pointer leaves the page", `getComputedStyle(document.getElementById("hl")).display === "none"`),
  `eval=(document.getElementById("chgDlg").dataset.where = "", document.getElementById("chgDlg").showModal(), "ok")`, "type=#c-text::Change by key", "key=Enter",
  check("plain Enter in the Change dialog does not send", `document.getElementById("chgDlg").open && __app.notes.list().length === __n0 + 3`),
  "key=Meta+Enter",
  check("Command+Enter in the Change dialog sends the note", `!document.getElementById("chgDlg").open && __app.notes.list().length === __n0 + 4`),
  // 0.5.3: the comment box stays inside the window as the field grows, and a fast double Command+Enter sends one note.
  "click=#starter h2", "type=#pop-text::Box test", "wait=400",
  `eval=(() => { const p = document.getElementById("pop"), t = document.getElementById("pop-text"); p.style.top = innerHeight - 130 + "px"; t.value = "line\\n".repeat(10); t.dispatchEvent(new Event("input")); return "ok"; })()`,
  check("the comment box stays inside the window as the field grows: Cancel and Send stay visible", `["pop", "pop-cancel", "pop-go"].every((id) => document.getElementById(id).getBoundingClientRect().bottom <= innerHeight)`),
  `eval=(window.__n2 = __app.notes.list().length, (() => { const t = document.getElementById("pop-text"); for (let i = 0; i < 2; i++) t.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", metaKey: true, bubbles: true })); })(), "ok")`,
  check("a fast double Command+Enter sends one note", `__app.notes.list().length === __n2 + 1`),
  ...lookSteps(check, { gear: "gearBtn", pop: "gearPop", ta: "pop-text", boxId: "pop", open: ["clicktext=Point and comment", "click=#starter h2"] }),
  // 0.8: the wait pauses while Point is on, the quick step, and the agent mark.
  "reload", "wait=900", "click=#qSend", "click=#qClear", "key=Escape", `eval=__app.sendWait = 3000, "ok"`,
  "clicktext=Point and comment", "click=#starter h2", "type=#pop-text::Pause test", "click=#pop-go", "wait=3600",
  `eval=window.__p1 = __bg.length + "|" + document.getElementById("qSend").title + "|" + document.body.classList.contains("pointing"), "ok"`,
  "key=Escape", "wait=1400",
  `eval=window.__p2 = __bg.length, "ok"`,
  "wait=2400",
  check(QUICK_NAMES.pause, `__p1 === "0|⏸ 1 note wait|true" && __p2 === 0 && __bg.length === 1`),
  ...quickSteps(check, { ns: "__app", q: "__app.notes.list()", sendNow: "__app.notes.sendNow()", gear: "gearBtn" }),
];
// --break: each run damages one new look feature in a copy of the page; the check named on the right must then fail.
const BREAKS = [
  ['grow($("pop-text")); $("pop-err")', '$("pop-err")', "the comment field grows with its text"],
  ["body.labels .lb { display: inline; }", "body.labels .lb { display: none; }", "the toggle shows the words"],
  [".lb { display: none; }", ".lb { display: inline; }", "the bar shows no words by default"],
  ['aria-label="Point and comment" title="Point and comment" hidden>', 'title="Point and comment" hidden>', "each icon button has an aria-label"],
  ['[[0, 0], [.5, 0], [1, 0], [1, .5], [1, 1], [.5, 1], [0, 1], [0, .5]].forEach(', "[[0, 0], [1, 0], [1, 1], [0, 1]].forEach(", "each select box sits on its part, with EIGHT handles"],
  ["? humanName(es[0]) :", "? nameOf(es[0]) :", "the comment box names the part in plain words"],
  ['go.className = "btn sent"; go.textContent = "◐ SENT";', 'go.className = "btn"; go.textContent = "Send";', "Send shows ◐ SENT"],
  ["setTimeout(() => c.remove(), 1000);", "setTimeout(() => {}, 1000);", "the ◐ SENT picture closes"],
  ['style="fill: var(--pc-or)"', 'style="fill: var(--accent)"', "Claude's arrow is ORANGE"],
  ["st.done > x.done0 && st.open === 0", "st.done > 999", "when the change is DONE, a tilted"],
  ['(ev.metaKey || ev.ctrlKey) && !ev.isComposing && !ev.target.closest("[hidden]")) { ev.preventDefault(); $(go).click(); }', '(ev.metaKey || ev.ctrlKey) && !ev.isComposing && !ev.target.closest("[hidden]")) { }', "Command+Enter in the comment box sends the note"],
  ['ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)', 'ev.key === "Enter"', "plain Enter does not send"],
  ['function openPop(x, y) {\n  $("hl").style.display = "none";\n', "function openPop(x, y) {\n", "the hover box is hidden once the comment box opens"],
  ['document.documentElement.addEventListener("mouseleave", () => { $("hl").style.display = "none"; });', "", "the hover box hides when the pointer leaves the page"],
  [".pcbox .btn.rnd { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: 34px; height: 34px; padding: 0;", ".pcbox .btn.rnd { width: auto; height: auto;", "Cancel and Send are round 34px icon buttons"],
  ['const t = (e.getAttribute?.("aria-label") || textOf(e) ||', 'const t = (e.getAttribute?.("aria-label") || e.textContent ||', "a picked page keeps its style text out of its name"],
  ["Edit changes.md in the app's folder itself, never a copy inside a git worktree", "Edit changes.md", "the brief says to edit changes.md in the app's folder"],
  ['if (e === document.documentElement) return "html"; if (e === document.body) return "body";', "", "a picked page gets a valid selector"],
  ['  $("pop-text").addEventListener("input", clampBox);\n', "", "the comment box stays inside the window as the field grows"],
  ['&& !ev.target.closest("[hidden]")) {', ") {", "a fast double Command+Enter sends one note", [['$("pop-text").value.trim(), t = popTarget; $("pop-text").value = "";', '$("pop-text").value.trim(), t = popTarget;']]],
  // 0.7
  [':root[data-ks="l"] { --ks: 1.2; }', ':root[data-ks="l"] { --ks: 1; }', LOOK_NAMES.size],
  ["width: min(calc(340px * var(--ks)), calc(100vw - 16px)); max-width: none;", "width: calc(340px * var(--ks)); max-width: none;", LOOK_NAMES.fit],
  [':root[data-kt="teal"] {', ':root[data-kt="tealx"] {', LOOK_NAMES.vars],
  [':root[data-kt="dark"] { --bg: #14181E; --panel: #1C222A; --ink: #E8ECF0;', ':root[data-kt="dark"] { --bg: #14181E; --panel: #1C222A; --ink: #5A6470;', LOOK_NAMES.contrast],
  ['try { localStorage.setItem("kit.look", JSON.stringify(look)); } catch {}', "", LOOK_NAMES.reload],
  ['$("lookReset").onclick = () => { look = { size: "m", theme: "blue" }; applyLook(); };', '$("lookReset").onclick = () => {};', LOOK_NAMES.reset],
  // 0.8
  ['const waitStops = () => pointing || !$("qPop").hidden', 'const waitStops = () => !$("qPop").hidden', QUICK_NAMES.pause],
  ["const plan = await quickStep(q); if (plan) q.forEach", "const plan = (await Promise.all(q.map((x) => quickStep([x]))))[0]; if (plan) q.forEach", QUICK_NAMES.one],
  ["startChange(queueBrief(q, plan), \"\")", "startChange(queueBrief(q), \"\")", QUICK_NAMES.group],
  ["l.length === n && new Set(l).size === n && ", "", QUICK_NAMES.bad],
  ["sleep(__app.quickWait).then(() => null)", "new Promise(() => {})", QUICK_NAMES.slow],
  ['try { localStorage.setItem("kit.agent", a); } catch {} paintMark();', "paintMark();", QUICK_NAMES.marks],
  ["(a.model && !model)", "false", QUICK_NAMES.agent],
];
const desk = (extra) => { try { return execFileSync("node", [join(here, "desk.mjs"), ...extra, "--hash", "qa", ...steps], { encoding: "utf8" }); } catch (e) { return String(e.stdout || "") + String(e.message || e); } };
if (process.argv.includes("--break")) {
  const base = execFileSync("python3", ["-c", `import sys; sys.path.insert(0, ${JSON.stringify(here)}); import build_preview as b; sys.stdout.write(b.build())`], { encoding: "utf8", maxBuffer: 1 << 26 });
  const dir = mkdtempSync(join(tmpdir(), "clicks-break-")); let code = 0;
  for (const [a, b, name, more] of BREAKS.slice(+process.env.BREAK_FROM || 0, +process.env.BREAK_TO || undefined)) { // BREAK_FROM and BREAK_TO pick a slice
    if (![a, ...(more || []).map((m) => m[0])].every((x) => base.includes(x))) { console.log(`✖ FAIL break not found: ${a}`); code = 1; continue; }
    let broken = base.replace(a, b); for (const [x, y] of more || []) broken = broken.replace(x, y);
    writeFileSync(join(dir, "p.html"), broken);
    const fails = desk(["--url", "file://" + join(dir, "p.html")]).split("\n").filter((l) => l.startsWith("✖ FAIL ")).map((l) => l.slice(7));
    const ok = fails.some((f) => f.startsWith(name));
    console.log(`${ok ? "✔ PASS" : "✖ FAIL"} break "${a.slice(0, 50)}" makes "${name}" fail`); code ||= ok ? 0 : 1;
  }
  rmSync(dir, { recursive: true, force: true }); process.exit(code);
}
const out = desk([]);
const lines = out.split("\n").filter((l) => /PASS|FAIL|✖/.test(l));
console.log(lines.join("\n"));
const fails = lines.filter((l) => l.includes("✖")).length, passes = lines.filter((l) => l.includes("✔ PASS")).length;
console.log(`${fails ? "✖" : "✔"} ${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
