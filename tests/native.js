import { detect, play, monitor } from "../native.js";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { scan } from "../library.js";
import { setTimeout as sleep } from "node:timers/promises";
function ps(cmd) {
  return execFileSync("powershell.exe", ["-NoProfile", "-Command", cmd], {
    encoding: "utf8",
  }).trim();
}
if (ps("Get-Process PotPlayer* | Select-Object -ExpandProperty Id"))
  throw Error("Close the existing player before running this interactive test");
const root = path.resolve(".."),
  data = scan(root),
  exe = detect(),
  dir = path.resolve(".local/testing");
fs.mkdirSync(dir, { recursive: true });
const [a, b] = data.courses[0].lessons.filter(
  (l) => l.kind === "Video" && l.duration > 40,
);
let status = {},
  pid;
let stop = monitor((s) => (status = s));
async function check(l, t, scope = "lesson") {
  await play(root, data, dir, exe, { id: l.id, time: t, scope });
  for (let i = 0; i < 22; i++) {
    await sleep(600);
    if (scope === "module" && i % 3 === 0)
      console.log("Queue sample", i, status.state, status.time);
    if (
      status.file === data.files[l.file.id].path &&
      status.state === "2" &&
      Math.abs(status.time - t) < 2.5
    ) {
      console.log("Matched", scope, status.time, status.duration);
      pid = ps(
        "Get-Process PotPlayerMini64 | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1 -ExpandProperty Id",
      );
      return;
    }
  }
  console.log(status.state, status.time, status.duration);
  throw Error("No matching position");
}
try {
  await check(a, 16);
  await check(a, 32);
  await check(b, 21, "module");
  assert(
    fs.readFileSync(path.join(dir, "queue.m3u8"), "utf8").split("\r\n")[1] ===
      data.files[b.file.id].path,
  );
} finally {
  stop();
  if (/^\d+$/.test(pid))
    ps(
      "$testedPlayer=Get-Process -Id " +
        pid +
        " -ErrorAction SilentlyContinue; if ($testedPlayer.ProcessName -eq 'PotPlayerMini64') { $testedPlayer.CloseMainWindow() }; exit 0",
    );
}
