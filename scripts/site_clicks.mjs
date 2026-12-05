// site_clicks.mjs: click tests for the Site Review page, in real headless Chrome with the fake desktop layer. No real worker starts.
// It builds a fake site, runs site_review.py make, serves the review folder on 127.0.0.1, and drives it with templates/qa/desk.mjs.
//   node scripts/site_clicks.mjs           Done means 0 FAIL. SHOTS=<folder> also saves two screenshots there.
//   node scripts/site_clicks.mjs --break   One run per break (auto-send, Delete, drag select, Edit, size before send, read from this Mac, eight handles, plain name, ◐ SENT, orange arrow, DONE stamp, Command+Enter, hover box, stuck note, field width, worker brief); each run must fail its check.
// Limit: headless Chrome starts no native drag from test events, so the guard against a link drag is not proven here.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), kit = join(here, ".."), BREAK = process.argv.includes("--break");
const t = mkdtempSync(join(tmpdir(), "site-clicks-")), site = join(t, "site"), out = join(t, "review");
const pages = {
  "index.html": '<!doctype html><title>Home</title><body style="font:18px system-ui;padding:24px"><h1 id="title">Example</h1><p class="lead">Lead text for the page.</p><ul id="list"><li>One</li><li>Two</li></ul><nav style="display:inline-block"><a href="/about/">About</a><br><span id="tag" style="margin-left:60px">New</span></nav></body>',
  "about/index.html": '<!doctype html><title>About</title><body style="font:18px system-ui;padding:24px"><h2 id="team">Team</h2><p>We make things.</p></body>',
};
for (const [rel, body] of Object.entries(pages)) { mkdirSync(dirname(join(site, rel)), { recursive: true }); writeFileSync(join(site, rel), body); }
execFileSync("python3", [join(here, "site_review.py"), "make", "--site", site, "--name", "Test Site", "--out", out, "--repo", site], { stdio: "ignore" });
cpSync(site, join(out, "site"), { recursive: true });
// Each break damages one feature in a copy of the page; its check (the name on the right) must then fail.
const BREAKS = [
  ["body.labels .lb{display:inline}", "body.labels .lb{display:none}", "the toggle shows the words"],
  [".lb{display:none}", ".lb{display:inline}", "the bar shows no words by default"],
  ['aria-label="Point and comment" title="Point and comment">', 'title="Point and comment">', "each icon button has an aria-label"],
  ['if (ready) sendAll(); else', 'if (false) sendAll(); else', "the notes go by themselves after the wait"],
  ["rm.onclick = () => { queue.splice(i, 1); saveQueue(); };", "rm.onclick = () => {};", "✕ Delete removes the note and its pin"],
  [".filter((e) => !inside.has(e.parentElement))", "", "a part inside a picked part is not picked again"],
  ["if (v && v !== x.text) { x.text = v;", "if (v && v !== x.text) {", "Edit saves the new text"],
  ["await Promise.all(q.map(sizeOf)); ", "", "notes added before full access are sized before they go"],
  ["const live = () => ready && !!D?.fs;", "const live = () => false;", "with full access the page reads the site from this Mac"],
  ["for (const [x, y] of [[0, 0], [.5, 0], [1, 0], [1, .5], [1, 1], [.5, 1], [0, 1], [0, .5]]) {", "for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {", "drag select inside the page puts a select box with EIGHT handles"],
  ["? humanName(es[0]) :", "? nameOf(es[0]) :", "the comment box names the part in plain words"],
  ['go.className = "btn sent"; go.textContent = "◐ SENT";', 'go.className = "btn"; go.textContent = "Send";', "Send shows ◐ SENT"],
  ['fill="#FF9F0A" stroke="#fff" stroke-width="2.4"', 'fill="#0072B2" stroke="#fff" stroke-width="2.4"', "Claude's arrow is ORANGE"],
  ["st.done > x.done0 && st.open === 0", "st.done > 999", "when the change is DONE, a tilted"],
  ['(ev.metaKey || ev.ctrlKey) && !ev.isComposing) { ev.preventDefault(); $("popGo").click(); }', '(ev.metaKey || ev.ctrlKey) && !ev.isComposing) { }', "Command+Enter in the comment box sends the note"],
  ['ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)', 'ev.key === "Enter"', "plain Enter does not send"],
  ['function openPop(ev) {\n  $("hl").style.display = "none";\n', "function openPop(ev) {\n", "the hover box is hidden once the comment box opens"],
  ['d.documentElement.addEventListener("mouseleave", () => { $("hl").style.display = "none"; });', "", "the hover box hides when the pointer leaves the page copy"],
  ["clr.onclick = () => { sent.splice(sent.indexOf(x), 1);", "clr.onclick = () => { ", "a stuck sent note can be cleared"],
  [".pop.pcbox textarea{box-sizing:border-box;display:block;", ".pop.pcbox textarea{display:block;", "the comment field stays inside the card"],
  [".pop.pcbox .btn.rnd{display:inline-flex;align-items:center;justify-content:center;gap:6px;width:34px;height:34px;padding:0}", ".pop.pcbox .btn.rnd{width:auto;height:auto}", "Cancel and Send are round 34px icon buttons"],
  ['const t = (e.getAttribute?.("aria-label") || textOf(e) ||', 'const t = (e.getAttribute?.("aria-label") || e.textContent ||', "a picked page keeps its style text out of its name"],
  ["Always edit this changes.md in the main folder, never a copy inside a git worktree", "Edit changes.md", "the worker is told to keep changes.md in the main folder"],
];
const base = readFileSync(join(out, "review.html"), "utf8");
const fake = readFileSync(join(kit, "templates", "qa", "fake.js"), "utf8") + '\nwindow.claude = { use: async (n) => (n === "desktop" ? window.__deskFake : null) };\n';
function preview(brk, granted) { // the fake desktop layer and a stand-in for window.claude.use, then the page itself
  let page = base;
  if (brk) { if (!page.includes(brk[0])) throw new Error("break not found: " + brk[0]); page = page.replace(brk[0], brk[1]); }
  writeFileSync(join(out, "preview.html"), page.replace('<html lang="en">', '<html lang="en"><script>' + (granted ? "" : "window.__granted = false;\n") + fake.replace(/<\//g, "<\\/") + "</script>"));
}

const check = (name, js) => `eval=(() => { try { return (${js}) ? "✔ PASS ${name}" : "✖ FAIL ${name}"; } catch (e) { return "✖ FAIL ${name} (" + e.message + ")"; } })()`;
const F = 'document.querySelector("iframe").contentDocument';
const steps = [
  check("the bar shows no words by default: only icons, counts, and numbers", `["pointBtn", "reqBtn", "gearBtn"].every((id) => !/[A-Za-z]{3,}/.test(document.getElementById(id).innerText))`),
  `eval=__review.sendWait = 1500, window.__haiku = '{"size":"large"}', "ok"`, "wait=400",
  "clicktext=Point and comment",
  `eval=(${F}.querySelector("#title").dispatchEvent(new PointerEvent("pointermove", { bubbles: true })), "ok")`, // the pointer is over the part, so the hover box shows
  "click=frame:#title", "type=#popText::Make the title bigger",
  check("the comment box names the part in plain words, no code", `(() => { const t = document.getElementById("popWhat").textContent; return t.length > 0 && !t.includes("<") && !t.includes("#") && document.getElementById("pop").dataset.what.includes("<h1#title") && !!${F}.querySelector(".__rv-out.__rv-pick") && document.querySelector(".gpill").textContent === "1 part"; })()`),
  check("the hover box is hidden once the comment box opens", `getComputedStyle(document.getElementById("hl")).display === "none"`),
  check("Cancel and Send are round 34px icon buttons with an aria-label, a title, and an icon", `["popCancel", "popGo"].every((id) => { const b = document.getElementById(id); return b.offsetWidth >= 34 && b.offsetWidth <= 36 && b.offsetHeight === b.offsetWidth && !!b.querySelector("svg") && !b.querySelector(".lb").offsetWidth && b.getAttribute("aria-label") === (id === "popCancel" ? "Cancel" : "Send") && b.title.length > 5; }) && document.getElementById("popGo").getAttribute("aria-keyshortcuts") === "Meta+Enter Control+Enter"`),
  check("the comment field stays inside the card, with short text", `(() => { const a = document.getElementById("popText").getBoundingClientRect(), b = document.getElementById("pop").getBoundingClientRect(); return a.width > 0 && a.right <= b.right + .5 && a.left >= b.left - .5; })()`),
  "click=#popGo",
  check("the hover box stays hidden after Send", `getComputedStyle(document.getElementById("hl")).display === "none"`),
  check("each icon button has an aria-label and a title with the full words", `["pointBtn", "reqBtn", "gearBtn"].every((id) => { const b = document.getElementById(id); return (b.getAttribute("aria-label") || "").length > 2 && (b.title || "").length > 2; })`),
  check("Send shows ◐ SENT (Cancel hidden) in a copy of the box, while the real box is already closed", `(() => { const c = document.querySelector(".pcsent"); return !!c && c.textContent.includes("◐ SENT") && c.querySelector(".btn:not(.sent)").hidden && document.getElementById("pop").hidden; })()`),
  check("one Send: the note waits, the chip counts down, and a pin shows in the page", `/^◐ 1 note · send in \\d s$/.test(document.getElementById("qSend").title) && ${F}.querySelectorAll(".__rv-pin").length === 1 && !document.getElementById("qBtn")`),
  "wait=2300",
  check("without full access the timer asks for one click, and starts nothing", `document.getElementById("qSend").title === "● Click to send 1 note" && __bg.length === 0`),
  "click=#qSend", "wait=700",
  check("notes added before full access are sized before they go", `__bg.length === 1 && __bg[0].includes("(large)")`),
  check("that click sends the note to ONE new worker, with the ask.py rule in its brief", `__runs.filter((r) => r.startsWith("claude --bg -n Test Site change")).length === 1 && __bg[0].includes("Make the title bigger") && __bg[0].includes("/ask.py ask") && document.getElementById("qSend").hidden`),
  `eval=(document.getElementById("lblChk").click(), "ok")`,
  check("the toggle shows the words: Show word labels puts a word beside each icon", `document.body.classList.contains("labels") && /Point/.test(document.getElementById("pointBtn").innerText) && document.getElementById("reqBtn").innerText.includes("Requests") && document.getElementById("qSend").innerText.includes("Notes")`),
  `eval=(document.getElementById("lblChk").click(), "ok")`,
  check("the pin keeps ◐ until the change is DONE", `${F}.querySelectorAll(".__rv-pin i").length === 1`),
  // The worker marks its row DONE: the stamp lands on the part (Site Review has no tour), then the marks fade.
  `eval=window.__ledger = "# L\\n\\n## Rows\\n| # | Request | Status | Where |\\n|---|---|---|---|\\n| 1 | Make the title bigger | DONE abc1234 | |\\n", "ok"`, "wait=1600",
  check("when the change is DONE, a tilted ✔ DONE stamp lands on the changed part", `(() => { const s = ${F}.querySelector(".__rv-stamp"); return !!s && s.textContent === "✔ DONE" && getComputedStyle(s).borderTopColor === "rgb(255, 255, 255)" && s.getBoundingClientRect().height > 0; })()`),
  "wait=2400",
  check("then the stamp and the ◐ pin are gone", `!${F}.querySelector(".__rv-stamp") && ${F}.querySelectorAll(".__rv-pin i").length === 0`),
  "click=frame:p.lead", "type=#popText::Delete me", "click=#popGo",
  "click=frame:#title", "type=#popText::Edit me", "click=#popGo", "wait=400",
  check("after full access the Haiku size check marks each note", `__sizeAsks.length >= 2 && __review.queue().every((x) => x.size === "large")`),
  "click=#qSend", "wait=2300",
  check("the wait stops while the list is open", `__ptySpawns === 0 && __runs.filter((r) => r.includes("--bg")).length === 1 && document.getElementById("qSend").title === "⏸ 2 notes wait"`),
  `click=[aria-label="Delete note 1"]`,
  check("✕ Delete removes the note and its pin", `__review.queue().length === 1 && __review.queue()[0].text === "Edit me" && ${F}.querySelectorAll(".__rv-pin").length === 1`),
  `click=[aria-label="Edit note 1"]`, `eval=(document.querySelector("#qList textarea") || {}).value = "The title in blue", "ok"`, `click=[aria-label="Edit note 1"]`,
  check("Edit saves the new text", `__review.queue()[0].text === "The title in blue"`),
  `eval=window.__agents = [{ id: "f0f0f0f0", pid: 4242, name: "Test Site change", state: "working" }], "ok"`,
  "key=Escape", "wait=4500",
  check("the notes go by themselves after the wait, into the running worker, large first", `__ptySpawns === 1 && __pty[0].includes("The title in blue") && __pty[0].includes("(large)") && __pty[0].includes("ask the person one question in the page")`),
  "clicktext=Point and comment",
  "drag=frame:#title::frame:p.lead",
  check("drag select inside the page puts a select box with EIGHT handles on each part", `${F}.querySelectorAll(".__rv-sel").length === 2 && [...${F}.querySelectorAll(".__rv-sel")].every((b) => b.querySelectorAll("i").length === 8) && document.getElementById("popWhat").textContent.startsWith("2 parts") && document.querySelector(".gpill").textContent === "2 selected"`),
  ...(process.env.SHOTS ? [`shot=${join(process.env.SHOTS, "site-drag.png")}`] : []),
  "click=#popCancel",
  "drag=@frame:a::frame:#tag",
  check("a drag that starts on a link draws the frame and picks what is inside", `${F}.querySelectorAll(".__rv-sel").length === 1 && document.getElementById("pop").dataset.what.includes("<span#tag") && !${F}.querySelector(".__rv-marq")`),
  "click=#popCancel",
  "drag=frame:#list",
  check("a part inside a picked part is not picked again", `${F}.querySelectorAll(".__rv-sel").length === 1 && document.getElementById("pop").dataset.what.includes("<ul#list")`),
  "click=#popCancel",
  "shiftclick=frame:#title", "shiftclick=frame:#list",
  check("Shift-click builds a group, with an outline on each part, a Group of 2 pill, and no comment box yet", `${F}.querySelectorAll(".__rv-out.__rv-pick").length === 2 && document.querySelector(".gpill").textContent === "Group of 2" && document.getElementById("pop").hidden`),
  "click=frame:p.lead",
  check("a plain click on the last part opens one comment box for the group", `!document.getElementById("pop").hidden && document.getElementById("popWhat").textContent.startsWith("3 parts")`),
  "click=#popCancel", "key=Escape",
  `eval=__put(__review.askDir() + "/q-1.json", JSON.stringify({ id: "q-1", text: "Should the team heading be larger?", point: '/about/ · <h2#team> "Team"', choices: ["Make it larger", "Keep it"], demo: { dx: 0, dy: 0, dw: 60, dh: 10 }, created: "2026-01-01T00:00:00Z" })), "ok"`,
  "wait=1800",
  check("a question opens the card and goes to the page it is about", `!document.getElementById("askPanel").hidden && document.getElementById("page").value === "about/" && document.getElementById("askBadge").textContent === "1"`),
  check("Claude's arrow is ORANGE and carries a Claude tag, and the asked part has the orange long-short dash outline", `getComputedStyle(document.querySelector("#claude-cursor path")).fill === "rgb(255, 159, 10)" && document.querySelector("#claude-cursor span").textContent === "Claude" && getComputedStyle(${F}.querySelector(".__rv-mark .__rv-out.claude .dash")).strokeDasharray.split(/[ ,]+/).length === 4`),
  check("the part gets the outline, Claude's arrow, and a ghost of the idea", `!!${F}.querySelector(".__rv-mark") && !!${F}.querySelector(".__rv-ghost") && document.getElementById("claude-cursor").style.opacity === "1"`),
  ...(process.env.SHOTS ? [`shot=${join(process.env.SHOTS, "site-ask.png")}`] : []),
  "clicktext=Keep it", "wait=600",
  check("a choice is written into the question file", `JSON.parse(__mem[__review.askDir() + "/q-1.json"]).answer === "Keep it" && document.getElementById("askPanel").hidden`),
  // Command+Enter and Ctrl+Enter send a comment. Plain Enter is a new line.
  `eval=window.__n0 = __review.queue().length, "ok"`,
  "clicktext=Point and comment", "click=frame:#team", "type=#popText::Key test", "key=Enter",
  check("plain Enter does not send: the box stays open and the note count is the same", `!document.getElementById("pop").hidden && __review.queue().length === __n0 && document.getElementById("popText").value.includes("\\n")`),
  `eval=(document.getElementById("popText").value += "W".repeat(400), "ok")`,
  check("the comment field stays inside the card, with very long text", `(() => { const a = document.getElementById("popText").getBoundingClientRect(), b = document.getElementById("pop").getBoundingClientRect(); return a.width > 0 && a.right <= b.right + .5 && a.left >= b.left - .5; })()`),
  "key=Meta+Enter",
  check("Command+Enter in the comment box sends the note", `document.getElementById("pop").hidden && __review.queue().length === __n0 + 1 && !!document.querySelector(".pcsent")`),
  "click=frame:p", "type=#popText::Ctrl key test", "key=Control+Enter",
  check("Ctrl+Enter in the comment box sends the note", `document.getElementById("pop").hidden && __review.queue().length === __n0 + 2`),
  // The whole page can be picked; its name must not carry the page's style text.
  `eval=(document.getElementById("hl").style.display = "block", ${F}.documentElement.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 })), "ok")`,
  check("the hover box is hidden once the comment box opens, even with no scroll", `getComputedStyle(document.getElementById("hl")).display === "none"`),
  check("a picked page keeps its style text out of its name", `(() => { const w = document.getElementById("pop").dataset.what; return !document.getElementById("pop").hidden && w.includes("<html") && !w.includes("{") && !w.includes("__rv"); })()`),
  "click=#popCancel",
  // The hover box follows the pointer over a part, and goes when the pointer leaves the page copy.
  `eval=(${F}.querySelector("h1, h2").dispatchEvent(new PointerEvent("pointermove", { bubbles: true })), "ok")`,
  check("the hover box shows over a part while pointing", `getComputedStyle(document.getElementById("hl")).display === "block"`),
  `eval=(${F}.documentElement.dispatchEvent(new Event("mouseleave")), "ok")`,
  check("the hover box hides when the pointer leaves the page copy", `getComputedStyle(document.getElementById("hl")).display === "none"`),
  // A sent note whose worker never wrote a DONE row waits for ever. It shows the chip after a while, and ✕ Clear takes it away.
  `eval=(localStorage.setItem("site-review-Test Site-queue", "[]"), localStorage.setItem("site-review-Test Site-page", '""'),localStorage.setItem("site-review-Test Site-sent", JSON.stringify([{ text: "Stuck note", where: "/ · <h1#title> Example", page: "", sels: ["#title"], b: Date.now() - 700000, done0: 0, no: 1 }])), "ok")`,
  "reload", "wait=900",
  check("a stuck sent note keeps its ◐ pin and shows the chip", `${F}.querySelectorAll(".__rv-pin i").length === 1 && !document.getElementById("qSend").hidden && document.getElementById("qSend").title.includes("1 sent note wait for DONE")`),
  "click=#qSend",
  check("the notes list shows it as ◐ Sent, waiting for DONE, with a ✕ Clear button", `document.getElementById("qList").textContent.includes("◐ Sent, waiting for DONE") && !!document.querySelector('[aria-label="Clear sent note 1"]')`),
  `click=[aria-label="Clear sent note 1"]`, "wait=400",
  check("a stuck sent note can be cleared: the ◐ pin, the chip, and the saved note go", `${F}.querySelectorAll(".__rv-pin").length === 0 && document.getElementById("qSend").hidden && document.getElementById("qPop").hidden && localStorage.getItem("site-review-Test Site-sent") === "[]"`),
];

const server = spawn("python3", ["-u", "-m", "http.server", "0", "--bind", "127.0.0.1", "--directory", out], { stdio: ["ignore", "pipe", "pipe"] });
const port = await new Promise((res, rej) => { let s = ""; const on = (c) => { s += c; const m = s.match(/port (\d+)/); if (m) res(m[1]); }; server.stdout.on("data", on); server.stderr.on("data", on); setTimeout(() => rej(new Error("the test server did not start")), 8000); });
// A second visit: full access was given before, so the page connects at load. Notes then go with no click, sized.
const visit2 = [
  `eval=__review.sendWait = 1500, window.__haiku = '{"size":"large"}', "ok"`, "wait=400",
  "clicktext=Point and comment", "click=frame:#title", "type=#popText::Make the title bigger", "click=#popGo", "wait=400",
  check("with full access from an earlier visit, the size check runs at once", `__sizeAsks.length === 1 && __review.queue()[0].size === "large"`),
  "key=Escape", "wait=2300",
  check("and the notes go by themselves, large first, with no click", `__bg.length === 1 && __bg[0].includes("(large)") && document.getElementById("qSend").hidden`),
  check("the worker is told not to republish, so full access stays on", `__bg[0].includes("Do not republish the review page")`),
  check("the worker is told to keep changes.md in the main folder, not in a worktree", `__bg[0].includes("in your folder itself") && __bg[0].includes("never a copy inside a git worktree") && __bg[0].includes("WORKING, DONE) there too")`),
  // The worker changes the page on disk: the review shows it from this Mac, with its new style, and no new version.
  `eval=(() => { const s = __review.SITE.site.replace(/^~/, "/Users/example"); __put(s + "/index.html", '<!doctype html><title>Home</title><link rel="stylesheet" href="/s.css"><body><h1 id="title">From this Mac</h1></body>'); __put(s + "/s.css", "h1{color:rgb(1, 2, 3)}"); return "ok"; })()`,
  "wait=4500",
  check("with full access the page reads the site from this Mac", `${F}.getElementById("title").textContent === "From this Mac" && getComputedStyle(${F}.getElementById("title")).color === "rgb(1, 2, 3)"`),
];
function runOnce(brk, granted = false, list = steps) { // the result lines of one run: only the step and check lines, never the echoed command
  preview(brk, granted);
  let txt = "";
  try { txt = execFileSync("node", [join(kit, "templates", "qa", "desk.mjs"), "--url", `http://127.0.0.1:${port}/preview.html`, ...list], { encoding: "utf8" }); }
  catch (e) { txt = String(e.stdout || "") + `\n✖ desk.mjs stopped (exit ${e.status})`; }
  return txt.split("\n").filter((l) => /^(✔ PASS|✖ )/.test(l));
}
let code = 0;
try {
  if (BREAK) {
    for (const brk of BREAKS) {
      const fails = [...runOnce(brk), ...runOnce(brk, true, visit2)].filter((l) => l.startsWith("✖ FAIL ")).map((l) => l.slice(7));
      const ok = fails.some((f) => f.startsWith(brk[2]));
      console.log(`${ok ? "✔ PASS" : "✖ FAIL"} break "${brk[0].slice(0, 50)}" makes "${brk[2]}" fail`);
      code ||= ok ? 0 : 1;
    }
  } else {
    const lines = [...runOnce(null), ...runOnce(null, true, visit2)], failed = lines.filter((l) => l.startsWith("✖"));
    console.log(lines.join("\n"));
    console.log(`${failed.length ? "✖" : "✔"} ${lines.length - failed.length} PASS, ${failed.length} FAIL`);
    code = failed.length ? 1 : 0;
  }
} finally { server.kill(); rmSync(t, { recursive: true, force: true }); }
process.exit(code);
