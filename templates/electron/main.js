// {{APP_NAME}} as a Mac app. It opens the app folder's index.html in one frameless window.
// The preload gives the page the same window.claude.use("desktop") shape it has as an installed artifact.
// Settings come from the environment (all optional):
//   APP_PAGE        the page to load (default: ../index.html, or {{APP_DIR}}/index.html in the packaged app)
//   APP_DEBUG_PORT  the debug port on 127.0.0.1 that tools/app_drive.py uses (default {{DEBUG_PORT}}; "off" turns it off)
//   APP_USER_DATA   the profile folder (tests use a temp folder)
//   APP_NO_FOCUS    "1" shows the window without taking focus (tests)
//   APP_STUB_BIN    tests only: a folder. Notifications go to notify.log there, and the window buttons to win.log
const { app, BrowserWindow, Menu, Notification, ipcMain, nativeImage, session, shell } = require("electron");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const { pathToFileURL } = require("url");

const NAME = "{{APP_NAME}}";
const PAGE = process.env.APP_PAGE ||
  (app.isPackaged ? path.join("{{APP_DIR}}".replace(/^~(?=\/|$)/, os.homedir()), "index.html") : path.resolve(__dirname, "../index.html"));
const APP_DIR = path.dirname(PAGE);
const PAGE_URL = pathToFileURL(PAGE).href;
const PORT = process.env.APP_DEBUG_PORT || "{{DEBUG_PORT}}";
// Connect Claude is optional: it is on only when the app folder has tools/mcp_server.py (scaffold --connect copies it).
const CONNECT = fs.existsSync(path.join(APP_DIR, "tools/mcp_server.py"));
const STUB = process.env.APP_STUB_BIN;

app.setName(NAME);
if (process.env.APP_USER_DATA) app.setPath("userData", process.env.APP_USER_DATA);
// Risk: while the app runs, any program on this computer can use this port to drive the page, and the page can run commands.
if (PORT !== "off") {
  app.commandLine.appendSwitch("remote-debugging-port", PORT);
  app.commandLine.appendSwitch("remote-debugging-address", "127.0.0.1");
}
console.log("page=" + PAGE);

let win = null;
// Only the app's own page may use the mic, the camera, or any other permission.
const own = (url) => String(url || "").startsWith(PAGE_URL.replace(/[^/]*$/, ""));

function createWindow() {
  win = new BrowserWindow({
    width: 1100, height: 760, minWidth: 380, minHeight: 420,
    frame: false, // no title bar: the page draws its own close, minimize and full-screen buttons (macOS keeps the rounded corners)
    title: NAME,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // the preload needs fs and child_process; the page itself gets only window.claude
      additionalArguments: CONNECT ? ["--app-connect=1"] : [],
    },
  });
  for (const [ev, v] of [["enter-full-screen", true], ["leave-full-screen", false]]) win.on(ev, () => win.webContents.send("win:fs", v));
  win.once("ready-to-show", () => (process.env.APP_NO_FOCUS === "1" ? win.showInactive() : win.show()));
  // The page can run commands: it must never leave its own file or open new windows.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => { if (url.split("#")[0] !== PAGE_URL) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.loadURL(PAGE_URL);
  win.on("closed", () => { win = null; });
}

// Live reload: when a change worker merges a new index.html, wait until the file is quiet, then reload.
function watchPage() {
  let timer = null;
  try {
    fs.watch(APP_DIR, (ev, f) => {
      if (f && f !== path.basename(PAGE)) return;
      clearTimeout(timer);
      timer = setTimeout(() => { if (win && fs.existsSync(PAGE)) win.webContents.reload(); }, 500);
    });
  } catch (e) { console.error("live reload is off: " + e.message); }
}

// The calls that only the main process can do.
let stubFs = false;
ipcMain.handle("win:do", (e, what) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w || !["close", "minimize", "fullscreen", "state"].includes(what)) return false;
  if (STUB) { // tests: log the call and leave the window alone
    if (what !== "state") fs.appendFileSync(path.join(STUB, "win.log"), what + "\n");
    if (what === "fullscreen") { stubFs = !stubFs; w.webContents.send("win:fs", stubFs); }
    return what === "state" ? stubFs : true;
  }
  if (what === "close") w.close();
  else if (what === "minimize") w.minimize();
  else if (what === "fullscreen") w.setFullScreen(!w.isFullScreen());
  return what === "state" ? w.isFullScreen() : true;
});
ipcMain.handle("app:setIcon", (e, url) => {
  const img = nativeImage.createFromDataURL(String(url));
  if (!img.isEmpty() && app.dock) app.dock.setIcon(img);
  return { written: false };
});
ipcMain.handle("app:popup", (e, labels) => new Promise((resolve) => {
  const items = labels.map((label, i) => ({ label: String(label), click: () => resolve(i) }));
  Menu.buildFromTemplate(items).popup({ window: BrowserWindow.fromWebContents(e.sender), callback: () => setTimeout(() => resolve(-1), 50) });
}));
// Claude asks: a system notification when a question arrives while the window has no focus. A click brings the window up.
const notes = new Set();
ipcMain.handle("app:notify", (e, o = {}) => {
  if (!win || win.isFocused()) return false;
  const title = String(o.title || "").slice(0, 80), body = String(o.body || "").slice(0, 300);
  if (STUB) { fs.appendFileSync(path.join(STUB, "notify.log"), title + "|" + body + "\n"); return true; }
  if (!Notification.isSupported()) return false;
  const n = new Notification({ title, body });
  notes.add(n); // a kept reference, so the click still fires after this handler returns
  n.on("click", () => { notes.delete(n); if (win) { win.show(); win.focus(); } });
  n.on("close", () => notes.delete(n));
  n.show();
  return true;
});

