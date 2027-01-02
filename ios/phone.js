import { scan } from "../library.js";
import { validState } from "../portable.js";
import { mount } from "./manifest.js";
const call = (op, data = {}) =>
  window.webkit.messageHandlers.shelf.postMessage({ op, ...data });
let index,
  profile,
  root,
  test,
  loaded = false,
  revision = 0;
const pathFor = (id) => index.files[id].path.slice("/library/".length);
const device = {
  call,
  async api(url, b) {
    if (url === "status") return { native: device.status || {} };
    if (url === "library") return { ...index, state: profile, root, revision };
    if (url === "refresh") {
      await scanDevice("scan");
      return true;
    }
    if (url === "save") {
      if (b.revision !== revision || !validState(b.state))
        throw Error("Invalid or outdated backup");
      await call("save", { value: JSON.stringify(b.state) });
      profile = b.state;
      return { revision: ++revision };
    }
    if (url.startsWith("file/")) {
      const f = index.files[url.slice(5)];
      if (f.cues) return f.cues;
      if (f.reading) {
        let html = f.reading.html;
        for (let id of new Set(f.reading.hits)) {
          try {
            let uri = await device.resource("image", id);
            html = html.replaceAll(
              'src="/file/' + id + '"',
              'src="' + uri + '"',
            );
          } catch {
            html = html.replaceAll(
              'src="/file/' + id + '"',
              'alt="Missing local image"',
            );
          }
        }
        return { ...f.reading, html };
      }
    }
    if (url.startsWith("search?")) {
      const q = new URLSearchParams(url.split("?")[1]).get("q").toLowerCase(),
        hits = [];
      if (q.length >= 2)
        for (let c of index.courses)
          for (let l of c.lessons)
            for (let s of l.subs) {
              let row = index.files[s.id].cues?.find((x) =>
                x.v.toLowerCase().includes(q),
              );
              if (row) hits.push({ id: l.id, ...row });
            }
      return hits;
    }
    throw Error("Unsupported device action");
  },
  resource: (op, id, params) => call(op, { path: pathFor(id), ...params }),
  choose: async () => {
    await scanDevice("choose");
    await window.phoneRefresh();
  },
};
window.phone = device;
document.documentElement.classList.add("iphone");
document.addEventListener("click", (e) => {
  const link = e.target.closest('a[href^="/file/"]');
  if (link) {
    e.preventDefault();
    device.resource("share", link.getAttribute("href").slice(6).split("?")[0]);
  }
});
async function scanDevice(op) {
  const result = await call(op);
  if (!result) throw Error(op === "scan" ? "" : "Selection canceled");
  root = result.name;
  test = result.test;
  mount(result.entries);
  index = scan("/library");
  mount([]);
  if (!index.courses.length)
    index.issues.push(
      "No courses found. Select the parent folder containing downloaded courses and check that files are available offline.",
    );
  if (!loaded) {
    let raw = await call("load");
    profile = raw
      ? JSON.parse(raw)
      : {
          version: 1,
          prefs: {},
          progress: {},
          flags: {},
          notes: [],
          paths: [],
          activity: {},
          attempts: {},
        };
    if (!validState(profile))
      throw Error(
        "Could not read local profile. Keep your backups and restart.",
      );
  }
}
async function boot(op) {
  let app = document.querySelector("#app");
  app.innerHTML = '<div class="loading">Opening your library…</div>';
  try {
    await scanDevice(op);
    if (!index.courses.length) throw Error(index.issues.at(-1));
    loaded = true;
    await import("../web/app.js");
    if (test) await smoke();
  } catch (error) {
    if (test) await call("test", { value: String(error) });
    app.innerHTML =
      '<section class="welcome"><strong>CourseShelf</strong><h1>Your courses,<br>on your iPhone.</h1><p>In Files, choose the folder containing all your downloaded courses. Keep the entire folder available offline under On My iPhone.</p><button class="primary" id="pickFolder">Choose library folder</button><p>CourseShelf reads in place. It remembers your selection and keeps learning data separately.</p><p id="warning"></p><details><summary>Folder unavailable?</summary><p>Check Files permissions in Settings, download missing files, or select the new location. Choose the parent folder, not an individual module.</p></details></section>';
    document.querySelector("#warning").textContent =
      error.message || String(error);
    document.querySelector("#pickFolder").onclick = () => boot("choose");
  }
}
async function smoke() {
  const check = (v, s) => {
    if (!v) throw Error(s);
  };
  const wait = async (query) => {
    for (let i = 0; i < 100; i++) {
      let el = document.querySelector(query);
      if (el) return el;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw Error("Missing " + query);
  };
  await wait(".hero");
  let lessons = index.courses[0].lessons;
  check(
    lessons.length === 2 &&
      lessons[0].kind === "Video" &&
      lessons[0].subs.length === 1,
    "Order or subtitles",
  );
  check(
    index.stats.total === 1 && !index.stats.missing.length,
    "Reading repair",
  );
  check((await device.api("search?q=local")).length === 1, "Search");
  document.querySelector('.hero [data-do^="open:"]').click();
  await wait(".cues");
  if (lessons[0].file.ext === "wav") {
    for (let i = 0; i < 80 && !(device.status?.duration > 3); i++)
      await new Promise((r) => setTimeout(r, 100));
    for (let i = 0; i < 40 && !(device.status?.time > 0.1); i++)
      await new Promise((r) => setTimeout(r, 100));
    check(device.status?.time > 0.1, "Automatic playback");
    await call("pause");
    await call("seek", { time: 1.25 });
    for (let i = 0; i < 80 && !(device.status?.time > 1); i++)
      await new Promise((r) => setTimeout(r, 100));
    check(
      Math.abs(device.status?.time - 1.25) < 0.15 &&
        device.status?.duration > 3,
      "AVPlayer seek",
    );
  }
  document.querySelector('[data-do="complete"]').click();
  await new Promise((r) => setTimeout(r, 800));
  let saved = JSON.parse(await call("load"));
  check(saved.progress[lessons[0].id].done, "Profile write");
  document.querySelector('[data-do="next"]').click();
  let frame = await wait("iframe");
  for (let i = 0; i < 50; i++) {
    if (frame.contentDocument?.querySelector("img")?.naturalWidth) {
      await call("test", { value: "PASS" });
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error("Inline image did not decode");
}
boot("scan");
