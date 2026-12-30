import { workerData, parentPort } from "node:worker_threads";
import fs from "node:fs";
import { scan } from "./library.js";
let cache = {};
try {
  cache = JSON.parse(fs.readFileSync(workerData.cache));
} catch {}
let { cache: next, ...result } = scan(workerData.root, cache);
fs.writeFileSync(workerData.cache, JSON.stringify(next));
parentPort.postMessage(result);
