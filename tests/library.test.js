import { migrate } from "../portable.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { scan, safe, cues, repair, resolveAsset } from "../library.js";
import { play } from "../native.js";
fs.mkdirSync(".local", { recursive: true });
const root = fs.mkdtempSync(path.resolve(".local", "fixtures-"));
const write = (name, data = "sample") => {
  let p = path.join(root, name);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
  return p;
};
test("Natural curriculum order, exclusion and exact sidecars", () => {
  write("course/10@final/01@finish.webm");
  write("course/02@first/01@lecture.webm");
  write(
    "course/02@first/01@lecture.en.vtt",
    "WEBVTT\n\n00:01.200 --> 00:03.000\nFirst line\nSecond",
  );
  write("course/02@first/02@different.srt");
  write("src_not_a_course/web/index.html");
  write("course/.cache/main.log");
  write("course/cookies.txt");
  write("course/02@first/empty.pdf", "");
  let a = scan(root);
  assert.equal(a.courses.length, 1);
  let l = a.courses[0].lessons;
  assert.equal(l.length, 2);
  assert.equal(l[0].module, "first");
  assert.equal(l[0].subs.length, 1);
  assert.equal(l[0].subs[0].lang, "en");
  assert.equal(a.issues.length, 1);
  assert.equal(scan(root, a.cache).courses[0].lessons[0].id, l[0].id);
  assert.throws(() => play(root, a, root, "cmd.exe", { id: l[0].id, time: 0 }));
});
test("Subtitle damage does not create synthetic cues", () => {
  assert.deepEqual(
    cues("junk\n\n1\n00:00:04,100 --> 00:00:06,500\nHello\nworld"),
    [{ a: 4.1, b: 6.5, v: "Hello\nworld" }],
  );
  assert.deepEqual(cues("00:03 --> 00:02\nbad"), []);
});
test("Only exact decoded or unique same-folder image repairs, no active HTML", () => {
  let file = write(
    "c/doc.html",
    '<script>alert(1)</script><iframe src="bad"></iframe><img onload="bad" src="A%20%22x%22.png?x"><img src="missing.png"><a href="javascript:bad">x</a>',
  );
  let p = write("c/A _x_.png"),
    files = new Map([
      [p, { name: path.basename(p), path: p, ext: "png", id: "ok" }],
    ]);
  let r = repair(file, files);
  assert.equal(r.total, 2);
  assert.deepEqual(r.hits, ["ok"]);
  assert.equal(r.missing.length, 1);
  assert.doesNotMatch(r.html, /script|onload|iframe/);
  assert.equal(
    resolveAsset(file, "https://host/A%20_x_.png?x", files).id,
    "ok",
  );
  assert.equal(resolveAsset(file, "../A%20_x_.png", files), undefined);
  assert.throws(() => safe(root, path.resolve("server.js")));
});
test("Junctions cannot expose adjacent folders", () => {
  let dir = path.join(root, "course", "linked");
  fs.symlinkSync(path.resolve("web"), dir, "junction");
  assert.throws(() => safe(root, path.join(dir, "index.html")));
  assert.ok(
    !Object.values(scan(root).files).some((f) => f.name === "index.html"),
  );
  fs.unlinkSync(dir);
});

test("path independent IDs and legacy references", () => {
  let a = scan(root),
    other = fs.mkdtempSync(path.resolve(".local", "clone-"));
  fs.cpSync(root, other, { recursive: true });
  assert.deepEqual(scan(other).courses, a.courses);
  let s = {
    progress: { aa: { time: 12 } },
    flags: {},
    attempts: {},
    notes: [{ course: "bb", lesson: "aa" }],
    paths: [{ items: [{ course: "bb" }] }],
  };
  migrate(s, { aa: "cc", bb: "dd" });
  assert.equal(s.progress.cc.time, 12);
  assert.equal(s.notes[0].lesson, "cc");
  assert.equal(s.paths[0].items[0].course, "dd");
});
