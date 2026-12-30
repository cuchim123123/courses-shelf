import fs from "node:fs";
import { build } from "esbuild";
const out = ".local/site/";
fs.mkdirSync(out, { recursive: true });
const map = {
  "icons.js": "lucide/dist/umd/lucide.min.js",
  "purify.js": "dompurify/dist/purify.min.js",
  "markdown.js": "marked/lib/marked.umd.js",
  "code.js": "@highlightjs/cdn-assets/highlight.min.js",
  "code.css": "@highlightjs/cdn-assets/styles/github-dark.min.css",
  "math.js": "katex/dist/katex.min.js",
  "math.css": "katex/dist/katex.min.css",
  fonts: "katex/dist/fonts",
};
for (let [name, src] of Object.entries(map))
  fs.cpSync("node_modules/" + src, out + name, { recursive: true });
let index = fs
  .readFileSync("web/index.html", "utf8")
  .replaceAll('="/', '="./')
  .replace('type="module" ', "")
  .replace(
    "<head>",
    "<head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self' file:; style-src 'unsafe-inline' 'self' file:; img-src data:; font-src 'self' file: data:; frame-src 'self' about:; base-uri 'none'; form-action 'none'\">",
  );
fs.writeFileSync(out + "index.html", index);
fs.writeFileSync(
  out + "style.css",
  fs.readFileSync("web/style.css", "utf8") +
    "\n" +
    fs.readFileSync("ios/phone.css", "utf8"),
);
await build({
  entryPoints: ["ios/phone.js"],
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "safari17",
  outfile: out + "app.js",
  alias: {
    "node:fs": "./ios/manifest.js",
    "node:path": "path-browserify",
    "node:crypto": "./ios/manifest.js",
  },
  external: ["/pdf.mjs"],
  define: { "process.cwd": "cwd" },
  banner: { js: "var cwd=function(){return '/'};" },
});
