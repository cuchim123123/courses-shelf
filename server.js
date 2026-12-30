import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { Worker } from "node:worker_threads";
import mime from "mime-types";
import { safe, image, video } from "./library.js";
import { play, monitor, detect } from "./native.js";
process.chdir(import.meta.dirname);
const root = path.dirname(process.cwd()),
  dir = path.resolve(
    ".local",
    process.env.COURSESHELF_TEST ? "testing" : "profile",
  );
fs.mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(path.join(dir, "shelf.sqlite"));
db.exec(
  "CREATE TABLE IF NOT EXISTS journal (revision INTEGER PRIMARY KEY, body TEXT, saved INTEGER)",
);
let record = db
  .prepare("SELECT * FROM journal ORDER BY revision DESC LIMIT 1")
  .get();
let revision = record?.revision || 0,
  state = JSON.parse(
    record?.body ||
      '{"version":1,"prefs":{},"progress":{},"notes":[],"paths":[],"flags":{},"activity":{},"attempts":{}}',
  );
let data,
  scanning = false,
  error = "",
  lookup = new Map(),
  native = { state: "closed" },
  last = Date.now(),
  stop,
  detected = "";
function refresh() {
  if (scanning) return;
  scanning = true;
  error = "";
  let w = new Worker(new URL("./indexer.js", import.meta.url), {
    workerData: { root, cache: path.join(dir, "index.json") },
  });
  w.on("message", (r) => {
    data = r;
    lookup = new Map(
      Object.values(r.files)
        .filter((f) => video.test(f.ext))
        .map((f) => [f.path.toLowerCase(), f.lesson]),
    );
    scanning = false;
  });
  w.on("error", (e) => {
    console.error(e);
    error = "Indexing failed. Check the library and retry.";
    scanning = false;
  });
}
refresh();
const vendor = {
  "pdf.mjs": "pdfjs-dist/build/pdf.min.mjs",
  "pdf.worker.mjs": "pdfjs-dist/build/pdf.worker.min.mjs",
  "icons.js": "lucide/dist/umd/lucide.min.js",
  "purify.js": "dompurify/dist/purify.min.js",
  "markdown.js": "marked/lib/marked.umd.js",
  "code.js": "@highlightjs/cdn-assets/highlight.min.js",
  "code.css": "@highlightjs/cdn-assets/styles/github-dark.min.css",
  "math.js": "katex/dist/katex.min.js",
  "math.css": "katex/dist/katex.min.css",
};
const token = randomBytes(24).toString("hex");
function sendFile(req, res, file, type) {
  let size = fs.statSync(file).size,
    start = 0,
    end = size - 1;
  res.setHeader("Content-Type", type);
  res.setHeader("Accept-Ranges", "bytes");
  if (req.headers.range) {
    let m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (m) {
      start = m[1] ? +m[1] : Math.max(0, size - Number(m[2]));
      if (m[1] && m[2]) end = Math.min(end, +m[2]);
    }
    if (!m || start > end) {
      res.writeHead(416, { "Content-Range": "bytes */" + size });
      return res.end();
    }
    res.writeHead(206, {
      "Content-Range": "bytes " + start + "-" + end + "/" + size,
      "Content-Length": end - start + 1,
    });
  } else res.setHeader("Content-Length", size);
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file, { start, end })
    .on("error", () => res.destroy())
    .pipe(res);
}
function validState(s) {
  const obj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  const string = (x) => typeof x === "string";
  const id = (x) => string(x) && /^[a-f0-9-]{1,50}$/.test(x);
  const map = (x, check) =>
    obj(x) && Object.entries(x).every(([k, v]) => id(k) && check(v));
  return (
    s?.version === 1 &&
    obj(s.prefs) &&
    Object.values(s.prefs).every((x) =>
      ["string", "number", "boolean"].includes(typeof x),
    ) &&
    map(
      s.progress,
      (v) =>
        obj(v) &&
        ["time", "at", "scroll"].every(
          (k) => v[k] == null || Number.isFinite(v[k]),
        ),
    ) &&
    map(
      s.flags,
      (v) =>
        obj(v) &&
        (!v.collections ||
          (Array.isArray(v.collections) && v.collections.every(string))),
    ) &&
    map(s.attempts, Array.isArray) &&
    map(s.activity, (v) => Number.isFinite(v) && v >= 0) &&
    Array.isArray(s.notes) &&
    s.notes.every(
      (n) =>
        obj(n) &&
        id(n.id) &&
        id(n.course) &&
        (!n.lesson || id(n.lesson)) &&
        string(n.text) &&
        string(n.tags),
    ) &&
    Array.isArray(s.paths) &&
    s.paths.every(
      (r) =>
        obj(r) &&
        id(r.id) &&
        string(r.name) &&
        Array.isArray(r.items) &&
        r.items.every(
          (i) => obj(i) && id(i.course) && (!i.lesson || id(i.lesson)),
        ),
    )
  );
}
let host;
const server = http.createServer(async (req, res) => {
  let json = (x) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(x));
  };
  try {
    let u = new URL(req.url, "http://" + host),
      p = u.pathname.slice(1);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
    );
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== "http://" + host) ||
      req.headers["sec-fetch-site"] === "cross-site"
    ) {
      res.writeHead(403);
      return res.end();
    }
    if (p === token) {
      res.writeHead(302, {
        "Set-Cookie": "shelf=" + token + "; SameSite=Strict; HttpOnly; Path=/",
        Location: "/",
      });
      return res.end();
    }
    if (!req.headers.cookie?.split("; ").includes("shelf=" + token)) {
      res.writeHead(403);
      return res.end();
    }
    last = Date.now();
    if (req.method === "POST") {
      if (
        req.headers["content-type"] !== "application/json" ||
        req.headers.origin !== "http://" + host
      )
        throw Error("Invalid origin");
      let chunks = [],
        size = 0;
      for await (let chunk of req) {
        if ((size += chunk.length) > 32e6) throw Error("Backup too large");
        chunks.push(chunk);
      }
      let b = JSON.parse(Buffer.concat(chunks));
      if (p === "save") {
        if (b.revision !== revision) {
          res.statusCode = 409;
          return json({
            error: "Newer changes detected. Export your work before reloading.",
          });
        }
        let s = b.state;
        if (!validState(s)) throw Error("Invalid backup");
        db.prepare("INSERT INTO journal VALUES(?,?,?)").run(
          revision + 1,
          JSON.stringify(s),
          Date.now(),
        );
        state = s;
        revision++;
        db.prepare("DELETE FROM journal WHERE revision < ?").run(revision - 12);
        return json({ revision });
      }
      if (p === "refresh") {
        refresh();
        return json(true);
      }
      if (p === "play") {
        play(root, data, dir, state.prefs.exe || detected, b);
        return json(true);
      }
      if (p === "quit") {
        json(true);
        return shutdown();
      }
    }
    if (p === "status") return json({ scanning, error, native });
    if (p === "library") {
      let { courses, stats, issues } = data;
      return json({ courses, stats, issues, state, revision, detected, root });
    }
    if (p === "search") {
      let q = u.searchParams.get("q")?.toLowerCase(),
        hits = [];
      if (q?.length >= 2)
        for (let c of data.courses)
          for (let l of c.lessons)
            for (let s of l.subs) {
              let cue = data.files[s.id].cues.find((x) =>
                x.v.toLowerCase().includes(q),
              );
              if (cue) hits.push({ id: l.id, ...cue });
            }
      return json(hits);
    }
    if (p.startsWith("file/")) {
      let f = data.files[p.slice(5)],
        file = safe(root, f.path);
      if (u.searchParams.has("download")) {
        res.setHeader(
          "Content-Disposition",
          "attachment; filename*=UTF-8''" + encodeURIComponent(f.name),
        );
        return sendFile(req, res, file, "application/octet-stream");
      }
      if (f.reading) return json(f.reading);
      if (f.cues) return json(f.cues);
      if (!video.test(f.ext) && !image.test(f.ext) && f.ext !== "pdf") {
        if (/^(docx?|pptx?|xlsx?|zip|7z|gz|rar)$/.test(f.ext))
          res.setHeader(
            "Content-Disposition",
            "attachment; filename*=UTF-8''" + encodeURIComponent(f.name),
          );
        else return sendFile(req, res, file, "text/plain; charset=utf-8");
      }
      return sendFile(
        req,
        res,
        file,
        mime.lookup(file) || "application/octet-stream",
      );
    }
    let v =
      (Object.hasOwn(vendor, p) && vendor[p]) ||
      (/^fonts\/KaTeX_[\w-]+\.woff2?$/.test(p) ? "katex/dist/" + p : null);
    if (v || ["", "app.js", "style.css"].includes(p))
      return sendFile(
        req,
        res,
        v ? "node_modules/" + v : "web/" + (p || "index.html"),
        mime.lookup(p || "index.html") || "application/octet-stream",
      );
    res.writeHead(404);
    res.end();
  } catch (e) {
    if (!res.headersSent) {
      res.statusCode = 400;
      json({
        error: e.message.includes("PotPlayer")
          ? e.message
          : "Resource unavailable. Check the download or rescan.",
      });
    } else res.destroy();
  }
});
function shutdown() {
  stop?.();
  server.close();
  db.close();
  setTimeout(() => process.exit(), 250);
}
process.on("SIGINT", shutdown);
server.on("error", (e) => {
  if (e.code === "EADDRINUSE" && !process.env.COURSESHELF_TEST) {
    try {
      let existing = fs.readFileSync(path.join(dir, "session"), "utf8");
      if (/^http:\/\/127\.0\.0\.1:47631\/[a-f0-9]{48}$/.test(existing))
        spawn("rundll32.exe", ["url.dll,FileProtocolHandler", existing], {
          windowsHide: true,
          stdio: "ignore",
        }).unref();
    } catch {}
    process.exit();
  }
  throw e;
});
server.listen(process.env.COURSESHELF_TEST ? 0 : 47631, "127.0.0.1", () => {
  host = "127.0.0.1:" + server.address().port;
  let url = "http://" + host + "/" + token;
  fs.writeFileSync(path.join(dir, "session"), url);
  console.log(url);
  if (!process.env.COURSESHELF_TEST)
    spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
      windowsHide: true,
      stdio: "ignore",
    }).unref();
  detected = detect();
  stop = monitor(({ state, time, duration, file }) => {
    let id = lookup.get(file?.toLowerCase());
    native = id
      ? { id, time, duration, state }
      : { state: state === "closed" ? "closed" : "unlinked" };
  });
  setInterval(() => {
    if (Date.now() - last > 120000) shutdown();
  }, 10000);
});
