import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { load } from "cheerio";
export const hash = (s) =>
  createHash("sha256").update(s).digest("hex").slice(0, 24);
export const video = /^(mp4|webm|mov|mkv|avi|m4v|mp3|wav|ogg)$/i,
  image = /^(png|jpe?g|gif|webp|bmp|avif)$/i,
  subtitle = /^(srt|vtt|ass|ssa)$/i;
const doc =
  /^(html?|pdf|txt|md|java|py|js|ts|cpp|cs|sql|go|rb|ipynb|xml|yaml|yml|csv|json|rs|c|kt|sh|scala|docx?|pptx?|xlsx?|zip|rar|7z|gz|quiz)$/i;
const collator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});
const clean = (s) =>
  s
    .replace(/^\d+[@._ -]+/, "")
    .replace(/[-_]+/g, " ")
    .trim();
const indexed = (items = [], s = "") => {
  let i = /^(\d+)@/.exec(s);
  if (!i) return;
  let slug = s.slice(i[0].length),
    a = items[+i[1] - 1];
  return a?.slug?.startsWith(slug)
    ? a
    : (items.find((b) => b.slug === slug) ?? (a && !a.slug ? a : null));
};
export function safe(root, p) {
  let r = path.relative(root, p);
  if (!r || r.startsWith("..") || path.isAbsolute(r) || r.includes(":"))
    throw Error("Outside library");
  let f = root;
  for (let part of r.split(path.sep)) {
    f = path.join(f, part);
    if (fs.lstatSync(f).isSymbolicLink()) throw Error("Link blocked");
  }
  if (fs.realpathSync.native(f).toLowerCase() !== f.toLowerCase())
    throw Error("Redirect blocked");
  return f;
}
export function cues(s) {
  let rows = [],
    time = (t) =>
      t
        .replace(",", ".")
        .split(":")
        .reduce((x, y) => 60 * x + Number(y), 0);
  function add(a, b, v) {
    a = time(a);
    b = time(b);
    v = v
      .replace(/<[^>]*>|\{\\[^}]*\}/g, "")
      .replace(/\\N/g, " ")
      .trim();
    if (v && a >= 0 && b > a) rows.push({ a, b, v });
  }
  for (let block of s.replace(/\r/g, "").split(/\n[ \t]*\n/)) {
    let m = block.match(
      /^([\d:.,]+)[ \t]*-->[ \t]*([\d:.,]+)[^\n]*\n([\s\S]+)/m,
    );
    if (m) add(m[1], m[2], m[3]);
  }
  for (let line of s.split("\n"))
    if (/^Dialogue:/i.test(line)) {
      let a = line.split(",");
      add(a[1] || "", a[2] || "", a.slice(9).join(","));
    }
  return rows.sort((a, b) => a.a - b.a);
}
export function duration(file) {
  let fd = fs.openSync(file, "r"),
    size = fs.fstatSync(fd).size,
    b = Buffer.alloc(48);
  try {
    for (let i = 0; i < size;) {
      if (fs.readSync(fd, b, 0, 48, i) < 24) break;
      let k = b.toString("ascii", 4, 8),
        n = b.readUInt32BE(),
        h = n === 1 ? 16 : 8;
      if (k === "mvhd") {
        let j = b[h] ? h + 20 : h + 12;
        let d =
          (b[h] ? Number(b.readBigUInt64BE(j + 4)) : b.readUInt32BE(j + 4)) /
          b.readUInt32BE(j);
        return d > 0 && d < 864000 ? d : 0;
      }
      if (n === 1) n = Number(b.readBigUInt64BE(8));
      if (n < h) break;
      i += k === "moov" ? h : n;
    }
  } finally {
    fs.closeSync(fd);
  }
  return 0;
}
export function resolveAsset(file, url, files) {
  if (!url || /^(?:data|javascript|file|blob):/i.test(url)) return;
  let remote = /^(https?:)?\/\//i.test(url),
    raw = url.split(/[?#]/)[0],
    ref = raw;
  try {
    ref = decodeURIComponent(raw);
  } catch {}
  let base = path.basename(ref),
    dir = path.dirname(file);
  if (!base) return;
  let exact = path.resolve(dir, ref);
  if (!remote && files.has(exact)) return files.get(exact);
  if (!remote && /[\\/]/.test(raw) && raw.includes("..")) return;
  let key = base
    .replace(/[<>:"|?*]/g, "_")
    .normalize()
    .toLowerCase();
  let found = [...files.values()].filter(
    (f) =>
      path.dirname(f.path) === dir && f.name.normalize().toLowerCase() === key,
  );
  if (found.length === 1) return found[0];
}
export function repair(file, files) {
  let $ = load(fs.readFileSync(file, "utf8")),
    missing = [],
    hits = [],
    total = 0;
  $(
    "script,iframe,object,embed,form button,link,base,meta,style,svg,template,source",
  ).remove();
  $("*").each((_, el) => {
    let e = $(el);
    for (let k of Object.keys(el.attribs || {}))
      if (
        !/^(alt|title|colspan|rowspan|scope|dir|lang|hasmath|id|href|src|start|class|style)$/.test(
          k,
        )
      )
        e.removeAttr(k);
    if (e.attr("style"))
      e.attr(
        "style",
        e
          .attr("style")
          .split(";")
          .filter((x) =>
            /^\s*(text-align|font-weight|font-style|white-space|vertical-align|text-decoration)\s*:\s*[\w -]+$/i.test(
              x,
            ),
          )
          .join(";"),
      );
    let url = e.attr("src");
    e.removeAttr("src");
    if (el.name === "img") {
      total++;
      let f = resolveAsset(file, url, files);
      if (f && image.test(f.ext)) {
        hits.push(f.id);
        e.attr("src", "/file/" + f.id);
      } else if (/^data:image\/(png|jpeg|gif|webp);base64,/i.test(url))
        e.attr("src", url);
      else {
        let label = (url || e.attr("alt") || "No source")
          .split("?")[0]
          .slice(-160);
        missing.push(label);
        e.replaceWith($("<mark>").text("Image unavailable · " + label));
      }
    }
    let link = e.attr("href");
    e.removeAttr("href");
    if (link && el.name === "a") {
      let target = resolveAsset(file, link, files);
      if (target) e.attr("href", "/file/" + target.id);
      else if (link.startsWith("#")) e.attr("href", link);
      else e.attr("title", "Offline link unavailable");
    }
  });
  return {
    html: $("body").html(),
    title: $("title").text(),
    missing,
    total,
    hits,
  };
}
export function scan(root, cache = {}) {
  const portable = (a, b) =>
    path.relative(a, b).split(path.sep).join("\\").normalize();
  const aliases = {};
  let courses = [],
    files = {},
    issues = [],
    next = {},
    stats = { total: 0, missing: [], documents: 0 },
    seen = new Set();
  let list = (d) => {
    try {
      return fs
        .readdirSync(d, { withFileTypes: true })
        .filter(
          (x) =>
            !x.isSymbolicLink() &&
            !/^(?:\.|src_not_a_course$|src \(not a course\)$|node_modules$|__pycache__|desktop.ini|cookies?\b|credentials?\b|tokens?\b|thumbs.db)/i.test(
              x.name,
            ),
        )
        .sort((a, b) => collator.compare(a.name, b.name));
    } catch {
      issues.push(path.basename(d) + " unavailable");
      return [];
    }
  };
  for (let entry of list(root).filter((x) => x.isDirectory())) {
    let top = path.join(root, entry.name),
      meta = {};
    try {
      meta = JSON.parse(
        fs.readFileSync(
          safe(root, path.join(top, ".cache", "crawl.json")),
          "utf8",
        ),
      );
    } catch {}
    let spec = Array.isArray(meta?.courses);
    for (let sub of spec
      ? list(top).filter((x) => x.isDirectory() && x.name !== "resource")
      : [entry]) {
      let dir = spec ? path.join(top, sub.name) : top,
        c = spec ? indexed(meta.courses, sub.name) || {} : meta || {};
      let oldId = hash(c.id || dir),
        id = hash(c.id || "folder:" + portable(root, dir)),
        course = {
          id,
          name: c.name?.trim() || clean(sub.name),
          group: spec ? meta.name : "",
          description: typeof c.description === "string" ? c.description : "",
          provider: c.partnerName || "",
          lessons: [],
        };
      if (oldId !== id) aliases[oldId] = id;
      let map = new Map(),
        groups = new Map(),
        embedded = new Set();
      function walk(folder) {
        for (let x of list(folder)) {
          let p = path.join(folder, x.name);
          if (x.isDirectory()) {
            if (!/^(resource|cache|logs?)$/i.test(x.name)) walk(p);
            continue;
          }
          let ext = path.extname(p).slice(1).toLowerCase();
          if (
            !x.isFile() ||
            ![video, subtitle, doc, image].some((re) => re.test(ext)) ||
            /^(crawl|manifest|metadata)\./i.test(x.name)
          )
            continue;
          try {
            let st = fs.statSync(safe(root, p)),
              key = hash("file:" + portable(root, p)),
              stamp = st.size + "-" + st.mtimeMs;
            aliases[hash(p)] = key;
            if (!st.size) throw Error("Empty");
            let f = { path: p, name: x.name, ext, id: key },
              info = cache[key]?.stamp === stamp ? cache[key] : { stamp };
            if (/^(mp4|m4v|mov)$/.test(ext))
              info.duration ??= st.duration ?? duration(p);
            if (subtitle.test(ext))
              info.cues ??= cues(fs.readFileSync(p, "utf8"));
            next[key] = info;
            Object.assign(f, info);
            files[key] = f;
            map.set(p, f);
            if (!groups.has(folder)) groups.set(folder, []);
            groups.get(folder).push(f);
          } catch {
            issues.push(path.relative(root, p) + " unreadable");
          }
        }
      }
      walk(dir);
      for (let f of map.values())
        if (/^html?$/.test(f.ext)) {
          try {
            let r = repair(f.path, map);
            f.reading = r;
            r.hits.forEach((k) => embedded.add(k));
            stats.documents++;
            stats.total += r.total;
            for (let m of r.missing)
              stats.missing.push(course.name + " / " + f.name + " / " + m);
          } catch {
            issues.push(f.name + " cannot render");
          }
        }
      for (let [folder, items] of groups) {
        let parts = path.relative(dir, folder).split(path.sep),
          m = indexed(c.modules, parts[0]),
          l = indexed(m?.lessons, parts[1]),
          a = indexed(l?.items, parts[2]);
        let available = items.filter(
          (f) => !embedded.has(f.id) && !subtitle.test(f.ext),
        );
        let main = available.filter(
          (f) => video.test(f.ext) || /^html?$/.test(f.ext),
        );
        if (!main.length) main = available;
        let extras = available.filter((f) => !main.includes(f)),
          slim = ({ id, name, ext }) => ({ id, name, ext });
        for (let f of main) {
          let stem = path.parse(f.name).name,
            kind = video.test(f.ext)
              ? "Video"
              : /^html?$/.test(f.ext)
                ? "Reading"
                : image.test(f.ext)
                  ? "Image"
                  : f.ext.toUpperCase();
          let uid = hash(
            id +
              "/" +
              (a?.id || portable(dir, folder)) +
              "/" +
              (main.length === 1 && a ? "" : f.name.normalize()),
          );
          const legacy = hash(
            oldId +
              "/" +
              (a?.id || path.relative(dir, folder)) +
              "/" +
              (main.length === 1 && a ? "" : f.name),
          );
          if (legacy !== uid) aliases[legacy] = uid;
          if (seen.has(uid)) continue;
          seen.add(uid);
          let subs = items
            .filter(
              (s) =>
                subtitle.test(s.ext) &&
                [stem, stem + ".", stem + "_", stem + "-"].some((k, i) =>
                  i
                    ? path.parse(s.name).name.startsWith(k)
                    : path.parse(s.name).name === k,
                ),
            )
            .map((s) => ({
              ...slim(s),
              lang: path.parse(s.name).name.slice(stem.length + 1) || "Default",
            }));
          let lesson = {
            id: uid,
            course: id,
            module: m?.name || clean(parts[0]) || "Course materials",
            section: l?.name || clean(parts[1] || ""),
            name:
              (main.length === 1 && a?.name) ||
              f.reading?.title ||
              clean(stem) ||
              clean(parts.at(-1)) ||
              f.name,
            kind,
            file: slim(f),
            duration: f.duration,
            subs,
            extras: extras.map(slim),
          };
          f.lesson = uid;
          course.lessons.push(lesson);
        }
      }
      if (course.lessons.length) courses.push(course);
    }
  }
  return { courses, files, stats, issues, cache: next, aliases };
}
