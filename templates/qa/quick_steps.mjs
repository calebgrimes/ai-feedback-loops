// quick_steps.mjs: the click steps for the quick step and the agent mark (0.8), shared by both test suites.
// quickSteps(check, c): c.ns = "__app" or "__review", c.q = an expression for the waiting-notes array, c.sendNow = an expression that sends the batch now,
// c.gear = the gear button id. The page needs full access (the fake desktop layer). Each check name is also the name of a break in the suite.
export const QUICK_NAMES = {
  pause: "the wait does not run while Point is on, and runs after it ends",
  one: "ONE quick call for a batch of 3 notes, not one for each note",
  group: "a good quick answer groups the brief, large groups first, with the sizes",
  bad: "a bad quick answer (not JSON, a missing note, a duplicate note) sends the batch ungrouped with no sizes",
  slow: "a quick call that takes too long is skipped, and the batch still goes",
  marks: "each agent shows its own mark in its own color on the point button, and the color stays while pointing",
  agent: "the AI setting picks the quick command: gemini with no model name makes no call, with one it runs gemini, codex makes none",
};
export function quickSteps(check, c) {
  const ns = c.ns, $ = (id) => `document.getElementById("${id}")`;
  const good = `JSON.stringify({ notes: [{ n: 1, size: "large" }, { n: 2, size: "small" }, { n: 3, size: "small" }], groups: [[2], [1, 3]] })`;
  const scen = `window.__scen = async (ans) => { __haiku = ans; __bg.length = 0; __sizeAsks.length = 0; __runs.length = 0; const q = ${c.q}; for (let i = 1; i <= 3; i++) q.push({ uid: "00000000-0000-4000-8000-00000000000" + i, text: "Change " + i, where: '/ · <h2#p' + i + '> "Part ' + i + '"', pins: [], sels: [], size: null, at: "" }); await ${c.sendNow}; return { asks: __sizeAsks.length, bg: __bg.length, brief: __bg[0] || "", runs: __runs.slice() }; }`;
  const run = (v, ans) => `eval=(async () => { window.${v} = await __scen(${ans}); return "ok"; })()`;
  const plain = (v) => `(r => r.bg === 1 && !r.brief.includes("Group") && !r.brief.includes("(large)") && !r.brief.includes("(small)") && r.brief.includes("Change 1") && r.brief.includes("Change 2") && r.brief.includes("Change 3"))(window.${v})`;
  const steps = [
    "reload", "wait=900",
    `eval=(${scen}, "ok")`,
    run("__r1", good),
    check(QUICK_NAMES.one, `__r1.asks === 1 && __r1.bg === 1`),
    check(QUICK_NAMES.group, `(r => { const U = (i) => "00000000-0000-4000-8000-00000000000" + i, b = r.brief, a = b.indexOf("Group A (large): notes " + U(1) + " and " + U(3) + " belong together; make one change."), g = b.indexOf("Group B: note " + U(2) + "."), l = b.indexOf("Note " + U(1) + ": (large) Pointed at:"); return a > 0 && g > a && l > a && l < g && b.indexOf("Note " + U(2) + ": (small)") > g && b.includes("ask the person one question") && b.includes("large groups first") && b.includes("Ledger rule"); })(__r1)`),
    run("__r2", `"Sorry, I cannot do that."`),
    run("__r3", `JSON.stringify({ notes: [{ n: 1, size: "large" }, { n: 2, size: "small" }], groups: [[1], [2]] })`),
    run("__r4", `JSON.stringify({ notes: [{ n: 1, size: "large" }, { n: 2, size: "small" }, { n: 3, size: "small" }], groups: [[1, 2], [2, 3]] })`),
    run("__r5", `JSON.stringify({ notes: [{ n: 1, size: "huge" }, { n: 2, size: "small" }, { n: 3, size: "small" }], groups: [[1], [2], [3]] })`),
    check(QUICK_NAMES.bad, `${plain("__r2")} && ${plain("__r3")} && ${plain("__r4")} && ${plain("__r5")} && [__r2, __r3, __r4, __r5].every((r) => r.asks === 1)`),
    `eval=(window.__quickDelay = 1500, ${ns}.quickWait = 300, "ok")`,
    run("__r6", good),
    `eval=(window.__quickDelay = 0, ${ns}.quickWait = 8000, "ok")`,
    check(QUICK_NAMES.slow, `${plain("__r6")} && __r6.asks === 1`),
    // The agent mark: the real gear, then a click on each name.
    `click=#${c.gear}`, "wait=300", ...(c.v2 ? ["click=#agBtn"] : []), `click=[data-ag="gemini"]`, "wait=200",
    `eval=(window.__sig = {}, window.__white = {}, (async () => { for (const a of ["claude", "codex", "gemini", "other"]) { document.querySelector('[data-ag="' + a + '"]').click(); const b = ${$("pointBtn")}; __sig[a] = b.querySelector(".ic").innerHTML + "|" + b.dataset.agent + "|" + document.querySelector('[data-ag="' + a + '"]').getAttribute("aria-pressed") + document.querySelectorAll("[data-ag][aria-pressed='true']").length; b.click(); await new Promise((r) => setTimeout(r, 120)); const p = b.querySelector(".ic path"), s = getComputedStyle(p); __white[a] = [s.fill, s.stroke, b.getAttribute("aria-pressed")].join(" "); b.click(); await new Promise((r) => setTimeout(r, 120)); } return "ok"; })())`,
    "wait=900",
    check(QUICK_NAMES.marks, `Object.keys(__sig).length === 4 && new Set(Object.values(__sig).map((v) => v.split("|")[0])).size === 4 && Object.entries(__sig).every(([a, v]) => v.split("|")[1] === a && v.endsWith("true1")) && __white.claude.startsWith("rgb(217, 119, 87) none") && /^none rgb\\((61, 72, 82|184, 194, 204)\\)/.test(__white.other) && /^rgb\\((17, 17, 17|255, 255, 255)\\) none/.test(__white.codex) && __white.gemini.startsWith("rgb(66, 133, 244) none") && Object.values(__white).every((v) => v.endsWith("true")) && ${ns}.agent() === "other" && localStorage.getItem("kit.agent") === "other"`),
    `eval=(document.querySelector('[data-ag="gemini"]').click(), "ok")`,
    run("__g1", good),
    `eval=(document.documentElement.dataset.quickModel = "flash-lite", "ok")`,
    run("__g2", good),
    `eval=(document.querySelector('[data-ag="codex"]').click(), "ok")`,
    run("__g3", good),
    `eval=(document.querySelector('[data-ag="claude"]').click(), "ok")`,
    run("__g4", good),
    check(QUICK_NAMES.agent, `${plain("__g1")} && __g1.asks === 0 && __g2.asks === 1 && __g2.brief.includes("Group A (large)") && __g2.runs.some((r) => r.startsWith("gemini -p ") && r.includes(" -m flash-lite -o json")) && !__g1.runs.some((r) => r.startsWith("gemini")) && ${plain("__g3")} && __g3.asks === 0 && __g4.asks === 1 && __g4.brief.includes("Group A (large)") && __g4.runs.some((r) => r.startsWith("claude -p --model haiku"))`),
  ];
  return steps;
}
