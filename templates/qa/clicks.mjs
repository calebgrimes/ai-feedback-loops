// clicks.mjs: click tests for the feedback controls, with the fake desktop layer. No real worker starts.
// Run: node qa/clicks.mjs   Done means 0 FAIL.
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const check = (name, js) => `eval=(() => { try { return (${js}) ? "✔ PASS ${name}" : "✖ FAIL ${name}"; } catch (e) { return "✖ FAIL ${name} (" + e.message + ")"; } })()`;
const steps = [
  check("the app starts inside the fake desktop app", `!document.getElementById("app").hidden && !document.getElementById("pointBtn").hidden`),
  "clicktext=Point and comment",
  "click=#starter h2",
  "type=#pop-text::Make the title bigger",
  "click=#pop-go",
  check("a pointed comment joins the queue and leaves a pin", `document.getElementById("qSend").textContent === "Send queue (1)" && document.querySelectorAll(".pin").length === 1`),
  "key=Escape",
  "clicktext=Send queue",
  "wait=600",
  check("Send queue starts ONE new change worker by name", `__runs.filter((r) => r.startsWith("claude --bg -n " + document.title + " change")).length === 1`),
  check("the brief carries the ledger rules", `["One worker edits the page at a time", "Merge main into your branch and read the live artifact", "WHATS_NEW", "Batch changes into one publish", "verify.py --selftest"].every((t) => __bg[0].includes(t))`),
  check("the brief holds the comment and what it pointed at", `__bg[0].includes("Make the title bigger") && __bg[0].includes("Pointed at: <h2")`),
  check("the queue clears after the send", `document.getElementById("qSend").hidden && !document.querySelector(".pin")`),
  // A worker by that name now runs: the next request goes into it, not into a new one.
  `eval=window.__agents = [{ id: "f0f0f0f0", pid: 4242, name: document.title + " change", state: "working" }], "ok"`,
  "rightclick=#starter p",
  check("right-click offers Change this app…", `(__menu || []).some((i) => i.label === "Change this app…")`),
  `eval=__menu.find((i) => i.label === "Change this app…").click(), "ok"`,
  "type=#c-text::Add a search box",
  "click=#c-go",
  "wait=3500",
  check("a second request reuses the running worker (no second --bg)", `__runs.filter((r) => r.includes("--bg")).length === 1 && __ptySpawns === 1`),
  check("it types the request as one bracketed paste, then Enter", `__pty[0].startsWith("\\x1b[200~") && __pty[0].includes("Add a search box") && __pty[0].endsWith("\\x1b[201~") && __pty[1] === "\\r"`),
  // A worker that waits on a question gets nothing typed into it.
  `eval=window.__waiting = true, "ok"`,
  `eval=document.getElementById("pop-text").value = "", "ok"`,
  "clicktext=Point and comment", "click=#starter h2", "type=#pop-text::Another change", "click=#pop-go", "key=Escape",
  "clicktext=Send queue", "wait=600",
  check("a worker that waits on a question gets no typing; the queue stays", `__ptySpawns === 1 && document.getElementById("qSend").textContent === "Send queue (1)" && document.getElementById("qErr").textContent.includes("waits on a question")`),
  "clicktext=Requests", "wait=300",
  check("Requests lists the rows of changes.md", `document.querySelectorAll("#reqList li").length >= 1 && !document.getElementById("reqErr").textContent`),
  "key=Escape",
  "click=#gearBtn", "click=#tsUp",
  check("the text size control changes and saves the size", `document.documentElement.style.getPropertyValue("--scale") === "1.05"`),
  `eval=(document.getElementById("themeSel").value = "dark", document.getElementById("themeSel").dispatchEvent(new Event("change")), "ok")`,
  check("the theme control sets dark", `document.documentElement.dataset.theme === "dark"`),
  "key=Escape",
  // Claude asks: a question file (as tools/ask.py writes it) shows in the card, with the outline on its part.
  `eval=__put(__app.askDir() + "/q-1.json", JSON.stringify({ id: "q-1", text: "Should Requests move to the left?", point: '<button#reqBtn.btn.ghost> "Requests"', choices: ["Move it", "Keep it"], request: 1, created: "2026-01-01T00:00:00Z" })), "ok"`,
  `eval=__put(__app.askDir() + "/broken.json", "{not json"), "ok"`,
  "wait=1500",
  check("a question shows in the Claude asks card, and a broken file is skipped", `!document.getElementById("askPanel").hidden && document.querySelectorAll("#askList [data-q]").length === 1 && document.getElementById("askList").textContent.includes("Should Requests move")`),
  check("the pointed part gets the dashed outline and label", `(() => { const m = [...document.querySelectorAll(".claude-mark")].pop(), t = document.getElementById("reqBtn").getBoundingClientRect(); if (!m) return false; const r = m.getBoundingClientRect(); return Math.abs(r.left - t.left) <= 6 && Math.abs(r.top - t.top) <= 6 && m.textContent.includes("◆"); })()`),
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
];
let out = "";
try { out = execFileSync("node", [join(here, "desk.mjs"), "--hash", "qa", ...steps], { encoding: "utf8" }); }
catch (e) { out = String(e.stdout || "") + String(e.message || e); }
const lines = out.split("\n").filter((l) => /PASS|FAIL|✖/.test(l));
console.log(lines.join("\n"));
const fails = lines.filter((l) => l.includes("✖")).length, passes = lines.filter((l) => l.includes("✔ PASS")).length;
console.log(`${fails ? "✖" : "✔"} ${passes} PASS, ${fails} FAIL`);
process.exit(fails ? 1 : 0);
