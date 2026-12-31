import { webkit } from "playwright";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { validState } from "../portable.js";
import assert from "node:assert/strict";
let db = new DatabaseSync(".local/testing/shelf.sqlite", { readOnly: true });
const original = db
  .prepare("SELECT body FROM journal ORDER BY revision DESC LIMIT 1")
  .get().body;
db.close();
let state = original,
  result;
const b = await webkit.launch();
try {
  let p = await b.newPage({
    viewport: { width: 390, height: 760 },
    hasTouch: true,
    isMobile: true,
  });
  await p.exposeFunction("bridge", async (b) => {
    if (b.op === "scan")
      return {
        entries: [{ path: "Example/01@read.txt", size: 5 }],
        name: "Library",
      };
    if (b.op === "load") return state;
    if (b.op === "save") state = b.value;
    if (b.op === "export") result = b.value;
    return true;
  });
  await p.addInitScript(
    () =>
      (window.webkit = {
        messageHandlers: { shelf: { postMessage: (b) => window.bridge(b) } },
      }),
  );
  p.on("dialog", (d) => d.accept());
  await p.goto(pathToFileURL(".local/site/index.html").href);
  async function select(action) {
    await p
      .locator('[data-do="' + action + '"]')
      .filter({ visible: true })
      .first()
      .click({ timeout: 5000 });
  }
  await select("more");
  await select("page:Settings");
  await select("backup");
  await p.waitForTimeout(300);
  assert.deepEqual(JSON.parse(result), JSON.parse(original));
  let backup = JSON.parse(original);
  backup.notes[0].text = "Edited in desktop profile";
  let loaded = p.waitForEvent("load", { timeout: 8000 });
  await p.setInputFiles("#restore", {
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await loaded;
  await select("more");
  await select("page:Settings");
  await select("backup");
  await p.waitForTimeout(300);
  assert.deepEqual(JSON.parse(result), backup);
  assert(validState(JSON.parse(result)));
  console.log(
    "WebKit import and export matched desktop profile including notes, progress, paths and IDs",
  );
} finally {
  await b.close();
}
