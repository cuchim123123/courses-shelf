// Local only. Exercise the browser scanner against the user's adjacent library without shipping a fixture.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { scan, safe } from "../library.js";
const root = path.resolve("..");
const desktop = scan(root),
  entries = [];
const relative = (p) => path.relative(root, p).split(path.sep).join("/");
for (let folder of fs.readdirSync(root, { withFileTypes: true })) {
  if (
    !folder.isDirectory() ||
    folder.name === "src_not_a_course" ||
    folder.isSymbolicLink()
  )
    continue;
  const p = path.join(root, folder.name, ".cache", "crawl.json");
  if (!fs.existsSync(p)) continue;
  const text = fs.readFileSync(safe(root, p), "utf8");
  entries.push({ path: relative(p), size: text.length, text });
}
for (let f of Object.values(desktop.files)) {
  entries.push({
    path: relative(f.path),
    size: fs.statSync(f.path).size,
    duration: f.duration,
    text: f.cues || f.reading ? fs.readFileSync(f.path, "utf8") : undefined,
  });
}
fs.mkdirSync(".local", { recursive: true });
await build({
  stdin: {
    contents:
      'import {scan} from "./library.js";import {mount} from "./ios/manifest.js";export default entries=>{mount(entries);return scan("/library")}',
    resolveDir: process.cwd(),
  },
  outfile: ".local/test-scan.mjs",
  bundle: true,
  platform: "browser",
  format: "esm",
  alias: {
    "node:fs": "./ios/manifest.js",
    "node:path": "path-browserify",
    "node:crypto": "./ios/manifest.js",
  },
  define: { "process.cwd": "cwd" },
  banner: { js: "var cwd=function(){return '/'};" },
});
const { default: mobileScan } = await import("../.local/test-scan.mjs");
console.time("Shared mobile scan");
let mobile = mobileScan(entries);
console.timeEnd("Shared mobile scan");
assert.equal(mobile.courses.length, desktop.courses.length);
for (let [i, c] of desktop.courses.entries()) {
  assert.equal(mobile.courses[i].id, c.id);
  assert.equal(mobile.courses[i].lessons.length, c.lessons.length);
  for (let [j, l] of c.lessons.entries())
    assert.deepEqual(mobile.courses[i].lessons[j], l);
}
assert.deepEqual(mobile.stats, desktop.stats);
for (let [id, f] of Object.entries(desktop.files)) {
  assert.deepEqual(mobile.files[id]?.cues, f.cues);
  assert.deepEqual(mobile.files[id]?.reading?.hits, f.reading?.hits);
}
console.log(
  "Matched all courses, lesson IDs, associations, captions and reading assets",
  mobile.stats,
);
