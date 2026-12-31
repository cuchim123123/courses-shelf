import { chromium, webkit } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
let b =
  process.env.CHANNEL === "webkit"
    ? await webkit.launch()
    : await chromium.launch({
        channel: process.env.CHANNEL || "msedge",
        args: ["--allow-file-access-from-files"],
      });
try {
  let p = await b.newPage({
    viewport: { width: 390, height: 760 },
    hasTouch: true,
    isMobile: true,
  });
  p.on("pageerror", (e) => console.error(e));
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 200));
  });
  await p.addInitScript(() => {
    let value;
    window.webkit = {
      messageHandlers: {
        shelf: {
          async postMessage(b) {
            switch (b.op) {
              case "scan":
                return {
                  entries: [
                    {
                      path: "Examples/02@First/intro.mp4",
                      size: 12,
                      duration: 80,
                    },
                    {
                      path: "Examples/02@First/intro.srt",
                      size: 30,
                      text: "1\n00:00:00,000 --> 00:00:02,000\nLocal example",
                    },
                    {
                      path: "Examples/10@Final/doc.html",
                      size: 10,
                      text: '<h1>Testing local images</h1><img src="a%20%22b%22.png">',
                    },
                    { path: "Examples/10@Final/a _b_.png", size: 10 },
                  ],
                  test: true,
                  name: "Courses",
                };
              case "image":
                return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
              case "save":
                value = b.value;
                return true;
              case "load":
                return value;
              case "test":
                window.result = b.value;
                return true;
            }
            return true;
          },
        },
      },
    };
  });
  await p.goto(pathToFileURL(".local/site/index.html").href);
  const shot = (name) =>
    p.screenshot({ path: ".local/phone-" + name + ".jpg" });
  try {
    await p.waitForFunction(() => window.result, null, { timeout: 16000 });
  } finally {
    await shot("read");
  }
  assert.equal(await p.evaluate(() => window.result), "PASS");
  for (let a of ["back", "page:Home", "more", "page:Settings"]) {
    await p
      .locator('[data-do="' + a + '"]')
      .filter({ visible: true })
      .first()
      .click({ timeout: 3000 });
    await shot(a.split(":").at(-1));
    assert.equal(
      await p.evaluate(() => document.body.scrollWidth <= innerWidth),
      true,
    );
  }
  const click = (a) =>
    p
      .locator('[data-do="' + a + '"]:visible')
      .first()
      .click({ timeout: 3000 });
  await click("page:Home");
  await p.locator('.hero [data-do^="course:"]').click();
  await p.locator("dialog summary").first().click();
  await p.locator("dialog .lesson-link").first().click({ timeout: 3000 });
  await p.waitForSelector(".cues", { timeout: 3000 });
  for (const [width, height] of [
    [390, 520],
    [320, 340],
    [360, 365],
  ]) {
    await p.setViewportSize({ width, height });
    await shot("video" + width);
    assert.ok(
      await p.evaluate(() =>
        [
          document.body,
          ...document.querySelectorAll(
            ".study header,.lesson,.side,.workspace,.cue-tools",
          ),
        ].every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
    );
    assert.ok(await p.locator(".cues").evaluate((el) => el.clientHeight >= 60));
  }
  await click("cc");
  assert.equal(
    await p.locator('[data-do="cc"]').getAttribute("title"),
    "Show captions",
  );
  await p.locator("#cueFind").fill("absent");
  assert.equal(await p.locator(".cue-count").textContent(), "No matches");
  await click("collapse");
  await shot("curriculum");
  assert.equal(await p.locator("dialog .lesson-link.selected").count(), 1);
  await click("close");
  assert.equal(await p.locator("#cueFind").inputValue(), "absent");
  await click("tab:Notes");
  await click("tab:Transcript");
  assert.equal(await p.locator("#cueFind").inputValue(), "absent");
  await p.locator(".cues").dispatchEvent("touchmove");
  await click("follow");
  assert.equal(await p.locator("#cueFind").inputValue(), "");
  await p.evaluate(() =>
    window.playback({
      ...window.phone.status,
      kind: "ended",
      state: "1",
      time: 80,
    }),
  );
  assert.equal(await p.locator(".up-next").textContent(), "Up next · doc");
  await p.locator(".up-next").click();
  await p.waitForSelector("iframe", { timeout: 3000 });
  await click("back");
  assert.equal(await p.locator(".hero").count(), 1);
  await p.setViewportSize({ width: 390, height: 760 });
  await click("theme");
  await click("page:Library");
  await shot("library");
  await p.locator("#find").fill("Examples");
  assert.equal(await p.locator("#cards .info").count(), 1);
  console.log(
    "Bundled mobile UI passed synthetic bridge, reading, profile and phone navigation checks",
  );
} finally {
  await b.close();
}
