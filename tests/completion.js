// Exercise completion without launching an external player or modifying a profile.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "msedge",
});
const page = await browser.newPage({ viewport: { width: 1366, height: 820 } });
page.setDefaultTimeout(4500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const lessons = [
  "Project overview",
  "The first example",
  "Review the example",
  "Adding a test",
  "Run your tests",
].map((name, i) => ({
  name,
  id: "l" + i,
  course: "c",
  module: i < 3 ? "Getting started" : "Testing",
  section: "",
  kind: "Video",
  duration: 60,
  file: { name: "sample.mp4", ext: "mp4", id: "f" + i },
  subs: [{ id: "s", lang: "English" }],
  extras: [],
}));
let state = {
  prefs: {},
  progress: { l0: { done: true }, l1: { done: true } },
  flags: {},
  paths: [],
  notes: [],
  activity: {},
  attempts: {},
};
let native = { state: "closed" };
let fail = false,
  plays = [],
  revision = 0;
const files = {
  "": "web/index.html",
  "style.css": "web/style.css",
  "app.js": "web/app.js",
  "icons.js": "node_modules/lucide/dist/umd/lucide.min.js",
};
await page.route("**/*", async (r) => {
  const req = r.request(),
    u = new URL(req.url()).pathname.slice(1);
  if (Object.hasOwn(files, u)) return r.fulfill({ path: files[u] });
  if (u === "library")
    return r.fulfill({
      json: {
        courses: [{ name: "Practical programming", id: "c", lessons }],
        stats: { missing: [] },
        issues: [],
        state,
        revision,
      },
    });
  if (u === "status") return r.fulfill({ json: { native } });
  if (u === "file/s")
    return r.fulfill({ json: [{ a: 4, b: 10, v: "Start with the example." }] });
  if (u === "play") {
    plays.push(req.postDataJSON());
    return fail
      ? r.fulfill({ status: 400, json: { error: "PotPlayer could not start" } })
      : r.fulfill({ json: true });
  }
  if (u === "save") {
    state = req.postDataJSON().state;
    return r.fulfill({ json: { revision: ++revision } });
  }
  return r.fulfill({
    body: "",
    contentType: u.endsWith(".js") ? "application/javascript" : "text/css",
  });
});
const click = (action) =>
  page
    .locator(
      (action.startsWith("open:") ? "dialog[open] " : "") +
        '[data-do="' +
        action +
        '"]:visible',
    )
    .first()
    .click();
const assertDone = async (yes) => {
  await page.locator('.completion[aria-pressed="' + yes + '"]').waitFor();
  assert.equal(await page.locator(".selected.finished").count(), Number(yes));
  assert.equal(
    await page.locator(".workspace .module.finished").count(),
    Number(yes),
  );
  assert.equal(
    await page.locator(".course-progress strong").textContent(),
    yes ? "60%" : "40%",
  );
  assert.equal(await page.locator(".completion.checked").count(), yes ? 1 : 0);
};
fs.mkdirSync(".local", { recursive: true });
try {
  await page.goto("http://127.0.0.1:47639/");
  await click("course:c");
  await click("open:l2");
  await page.locator(".workspace .module").last().locator("summary").click();
  await click("play");

  await page.waitForSelector(".finish-prompt[open]");
  await page.keyboard.press("Escape");
  await page.mouse.click(8, 8);
  assert(await page.locator(".finish-prompt").isVisible());
  await page.screenshot({ path: ".local/finish-prompt.jpg" });
  native = { state: "2", id: "l3", time: 15, duration: 60 };
  await page.waitForTimeout(1850);
  assert.equal(
    await page.locator(".lesson h2").textContent(),
    "Review the example",
  );
  native = { state: "closed" };
  await page.waitForTimeout(950);
  await page.getByRole("button", { name: "Not yet" }).click();
  await assertDone(false);
  await click("play");
  await page.getByRole("button", { name: "I’ve completed" }).click();
  await assertDone(true);
  assert.equal(await page.locator(".workspace .module[open]").count(), 2);
  await page.screenshot({ path: ".local/completed.jpg" });
  await click("complete");
  await assertDone(false);
  await click("back");
  await click("page:Settings");
  await page.check('[data-pref="completeOnLaunch"]');
  await click("theme");
  await click("page:Library");
  await click("course:c");
  await click("open:l2");
  await click("seek:4");
  await page.waitForFunction(() =>
    document.querySelector("output").textContent.includes("Sent"),
  );
  assert.equal(plays.at(-1).time, 4);
  assert.equal(await page.locator(".finish-prompt").count(), 0);
  await assertDone(false);
  fail = true;
  await click("play");
  await page.waitForFunction(() =>
    document.querySelector("output").textContent.includes("could not start"),
  );
  await assertDone(false);
  fail = false;
  await page.selectOption("#scope", "Course");
  await click("play");
  await assertDone(true);
  assert.equal(plays.at(-1).scope, "course");
  assert.equal(await page.locator(".finish-prompt").count(), 0);
  await page.waitForTimeout(400);
  assert.equal(state.progress.l2.done, true);
  assert.equal(state.progress.l3, undefined);
  assert.deepEqual(state.activity, {});
  await page.reload();
  await click("course:c");
  assert.equal(
    await page
      .locator("dialog .module[open] .lesson-link")
      .first()
      .textContent(),
    "Adding a test",
  );
  await click("open:l3");
  await page.locator("summary").first().click();
  await page.screenshot({ path: ".local/completed-dark.jpg" });
  await click("complete");
  await click("next");
  await click("complete");
  await click("back");
  await page.locator(".course-done").waitFor();
  await click("course:c");
  await page
    .locator("dialog[open]")
    .getByRole("button", { name: "Review course" })
    .waitFor();
  assert.ok(await page.locator(".hero").isVisible(), "Back restored Home");
  await click("open:l0");
  native = { state: "2", id: "l0", time: 59.3, duration: 60 };
  await page.waitForTimeout(1200);
  native = { state: "closed" };
  await page.waitForTimeout(1100);
  assert.equal(await page.locator("dialog.ended").count(), 0);
  native = { state: "2", id: "l0", time: 59.4, duration: 60 };
  await page.waitForTimeout(1100);
  native = { state: "1", id: "l0", time: 59.4, duration: 60 };
  await page.waitForTimeout(1200);
  assert.equal(await page.locator("dialog.ended").count(), 0);
  native = { state: "2", id: "l0", time: 59.7, duration: 60 };
  await page.waitForTimeout(1200);
  native = { state: "0", id: "l0", time: 0, duration: 60 };
  await page.locator("dialog.ended[open]").waitFor();
  await click("end-next");
  assert.equal(
    await page.locator(".study .lesson h2").textContent(),
    "The first example",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Manual, undo, seek, failed and successful launch, queue isolation, reload, module and course checks passed",
  );
} finally {
  await browser.close();
}
