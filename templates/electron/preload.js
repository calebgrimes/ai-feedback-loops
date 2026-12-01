// window.claude for the Mac app. It copies the shapes of the Claude desktop capability that index.html uses:
// fs, os, childProcess, pty, permissions, install, window, app.dock.setIcon and Menu.popup. "comments" is null (no artifact here).
const { contextBridge, ipcRenderer } = require("electron");
const fsp = require("fs/promises");
const fs = require("fs");
const os = require("os");
const cp = require("child_process");

const HOME = os.homedir();
const full = (p) => String(p).replace(/^~(?=\/|$)/, HOME);
const bytes = (b) => new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
// Errors keep their code (ENOENT and so on) in the message, as the page shows the message.
const wrap = (f) => async (...a) => { try { return await f(...a); } catch (e) { throw new Error(e.code ? `${e.code}: ${e.message}` : String(e.message || e)); } };

const fsApi = {
  readFile: wrap(async (p, enc) => (enc ? fsp.readFile(full(p), enc) : bytes(await fsp.readFile(full(p))))),
  writeFile: wrap((p, d, enc) => fsp.writeFile(full(p), d, enc)),
  appendFile: wrap((p, d, enc) => fsp.appendFile(full(p), d, enc)),
  readdir: wrap(async (p) => (await fsp.readdir(full(p), { withFileTypes: true }))
    .map((e) => ({ name: e.name, isFile: e.isFile(), isDirectory: e.isDirectory(), isSymbolicLink: e.isSymbolicLink() }))),
  exists: async (p) => fs.existsSync(full(p)),
  mkdir: wrap(async (p, o) => { await fsp.mkdir(full(p), o); }),
  rm: wrap((p, o) => fsp.rm(full(p), o)),
  rename: wrap((a, b) => fsp.rename(full(a), full(b))),
  copyFile: wrap((a, b) => fsp.copyFile(full(a), full(b))),
  stat: wrap(async (p) => { const s = await fsp.stat(full(p)); return { size: s.size, mode: s.mode, mtimeMs: s.mtimeMs, isFile: s.isFile(), isDirectory: s.isDirectory() }; }),
};

// exec never rejects for a non-zero exit: it gives back the code, as the desktop capability does.
function exec(command, o = {}) {
  return new Promise((resolve) => {
    const child = cp.exec(command, { cwd: full(o.cwd || HOME), env: { ...process.env, ...(o.env || {}) }, timeout: o.timeout || 0, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout, stderr) => resolve({
        stdout: String(stdout), stderr: String(stderr),
        code: err ? (typeof err.code === "number" ? err.code : null) : 0,
        signal: err && err.signal ? err.signal : null,
        truncated: !!(err && err.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER"),
      }));
    if (o.input != null) child.stdin.end(String(o.input));
  });
}
function spawn(command, args = [], o = {}) {
  const child = cp.spawn(command, args.map(String), { cwd: full(o.cwd || HOME), env: { ...process.env, ...(o.env || {}) } });
  child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
  return {
    pid: Promise.resolve(child.pid ?? null),
    stdout: { on: (ev, f) => child.stdout.on(ev, (c) => f(String(c))) },
    stderr: { on: (ev, f) => child.stderr.on(ev, (c) => f(String(c))) },
    stdin: { write: async (d) => child.stdin.write(String(d)), end: async () => child.stdin.end() },
    on: (ev, f) => child.on(ev, ev === "error" ? (e) => f(new Error(e.message)) : (code, sig) => f(code, sig)),
    kill: async (sig) => child.kill(sig || "SIGTERM"),
  };
}

// A terminal with no native module: macOS /usr/bin/script gives the program a real pty.
// shortcut: resize() does nothing and the size is set once at start; upgrade to node-pty if a program needs live resizing.
// Node gives a child sockets, not pipes, and script refuses a socket as stdin; so cat feeds it through a real pipe.
function ptySpawn(file = "/bin/zsh", args = [], o = {}) {
  const cols = Math.floor(o.cols) || 80, rows = Math.floor(o.rows) || 24;
  const child = cp.spawn("/bin/sh", ["-c", 'cat | /usr/bin/script -q /dev/null "$@"', "sh",
    "/bin/sh", "-c", `stty cols ${cols} rows ${rows} 2>/dev/null; exec "$0" "$@"`, file, ...args.map(String)],
    { cwd: full(o.cwd || HOME), env: { ...process.env, TERM: "xterm-256color", ...(o.env || {}) }, detached: true });
  const killAll = () => { try { process.kill(-child.pid, "SIGHUP"); } catch {} };
  child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
  return {
    pid: Promise.resolve(child.pid ?? null),
    onData: (f) => { child.stdout.on("data", (c) => f(String(c))); child.stderr.on("data", (c) => f(String(c))); },
    onExit: (f) => child.on("exit", (code) => f({ exitCode: code ?? -1 })),
    onError: (f) => child.on("error", (e) => f(new Error(e.message))),
    write: async (d) => child.stdin.write(String(d)),
    resize: async () => {},
    kill: async () => killAll(), // the whole group: sh, cat, script and the program
  };
}

const granted = { notifications: "granted", "full-access": "granted" };
const desktop = {
  install: { state: async () => "installed", request: async () => "installed" },
  permissions: { state: async (n) => (n ? granted[n] || "unavailable" : { ...granted }), request: async () => ({ ...granted }), manage: async () => {} },
  window: { getOptions: async () => ({ options: {}, applied: {} }), setOptions: async () => ({ applied: "now", reloading: false }) }, // main.js owns the window
  app: { dock: { setIcon: (url) => ipcRenderer.invoke("app:setIcon", String(url)) } },
  // Only labels cross to the main process; the click runs here.
  Menu: {
    popup: async (items) => {
      const i = await ipcRenderer.invoke("app:popup", items.map((x) => x.label || ""));
      if (i >= 0 && items[i] && items[i].click) items[i].click({ label: items[i].label });
    },
  },
  fs: fsApi,
  os: { platform: async () => process.platform, homedir: async () => HOME, arch: async () => process.arch, tmpdir: async () => os.tmpdir() },
  childProcess: { exec, spawn },
  pty: { spawn: ptySpawn },
};

contextBridge.exposeInMainWorld("claude", {
  isMacApp: true,
  connect: process.argv.includes("--app-connect=1"), // main.js runs the Connect Claude channel (tools/mcp_server.py exists)
  win: { do: (what) => ipcRenderer.invoke("win:do", String(what)), onFullScreen: (f) => ipcRenderer.on("win:fs", (e, v) => f(!!v)) }, // the header buttons
  notify: (title, body) => ipcRenderer.invoke("app:notify", { title: String(title), body: String(body) }), // Claude asks: only when the window has no focus
  use: async (name) => (name === "desktop" ? desktop : null),
});
