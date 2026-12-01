// Build "{{APP_NAME}}.app" (Apple silicon) into ~/Applications. Run: npm run package (in electron/).
// The app loads index.html from the app folder at run time, so a page change needs no new package.
// Package again only when electron/ changes. Each package changes the ad hoc signature, so macOS may ask for the mic again.
import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const NAME = "{{APP_NAME}}";
const here = path.dirname(fileURLToPath(import.meta.url));
const apps = path.join(os.homedir(), "Applications");
const tmp = path.join(apps, ".{{APP_SLUG}}-build");
const dest = path.join(apps, NAME + ".app");
const electronVersion = JSON.parse(fs.readFileSync(path.join(here, "node_modules/electron/package.json"), "utf8")).version;

fs.rmSync(tmp, { recursive: true, force: true });
const [outDir] = await packager({
  dir: here,
  out: tmp,
  name: NAME,
  executableName: NAME,
  appBundleId: "local.{{APP_SLUG}}",
  platform: "darwin",
  arch: "arm64",
  electronVersion,
  ignore: [/^\/package\.mjs$/, /^\/node_modules/],
  extendInfo: {
    NSMicrophoneUsageDescription: NAME + " uses the microphone only when you use a feature that records sound.",
    NSCameraUsageDescription: NAME + " uses the camera only when you use a feature that needs it.",
  },
});
// The Info.plist changes break Electron's signature; Apple silicon runs only signed code, so sign it ad hoc.
const built = path.join(outDir, NAME + ".app");
execFileSync("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", built], { stdio: "inherit" });
fs.rmSync(dest, { recursive: true, force: true });
fs.renameSync(built, dest);
fs.rmSync(tmp, { recursive: true, force: true });
console.log("built " + dest);
