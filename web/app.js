const phone = window.phone;
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)],
  app = $("#app"),
  dialog = $("dialog");
let courses,
  lessons,
  stats,
  issues,
  detected,
  root,
  state,
  revision,
  p,
  page = "Home",
  current,
  course,
  query = "",
  filter = "All courses",
  sort = "Library order",
  tab = "Transcript",
  busy = false,
  dirty = false,
  timer,
  native = {},
  lastInput = 0,
  lastTime = 0,
  lastTick = Date.now(),
  follow = true,
  seekAfter,
  scanPending = false;
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
const icon = (x) => `<i data-lucide="${x}"></i>`,
  icons = () => lucide.createIcons();
const btn = (action, label = "", ico = "", cls = "", title = "") =>
  `<button class="${cls}" data-do="${esc(action)}" title="${esc(title || label)}" aria-label="${esc(title || label)}">${ico ? icon(ico) : ""}${esc(label)}</button>`;
const opts = (items, value) =>
  items
    .map((x) => `<option ${x === value ? "selected" : ""}>${esc(x)}</option>`)
    .join("");
const clock = (s) =>
  new Date(Math.max(0, s || 0) * 1000)
    .toISOString()
    .slice(s >= 3600 ? 11 : 14, 19);
const minutes = (s) =>
  s >= 3600
    ? Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m"
    : s >= 60
      ? Math.floor(s / 60) + " min"
      : Math.floor(s) + " sec";
