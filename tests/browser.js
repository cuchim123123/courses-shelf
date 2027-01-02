import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import fs from "node:fs";
fs.mkdirSync(".local", { recursive: true });
const b = await chromium.launch({ channel: process.env.CHANNEL || "msedge" }),
  p = await b.newPage({ viewport: { width: 1440, height: 900 } }),
  errors = [];
p.on("pageerror", (e) => {
  console.error(e);
  errors.push(e.message);
});
p.on("response", (r) => {
  if (r.status() >= 400 && !checkingDenials)
    errors.push(r.status() + " " + new URL(r.url()).pathname);
});
let checkingDenials = false,
  launches = 0;
await p.route("**/*", (route) => {
  if (new URL(route.request().url()).pathname === "/play") {
    launches++;
    return route.fulfill({ json: true });
  }
  if (new URL(route.request().url()).hostname === "127.0.0.1")
    return route.continue();
  errors.push("Unexpected nonlocal request");
  return route.abort();
});
p.on("dialog", (d) => d.accept("Engineering"));
let server;
async function start() {
  server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, COURSESHELF_TEST: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let url = String((await once(server.stdout, "data"))[0]).trim();
  await p.goto(url);
  await p.waitForSelector(".hero", { timeout: 60000 });
  return await p.evaluate(() => fetch("/library").then((r) => r.json()));
}
const click = (a) =>
    p
      .locator('[data-do="' + a + '"]')
      .first()
      .click({ timeout: 5000 }),
  shot = async (name) => {
    await p.waitForTimeout(350);
    await p.screenshot({ path: ".local/" + name + ".jpg", quality: 72 });
  };
