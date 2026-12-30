import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
export const createHash = () => ({
  update: (s) => ({
    digest: () => bytesToHex(sha256(new TextEncoder().encode(s))),
  }),
});
const files = new Map(),
  dirs = new Map();
export function mount(entries) {
  files.clear();
  dirs.clear();
  for (let entry of entries) {
    let dir = "/library",
      parts = entry.path.split("/");
    for (let i = 0; i < parts.length; i++) {
      let name = parts[i],
        isDir = i < parts.length - 1;
      if (!dirs.has(dir)) dirs.set(dir, new Map());
      dirs
        .get(dir)
        .set(name, {
          name,
          isDirectory: () => isDir,
          isFile: () => !isDir,
          isSymbolicLink: () => false,
        });
      dir += "/" + name;
    }
    files.set(dir, entry);
  }
}
export default {
  readdirSync: (path) => [...(dirs.get(path)?.values() || [])],
  lstatSync: (path) => {
    if (!files.has(path) && !dirs.has(path)) throw Error("Missing");
    return { isSymbolicLink: () => false };
  },
  realpathSync: { native: (path) => path },
  statSync: (path) => ({
    size: files.get(path).size,
    mtimeMs: 0,
    duration: files.get(path).duration || 0,
  }),
  readFileSync: (path) => {
    let s = files.get(path)?.text;
    if (s == null) throw Error("Missing content");
    return s;
  },
};