const date = (n = 0) => {
  let d = new Date();
  d.setDate(d.getDate() - n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
const get = (id) => lessons.find((l) => l.id === id),
  parent = (id) => courses.find((c) => c.id === id),
  prog = (l) => state.progress[l.id] || {},
  flag = (c) => state.flags[c.id] || {},
  done = (l) => prog(l).done,
  pct = (list) =>
    list.length && list.every(done)
      ? 100
      : Math.min(
          99,
          Math.round((100 * list.filter(done).length) / (list.length || 1)),
        ),
  recent = (c) => Math.max(0, ...c.lessons.map((l) => prog(l).at || 0));
const bar = (n) => `<div class="bar"><div style="width:${n}%"></div></div>`;
const uid = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
let toastTimer;
function toast(msg) {
  let o = $("output");
  o.hidden = false;
  o.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (o.hidden = true), 4800);
}
async function api(url, data) {
  if (phone) return phone.api(url, data);
  let r = await fetch(
    "/" + url,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          keepalive: JSON.stringify(data).length < 50000,
        },
  );
  let v = await r.json();
  if (!r.ok) throw Error(v.error);
  return v;
}
function save(delay = 180) {
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(flush, delay);
}
async function flush() {
  if (busy || !dirty) return;
  busy = true;
  dirty = false;
  try {
    revision = (await api("save", { state, revision })).revision;
  } catch (e) {
    dirty = true;
    toast("Unsaved · " + e.message);
    busy = false;
    return;
  }
  busy = false;
  if (dirty) flush();
}
window.addEventListener("pagehide", flush);
function highlightNotes() {
  for (let c of $$(".note pre code:not([data-highlighted])"))
    hljs.highlightElement(c);
}
function modal(title, body) {
  dialog.innerHTML = `<div class="row"><h2>${esc(title)}</h2>${btn("close", "", "x", "", "Close")}</div>${body}`;
  dialog.showModal();
  dialog.scrollTop = 0;
  icons();
}
const pages = [
  ["Home", "house"],
  ["Library", "library-big"],
  ["Roadmaps", "route"],
  ["Notes", "notebook-pen"],
  ["Bookmarks", "bookmark"],
  ["Activity", "chart-no-axes-column"],
];
function theme() {
  if (phone) phone.call("theme", { dark: p.theme === "Dark" });
  document.documentElement.dataset.theme = p.theme || "Light";
}
function render() {
  theme();
  if (page === "Study") return study();
  if (media) {
    if (current && media.currentTime > 0) {
      prog(current).time = media.currentTime;
      save(0);
    }
    media.pause();
    media.removeAttribute("src");
    media.load();
    media = null;
  }
  if (phone && current) phone.call("stop");
  current = null;
  app.innerHTML = `<aside><div class="brand">${icon("library-big")} CourseShelf</div><nav>${pages.map(([n, i]) => btn("page:" + n, n, i, page === n ? "selected" : "")).join("")}${phone ? btn("more", "More", "ellipsis", ["Settings", "Activity", "Bookmarks"].includes(page) ? "selected" : "") : ""}</nav><div class="bottom">${btn("refresh", "Rescan library", "refresh-cw") + btn("page:Settings", "Settings", "settings", page === "Settings" ? "selected" : "") + btn("quit", "Exit CourseShelf", "log-out")}</div></aside>
<main><header><label class="search">${icon("search")}<input id="global" placeholder="${phone ? "Search your library" : "Search courses, notes and transcripts"}" value="${esc(page === "Search" ? query : "")}"><kbd>/</kbd></label>${btn("theme", "", p.theme === "Dark" ? "sun" : "moon", "", "Switch theme")}<span class="online">● &nbsp; Local library</span></header>
<section><div class="row"><h1>${page === "Home" ? "Study overview" : esc(page)}</h1>${page === "Home" ? `<span>${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</span>` : ""}</div><div id="body"></div></section></main>`;
  $("#body").className = page.toLowerCase() + "-page";
  $("#body").innerHTML = {
    Home: home,
    Library: library,
    Roadmaps: roadmaps,
    Notes: () => notes(false),
    Bookmarks: () => notes(true),
    Activity: activity,
    Settings: settings,
    Search: search,
  }[page]();
  icons();
  highlightNotes();
  window.scrollTo(0, 0);
  if (page === "Library") cards();
  if (page === "Search") searchHits();
}
function art() {
  return `<svg class="art" viewBox="0 0 440 210" aria-hidden="true"><circle cx="290" cy="75" r="49" fill="#eda566"/><path fill="#accabb" d="M0 210Q105 45 207 99T440 45V210Z"/><path fill="#699d87" d="M0 210Q90 99 210 140T440 73V210Z"/><path fill="#34735f" d="M70 210Q240 165 335 120T440 138V210Z"/><path fill="#154c41" d="M0 210Q110 133 204 173T440 151V210Z"/><path fill="#f6d7a3" d="M170 210Q312 179 258 163T325 130Q256 150 286 158T227 210Z"/>${[105, 135, 373, 410, 350, 78].map((x, i) => `<path transform="translate(${x} ${[180, 186, 170, 183, 163, 190][i]}) scale(${[0.9, 0.55, 0.8, 1.35, 0.5, 0.42][i]})" fill="#103f37" d="M0 0v-15h-24l12-25h-7l12-22h-5L0-101 12-62H7L19-40H12L24-15H4V0Z"/>`).join("")}<path stroke="#285e52" fill="none" stroke-width="2" d="M155 53q7-2 12 5q3-8 12-9m17 18q6-1 10 4q2-6 9-7"/></svg>`;
}
function cover(c) {
  let i = courses.indexOf(c),
    k = [
      "database",
      "cloud",
      "boxes",
      "container",
      "layers",
      "network",
      "sparkles",
      "binary",
      "leaf",
      "braces",
      "server",
      "box",
      "workflow",
      "blocks",
      "code-xml",
      "component",
      "coffee",
      "activity",
      "git-fork",
      "shield-check",
      "cloud-cog",
    ][i % 21];
  return `<div class="cover" style="--h:${[170, 213, 24, 198, 255, 135, 341][i % 7]}">${icon(k)}<b>${String(i + 1).padStart(2, "0")}</b></div>`;
}
function card(c) {
  let n = pct(c.lessons),
    f = flag(c),
    s = c.lessons.reduce(
      (a, l) =>
        a +
        (done(l) ? 0 : Math.max(0, (l.duration || 0) - (prog(l).time || 0))),
      0,
    );
  return `<article class="card">${cover(c)}<div class="info"><small>${esc(c.group || c.provider || "Course")}</small><h3><button data-do="course:${c.id}">${esc(c.name)}</button></h3><span>${c.lessons.length} ${c.lessons.length === 1 ? "lesson" : "lessons"} ${s ? " · " + minutes(s) + " video left" : ""}</span>${bar(n)}<div class="row"><small>${n === 100 ? `<span class="course-done">${icon("circle-check")} Completed</span>` : recent(c) || n ? "In progress" : "Not started"}</small><b>${n}%</b></div></div><div class="tools">${btn("fav:" + c.id, "", "star", f.fav ? "starred" : "", "Favorite") + btn("organize:" + c.id, "", "ellipsis", "", "Organize course")}</div></article>`;
}
function home() {
  let recentList = courses
      .filter((c) => !flag(c).archive)
      .sort((a, b) => recent(b) - recent(a)),
    studied = recentList.filter(recent);
  const c =
    studied.find((c) => c.lessons.some((l) => !done(l))) ||
    studied[0] ||
    recentList.find((c) => flag(c).pin) ||
    recentList[0];
  if (!c)
    return "<p>No active courses. Check the Library archive or rescan.</p>";
  const l = c.lessons
    .filter((x) => prog(x).at)
    .sort((x, y) => prog(y).at - prog(x).at)[0];
  const finished = c.lessons.every(done);
  let next =
    l && !done(l) ? l : c.lessons.find((x) => !done(x)) || c.lessons[0];
  return `<div class="hero">${art()}<div><small>${finished ? "Course completed" : l ? "Continue learning" : "Start learning"}</small><h2>${esc(c.name)}</h2><div class="resume-progress">Lesson ${c.lessons.indexOf(next) + 1} of ${c.lessons.length} · ${pct(c.lessons)}% complete${bar(pct(c.lessons))}</div><p>${esc(next.name)} ${resumeTime(next) ? " · " + clock(prog(next).time) : ""}</p>${btn("open:" + next.id, finished ? "Review course" : l && l !== next ? "Next lesson" : l ? "Resume lesson" : "Start first lesson", "play", "primary")} ${btn("course:" + c.id, "Curriculum", "list")}</div></div>
${numbers()}${state.paths.length ? pathCard(state.paths[0], true) : ""}<div class="row"><h2>${studied.length ? "Recently studied" : "From your library"}</h2>${btn("page:Library", courses.length === 1 ? "Library" : "All " + courses.length + " courses", "arrow-right")}</div><div class="grid">${(studied.length ? studied : recentList).slice(0, 3).map(card).join("")}</div>`;
}
function numbers() {
  let days = state.activity,
    week = Array.from({ length: 7 }, (_, i) => days[date(i)] || 0),
    streak = 0;
  while (days[date(streak + (days[date()] ? 0 : 1))]) streak++;
  return `<div class="numbers">${[
    ["clock-3", minutes(week[0]), "Today"],
    ["calendar-days", minutes(week.reduce((a, b) => a + b)), "Last 7 days"],
    ["circle-check", lessons.filter(done).length, "Lessons done"],
    ["flame", streak + (streak === 1 ? " day" : " days"), "Current streak"],
  ]
    .map(
      ([i, v, k]) =>
        `<div>${icon(i)}<div><strong>${v}</strong><span>${k}</span></div></div>`,
    )
    .join("")}</div>`;
}
function activity() {
  return (
    numbers() +
    `<h2>Study history</h2><p>${courses.filter((c) => pct(c.lessons) === 100).length} courses completed · ${lessons.filter(done).length} of ${lessons.length} lessons</p><div class="panel">${
      Object.keys(state.activity)
        .sort()
        .reverse()
        .map(
          (d) =>
            `<div class="row">${d} <b>${minutes(state.activity[d])}</b></div>${bar(Math.min(100, state.activity[d] / 36))}`,
        )
        .join("") || "Active study time will appear here."
    }</div>`
  );
}
function library() {
  let filters = [
    "All courses",
    "Favorites",
    "Pinned",
    "Not started",
    "In progress",
    "Completed",
    "Archived",
    ...new Set(
      courses
        .flatMap((c) => [c.group, ...(flag(c).collections || [])])
        .filter(Boolean),
    ),
  ];
  return `<div class="row wrap"><input id="find" placeholder="Filter courses" value="${esc(query)}"><select id="filter">${opts(filters, filter)}</select><select id="sort">${opts(["Library order", "Title", "Recent", "Progress"], sort)}</select>${btn("view", "", p.list ? "grid-2x2" : "list", "", "Change layout")}</div><div id="cards"></div>`;
}
function cards() {
  let cs = courses
    .filter((c) => {
      let f = flag(c),
        n = pct(c.lessons);
      return (
        [c.name, c.group, c.description]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (filter === "Archived"
          ? f.archive
          : !f.archive &&
            ({
              "All courses": true,
              Favorites: f.fav,
              Pinned: f.pin,
              "Not started": !recent(c) && !n,
              "In progress": (recent(c) || n) && n < 100,
              Completed: n === 100,
            }[filter] ||
              c.group === filter ||
              f.collections?.includes(filter)))
      );
    })
    .sort(
      (a, b) =>
        +!!flag(b).pin - +!!flag(a).pin ||
        {
          Title: a.name.localeCompare(b.name),
          Recent: recent(b) - recent(a),
          Progress: pct(b.lessons) - pct(a.lessons),
        }[sort] ||
        0,
    );
  $("#cards").innerHTML =
    `<p>${cs.length} ${cs.length === 1 ? "course" : "courses"}</p><div class="grid ${p.list ? "list" : ""}">${cs.map(card).join("") || "No matching courses."}</div>`;
  icons();
}
function moduleProgress(count, total) {
  return `<span class="module-progress" aria-label="${count} of ${total} completed">${count === total ? icon("check") : ""}${count}/${total}</span>`;
}
function lessonButton(l) {
  const finished = done(l),
    active = l === current,
    detail = l.kind + (l.duration ? " · " + clock(l.duration) : "");
  return `<button class="lesson-link${active ? " selected" : ""}${finished ? " finished" : ""}" data-do="open:${l.id}" ${active ? 'aria-current="step"' : ""} aria-label="${esc(l.name)} · ${detail}${finished ? " · Completed" : ""}" title="${finished ? "Completed · " : ""}${detail}">${icon(finished ? "circle-check" : l.kind === "Video" ? "circle-play" : "file-text")}<span>${esc(l.name)}</span></button>`;
}
function courseProgress(c) {
  const count = c.lessons.filter(done).length;
  return `<div class="course-progress" role="status"><div><h3>Curriculum</h3><strong>${pct(c.lessons)}%</strong></div>${bar(pct(c.lessons))}<small>${count === c.lessons.length ? "Course completed" : count + " of " + c.lessons.length + " lessons complete"}</small></div>`;
}
function curriculum(c) {
  const target = current || c.lessons.find((l) => !done(l)) || c.lessons[0];
  return Object.entries(
    c.lessons.reduce((m, l) => {
      (m[l.module] ??= []).push(l);
      return m;
    }, Object.create(null)),
  )
    .map(([m, list], i) => {
      const count = list.filter(done).length;
      return `<details class="module${count === list.length ? " finished" : ""}" ${list.includes(target) ? "open" : ""}>
   <summary>${icon("chevron-right")}<span class="module-title">${i + 1}. ${esc(m)}</span>${moduleProgress(count, list.length)}</summary>
   ${list.map((l, j) => (l.section && l.section !== list[j - 1]?.section ? `<h4 class="subsection">${esc(l.section)}</h4>` : "") + lessonButton(l)).join("")}</details>`;
    })
    .join("");
}
function outline(c) {
  const next = c.lessons.find((l) => !done(l));
  modal(
    c.name,
    `<p>${esc(c.group)} ${esc(c.description)}</p>${bar(pct(c.lessons))}<p>${c.lessons.filter(done).length} / ${c.lessons.length} complete</p>${btn("open:" + (next || c.lessons[0]).id, next ? "Continue" : "Review course", next ? "play" : "rotate-ccw", "primary")}${btn("organize:" + c.id, "Organize", "folder")}<div class="outline">${curriculum(c)}</div>`,
  );
}
let tracks = [],
  second = [],
  activeCue = -1,
  media,
  mode,
  chosen,
  openedAt = 0;
let originPage = "Library",
  originQuery = "",
  originY = 0,
  cueQuery = "",
  cueScroll = 0;

let split = false,
  endBox,
  pendingEnd,
  autoPot = false,
  potTail = false;
function centerLesson(root, focus = false) {
  const row = root?.querySelector(".lesson-link.selected");
  if (!row) return;
  row.closest("details").open = true;
  if (focus) row.focus({ preventScroll: true });
  const scroller = row.closest(".outline");
  if (scroller.clientHeight && scroller.scrollHeight > scroller.clientHeight) {
    const bounds = row.getBoundingClientRect();
    const top =
      bounds.top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    scroller.scrollTop =
      top < scroller.clientHeight - bounds.height - 6
        ? 0
        : top - Math.max(0, (scroller.clientHeight - bounds.height) / 2);
  } else row.scrollIntoView({ block: "nearest" });
}
function showCurriculum() {
  if (phone && split && current.kind === "Video") {
    tab = "Curriculum";
    panel();
    return;
  }
  if (phone) {
    modal(
      course.name,
      '<div class="outline course-sheet">' +
        courseProgress(course) +
        curriculum(course) +
        "</div>",
    );
    centerLesson(dialog);
    return;
  }
  p.focus = false;
  p.collapse = false;
  $(".study").classList.remove("collapsed", "focus");
  centerLesson($(".workspace .outline"), true);
  save();
}
// Explicit seeks bypass this fallback, including bookmarks near the end.
function resumeTime(l, duration = l.duration) {
  const time = prog(l).time || 0;
  return done(l) || (duration > 0 && time >= duration - 1.5) ? 0 : time;
}
function videoEnded(l) {
  if (current !== l || endBox?.open) return;
  prog(l).done = true;
  save(0);
  completion();
  if (launchPrompt || dialog.open) {
    pendingEnd = l;
    return;
  }
  if (p.autoplay && neighbor(1)?.kind === "Video" && mode !== "PotPlayer")
    return openLesson(neighbor(1));
  const box = (endBox = document.createElement("dialog"));
  const next = neighbor(1);
  box.className = "ended";
  box.setAttribute("aria-labelledby", "end-heading");
  box.innerHTML = `<small>${icon("circle-check")} Lesson completed</small><h2 id="end-heading">${esc(l.name)}</h2><p>${next ? "Up next · " + esc(next.name) : course.lessons.every(done) ? "Course completed" : "Last lesson in this course"}</p><div>${btn("end-next", "Next", "arrow-right", "primary")}${btn("end-list", "Curriculum", "list")}${btn("end-cancel", "Cancel")}</div>`;
  document.body.append(box);
  icons();
  const [go, list, cancel] = box.querySelectorAll("button");
  go.disabled = !next;
  (next ? go : list).autofocus = true;
  box.onclose = () => {
    box.remove();
    if (endBox === box) endBox = null;
  };
  go.onclick = () => {
    box.close();
    if (current === l && next) openLesson(next);
  };
  cancel.onclick = () => box.close();
  list.onclick = () => {
    box.close();
    if (current === l) showCurriculum();
  };
  box.showModal();
}
function showPendingEnd() {
  if (pendingEnd && !dialog.open && !launchPrompt) {
    const l = pendingEnd;
    pendingEnd = null;
    if (current === l && done(l)) videoEnded(l);
  }
}
function installGrip() {
  const grip = $("#grip"),
    side = $(".side");
  grip.setAttribute(
    "aria-valuenow",
    Math.round((100 * side.offsetWidth) / innerWidth),
  );
  function resize(width) {
    const max = Math.max(
      275,
      Math.min(
        innerWidth * 0.55,
        innerWidth - 380 - ($(".workspace .outline")?.offsetWidth || 0),
      ),
    );
    const px = Math.round(Math.min(max, Math.max(275, width)));
    p.sideRatio = px / innerWidth;
    p.side = px;
    side.style.width = 100 * p.sideRatio + "vw";
    grip.setAttribute("aria-valuenow", Math.round(100 * p.sideRatio));
  }
  grip.onpointerdown = (e) => {
    if (e.button !== 0) return;
    grip.setPointerCapture(e.pointerId);
    const start = e.clientX,
      initial = side.offsetWidth;
    grip.onpointermove = (x) => resize(initial + start - x.clientX);
    grip.onlostpointercapture = () => {
      grip.onpointermove = null;
      save();
    };
  };
  grip.ondblclick = () => {
    resize(355);
    save();
  };
  grip.onkeydown = (e) => {
    if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    resize(side.offsetWidth + (e.key === "ArrowLeft" ? 24 : -24));
    save();
  };
}
if (phone) {
  window.shelfSplit = (value) => {
    split = value;
    document.documentElement.classList.toggle("split", split);
    if (current?.kind !== "Video") return;
    tab = split ? "Curriculum" : chosen ? "Transcript" : "Notes";
    panel();
  };
  window.shelfBack = () => {
    if (endBox?.open) return endBox.close();
    if (dialog.open) return dialog.close();
    if (current) return $('[data-do="back"]').click();
    if (page !== "Home") $('[data-do="page:Home"]')?.click();
  };
  let swipe;
  document.addEventListener(
    "touchstart",
    (e) => {
      const d = e.target.closest("dialog[open]");
      const t = e.touches[0];
      swipe =
        d &&
        e.touches.length === 1 &&
        !e.target.closest("button,input,textarea,select") &&
        t.clientY - d.getBoundingClientRect().top < 68 &&
        d.scrollTop <= 0
          ? { d, x: t.clientX, y: t.clientY }
          : null;
    },
    { passive: true },
  );
  document.addEventListener(
    "touchend",
    (e) => {
      if (!swipe) return;
      const { d, x, y } = swipe;
      swipe = null;
      const t = e.changedTouches[0];
      if (t.clientY - y > 60 && Math.abs(t.clientX - x) < 35 && d.open)
        d.close();
    },
    { passive: true },
  );
  document.addEventListener("touchcancel", () => (swipe = null));
}

function openLesson(l, time, fromPlayer = false) {
  pendingEnd = null;
  potTail = false;
  autoPot =
    !phone && !fromPlayer && p.autoPot !== false && !!(p.exe || detected);
  if (media && current && media.currentTime > 0) {
    prog(current).time = media.currentTime;
    save();
  }
  if (!l) return toast("This lesson is no longer indexed");
  dialog.close();
  if (page !== "Study") {
    originPage = page;
    originQuery = query;
    originY = scrollY;
  }
  cueQuery = "";
  cueScroll = 0;
  follow = true;
  current = l;
  course = parent(l.course);
  const pageWasStudy = page === "Study";
  page = "Study";
  mode = phone ? "iPhone" : pageWasStudy ? mode : p.player || "PotPlayer";
  chosen = l.subs.find((s) => s.lang === p.lang) || l.subs[0];
  seekAfter = time;
  state.progress[l.id] = { ...prog(l), at: Date.now() };
  save();
  render();
}
async function study() {
  if (media) {
    media.pause();
    media.removeAttribute("src");
    media.load();
  }
  const startPot = autoPot;
  autoPot = false;
  let l = current,
    isVideo = l.kind === "Video",
    pot = isVideo && mode === "PotPlayer";
  media = null;
  tracks = [];
  second = [];
  activeCue = -1;
  lastTime = 0;
  lastInput = 0;
  openedAt = Date.now();
  app.innerHTML = `<div class="study ${isVideo ? "video-study" : "reading-study"} ${!phone && p.focus ? "focus" : ""} ${phone || p.collapse ? "collapsed" : ""} ${pot ? "companion" : ""}">
<header>${btn("back", "", "arrow-left", "", "Back to " + originPage) + btn("collapse", "", phone ? "list" : "panel-left", "", phone ? "Curriculum" : "Toggle curriculum")}<b>${esc(course.name)}</b>${btn("focus", "", "maximize", "", "Focus mode (F)") + btn("prev", "", "chevron-left", "", "Previous (Alt + Left)") + btn("next", "", "chevron-right", "", "Next (Alt + Right)") + completionButton(l)}</header>
<div class="workspace"><div class="outline">${courseProgress(course)}${curriculum(course)}</div>
<div class="lesson"><small>${phone ? "Lesson " + (course.lessons.indexOf(l) + 1) + " of " + course.lessons.length + " · " : ""}${esc(l.module)}${phone ? "" : " / " + esc(l.kind)}</small><h2>${esc(l.name)}</h2>
${
  isVideo
    ? `<div class="row wrap">${btn("player", pot ? "Use browser" : "Use PotPlayer", "monitor-play")}${
        pot
          ? `<select id="scope">${opts(["Lesson", "Module", "Course"])}</select>`
          : `<select id="speed" aria-label="Playback speed">${opts(
              ["0.5", "0.75", "1", "1.25", "1.5", "1.75", "2", "2.5"].map(
                (x) => x + "×",
              ),
              (p.speed || 1) + "×",
            )}</select>`
      }${
        l.subs.length > (phone ? 1 : 0)
          ? `<select id="language" aria-label="Caption language">${opts(
              l.subs.map((s) => s.lang),
              chosen.lang,
            )}</select>`
          : ""
      }${chosen && !pot ? captionButton() : ""}${phone ? btn("bookmark", "", "bookmark", "", "Bookmark") + btn("newnote", "", "pen-line", "", "Add note") : ""}</div>`
    : `<div class="row">${btn("smaller", "A−") + btn("larger", "A+") + btn("width", "Reading width", "move-horizontal")}</div>`
}
<div id="content">${pot ? `<div class="native"><div class="row">${btn("play", "Open in PotPlayer", "play", "primary")}<strong id="position">${clock(prog(l).time)}</strong></div><p id="signal">Waiting for playback in PotPlayer</p><small>In PotPlayer, press Alt+H to show or hide subtitles.</small>${bar(0)}</div>` : isVideo && !phone ? `<video controls playsinline preload="metadata" src="/file/${l.file.id}"></video>` : ""}</div>
<div class="row wrap lesson-actions">${btn("bookmark", "Bookmark", "bookmark") + btn("newnote", "Add note", "pen-line")}${isVideo && !pot ? btn("rewind", "−" + (p.skip || 10) + "s") + btn("forward", "+" + (p.skip || 10) + "s") : ""}</div>
<div id="companion"></div></div>
<div class="side" style="width:${p.sideRatio ? Math.min(0.55, +p.sideRatio) * 100 + "vw" : (+p.side || 355) + "px"}"><div id="grip" role="separator" aria-label="Resize study panel" aria-orientation="vertical" tabindex="0"></div><div class="row tabs">${phone && isVideo ? btn("tab:Curriculum", "Course", "", "course-tab", "Curriculum") : ""}${(!isVideo || !chosen || pot ? ["Notes", "Files"] : ["Transcript", "Notes", "Files"]).map((t) => btn("tab:" + t, t)).join("")}</div><div id="panel"></div></div></div></div>`;
  icons();
  if (!phone) {
    installGrip();
    centerLesson($(".workspace .outline"));
  }
  if (!isVideo || !chosen) tab = "Notes";
  else tab = "Transcript";
  if (pot) tab = "Notes";
  if (phone && split && isVideo) tab = "Curriculum";
  {
    $(".study [data-do=prev]").disabled = !neighbor(-1);
    $(".study [data-do=next]").disabled = !neighbor(1);
    window.scrollTo(0, 0);
  }
  panel();
  if (phone) {
    if (!isVideo) await phone.call("stop");
    else $("#content").replaceChildren();
  } else if (isVideo && !pot) {
    let v = (media = $("video"));
    v.volume = p.volume ?? 0.8;
    v.playbackRate = p.speed || 1;
    v.onvolumechange = () => {
      p.volume = v.volume;
      save();
    };
    v.onloadedmetadata = () => {
      if (media !== v) return;
      v.currentTime = seekAfter ?? resumeTime(l, v.duration);
      seekAfter = undefined;
      lastTime = v.currentTime;
    };
    v.onended = async () => {
      if (document.fullscreenElement)
        await document.exitFullscreen().catch(() => {});
      if (media === v) videoEnded(l);
    };
    if (native.id === l.id && native.state === "2")
      toast("Pause PotPlayer before starting browser playback");
    else
      v.play().catch(() => {
        if (media === v && v.paused) toast("Press play to continue");
      });
    v.onerror = () => toast("Browser cannot play this file. Try PotPlayer.");
    v.ontimeupdate = () => {
      if (media === v) highlight(v.currentTime);
    };
    document.documentElement.style.setProperty(
      "--caption",
      (+p.caption || 20) + "px",
    );
    document.documentElement.style.setProperty(
      "--ink",
      p.ink === "Yellow" ? "yellow" : "white",
    );
  }
  if (!isVideo) await reading(l);
  if (chosen && current === l) await captions(l);
  if (phone && isVideo && current === l) {
    const time = seekAfter ?? resumeTime(l);
    native = phone.status = {
      id: l.id,
      time,
      state: "1",
      duration: l.duration || 0,
    };
    const play = true;
    seekAfter = undefined;
    await phone.resource("video", l.file.id, {
      id: l.id,
      time,
      play,
      skip: +p.skip || 10,
      speed: +p.speed || 1,
      size: +p.caption || 17,
      yellow: p.ink === "Yellow",
      captions: p.captions === false ? [] : tracks,
    });
  }
  if (pot && (startPot || seekAfter != null) && current === l) {
    let t = seekAfter ?? resumeTime(l);
    seekAfter = undefined;
    launch(t);
  }
}
function captionButton() {
  return btn(
    "cc",
    "",
    "captions",
    p.captions === false ? "" : "selected",
    p.captions === false ? "Show captions" : "Hide captions",
  );
}
function refreshCaptions() {
  if (!phone) {
    if (media?.textTracks[0])
      media.textTracks[0].mode = p.captions === false ? "hidden" : "showing";
    return;
  }
  return phone.call("captions", {
    captions: p.captions === false ? [] : tracks,
  });
}
async function captions(l) {
  let s = chosen,
    rows = await api("file/" + s.id);
  if (current !== l || s !== chosen) return;
  tracks = rows;
  activeCue = -1;
  if (media) {
    let t = media.textTracks[0] || media.addTextTrack("subtitles", s.lang);
    if (t.cues) for (const cue of Array.from(t.cues)) t.removeCue(cue);
    t.mode = p.captions === false ? "hidden" : "showing";
    for (let x of rows) t.addCue(new VTTCue(x.a, x.b, x.v));
    const owner = media;
    owner.textTracks.onchange = () => {
      if (media !== owner || (t.mode === "showing") === (p.captions !== false))
        return;
      p.captions = t.mode === "showing";
      save();
      const b = $('[data-do="cc"]');
      if (b) {
        b.outerHTML = captionButton();
        icons();
      }
    };
  }
  panel();
}
async function pdf(f, el) {
  if (phone) {
    el.innerHTML = btn("showPDF:" + f.id, "Open PDF", "file-text", "primary");
    icons();
    return phone.resource("pdf", f.id);
  }
  el.innerHTML = "<p>Opening PDF…</p>";
  let lib = await import("/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
  let loading = lib.getDocument({
    url: "/file/" + f.id,
    isEvalSupported: false,
    enableXfa: false,
    useSystemFonts: true,
  });
  let doc;
  try {
    doc = await loading.promise;
  } catch {
    el.textContent =
      "Cannot load this PDF. Save a copy from Files to open it locally.";
    return;
  }
  let l = current,
    pos = (prog(l).pages ??= {}),
    num = Math.max(1, Math.min(doc.numPages, +pos[f.id] || 1)),
    zoom = 1;
  el.innerHTML =
    '<div class="pdf"><div class="row"><button aria-label="Previous page">‹</button><strong></strong><button aria-label="Next page">›</button><button>−</button><button>+</button></div><div class="paper"></div></div>';
  let box = el.querySelector(".paper"),
    sequence = 0;
  async function show() {
    let serial = ++sequence;
    el.querySelector("strong").textContent = num + " / " + doc.numPages;
    pos[f.id] = num;
    save();
    let page = await doc.getPage(num),
      canvas = document.createElement("canvas"),
      scale = Math.min(
        3,
        (2 * zoom * box.clientWidth) / page.getViewport({ scale: 1 }).width,
      ),
      viewport = page.getViewport({ scale });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = zoom * 100 + "%";
    await page.render({ canvasContext: canvas.getContext("2d"), viewport })
      .promise;
    if (serial === sequence) {
      box.replaceChildren(canvas);
      box.scrollTop = 0;
    }
  }
  el.querySelectorAll("button").forEach(
    (b, i) =>
      (b.onclick = () => {
        if (i < 2)
          num = Math.max(1, Math.min(doc.numPages, num + (i ? 1 : -1)));
        else zoom = Math.max(0.5, Math.min(3, zoom + (i === 2 ? -0.25 : 0.25)));
        lastInput = Date.now();
        show();
      }),
  );
  box.onwheel = () => (lastInput = Date.now());
  await show();
}
async function reading(l) {
  let el = $("#content"),
    f = l.file,
    url =
      phone && l.kind === "Image"
        ? await phone.resource("image", f.id)
        : "/file/" + f.id;
  if (l.kind === "PDF") return pdf(f, el);
  if (l.kind === "Image") {
    el.innerHTML = `<div class="picture"><img src="${url}" alt="Diagram"></div>`;
    return;
  }
  if (/^(zip|rar|gz|7z|docx?|pptx?|xlsx?)$/.test(f.ext)) {
    el.innerHTML = `<a href="${url}" download>Save ${esc(f.name)} to open locally</a>`;
    return;
  }
  let html;
  if (l.kind === "Reading") {
    let r = await api("file/" + f.id);
    html = r.html;
  } else {
    let s = phone
      ? await phone.resource("text", f.id)
      : await (await fetch(url)).text();
    if (f.ext === "quiz") return quiz(l, s, el);
    html =
      f.ext === "md"
        ? marked.parse(s)
        : "<pre><code>" + esc(s) + "</code></pre>";
  }
  if (current !== l) return;
  let frame = document.createElement("iframe");
  frame.title = "Reading";
  frame.sandbox = "allow-same-origin";
  let clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    SANITIZE_NAMED_PROPS: true,
    ADD_ATTR: ["hasmath"],
    FORBID_TAGS: [
      "style",
      "form",
      "input",
      "button",
      "video",
      "audio",
      "link",
      "meta",
    ],
    FORBID_ATTR: [
      "srcset",
      "background",
      "bgcolor",
      "color",
      "text",
      "link",
      "vlink",
      "alink",
      "style",
      "face",
    ],
  });
  const fragment = document.createElement("template");
  fragment.innerHTML = clean;
  for (let node of fragment.content.querySelectorAll("[href],[src]")) {
    for (let attr of ["href", "src"]) {
      let link = node.getAttribute(attr);
      if (!link) continue;
      if (
        /^\/file\/[a-f0-9]{24}$/.test(link) ||
        (attr === "href" && link.startsWith("#")) ||
        (attr === "src" &&
          /^data:image\/(png|jpeg|gif|webp);base64,/i.test(link))
      )
        continue;
      node.removeAttribute(attr);
    }
  }
  clean = fragment.innerHTML;
  frame.onload = () => {
    let d = frame.contentDocument,
      w = frame.contentWindow;
    if (!d) return;
    d.querySelectorAll("[hasmath=true]").forEach((n) =>
      katex.render(n.textContent, n, { throwOnError: false, trust: false }),
    );
    d.querySelectorAll("pre code").forEach((n) => hljs.highlightElement(n));
    d.querySelectorAll('a[href^="/file/"]').forEach(
      (a) =>
        (a.onclick = (e) => {
          e.preventDefault();
          let key = a.getAttribute("href").slice(6);
          let target = course.lessons.find((v) => v.file.id === key);
          if (target) return openLesson(target);
          let file = course.lessons
            .flatMap((v) => v.extras)
            .find((v) => v.id === key);
          if (file?.ext === "pdf") {
            if (phone) return phone.resource("pdf", file.id);
            modal(file.name, '<div id="pdfViewer"></div>');
            return pdf(file, $("#pdfViewer"));
          }
          if (file) {
            if (phone) return phone.resource("share", key);
            let dl = document.createElement("a");
            dl.href = "/file/" + key + "?download=1";
            dl.download = file.name;
            dl.click();
          } else toast("This local resource is unavailable");
        }),
    );
    d.querySelectorAll("img").forEach(
      (n) => (n.onclick = () => n.classList.toggle("zoom")),
    );
    if (!phone)
      d.addEventListener("keydown", (e) => {
        if (
          !e.defaultPrevented &&
          ![" ", "ArrowLeft", "ArrowRight"].includes(e.key)
        )
          document.onkeydown(e);
      });
    w.scrollTo(0, prog(l).scroll || 0);
    w.addEventListener("scroll", () => {
      if (current === l && frame.isConnected) {
        prog(l).scroll = w.scrollY;
        save(450);
      }
    });
    for (let ev of ["wheel", "pointerdown", "keydown"])
      d.addEventListener(ev, () => (lastInput = Date.now()));
  };
  const theme = getComputedStyle(document.documentElement);
  const color = (name) => theme.getPropertyValue("--" + name);
  frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'none'; form-action 'none'"><link rel="stylesheet" href="/math.css"><link rel="stylesheet" href="/code.css"><style>html,body{color-scheme:${p.theme === "Dark" ? "dark" : "light"};background:${color("panel")};color:${color("fg")};overflow-wrap:anywhere}body{font:${+p.font || 18}px/1.72 Georgia;max-width:${p.wide ? "100%" : "68ch"};margin:1em auto;padding:0 clamp(12px,3vw,24px) 60px}img{max-width:100%;height:auto;cursor:zoom-in}img.zoom{max-width:none;width:160%;cursor:zoom-out}table{border-collapse:collapse}td,th{border:1px solid #82958e;padding:8px}pre,table,.katex-display{display:block;max-width:100%;overflow:auto}pre,code:not(.hljs),blockquote{color:${color("fg")};background:${color("bg")};border-radius:6px}pre,blockquote{padding:12px;margin:12px 0}blockquote{border-left:4px solid ${color("accent")}}a,a:visited{color:${color("accent")}}h1,h2,h3,h4{font-family:system-ui,sans-serif;line-height:1.3}h1{font-size:1.55em}h2{font-size:1.35em}mark{background:#ffe899;color:#282415}img{background:white;border-radius:5px}</style>${clean}`;
  if (phone)
    frame.srcdoc = frame.srcdoc
      .replaceAll('href="/math.css"', 'href="./math.css"')
      .replaceAll('href="/code.css"', 'href="./code.css"');
  el.replaceChildren(frame);
}
function panel() {
  if (!current) return;
  let l = current;
  $$(".tabs button").forEach((b) =>
    b.classList.toggle("selected", b.dataset.do === "tab:" + tab),
  );
  if ($(".cues") && !follow) cueScroll = $(".cues").scrollTop;
  $(".study").classList.toggle("show-course", tab === "Curriculum");
  if (tab === "Curriculum") {
    $("#panel").replaceChildren();
    centerLesson($(".workspace .outline"));
    return;
  }
  $("#panel").innerHTML =
    tab === "Notes"
      ? btn("newnote", "Lesson note", "plus") +
        btn("coursenote", "Course note", "plus") +
        noteList(
          state.notes.filter(
            (n) => n.lesson === l.id || (!n.lesson && n.course === course.id),
          ),
        )
      : tab === "Files"
        ? [l.file, ...l.extras, ...l.subs]
            .map(
              (f) =>
                `<p>${f.ext === "pdf" ? btn("pdf:" + f.id, "Read PDF", "file-text") : ""}<a href="/file/${f.id}?download=1" download="${esc(f.name)}">${esc(f.name)}</a></p>`,
            )
            .join("")
        : mode === "PotPlayer" && l.kind === "Video"
          ? "Your transcript is beside these tools. Add a note or bookmark at the live position."
          : transcript();
  $("#companion").innerHTML =
    mode === "PotPlayer" && l.kind === "Video" ? transcript() : "";
  icons();
  highlightNotes();
  const cues = $(".cues");
  if (cues) {
    $("#cueFind").value = cueQuery;
    filterCues();
    if (!follow) cues.scrollTop = cueScroll;
    const pause = () => {
      if (follow) setFollow(false);
    };
    for (const event of ["wheel", "touchmove"])
      cues.addEventListener(event, pause, { passive: true });
    cues.onpointerdown = (e) => {
      if (e.pointerType === "mouse" && e.target === cues) pause();
    };
  }
  highlight(position(), true);
}
function filterCues() {
  const term = cueQuery.trim().toLowerCase();
  let count = 0;
  for (const row of $$(".cues>div")) {
    row.hidden = !!term && !row.textContent.toLowerCase().includes(term);
    if (!row.hidden) count++;
  }
  $(".cue-count").textContent = term
    ? count
      ? count + (count === 1 ? " match" : " matches")
      : "No matches"
    : "";
  $(".cues").scrollTop = 0;
  if (!term) highlight(position(), true);
}
function followButton() {
  return btn(
    "follow",
    follow ? "" : "Live",
    follow ? "locate-fixed" : "locate",
    follow ? "selected" : "primary",
    follow ? "Pause following speech" : "Resume following speech",
  );
}
function setFollow(enabled) {
  follow = enabled;
  $('[data-do="follow"]').outerHTML = followButton();
  icons();
  if (enabled) {
    cueQuery = $("#cueFind").value = "";
    filterCues();
  }
}
function transcript() {
  return tracks.length
    ? `<div class="row cue-tools"><input type="search" id="cueFind" aria-label="Find in transcript" placeholder="Find in transcript">${followButton()}${btn("selection", "", "text-select", "", "Note selected text")}</div><small role="status" class="cue-count"></small>${current.subs.length > 1 ? `<select id="second">${opts(["Second language", ...current.subs.map((s) => s.lang)], p.second)}</select>` : ""}<div class="cues">${tracks.map((r, i) => `<div data-index="${i}">${btn("seek:" + r.a, clock(r.a))}<span>${esc(r.v)}<br>${esc(second.find((x) => x.a <= r.a && x.b > r.a)?.v)}</span></div>`).join("")}</div>`
    : "<p>No timed text available for this lesson.</p>";
}
function highlight(t, force = false) {
  let i = tracks.findIndex((r) => r.a <= t && r.b > t);
  if (i === activeCue && !force) return;
  $(".cues .active")?.classList.remove("active");
  activeCue = i;
  let el = $('[data-index="' + i + '"]');
  if (el) {
    el.classList.add("active");
    if (follow && !$("#cueFind")?.value)
      el.parentElement.scrollTop =
        el.offsetTop - el.parentElement.clientHeight / 3;
  }
}
function position() {
  return (
    media?.currentTime ??
    (native.id === current?.id ? native.time : prog(current).time || 0)
  );
}
let launchPrompt = null,
  requestingLaunch = false;
