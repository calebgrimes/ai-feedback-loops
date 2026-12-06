// look_steps.mjs: the click steps for the Look settings (text size and colors), shared by both test suites.
// lookSteps(check, c): c.gear = the gear button id, c.pop = the Settings popover id, c.ta = the comment field id, c.boxId = the comment box id,
// c.open = the steps that open the comment box (Point, then click a part). c.app (optional) = CSS selectors of the app's own content: a theme must not change them. c.appJs (optional) = a JS expression that gives the site's colors (Site Review). Each check name is also the name of a break in the suite.
export const LOOK_NAMES = {
  size: "the four text sizes make the comment box text grow in order, and the choice shows as selected",
  fit: "Extra large still fits a 390 px window",
  vars: "each color theme sets its own colors",
  contrast: "each color theme keeps text at 4.5:1 or better",
  reload: "the look choice survives a reload",
  reset: "Reset look returns to Small and Blue",
  app: "a color theme never changes the app's own content, only the kit's own parts",
  def: "with no saved choice the text size starts at Small",
  pt: "the text size number steps, takes a typed value, keeps its range, and the presets set it",
  ptReload: "a typed text size number survives a reload",
  shadow: "the Shadows switch takes the shadow off the bar buttons and says On or Off in words",
  motion: "the Motion switch stops the bar button transitions",
  outline: "the High contrast outlines switch gives the bar buttons and the panel a thick border",
  styles: "each button style gives the bar buttons its own look, and the choice shows as selected",
  bsize: "the Button size slider changes the size of a bar button",
  round: "the Corner roundness slider changes the corners of a bar button, 0 is square",
  space: "the Spacing slider changes the gap between bar buttons",
  barh: "the Bar height slider changes the height of the bar",
  accent: "the accent color picker sets the kit accent, and Use theme color clears it",
  persist: "every control survives a reload",
  reset2: "Reset look returns every control to its start",
  old: "an older saved look loads, and bad saved values fall back to the defaults",
  ctlApp: "no control changes the content of the app or the site",
  names: "every control in Settings has a name, takes the keyboard focus, and sits under its heading",
  scroll: "the Settings panel scrolls inside a short window and Reset look can be reached",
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
  // the colors of the app's own content (c.app) plus the page background: the same in every theme
  const appSig = c.app ? `[${c.app.map((q) => JSON.stringify(q)).join(",")}].map((q) => { const s = getComputedStyle(document.querySelector(q)); return s.color + s.backgroundColor + s.borderTopColor; }).join("|") + getComputedStyle(document.body).backgroundColor` : '""';
  const ks = `parseFloat(getComputedStyle(${root}).getPropertyValue("--ks"))`, num = `document.getElementById("lookPt")`;
  // no saved choice: the text size starts at Small (13 px)
  const steps = [`eval=(localStorage.removeItem("kit.look"), "ok")`, "reload", "wait=800", `click=#${c.gear}`, "wait=300",
    check(LOOK_NAMES.def, `${root}.dataset.ks === "s" && Math.abs(${ks} - 13 / 15) < .001 && ${num}.value === "13" && document.querySelector('[data-ls="s"]').getAttribute("aria-pressed") === "true"`)];
  for (const k of sizes) steps.push(`click=[data-ls="${k}"]`, `eval=((window.__lookFs = window.__lookFs || {})["${k}"] = parseFloat(getComputedStyle(${$(c.ta)}).fontSize) + ":" + document.querySelector('[data-ls="${k}"]').getAttribute("aria-pressed") + ":" + document.querySelectorAll('[data-ls][aria-pressed="true"]').length, "ok")`);
  steps.push(check(LOOK_NAMES.size, `(() => { const f = (k) => parseFloat(__lookFs[k]); return f("s") < f("m") && f("m") < f("l") && f("l") < f("xl") && f("m") === 20 && sizes_ok(); function sizes_ok() { return Object.values(__lookFs).every((v) => v.endsWith(":true:1")); } })()`));
  steps.push(`click=[data-ls="m"]`, `eval=(${root}.dataset.theme = "light", "ok")`); // the app has its own light/dark theme; pin it so Blue is the light default
  for (const [k] of themes) steps.push(`click=[data-lt="${k}"]`, `eval=((window.__lookTh = window.__lookTh || {})["${k}"] = { sig: ["--ink", "--card", "--panel", "--accent", "--good", "--pc-blue"].map((v) => getComputedStyle(${root}).getPropertyValue(v).trim()).join("|") + getComputedStyle(${$(c.pop)}).backgroundColor, on: document.querySelector('[data-lt="${k}"]').getAttribute("aria-pressed"), n: document.querySelectorAll('[data-lt][aria-pressed="true"]').length, set: ${root}.dataset.kt, c: ${contrast}, app: ${appSig} }, "ok")`);
  steps.push(
    check(LOOK_NAMES.vars, `(() => { const t = Object.entries(__lookTh); return t.length === 5 && new Set(t.map(([, v]) => v.sig)).size === 5 && t.every(([k, v]) => v.on === "true" && v.n === 1 && v.set === k); })()`),
    ...(c.app ? [check(LOOK_NAMES.app, `(() => { const t = Object.values(__lookTh); return new Set(t.map((v) => v.app)).size === 1 && t[0].app.length > 20; })()`)] : []),
    check(LOOK_NAMES.contrast, `Object.values(__lookTh).every((v) => v.c >= 4.5)`),
    `click=[data-ls="xl"]`, `click=[data-lt="dark"]`, "reload", "wait=800",
    check(LOOK_NAMES.reload, `${root}.dataset.ks === "xl" && ${root}.dataset.kt === "dark" && document.querySelector('[data-ls="xl"]').getAttribute("aria-pressed") === "true" && document.querySelector('[data-lt="dark"]').getAttribute("aria-pressed") === "true"`),
    "size=390x844", `click=#${c.gear}`, "wait=300", `click=[data-ls="xl"]`, "wait=200", `key=Escape`, ...c.open, "wait=600",
    check(LOOK_NAMES.fit, `(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(), p = r("${c.boxId}"); return parseFloat(getComputedStyle(${$(c.ta)}).fontSize) > 26 && !document.getElementById("${c.boxId}").hidden && p.left >= 0 && p.right <= innerWidth + .5 && p.bottom <= innerHeight + .5 && ${root}.scrollWidth <= innerWidth; })()`),
    "key=Escape", "size=1000x700", `click=#${c.gear}`, "wait=300", `click=#lookReset`,
    check(LOOK_NAMES.reset, `${root}.dataset.ks === "s" && ${root}.dataset.kt === "blue" && document.querySelector('[data-ls="s"]').getAttribute("aria-pressed") === "true" && document.querySelector('[data-lt="blue"]').getAttribute("aria-pressed") === "true" && JSON.parse(localStorage.getItem("kit.look")).size === "s"`),
    // the text size as a number: steppers, a typed value, the range, the presets
    `eval=(window.__pt = [], window.__ptSet = (v) => { ${num}.value = v; ${num}.dispatchEvent(new Event("change", { bubbles: true })); }, "ok")`,
    `click=#lookPtUp`, `eval=(__pt.push(${num}.value + ":" + ${root}.dataset.ks + ":" + Math.round(${ks} * 150) + ":" + document.querySelectorAll('[data-ls][aria-pressed="true"]').length), "ok")`,
    `click=#lookPtDn`, `click=#lookPtDn`, `eval=(__pt.push(${num}.value), __ptSet("99"), __pt.push(${num}.value), __ptSet("2"), __pt.push(${num}.value), __ptSet("abc"), __pt.push(${num}.value), "ok")`,
    `click=[data-ls="xl"]`, `eval=(__pt.push(${num}.value + ":" + ${root}.dataset.ks), __ptSet("17"), __pt.push(${num}.value + ":" + Math.round(${ks} * 150) + ":" + JSON.parse(localStorage.getItem("kit.look")).pt), "ok")`,
    check(LOOK_NAMES.pt, `JSON.stringify(__pt) === JSON.stringify(["14:c:140:0", "12", "24", "10", "10", "21:xl", "17:170:17"])`),
    "reload", "wait=800",
    check(LOOK_NAMES.ptReload, `${num}.value === "17" && Math.round(${ks} * 150) === 170 && ${root}.dataset.ks === "c" && JSON.parse(localStorage.getItem("kit.look")).pt === 17`),
  );
  // 0.12: the control panel. Motion goes off first, so every later measure is instant (the bar buttons otherwise fade for 150 ms).
  const G = $(c.gear), gs = (p) => `getComputedStyle(${G}).${p}`, barQ = `document.querySelector(".bar")`, popQ = $(c.pop);
  const setv = (id, v) => `(() => { const e = ${$(id)}; e.value = "${v}"; e.dispatchEvent(new Event("input", { bubbles: true })); })()`, tog = (id) => `${$(id)}.click()`;
  const word = (id) => `getComputedStyle(document.querySelector("#${id} ~ .tv"), "::after").content`, h = `${G}.getBoundingClientRect().height`;
  const off = /^0s(, 0s)*$/, DEF = JSON.stringify({ size: "s", pt: 13, theme: "blue", style: "soft", kb: 100, round: null, kd: 100, kp: 100, accent: "", shadow: true, motion: true, outline: false });
  const saved = `JSON.parse(localStorage.getItem("kit.look"))`, appNow = c.appJs || appSig;
  steps.push(
    "size=1000x700", `eval=(${root}.dataset.theme = "light", "ok")`, `click=#${c.gear}`, "wait=300", `click=#lookReset`, "wait=400",
    `eval=(window.__b = { td: ${gs("transitionDuration")}, sh: ${gs("boxShadow")}, bw: ${gs("borderTopWidth")}, h: ${h}, gap: getComputedStyle(${barQ}).columnGap, bh: ${barQ}.getBoundingClientRect().height }, ${tog("kMotion")}, window.__m = { td: ${gs("transitionDuration")}, w: ${word("kMotion")} }, "ok")`,
    check(LOOK_NAMES.motion, `!${off}.test(__b.td) && ${off}.test(__m.td) && __m.w === '"Off"' && ${saved}.motion === false`),
    `eval=(window.__s = { a: ${gs("boxShadow")}, aw: ${word("kShadow")} }, ${tog("kShadow")}, __s.b = ${gs("boxShadow")}, __s.bw = ${word("kShadow")}, ${tog("kShadow")}, __s.c = ${gs("boxShadow")}, "ok")`,
    check(LOOK_NAMES.shadow, `__s.a !== "none" && __s.aw === '"On"' && __s.b === "none" && __s.bw === '"Off"' && __s.c === __s.a`),
    `eval=(${tog("kOutline")}, window.__o = { w: ${gs("borderTopWidth")}, c: ${gs("borderTopColor")}, p: getComputedStyle(${popQ}.querySelector(".btn")).borderTopWidth }, ${tog("kOutline")}, __o.w2 = ${gs("borderTopWidth")}, "ok")`,
    check(LOOK_NAMES.outline, `__b.bw === "1px" && __o.w === "2px" && __o.c === getComputedStyle(document.body).color && __o.p === "2px" && __o.w2 === "1px"`),
    `eval=(window.__st = {}, "ok")`,
  );
  for (const k of ["soft", "outline", "filled", "square", "ghost"]) steps.push(`click=[data-lb="${k}"]`, `eval=(__st["${k}"] = { bg: ${gs("backgroundColor")}, bw: ${gs("borderTopWidth")}, bc: ${gs("borderTopColor")}, r: parseFloat(${gs("borderTopLeftRadius")}), on: document.querySelector('[data-lb="${k}"]').getAttribute("aria-pressed"), n: document.querySelectorAll('[data-lb][aria-pressed="true"]').length, set: ${root}.dataset.kb }, "ok")`);
  steps.push(
    check(LOOK_NAMES.styles, `(() => { const t = __st, clear = "rgba(0, 0, 0, 0)", ink = getComputedStyle(document.body).color; return Object.entries(t).every(([k, v]) => v.on === "true" && v.n === 1 && v.set === k) && t.soft.bg !== clear && t.soft.r >= 15 && t.outline.bg === clear && t.outline.bw === "2px" && t.filled.bg === ink && t.square.r === 0 && t.ghost.bg === clear && t.ghost.bc === clear && new Set(Object.values(t).map((v) => [v.bg, v.bw, v.bc, v.r].join("|"))).size === 5; })()`),
    `click=[data-lb="soft"]`,
    `eval=(window.__z = [${setv("kbSize", 80)}, ${h}, ${setv("kbSize", 100)}, ${h}, ${setv("kbSize", 140)}, ${h}].filter((x) => typeof x === "number"), "ok")`,
    check(LOOK_NAMES.bsize, `__z[0] < __z[1] && __z[1] < __z[2] && ${$("kbSizeV")}.textContent === "140%" && ${saved}.kb === 140`),
    `eval=(${setv("kbSize", 100)}, window.__r = [${setv("kRound", 0)}, ${gs("borderTopLeftRadius")}, ${setv("kRound", 50)}, ${gs("borderTopLeftRadius")}, ${setv("kRound", 100)}, ${gs("borderTopLeftRadius")}].filter((x) => typeof x === "string"), "ok")`,
    check(LOOK_NAMES.round, `JSON.stringify(__r) === JSON.stringify(["0px", "12.5px", "999px"]) && ${saved}.round === 100`),
    `eval=(window.__g = [${setv("kSpace", 50)}, getComputedStyle(${barQ}).columnGap, ${setv("kSpace", 100)}, getComputedStyle(${barQ}).columnGap, ${setv("kSpace", 150)}, getComputedStyle(${barQ}).columnGap].filter((x) => typeof x === "string").map(parseFloat), "ok")`,
    check(LOOK_NAMES.space, `__g[0] < __g[1] && __g[1] < __g[2] && __g[1] === parseFloat(__b.gap)`),
    `eval=(window.__w = [${setv("kBar", 50)}, ${barQ}.getBoundingClientRect().height, ${setv("kBar", 100)}, ${barQ}.getBoundingClientRect().height, ${setv("kBar", 200)}, ${barQ}.getBoundingClientRect().height].filter((x) => typeof x === "number"), "ok")`,
    check(LOOK_NAMES.barh, `__w[0] < __w[1] && __w[1] < __w[2] && Math.abs(__w[1] - __b.bh) < 1`),
    `eval=(${setv("kAccent", "#cc79a7")}, window.__ac = { a: getComputedStyle(${root}).getPropertyValue("--accent").trim(), p: getComputedStyle(${root}).getPropertyValue("--pc-blue").trim(), v: ${$("kAccentV")}.textContent, s: ${saved}.accent }, "ok")`,
    `click=#kAccentOff`,
    check(LOOK_NAMES.accent, `__ac.a === "#cc79a7" && __ac.p === "#cc79a7" && __ac.v === "#cc79a7" && __ac.s === "#cc79a7" && getComputedStyle(${root}).getPropertyValue("--accent").trim().toLowerCase() !== "#cc79a7" && ${$("kAccentV")}.textContent === "Theme color" && ${saved}.accent === "" && ${$("kAccentOff")}.hidden`),
    // the content of the app (or the site) does not move under any control
    `eval=(${tog("kMotion")}, window.__a0 = ${appNow}, "ok")`,
    `click=[data-lb="filled"]`, `eval=(${setv("kbSize", 140)}, ${setv("kRound", 0)}, ${setv("kSpace", 150)}, ${setv("kBar", 200)}, ${setv("kAccent", "#d55e00")}, ${tog("kShadow")}, ${tog("kOutline")}, ${tog("kMotion")}, window.__a1 = ${appNow}, "ok")`,
    check(LOOK_NAMES.ctlApp, `__a0.length > 4 && __a0 === __a1`),
    // saved, reloaded, reset
    `click=[data-lb="outline"]`, `eval=(${setv("kbSize", 120)}, ${setv("kRound", 40)}, ${setv("kSpace", 70)}, ${setv("kBar", 150)}, ${setv("kAccent", "#e69f00")}, ${tog("lblChk")}, "ok")`,
    "reload", "wait=800", `click=#${c.gear}`, "wait=300",
    check(LOOK_NAMES.persist, `(() => { const l = ${saved}, v = (id) => document.getElementById(id).value; return l.style === "outline" && l.kb === 120 && l.round === 40 && l.kd === 70 && l.kp === 150 && l.accent === "#e69f00" && l.shadow === false && l.motion === false && l.outline === true && document.querySelector('[data-lb="outline"]').getAttribute("aria-pressed") === "true" && v("kbSize") === "120" && v("kRound") === "40" && v("kSpace") === "70" && v("kBar") === "150" && v("kAccent") === "#e69f00" && !${$("kShadow")}.checked && !${$("kMotion")}.checked && ${$("kOutline")}.checked && ${root}.dataset.kb === "outline" && ${gs("borderTopLeftRadius")} === "10px" && document.body.classList.contains("labels"); })()`),
    `click=#lookReset`, "wait=400",
    check(LOOK_NAMES.reset2, `JSON.stringify(${saved}) === ${JSON.stringify(DEF)} && ${gs("boxShadow")} !== "none" && !${off}.test(${gs("transitionDuration")}) && ${$("kShadow")}.checked && ${$("kMotion")}.checked && !${$("kOutline")}.checked && ${$("kbSize")}.value === "100" && ${$("kRound")}.value === "100" && ${$("kSpace")}.value === "100" && ${$("kBar")}.value === "100" && ${$("kAccentV")}.textContent === "Theme color" && document.querySelector('[data-lb="soft"]').getAttribute("aria-pressed") === "true" && !document.body.classList.contains("labels") && !${root}.hasAttribute("data-kc")`),
    // an older saved look (no new keys) loads; bad values fall back
    `eval=(localStorage.setItem("kit.look", JSON.stringify({ size: "m", pt: 15, theme: "teal" })), "ok")`, "reload", "wait=800",
    check(LOOK_NAMES.old, `JSON.stringify(${saved}) === JSON.stringify({ ...JSON.parse(${JSON.stringify(DEF)}), size: "m", pt: 15, theme: "teal" })`),
    `eval=(localStorage.setItem("kit.look", JSON.stringify({ style: "zzz", kb: 9999, round: "x", kd: -5, accent: "red", shadow: "no", outline: "yes", pt: "abc", theme: "neon" })), "ok")`, "reload", "wait=800",
    check(LOOK_NAMES.old, `JSON.stringify(${saved}) === JSON.stringify({ ...JSON.parse(${JSON.stringify(DEF)}), kb: 140, kd: 50 })`),
    `click=#${c.gear}`, "wait=300",
    check(LOOK_NAMES.names, `(() => { const p = ${popQ}, els = [...p.querySelectorAll("input, button, select")], nm = (e) => e.getAttribute("aria-label") || (e.labels && e.labels[0] && e.labels[0].textContent.trim()) || e.textContent.trim(), hs = [...p.querySelectorAll(".look h4")]; return els.length > 20 && els.every((e) => nm(e) && e.tabIndex >= 0 && !e.disabled) && hs.map((x) => x.textContent).join() === "Text,Buttons,Color,Layout,Behavior" && hs.every((x) => parseFloat(getComputedStyle(x).fontSize) >= parseFloat(getComputedStyle(p).fontSize)); })()`),
    "key=Escape", "size=1000x420", `click=#${c.gear}`, "wait=300",
    `eval=(window.__sc = (() => { const p = ${popQ}; p.scrollTop = 0; const r = p.getBoundingClientRect(), ov = getComputedStyle(p).overflowY, tall = p.scrollHeight > p.clientHeight; document.getElementById("lookReset").scrollIntoView({ block: "nearest" }); const b = document.getElementById("lookReset").getBoundingClientRect(); return { ov, tall, fit: r.bottom <= innerHeight + .5, reach: b.top >= 0 && b.bottom <= innerHeight + .5 }; })(), "ok")`,
    check(LOOK_NAMES.scroll, `__sc.ov === "auto" && __sc.tall && __sc.fit && __sc.reach`),
    "key=Escape", "size=1000x700", `click=#${c.gear}`, "wait=300", `click=#lookReset`, "key=Escape",
  );
  return steps;
}
