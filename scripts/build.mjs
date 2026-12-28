/**
 * Copy the static game into dist/ for Vercel, matching the movie app deploy.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");

const FILES = ["index.html", "sw.js", "manifest.webmanifest"];
const DIRS = ["src", "public", "vendor"];

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const file of FILES) {
  fs.copyFileSync(path.join(root, file), path.join(dist, file));
}

for (const dir of DIRS) {
  fs.cpSync(path.join(root, dir), path.join(dist, dir), { recursive: true });
}

console.log("[build] wrote dist/");
