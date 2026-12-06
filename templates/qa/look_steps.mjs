// look_steps.mjs: the click steps for the Look settings (text size and colors), shared by both test suites.
// lookSteps(check, c): c.gear = the gear button id, c.pop = the Settings popover id, c.ta = the comment field id, c.boxId = the comment box id,
// c.open = the steps that open the comment box (Point, then click a part). Each check name is also the name of a break in the suite.
export const LOOK_NAMES = {
  size: "the four text sizes make the comment box text grow in order, and the choice shows as selected",
  fit: "Extra large still fits a 390 px window",
  vars: "each color theme sets its own colors",
  contrast: "each color theme keeps text at 4.5:1 or better",
  reload: "the look choice survives a reload",
  reset: "Reset look returns to Medium and Blue",
};
export function lookSteps(check, c) {
  const root = "document.documentElement", $ = (id) => `document.getElementById("${id}")`;
  const sizes = ["s", "m", "l", "xl"], themes = [["blue", "Blue"], ["teal", "Teal"], ["graphite", "Graphite"], ["hc", "High contrast"], ["dark", "Dark"]];
  // WCAG contrast of the main pairs: text in a popover, a plain button, a filled button, a pressed button, and the orange badge.
  const contrast = `(() => { const px = (v) => { const m = v.match(/[\\d.]+/g).map(Number); return m.slice(0, 3).map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); };
    const L = (v) => { const [r, g, b] = px(v); return .2126 * r + .7152 * g + .0722 * b; };
    const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const mk = (tag, cls, attrs) => { const e = document.createElement(tag); e.className = cls; for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v); ${$(c.pop)}.append(e); return e; };
    const els = [${$(c.pop)}, mk("button", "btn"), mk("button", "btn primary"), mk("button", "btn", { "aria-pressed": "true" }), mk("span", "badge")];
    const r = els.map((e) => { const s = getComputedStyle(e); return ratio(s.color, s.backgroundColor); }); els.slice(1).forEach((e) => e.remove()); return Math.min(...r); })()`;
  const steps = ["reload", "wait=800", `click=#${c.gear}`, "wait=300"];
  for (const k of sizes) steps.push(`click=[data-ls="${k}"]`, `eval=((window.__lookFs = window.__lookFs || {})["${k}"] = parseFloat(getComputedStyle(${$(c.ta)}).fontSize) + ":" + document.querySelector('[data-ls="${k}"]').getAttribute("aria-pressed") + ":" + document.querySelectorAll('[data-ls][aria-pressed="true"]').length, "ok")`);
  steps.push(check(LOOK_NAMES.size, `(() => { const f = (k) => parseFloat(__lookFs[k]); return f("s") < f("m") && f("m") < f("l") && f("l") < f("xl") && f("m") === 20 && sizes_ok(); function sizes_ok() { return Object.values(__lookFs).every((v) => v.endsWith(":true:1")); } })()`));
  steps.push(`click=[data-ls="m"]`, `eval=(${root}.dataset.theme = "light", "ok")`); // the app has its own light/dark theme; pin it so Blue is the light default
  for (const [k] of themes) steps.push(`click=[data-lt="${k}"]`, `eval=((window.__lookTh = window.__lookTh || {})["${k}"] = { sig: ["--ink", "--card", "--panel", "--accent", "--good", "--pc-blue"].map((v) => getComputedStyle(${root}).getPropertyValue(v).trim()).join("|") + getComputedStyle(${$(c.pop)}).backgroundColor, on: document.querySelector('[data-lt="${k}"]').getAttribute("aria-pressed"), n: document.querySelectorAll('[data-lt][aria-pressed="true"]').length, set: ${root}.dataset.kt, c: ${contrast} }, "ok")`);
  steps.push(
    check(LOOK_NAMES.vars, `(() => { const t = Object.entries(__lookTh); return t.length === 5 && new Set(t.map(([, v]) => v.sig)).size === 5 && t.every(([k, v]) => v.on === "true" && v.n === 1 && v.set === k); })()`),
    check(LOOK_NAMES.contrast, `Object.values(__lookTh).every((v) => v.c >= 4.5)`),
    `click=[data-ls="xl"]`, `click=[data-lt="dark"]`, "reload", "wait=800",
    check(LOOK_NAMES.reload, `${root}.dataset.ks === "xl" && ${root}.dataset.kt === "dark" && document.querySelector('[data-ls="xl"]').getAttribute("aria-pressed") === "true" && document.querySelector('[data-lt="dark"]').getAttribute("aria-pressed") === "true"`),
    "size=390x844", `click=#${c.gear}`, "wait=300", `click=[data-ls="xl"]`, "wait=200", `key=Escape`, ...c.open, "wait=600",
    check(LOOK_NAMES.fit, `(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(), p = r("${c.boxId}"); return parseFloat(getComputedStyle(${$(c.ta)}).fontSize) > 26 && !document.getElementById("${c.boxId}").hidden && p.left >= 0 && p.right <= innerWidth + .5 && p.bottom <= innerHeight + .5 && ${root}.scrollWidth <= innerWidth; })()`),
    "key=Escape", "size=1000x700", `click=#${c.gear}`, "wait=300", `click=#lookReset`,
    check(LOOK_NAMES.reset, `${root}.dataset.ks === "m" && ${root}.dataset.kt === "blue" && document.querySelector('[data-ls="m"]').getAttribute("aria-pressed") === "true" && document.querySelector('[data-lt="blue"]').getAttribute("aria-pressed") === "true" && JSON.parse(localStorage.getItem("kit.look")).size === "m"`),
  );
  return steps;
}