function askAfterLaunch(l) {
  const box = document.createElement("dialog");
  box.className = "finish-prompt";
  box.setAttribute("aria-labelledby", "finish-title");
  box.setAttribute("aria-describedby", "finish-lesson");
  box.addEventListener("cancel", (e) => e.preventDefault());
  box.innerHTML = `<div class="finish-kicker">${icon("monitor-play")} PotPlayer</div>
 <h2 id="finish-title">Did you finish this lesson?</h2>
 <p id="finish-lesson">${esc(l.name)}</p>
 <div class="finish-actions"><button type="button" autofocus>Not yet</button><button type="button" class="primary">${icon("check")}I’ve completed</button></div>
 <p class="finish-hint">You can turn on automatic completion in Settings → Playback.</p>`;
  document.body.append(box);
  launchPrompt = box;
  icons();
  box.showModal();
  const [later, finish] = box.querySelectorAll("button");
  function respond(completed) {
    if (completed) {
      prog(l).done = true;
      save(0);
      if (current === l) completion();
    }
    box.close();
    box.remove();
    launchPrompt = null;
    showPendingEnd();
  }
  later.onclick = () => respond(false);
  finish.onclick = () => respond(true);
}
async function launch(time, explicit = false) {
  const l = current,
    button = explicit ? $('.native [data-do="play"]') : null;
  const request = {
    id: l.id,
    time,
    scope: $("#scope")?.value.toLowerCase(),
    lang: chosen?.lang,
  };
  const ask = explicit && !done(l) && !p.completeOnLaunch;
  if (button) {
    requestingLaunch = true;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
  }
  try {
    if (dirty) await flush();
    if (current !== l || mode !== "PotPlayer") return;
    await api("play", request);
    if (current !== l || mode !== "PotPlayer") return;
    if (!explicit || done(l)) return toast("Sent to PotPlayer");
    if (!ask) {
      prog(l).done = true;
      save(0);
      if (current === l) completion();
      toast("Sent to PotPlayer · Lesson marked complete");
    } else askAfterLaunch(l);
  } catch (error) {
    toast(error.message);
  } finally {
    if (button) {
      requestingLaunch = false;
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  }
}
function seek(t) {
  if (phone) return phone.call("seek", { time: Math.max(0, t) });
  if (media) media.currentTime = Math.max(0, t);
  else if (current.kind === "Video") launch(Math.max(0, t));
}
function neighbor(n) {
  return course.lessons[course.lessons.indexOf(current) + n];
}
function completionButton(l) {
  const finished = !!done(l);
  return `<button data-do="complete" class="completion ${finished ? "checked" : "primary"}" aria-pressed="${finished}" title="${finished ? "Mark incomplete" : "Mark complete"}">${icon(finished ? "circle-check" : "check")}${finished ? "Completed" : "Mark complete"}</button>`;
}
function completion() {
  const sheet = $("dialog[open] .course-sheet");
  if (sheet) updateProgress(sheet);
  updateProgress($(".workspace .outline"));
  const button = $(".study .completion");
  if (!button) return;
  const focus = document.activeElement === button;
  button.outerHTML = completionButton(current);
  if (focus) $(".study .completion").focus({ preventScroll: true });
  icons();
}
function updateProgress(outline) {
  if (!outline) return;
  const row = outline.querySelector('[data-do="open:' + current.id + '"]');
  const group = row.closest("details");
  const list = course.lessons.filter((l) => l.module === current.module),
    count = list.filter(done).length;
  const focused = document.activeElement;
  const scroll = outline.scrollTop;
  row.outerHTML = lessonButton(current);
  group.classList.toggle("finished", count === list.length);
  group.querySelector(".module-progress").outerHTML = moduleProgress(
    count,
    list.length,
  );
  outline.querySelector(".course-progress").outerHTML = courseProgress(course);
  if (focused === row)
    outline.querySelector(".selected").focus({ preventScroll: true });
  outline.scrollTop = scroll;
}
function markdown(s) {
  return DOMPurify.sanitize(marked.parse(s), {
    ALLOWED_TAGS:
      "p br strong em ul ol li pre code blockquote h1 h2 h3 hr table tr td th tbody thead del".split(
        " ",
      ),
    ALLOWED_ATTR: [],
  });
}
function noteList(list) {
  return (
    list
      .map(
        (n) =>
          `<div class="note"><small>${esc(get(n.lesson)?.name || parent(n.course)?.name || "Unavailable")} ${n.time != null ? clock(n.time) : ""}</small><div>${markdown(n.text)}</div><span>${esc(n.tags)}</span><div>${btn("jump:" + n.id, "Go", "arrow-up-right") + btn("edit:" + n.id, "Edit", "pen") + btn("deleteNote:" + n.id, "", "trash-2", "", "Delete")}</div></div>`,
      )
      .join("") || "<p>No saved items here yet.</p>"
  );
}
function editNote(n) {
  modal(
    n.book ? "Bookmark" : "Markdown note",
    `<textarea id="text" placeholder="Write a note…">${esc(n.text)}</textarea><input id="tags" placeholder="Tags" value="${esc(n.tags)}"><div id="preview"></div>${btn("close", "Done", "check", "primary")}`,
  );
  function update() {
    n.text = $("#text").value;
    n.tags = $("#tags").value;
    $("#preview").innerHTML = markdown(n.text);
    $$("#preview pre code").forEach((x) => hljs.highlightElement(x));
    save();
  }
  $("#text").oninput = $("#tags").oninput = update;
  update();
  $("#text").focus();
}
function notes(book) {
  return `<div class="row"><input id="noteFind" placeholder="Search text or tags">${btn("export", "Export Markdown", "download")}</div><div id="notes">${noteList(state.notes.filter((n) => !!n.book === book))}</div>`;
}
function search() {
  return `<h2>Lessons</h2>${lessons
    .filter((l) =>
      (l.name + " " + parent(l.course).name + " " + l.module)
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .slice(0, 80)
    .map((l) => btn("open:" + l.id, l.name, "arrow-up-right"))
    .join(
      "",
    )}<h2>Notes & bookmarks</h2>${noteList(state.notes.filter((n) => (n.text + n.tags).toLowerCase().includes(query.toLowerCase())))}<h2>Transcripts</h2><div id="hits">Searching…</div>`;
}
async function searchHits() {
  let hits = await api("search?q=" + encodeURIComponent(query));
  if ($("#hits")) {
    $("#hits").innerHTML =
      hits
        .map((h) =>
          btn(
            "hit:" + h.id + ":" + h.a,
            get(h.id).name + " · " + clock(h.a) + " — " + h.v,
            "play",
          ),
        )
        .join("") || "No matches. Enter at least two characters.";
    icons();
  }
}
function targets(item) {
  return (
    parent(item.course)?.lessons.filter(
      (l) =>
        (!item.module || l.module === item.module) &&
        (!item.lesson || l.id === item.lesson),
    ) || []
  );
}
function pathCard(r, compact = false) {
  let required = r.items.filter(
      (i) => !["Skipped", "Optional"].includes(i.status),
    ),
    complete = (i) => i.status === "Completed" || pct(targets(i)) === 100,
    next = required
      .filter((i) => !complete(i))
      .flatMap(targets)
      .find((l) => !done(l)),
    percent = Math.round(
      (100 * required.filter(complete).length) / (required.length || 1),
    );
  return `<div class="panel"><div class="row"><h2>${esc(r.name)}</h2><strong>${percent}%</strong></div>${bar(percent)}<p>${esc(r.goal || "")} ${esc(r.due)}</p>${next ? btn("open:" + next.id, "Next · " + next.name, "play", "primary") : ""}${compact ? btn("page:Roadmaps", "View roadmap", "route") : btn("add:" + r.id, "Add content", "plus") + btn("goal:" + r.id, "Goal", "target") + btn("top:" + r.id, "Make current", "pin") + btn("removePath:" + r.id, "", "trash-2", "", "Delete roadmap") + r.items.map((i, j) => `<div class="item" draggable="true" data-path="${r.id}" data-item="${j}">${icon("grip-vertical")}<div><small>${esc(i.phase)} / ${esc(i.section)} · ${esc(i.priority)}</small>${btn("open:" + (targets(i).find((l) => !done(l)) || targets(i)[0])?.id, get(i.lesson)?.name || i.module || parent(i.course)?.name || "Unavailable")}</div><select data-status="${r.id}:${j}">${opts(["Required", "Optional", "Skipped", "Completed"], i.status)}</select>${phone ? btn("raise:" + r.id + ":" + j, "", "arrow-up", "", "Move up") + btn("lower:" + r.id + ":" + j, "", "arrow-down", "", "Move down") : ""}${btn("removeItem:" + r.id + ":" + j, "", "x", "", "Remove")}</div>`).join("")} </div>`;
}
function roadmaps() {
  return (
    btn("path", "New roadmap", "plus", "primary") +
    state.paths.map((r) => pathCard(r)).join("") +
    (state.paths.length
      ? ""
      : "<p>Build your own sequence of courses, modules and lessons.</p>")
  );
}
function addItem(r) {
  modal(
    "Add to " + r.name,
    `<label>Phase<input id="phase" value="${esc(r.items.at(-1)?.phase || "")}"></label><label>Section<input id="section"></label><label>Priority<select id="priority">${opts(["Normal", "High", "Low"])}</select></label><label>Course<select id="pick">${courses.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></label><label>Scope<select id="part"></select></label>${btn("insert:" + r.id, "Add", "plus", "primary")}`,
  );
  $("#pick").onchange = () => {
    let c = parent($("#pick").value);
    $("#part").innerHTML =
      '<option value="">Entire course</option>' +
      [...new Set(c.lessons.map((l) => l.module))]
        .map((m) => `<option value="m${esc(m)}">Module · ${esc(m)}</option>`)
        .join("") +
      c.lessons
        .map((l) => `<option value="l${l.id}">${esc(l.name)}</option>`)
        .join("");
  };
  $("#pick").onchange();
}
function settings() {
  return `<div class="panel"><h2>Playback</h2><div class="desktopOnly"><label>Preferred player<select data-pref="player">${opts(["PotPlayer", "Browser"], p.player)}</select></label><label><input type="checkbox" data-pref="autoPot" ${p.autoPot !== false ? "checked" : ""}> Start PotPlayer automatically when opening videos</label><label>PotPlayer executable<input data-pref="exe" value="${esc(p.exe)}" placeholder="${esc(detected || "Browse to PotPlayerMini64.exe")}"></label><label><input type="checkbox" data-pref="completeOnLaunch" ${p.completeOnLaunch ? "checked" : ""}> Mark complete when I open in PotPlayer</label><p>Skip the reminder and complete the selected lesson on launch. Seeking or advancing through a playlist won’t trigger this setting.</p></div><label>Skip seconds<select data-pref="skip">${opts(["5", "10", "15", "30"], p.skip || "10")}</select></label><label>Caption size<select data-pref="caption">${opts(["16", "20", "24", "32"], p.caption || "20")}</select></label><label>Caption color<select data-pref="ink">${opts(["White", "Yellow"], p.ink)}</select></label><label><input type="checkbox" data-pref="autoplay" ${p.autoplay ? "checked" : ""}> Skip the completion dialog between consecutive ${phone ? "" : "browser "}videos</label><label><input type="checkbox" data-pref="captions" ${p.captions !== false ? "checked" : ""}> ${phone ? "Video" : "Browser"} captions</label></div>
<div class="panel"><h2>Local library</h2>${phone ? btn("choose", "Change folder", "folder-open") + "<p>Keep files downloaded. If permission expires, select the parent folder again in Files.</p>" : ""}<p>${esc(root)} · ${courses.length} courses · ${lessons.length} lessons</p><p>${stats.documents} readings · ${stats.total} image references · ${stats.missing.length} unresolved</p>${[...stats.missing, ...issues, ...lessons.filter((l) => l.kind === "Video" && !l.subs.length).map((l) => "No subtitles · " + l.name)].map((x) => `<p>${esc(x)}</p>`).join("")}${btn("refresh", "Rescan", "refresh-cw")}</div><div class="panel"><h2>Personal data</h2>${btn("backup", "Save backup", "download")}<label>Restore CourseShelf backup<input type="file" id="restore" accept=".json"></label></div>`;
}
function download(name, text) {
  if (phone)
    return phone.call("export", {
      markdown: name.endsWith(".md"),
      value: text,
    });
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function quiz(l, s, el) {
  try {
    let { questions: q } = JSON.parse(s),
      attempts = (state.attempts[l.id] ??= []);
    let graded = q.every(
      (x) =>
        Array.isArray(x.correct) &&
        x.correct.length &&
        x.correct.every(
          (i) => Number.isInteger(i) && i >= 0 && i < x.options.length,
        ),
    );
    el.innerHTML =
      q
        .map(
          (x, i) =>
            `<h3>${esc(x.prompt)}</h3>${x.options.map((o, j) => `<label><input type="${x.multiple ? "checkbox" : "radio"}" name="q${i}" value="${j}">${esc(o)}</label>`).join("")}`,
        )
        .join("") +
      '<button id="submit">Save attempt</button><div id="history"></div>';
    function review() {
      $("#history").innerHTML = attempts
        .map(
          (a) =>
            `<h3>${esc(a.date)} · ${a.score ?? "Ungraded"}</h3>${a.answers.map((row, i) => `<p>${esc(row.map((j) => q[i].options[j]).join(", "))} · ${esc(q[i].explanation)}</p>`).join("")}`,
        )
        .join("");
    }
    $("#submit").onclick = () => {
      let answers = q.map((x, i) =>
          $$("[name=q" + i + "]:checked").map((n) => +n.value),
        ),
        score = graded
          ? answers.filter(
              (v, i) =>
                v.length === q[i].correct.length &&
                v.every((j) => q[i].correct.includes(j)),
            ).length +
            "/" +
            q.length
          : null;
      attempts.unshift({ answers, score, date: date() });
      save();
      review();
    };
    review();
  } catch {
    el.textContent = "Unsupported quiz. Use manual completion.";
  }
}
let drag;
document.ondragstart = (e) => {
  drag = e.target.closest(".item")?.dataset;
};
document.ondragover = (e) => {
  if (drag) e.preventDefault();
};
document.ondrop = (e) => {
  e.preventDefault();
  let d = e.target.closest(".item")?.dataset;
  if (d && d.path === drag?.path) {
    let items = state.paths.find((r) => r.id === d.path).items;
    items.splice(+d.item, 0, ...items.splice(+drag.item, 1));
    save();
    render();
  }
  drag = null;
};
dialog.onclose = () => {
  showPendingEnd();
  if (dialog.querySelector(".course-sheet")) {
    dialog.replaceChildren();
    return;
  }
  if (current) panel();
  else if (["Notes", "Bookmarks"].includes(page)) render();
};
document.onclick = async (e) => {
  if (requestingLaunch || launchPrompt) return;
  if (e.target.matches(".picture img")) e.target.classList.toggle("zoom");
  let b = e.target.closest("[data-do]");
  if (!b) return;
  let [a, id, j] = b.dataset.do.split(":"),
    c = parent(id),
    r = state.paths.find((x) => x.id === id),
    n = state.notes.find((x) => x.id === id),
    f = c ? (state.flags[id] ??= {}) : null;
  switch (a) {
    case "showPDF":
      return phone.resource("pdf", id);
    case "pdf":
      if (phone) return phone.resource("pdf", id);
      {
        let f = [current.file, ...current.extras].find((f) => f.id === id);
        modal(f.name, '<div id="pdfViewer"></div>');
        return pdf(f, $("#pdfViewer"));
      }
    case "close":
      return dialog.close();
    case "more":
      return modal(
        "More",
        '<div class="more">' +
          btn("page:Bookmarks", "Bookmarks", "bookmark") +
          btn("page:Activity", "Activity", "chart-no-axes-column") +
          btn("page:Settings", "Settings & backup", "settings") +
          btn("refresh", "Rescan library", "refresh-cw") +
          "</div>",
      );
    case "page":
      dialog.close();
      page = id;
      query = "";
      break;
    case "theme":
      p.theme = p.theme === "Dark" ? "Light" : "Dark";
      theme();
      save();
      return render();
    case "choose":
      return phone.choose();
    case "refresh":
      dialog.close();
      await api("refresh", {});
      scanPending = true;
      if (phone) return poll();
      return toast("Scanning local courses…");
    case "quit":
      await flush();
      if (dirty || busy) return toast("Waiting for changes to save");
      await api("quit", {});
      app.textContent = "CourseShelf closed. You can close this tab.";
      clearInterval(ticker);
      return;
    case "view":
      p.list = !p.list;
      break;
    case "course":
      return outline(c);
    case "fav":
      f.fav = !f.fav;
      break;
    case "organize":
      return modal(
        c.name,
        btn("pin:" + id, f.pin ? "Unpin" : "Pin", "pin") +
          btn("archive:" + id, f.archive ? "Unarchive" : "Archive", "archive") +
          `<label>Collections, separated by commas<input id="collections" value="${esc(f.collections?.join(", "))}"></label>` +
          btn("collect:" + id, "Save", "check", "primary"),
      );
    case "archive":
    case "pin":
      f[a] = !f[a];
      dialog.close();
      break;
    case "collect":
      f.collections = $("#collections")
        .value.split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      dialog.close();
      break;
    case "open":
      return openLesson(get(id));
    case "hit":
      return openLesson(get(id), +j);
    case "jump":
      return n.lesson
        ? openLesson(get(n.lesson), n.time)
        : parent(n.course) && outline(parent(n.course));
    case "back":
      page = originPage;
      query = originQuery;
      render();
      window.scrollTo(0, originY);
      return;
    case "collapse":
      if (phone || p.focus || p.collapse) return showCurriculum();
    case "focus":
      if (phone) return;
      p[a] = !p[a];
      $(".study").classList.toggle(a === "collapse" ? "collapsed" : "focus");
      save();
      return;
    case "next":
    case "prev": {
      let l = neighbor(a === "next" ? 1 : -1);
      return l ? openLesson(l) : toast("End of curriculum");
    }
    case "complete":
      prog(current).done = !done(current);
      completion();
      save();
      return;
    case "cc":
      p.captions = p.captions === false;
      b.outerHTML = captionButton();
      icons();
      save();
      return refreshCaptions();
    case "player":
      if (media) {
        autoPot = p.autoPot !== false && !!(p.exe || detected);
        seekAfter = autoPot ? media.currentTime : undefined;
      }
      mode = mode === "Browser" ? "PotPlayer" : "Browser";
      if (media) prog(current).time = media.currentTime;
      save();
      return study();
    case "play":
      return launch(resumeTime(current), true);
    case "seek":
      return seek(+id);
    case "rewind":
    case "forward":
      return seek(position() + (a === "rewind" ? -1 : 1) * (p.skip || 10));
    case "follow":
      return setFollow(!follow);
    case "tab":
      tab = id;
      return panel();
    case "smaller":
    case "larger":
      p.font = Math.min(
        34,
        Math.max(13, (p.font || 18) + (a === "larger" ? 1 : -1)),
      );
      save();
      return reading(current);
    case "width":
      p.wide = !p.wide;
      save();
      return reading(current);
    case "selection":
    case "bookmark":
    case "newnote":
    case "coursenote": {
      let text =
        a === "selection"
          ? window.getSelection().toString()
          : a === "bookmark"
            ? current.name
            : "";
      let item = {
        id: uid(),
        lesson: a === "coursenote" ? null : current.id,
        course: course.id,
        text,
        tags: "",
        book: a === "bookmark",
        time:
          a !== "coursenote" && current.kind === "Video" ? position() : null,
      };
      state.notes.unshift(item);
      return editNote(item);
    }
    case "edit":
      return editNote(n);
    case "deleteNote":
      if (confirm("Delete this saved entry?"))
        state.notes.splice(state.notes.indexOf(n), 1);
      save();
      return current ? panel() : render();
    case "path": {
      let name = prompt("Roadmap name");
      if (name?.trim()) state.paths.unshift({ id: uid(), name, items: [] });
      break;
    }
    case "add":
      return addItem(r);
    case "insert": {
      let v = $("#part").value;
      r.items.push({
        course: $("#pick").value,
        module: v.startsWith("m") ? v.slice(1) : "",
        lesson: v.startsWith("l") ? v.slice(1) : "",
        phase: $("#phase").value,
        section: $("#section").value,
        priority: $("#priority").value,
        status: "Required",
      });
      dialog.close();
      break;
    }
    case "goal":
      r.goal = prompt("Study goal", r.goal || "") ?? r.goal;
      r.due = prompt("Target date", r.due || "") ?? r.due;
      break;
    case "top":
      state.paths.splice(state.paths.indexOf(r), 1);
      state.paths.unshift(r);
      break;
    case "raise":
    case "lower": {
      let k = +j + (a === "raise" ? -1 : 1);
      if (k >= 0 && k < r.items.length)
        r.items.splice(k, 0, ...r.items.splice(+j, 1));
      break;
    }
    case "removeItem":
      r.items.splice(+j, 1);
      break;
    case "removePath":
      if (confirm("Remove this roadmap?"))
        state.paths.splice(state.paths.indexOf(r), 1);
      break;
    case "backup":
      return download(
        "CourseShelf-" + date() + ".json",
        JSON.stringify(state, null, 2),
      );
    case "export":
      return download(
        "CourseShelf.md",
        state.notes
          .map(
            (n) =>
              "## " +
              (parent(n.course)?.name || "") +
              " / " +
              (get(n.lesson)?.name || "") +
              " " +
              (n.time != null ? clock(n.time) : "") +
              "\n\n" +
              n.text +
              "\n\n" +
              n.tags,
          )
          .join("\n\n"),
      );
    default:
      return;
  }
  save();
  render();
};
document.oninput = ({ target: t }) => {
  if (t.id === "find") {
    query = t.value;
    cards();
  }
  if (t.id === "cueFind") {
    cueQuery = t.value;
    filterCues();
  }
  if (t.id === "noteFind") {
    $("#notes").innerHTML = noteList(
      state.notes.filter(
        (n) =>
          !!n.book === (page === "Bookmarks") &&
          (n.text + n.tags).toLowerCase().includes(t.value.toLowerCase()),
      ),
    );
    icons();
  }
};
document.onchange = async ({ target: t }) => {
  if (t.dataset.pref) {
    p[t.dataset.pref] = t.type === "checkbox" ? t.checked : t.value;
    save();
  }
  if (t.dataset.status) {
    let [id, j] = t.dataset.status.split(":");
    state.paths.find((x) => x.id === id).items[j].status = t.value;
    save();
    render();
  }
  switch (t.id) {
    case "filter":
      filter = t.value;
      return cards();
    case "sort":
      sort = t.value;
      return cards();
    case "speed":
      p.speed = parseFloat(t.value);
      if (phone) await phone.call("rate", { speed: p.speed });
      else media.playbackRate = p.speed;
      save();
      return;
    case "language":
      p.lang = t.value;
      chosen = current.subs.find((s) => s.lang === t.value);
      save();
      if (phone || media) {
        const lesson = current;
        await captions(lesson);
        if (current === lesson) await refreshCaptions();
        return;
      }
      return study();
    case "second":
      second = t.selectedIndex
        ? await api("file/" + current.subs[t.selectedIndex - 1].id)
        : [];
      p.second = t.value;
      return panel();
    case "restore":
      try {
        let v = JSON.parse(await t.files[0].text());
        if (
          v.version !== 1 ||
          !Array.isArray(v.paths) ||
          v.paths.some((r) => !/^[\da-f-]+$/.test(r.id)) ||
          v.notes.some((n) => !/^[\da-f-]+$/.test(n.id))
        )
          throw Error();
        if (confirm("Replace your learning data with this backup?")) {
          await flush();
          if (busy || dirty) throw Error();
          await api("save", { state: v, revision });
          location.reload();
        }
      } catch {
        toast("Restore failed. Check your backup.");
      }
      break;
  }
};
document.onkeydown = (e) => {
  if (endBox?.open || dialog.open || launchPrompt || requestingLaunch) return;
  if (e.target.id === "global" && e.key === "Enter") {
    query = e.target.value.trim();
    if (query) {
      page = "Search";
      render();
    }
    return;
  }
  if (
    e.target.matches("input,textarea,select,[contenteditable=true]") ||
    (e.target.matches("button,summary") && [" ", "Enter"].includes(e.key)) ||
    e.ctrlKey ||
    e.metaKey
  )
    return;
  if (e.key === "/" && $("#global")) {
    e.preventDefault();
    $("#global").focus();
  }
  if (!current) return;
  if (e.altKey && !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  if (!phone && !e.altKey && !e.repeat) {
    const action = {
      c: "cc",
      b: "bookmark",
      m: "complete",
      t: "tab:Transcript",
      Escape: "back",
    }[e.key];
    if (e.key === "k") {
      e.preventDefault();
      return showCurriculum();
    }
    if (e.key === "/" && $("#cueFind")) {
      e.preventDefault();
      $("#cueFind").select();
      return;
    }
    if (action === "tab:Transcript" && mode === "PotPlayer") {
      e.preventDefault();
      $("#cueFind")?.focus();
      return;
    }
    if (action && (!document.fullscreenElement || action === "cc")) {
      e.preventDefault();
      return document
        .querySelector('.study [data-do="' + action + '"]')
        ?.click();
    }
  }
  if (e.altKey && e.key.startsWith("Arrow")) {
    e.preventDefault();
    $('[data-do="' + (e.key === "ArrowRight" ? "next" : "prev") + '"]').click();
  } else if (e.key === "f") $('[data-do="focus"]').click();
  else if (e.key === "n") $('[data-do="newnote"]').click();
  else if (media && e.key === " ") {
    e.preventDefault();
    media.paused ? media.play() : media.pause();
  } else if (media && ["ArrowLeft", "ArrowRight"].includes(e.key))
    seek(position() + (e.key === "ArrowLeft" ? -1 : 1) * (p.skip || 10));
};
function tick() {
  let now = Date.now(),
    dt = (now - lastTick) / 1000;
  lastTick = now;
  if (!current) return;
  let video = current.kind === "Video",
    matched = native.id === current.id,
    playing = media
      ? !media.paused && !media.seeking
      : matched && native.state === "2";
  let t = video ? position() : 0,
    delta = t - lastTime;
  lastTime = t;
  let active = video
    ? playing && delta > 0 && delta <= dt * 3.5 + 0.4
    : now - lastInput < 35000 && document.hasFocus();
  if (phone && video) highlight(t);
  else if (!media && video) {
    $("#signal").textContent = matched
      ? ({ 1: "Paused", 2: "Playing", 0: "Stopped" }[native.state] ||
          "Connected") +
        " · " +
        clock(native.duration)
      : "Waiting for playback in PotPlayer";
    $("#position").textContent = clock(t);
    $(".native .bar div").style.width =
      (matched && native.duration ? (t / native.duration) * 100 : 0) + "%";
    highlight(t);
  }
  let pr = prog(current);
  if (
    video &&
    (media || matched) &&
    t >= 0 &&
    pr.time !== t &&
    (t > 0 || (phone && native.duration > 0))
  ) {
    pr.time = t;
    save(phone ? 250 : 100);
  }
  if (!document.hidden && active && dt < 2.5 && !dialog.open) {
    let day = date();
    state.activity[day] = (state.activity[day] || 0) + dt;
    pr.at = now;

    save(phone ? 250 : 100);
  }
}
let polling = false,
  first = true,
  lastNative;
async function poll() {
  if (polling) return;
  polling = true;
  try {
    let status = await api("status");
    native = status.native;
    if (status.error) throw Error(status.error);
    if (!launchPrompt && !status.scanning && (first || scanPending)) {
      let lib = await api("library");
      ({ courses, stats, issues, root, detected } = lib);
      if (first) {
        ({ state, revision } = lib);
        p = state.prefs;
        for (let n of state.notes) if (!n.id) n.id = uid();
      }
      lessons = courses.flatMap((c) => c.lessons);
      if (current) {
        current = get(current.id);
        if (!current) page = "Library";
        else course = parent(current.course);
      }
      render();
      if (!first) toast("Library updated");
      first = scanPending = false;
    }
    if (
      current &&
      mode === "PotPlayer" &&
      current.kind === "Video" &&
      native.id &&
      !requestingLaunch &&
      !launchPrompt &&
      !endBox?.open &&
      !dialog.open &&
      native.id !== lastNative &&
      native.id !== current.id &&
      Date.now() - openedAt > 1500 &&
      native.state === "2"
    )
      openLesson(get(native.id), undefined, true);
    if (mode === "PotPlayer" && current && !requestingLaunch && !launchPrompt) {
      const matched = native.id === current.id;
      if (matched && native.state === "2")
        potTail = native.duration > 0 && native.time >= native.duration - 1.5;
      else if (
        potTail &&
        matched &&
        (native.state === "0" ||
          (native.state === "1" && native.time >= native.duration - 0.15))
      ) {
        potTail = false;
        videoEnded(current);
      } else if (!matched) potTail = false;
    }
    if (!requestingLaunch && !launchPrompt) lastNative = native.id;
    tick();
  } catch (e) {
    toast(e.message);
    if (first) app.textContent = "Cannot load CourseShelf. " + e.message;
  } finally {
    polling = false;
  }
}
window.addEventListener("beforeunload", (e) => {
  if (dirty || busy) {
    flush();
    e.preventDefault();
    e.returnValue = true;
  }
});
window.onunhandledrejection = (e) => toast(e.reason.message);
let ticker = phone ? null : setInterval(poll, 850);
if (phone) {
  window.phoneRefresh = () => {
    scanPending = true;
    return poll();
  };
  window.playback = (event) => {
    if (!current || current.id !== event.id) return;
    native = phone.status = event;

    if (event.kind === "failed")
      return toast(
        "Playback unavailable. Check the file is downloaded and compatible.",
      );
    tick();
    if (event.kind === "ended") videoEnded(current);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush();
  });
  setInterval(() => {
    if (current && current.kind !== "Video" && !document.hidden) tick();
  }, 1500);
}
poll();
