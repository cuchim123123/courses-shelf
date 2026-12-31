import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { safe, video } from "./library.js";
const powershell = "powershell.exe";
function ps(script, env = {}) {
  return execFileSync(
    powershell,
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } },
  ).trim();
}
export function detect() {
  try {
    return ps(
      "[Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-ItemProperty 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object DisplayName -Match PotPlayer | Select-Object -First 1).DisplayIcon",
    )
      .replace(/,\d+$/, "")
      .replaceAll('"', "");
  } catch {
    return "";
  }
}
let trusted = "",
  pending;
export function play(root, data, dir, exe, { id, time, scope, lang }) {
  let l = data.courses.flatMap((c) => c.lessons).find((l) => l.id === id);
  if (
    l?.kind !== "Video" ||
    !Number.isFinite(time) ||
    time < 0 ||
    time > 864000
  )
    throw Error("Invalid lecture");
  if (
    !/^[a-z]:\\.*\\PotPlayer(Mini)?(64)?\.exe$/i.test(exe) ||
    !fs.existsSync(exe)
  )
    throw Error("Select your PotPlayer executable in Settings");
  let key = exe + fs.statSync(exe).mtimeMs;
  if (trusted !== key) {
    if (
      ps(
        "Import-Module ($PSHOME+'/Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1');$s=Get-AuthenticodeSignature -LiteralPath $env:PLAYER; if($s.Status -eq 'Valid' -and $s.SignerCertificate.Subject -match 'CN=(Kakao|Daum)'){Write-Output verified}",
        { PLAYER: exe },
      ) !== "verified"
    )
      throw Error("Cannot verify PotPlayer publisher");
    trusted = key;
  }
  let get = (f) => safe(root, data.files[f.id].path);
  let file = get(l.file),
    args = [
      "/current",
      "/seek=" + new Date(time * 1000).toISOString().slice(11, 23),
    ];
  if (scope === "module" || scope === "course") {
    let list = data.courses.find((c) => c.id === l.course).lessons;
    let paths = list
      .slice(list.indexOf(l))
      .filter(
        (x) =>
          x.kind === "Video" && (scope === "course" || x.module === l.module),
      )
      .map((x) => get(x.file));
    file = path.join(dir, "queue.m3u8");
    fs.writeFileSync(file, "#EXTM3U\r\n" + paths.join("\r\n"));
  } else {
    let sub = l.subs.find((x) => x.lang === lang) || l.subs[0];
    if (sub) args.push("/sub=" + get(sub));
  }
  pending =
    time > 0 ? { file: get(l.file), time, expires: Date.now() + 15000 } : null;
  let proc = spawn(exe, [file, ...args], {
    detached: true,
    stdio: "ignore",
    windowsHide: false,
  });
  return new Promise((resolve, reject) => {
    proc.once("error", () => reject(Error("PotPlayer could not start")));
    proc.once("spawn", () => {
      proc.unref();
      resolve();
    });
  });
}
export function monitor(onData) {
  let child = spawn(
    powershell,
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "bridge.ps1"],
    { windowsHide: true },
  );
  let busy = false,
    command = "poll";
  let timer = setInterval(() => {
    if (!busy) {
      busy = true;
      child.stdin.write(command + "\n");
      command = "poll";
    }
  }, 650);
  createInterface({ input: child.stdout }).on("line", (s) => {
    busy = false;
    let [state, t, d, file] = s.split("|");
    if (
      pending &&
      Date.now() < pending.expires &&
      state === "2" &&
      file?.toLowerCase() === pending.file.toLowerCase() &&
      +d > 0
    ) {
      let ms = Math.round(pending.time * 1000);
      if (Math.abs(ms - t) > 3000 && ms < +d)
        command = "seek|" + ms + "|" + pending.file;
      pending = null;
    }
    onData({ state, time: +t / 1000, duration: +d / 1000, file });
  });
  child.stdin.on("error", () => {});
  child.on("exit", () => {
    clearInterval(timer);
    onData({ state: "unavailable" });
  });
  return () => {
    clearInterval(timer);
    child.stdin.end();
  };
}