try {
  let lib = await start(),
    lessons = lib.courses.flatMap((c) => c.lessons),
    video = lessons.find((l) => l.kind === "Video" && l.subs.length),
    readings = lessons.filter((l) => l.kind === "Reading");
  let address = new URL(p.url());
  assert.equal((await fetch(address)).status, 403);
  checkingDenials = true;
  let result = await p.evaluate(async (id) => {
    let url = "/file/" + id;
    let r = await fetch(url, { headers: { Range: "bytes=15-30" } });
    let bad = await fetch(url, { headers: { Range: "bytes=999999999999-" } });
    let other = await fetch("/file/not-indexed");
    let invalid = await fetch("/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        state: {},
        revision: (await (await fetch("/library")).json()).revision,
      }),
    });
    return [
      r.status,
      (await r.arrayBuffer()).byteLength,
      bad.status,
      other.status,
      invalid.status,
    ];
  }, video.file.id);
  checkingDenials = false;
  assert.deepEqual(result, [206, 16, 416, 400, 400]);
  console.log(lib.courses.length, lessons.length, lib.stats, lib.detected);
  await shot("home");
  await click("page:Library");
  await shot("library");
  await click("theme");
  await shot("dark");
  await click("theme");
  async function open(l) {
    await click("page:Library");
    await click("course:" + l.course);
    let t = p.locator('dialog [data-do="open:' + l.id + '"]').last();
    await t.evaluate((n) => n.click());
  }
  await open(video);
  await p.waitForSelector(".cues");
  await shot("native");
  if (lib.detected && lib.state.prefs.autoPot !== false)
    assert.equal(launches, 1);
  await p.locator("#grip").dblclick();
  const grip = await p.locator("#grip").boundingBox();
  await p.mouse.move(grip.x + 4, grip.y + 90);
  await p.mouse.down();
  await p.mouse.move(grip.x - 64, grip.y + 90);
  await p.mouse.up();
  assert.ok((await p.locator("#grip").boundingBox()).x < grip.x - 30);
  await p.keyboard.press("k");
  assert.ok(
    await p
      .locator(".outline .lesson-link.selected")
      .first()
      .evaluate((el) => el.matches(":focus")),
  );

  await p.locator(".cues").dispatchEvent("wheel", { deltaY: 140 });
  assert.equal(await p.locator('[data-do="follow"]').textContent(), "Live");
  await p.fill("#cueFind", "unlikely-transcript-string-8391");
  assert.equal(await p.locator(".cue-count").textContent(), "No matches");
  await click("tab:Files");
  assert.equal(
    await p.locator("#cueFind").inputValue(),
    "unlikely-transcript-string-8391",
  );
  await click("follow");
  assert.equal(await p.locator("#cueFind").inputValue(), "");
  await click("tab:Notes");
  await p.setViewportSize({ width: 760, height: 860 });
  await shot("narrow");
  await p.setViewportSize({ width: 1440, height: 900 });
  await click("player");
  await p.waitForSelector("video");
  await p.waitForFunction(
    () =>
      !document.querySelector("video").paused &&
      document.querySelector("video").textTracks.length > 0,
    null,
    { timeout: 6000 },
  );
  await p.selectOption("#speed", { label: "1.75×" });
  assert.equal(await p.locator("video").evaluate((v) => v.playbackRate), 1.75);
  const track = () => p.locator("video").evaluate((v) => v.textTracks[0].mode);
  const original = await track();
  await click("cc");
  assert.notEqual(await track(), original);
  await p.keyboard.press("c");
  assert.equal(await track(), original);
  await p.locator("video").evaluate(async (v) => {
    v.muted = true;
    await v.play();
    v.currentTime = 12;
  });
  await p.waitForTimeout(2200);
  await shot("browser");
  assert(await p.locator("video").evaluate((v) => v.currentTime > 12));
  await p.locator("video").evaluate((v) => (v.currentTime = v.duration - 0.35));
  await p.waitForSelector(".ended[open]", { timeout: 5000 });
  await shot("end");
  await click("end-list");
  assert.ok(await p.locator(".workspace .selected.lesson-link").isVisible());
  await click("newnote");
  await p.fill("#text", "**Persistence test**");
  await click("close");
  await click("bookmark");
  await click("close");
  await click("complete");
  await click("back");
  await click("page:Notes");
  await shot("notes");
  await p.locator('[data-do^="edit:"]').first().click();
  await click("close");
  await click("page:Roadmaps");
  await click("path");
  await p.locator('[data-do^="add:"]').first().click();
  await p.locator('[data-do^="insert:"]').click();
  await shot("roadmap");
  await click("page:Bookmarks");
  await shot("bookmarks");
  await click("page:Activity");
  await shot("activity");
  await click("page:Settings");
  await shot("settings");
  let saving = p.waitForEvent("download");
  await click("backup");
  let backup = await saving;
  let content = fs.readFileSync(await backup.path());
  assert(JSON.parse(content).notes.length > 0);
  let reload = p.waitForEvent("load", { timeout: 12000 });
  await p.setInputFiles("#restore", {
    name: "backup.json",
    mimeType: "application/json",
    buffer: content,
  });
  await reload;
  await p.waitForSelector(".hero");
  await p.fill("#global", "database");
  await p.press("#global", "Enter");
  await shot("search");
  let sample = await p.evaluate(async (rows) => {
    let images = [],
      bad = [];
    for (let l of rows) {
      let r = await fetch("/file/" + l.file.id).then((r) => r.json());
      if (r.hits.length) images.push(l);
      for (let id of r.hits) {
        let i = new Image();
        i.src = "/file/" + id;
        try {
          await i.decode();
        } catch {
          bad.push(id);
        }
      }
    }
    return {
      id: images.sort((a, b) => b.name.length - a.name.length)[0].id,
      n: images.length,
      bad,
    };
  }, readings);
  console.log(sample);
  await open(lessons.find((l) => l.id === sample.id));
  await p
    .frameLocator("iframe")
    .locator("img")
    .first()
    .waitFor({ state: "attached", timeout: 5000 });
  await shot("reading");
  await click("back");
  let pdf = lessons.find((l) => l.extras.some((f) => f.ext === "pdf"));
  if (pdf) {
    await open(pdf);
    await click("tab:Files");
    await p.locator('[data-do^="pdf:"]').first().click();
    await p.waitForSelector("canvas", { timeout: 12000 });
    await shot("pdf");
    await click("close");
    await click("back");
  }
  await click("refresh");
  await p.waitForFunction(
    () => document.querySelector("output").textContent.includes("updated"),
    null,
    { timeout: 60000 },
  );
  await click("quit");
  if (server.exitCode === null) await once(server, "exit");
  let saved = (await start()).state;
  assert(saved.notes.some((n) => n.text === "**Persistence test**"));
  assert(saved.notes.every((n) => n.id));
  assert(saved.paths.length && saved.progress[video.id].time > 10);
  assert(!sample.bad.length);
  assert.deepEqual(errors, []);
  console.log("Playback, documents, notes, roadmap, rescan and restart OK");
} finally {
  await shot("last").catch(() => {});
  await b.close();
  server?.kill();
}