// Connect Claude: a local channel for the person's own Claude (tools/mcp_server.py, started by Claude Code or Claude Desktop).
// It listens on 127.0.0.1 only, on a random port. The port and a random token go to <app folder>/.connect.json (mode 600),
// so only this user can read them. A call is POST /call {tool, args} with the header X-App-Token. The page checks the tool
// name and its "Allow changes" switch (off by default) and runs the call. No shell command and no file path from the caller is used here.
const CONNECT_FILE = path.join(APP_DIR, ".connect.json");
const connectToken = crypto.randomBytes(32).toString("hex");
function startConnect() {
  const srv = http.createServer((req, res) => {
    const send = (code, o) => { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(o)); };
    const got = Buffer.from(String(req.headers["x-app-token"] || "")), want = Buffer.from(connectToken);
    if (req.method !== "POST" || req.url !== "/call") return send(404, { error: "Not found" });
    if (req.headers.origin) return send(403, { error: "Web pages may not call this channel" }); // a browser always sends Origin on a POST
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return send(403, { error: "Wrong token. Is .connect.json from this run of the app?" });
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (c) => { body += c; if (body.length > 1e6) { send(413, { error: "Too big" }); req.destroy(); } });
    req.on("end", async () => {
      let o;
      try { o = JSON.parse(body); } catch { return send(400, { error: "The body is not JSON" }); }
      if (!o || typeof o.tool !== "string" || !/^[a-z_]{1,40}$/.test(o.tool) || (o.args != null && (typeof o.args !== "object" || Array.isArray(o.args)))) return send(400, { error: "Send {tool, args}" });
      if (!win) return send(503, { error: NAME + " has no window open." });
      // JSON.stringify makes both values plain literals: the page gets data, never code from the caller.
      const js = `window.__app&&window.__app.connect?window.__app.connect.call(${JSON.stringify(o.tool)},${JSON.stringify(o.args || {})}):{error:"The app is still starting. Try again in a moment."}`;
      let timer;
      const late = new Promise((r) => { timer = setTimeout(() => r({ error: "The app did not answer in 90 s." }), 90000); });
      try { send(200, await Promise.race([win.webContents.executeJavaScript(js, true), late])); }
      catch (e) { send(500, { error: String((e && e.message) || e) }); }
      finally { clearTimeout(timer); }
    });
  });
  srv.on("error", (e) => console.error("Connect Claude is off: " + e.message));
  srv.listen(0, "127.0.0.1", () => {
    try {
      const tmp = CONNECT_FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify({ port: srv.address().port, token: connectToken, pid: process.pid }), { mode: 0o600 });
      fs.chmodSync(tmp, 0o600); // the mode option counts only when the file is new
      fs.renameSync(tmp, CONNECT_FILE);
      console.log("connect=127.0.0.1:" + srv.address().port);
    } catch (e) { console.error("Connect Claude: could not write " + CONNECT_FILE + ": " + e.message); }
  });
}
// On quit the file goes, so the server knows the app is closed (a crash leaves it; the server then finds nothing on the port).
app.on("will-quit", () => { try { if (JSON.parse(fs.readFileSync(CONNECT_FILE, "utf8")).pid === process.pid) fs.unlinkSync(CONNECT_FILE); } catch {} });

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: "appMenu" }, { role: "fileMenu" }, { role: "editMenu" },
    { label: "View", submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "togglefullscreen" }] },
    { role: "windowMenu" },
  ]));
  // The mic and the camera: granted to the app's own page only. macOS asks the person once (see package.mjs).
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(own(details.requestingUrl || wc.getURL()) && ["media", "clipboard-sanitized-write", "fullscreen"].includes(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin, details) => own((details && details.requestingUrl) || (wc && wc.getURL())) && ["media", "clipboard-sanitized-write"].includes(perm));
  createWindow();
  watchPage();
  if (CONNECT) startConnect();
  app.on("activate", () => { if (!win) createWindow(); });
});
app.on("window-all-closed", () => app.quit());
