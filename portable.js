export function validState(s) {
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

export function migrate(s, aliases = {}) {
  const fix = (x) => aliases[x] || x;
  for (let map of [
    s.progress,
    s.flags,
    s.attempts,
    ...Object.values(s.progress)
      .map((p) => p.pages)
      .filter(Boolean),
  ])
    for (let key of Object.keys(map))
      if (aliases[key] && !Object.hasOwn(map, fix(key))) {
        map[fix(key)] = map[key];
        delete map[key];
      }
  for (let row of [...s.notes, ...s.paths.flatMap((r) => r.items)]) {
    row.course = fix(row.course);
    if (row.lesson) row.lesson = fix(row.lesson);
  }
  return s;
}
