// Exercise the bundled phone interface with a synthetic multi-module library.
import { webkit } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await webkit.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 414, height: 806 },
    hasTouch: true,
    isMobile: true,
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let profile;
  await page.exposeFunction("readProfile", () => profile);
  await page.exposeFunction("saveProfile", (value) => {
    profile = value;
    return true;
  });
  await page.addInitScript(() => {
    const entries = [];
    for (let i = 0; i < 180; i++) {
      const path =
        "Building cloud services with Spring Boot and Java/" +
        (1 + Math.floor(i / 30)) +
        "@Enterprise applications " +
        (1 + Math.floor(i / 30)) +
        "/" +
        (1 + Math.floor(i / 5)) +
        "@Databases in Spring Boot with JPA " +
        Math.floor(i / 5) +
        "/" +
        (i + 1) +
        "@Working with queries and entity relationships " +
        (i + 1);
      entries.push(
        { path: path + ".mp4", size: 10, duration: 300 },
        {
          path: path + ".srt",
          size: 60,
          text: "1\n00:00:00,000 --> 00:00:02,000\nA sample caption.",
        },
      );
    }

    window.webkit = {
      messageHandlers: {
        shelf: {
          async postMessage(b) {
            if (b.op === "load") return window.readProfile();
            if (b.op === "save") return window.saveProfile(b.value);
            if (b.op === "scan") return { name: "Courses", entries };
            if (b.op === "video") window.requested = b;
            return true;
          },
        },
      },
    };
  });
  await page.goto(pathToFileURL(".local/site/index.html").href);
  const click = (a) =>
    page
      .locator('[data-do="' + a + '"]:visible')
      .first()
      .click();
  await click("theme");
  await page.locator('.hero [data-do^="course:"]').click();
  const links = page.locator("dialog .lesson-link");
  assert.equal(await links.count(), 180);
  await links.nth(141).evaluate((b) => b.click());
  await page.waitForSelector(".cues");
  await page.setViewportSize({ width: 414, height: 530 });
  await click("cc");
  await page.selectOption("#speed", { label: "1.75×" });
  await click("collapse");
  const check = async (selector) => {
    const row = page.locator(selector + " .lesson-link.selected");
    await row.waitFor();
    assert.ok(
      await row.evaluate((el) => {
        const r = el.getBoundingClientRect(),
          o = el.closest(".outline").getBoundingClientRect();
        return (
          el.closest("details").open &&
          r.bottom <= Math.min(o.bottom, innerHeight) + 1 &&
          r.top >= Math.max(0, o.top) - 1
        );
      }),
      "Selected lesson visible in " + selector,
    );
    assert.ok(
      await page.evaluate(() =>
        [
          document.body,
          ...document.querySelectorAll(
            ".study header,.lesson,.workspace,.tabs,.outline",
          ),
        ].every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
      "No horizontal overflow",
    );
  };
  await check("dialog .outline");
  await page.screenshot({ path: ".local/long-portrait.jpg" });
  await page.evaluate(() => window.shelfBack());
  await page.setViewportSize({ width: 372, height: 393 });
  await page.evaluate(() => window.shelfSplit(true));
  await check(".workspace .outline");
  await page.screenshot({ path: ".local/long-landscape.jpg" });
  await click("next");
  await check(".workspace .outline");
  await page.waitForFunction(() => window.requested?.speed === 1.75);
  assert.equal(await page.evaluate(() => window.requested.captions.length), 0);
  await page.waitForTimeout(450);
  await page.reload();
  await page.locator('.hero [data-do^="open:"]').click();
  await page.waitForFunction(() => window.requested?.speed === 1.75);
  assert.equal(await page.evaluate(() => window.requested.captions.length), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Passed 180-lesson phone navigation, split layout, persisted speed and captions",
  );
} finally {
  await browser.close();
}
