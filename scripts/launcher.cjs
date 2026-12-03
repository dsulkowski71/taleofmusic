/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS startup file run directly by Passenger. */
/**
 * Startup file of the Node.js app on SEOHOST (Passenger). Deployments upload one archive,
 * releases/<timestamp>.tar.gz; on (re)start this unpacks the newest one into
 * releases/<timestamp>/ and runs its server.js. The two newest releases are kept, so a bad
 * upload can be rolled back by deleting its archive and folder.
 */
// Few threads: the hosting account shares a small process/thread limit between all its apps.
process.env.UV_THREADPOOL_SIZE ??= "2";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const releases = path.join(__dirname, "releases");
fs.mkdirSync(releases, { recursive: true });

const byNewest = (a, b) => Number(b) - Number(a);
const archives = () =>
  fs
    .readdirSync(releases)
    .filter((f) => /^\d+\.tar\.gz$/.test(f))
    .map((f) => f.split(".")[0])
    .sort(byNewest);
const unpacked = () =>
  fs
    .readdirSync(releases)
    .filter((f) => /^\d+$/.test(f) && fs.existsSync(path.join(releases, f, "server.js")))
    .sort(byNewest);

const newest = archives()[0];
if (newest && !fs.existsSync(path.join(releases, newest, "server.js"))) {
  const target = path.join(releases, newest);
  const tmp = `${target}.tmp`;
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp);
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  const untar = () => {
    // "Resource temporarily unavailable" (EAGAIN) when the account is at its process limit:
    // the old process is still shutting down, so try again a few times.
    for (let attempt = 1; ; attempt += 1) {
      try {
        execFileSync("tar", ["-xzf", path.join(releases, `${newest}.tar.gz`), "-C", tmp]);
        return;
      } catch (error) {
        if (attempt >= 5 || error?.code !== "EAGAIN") throw error;
        sleep(2000 * attempt);
      }
    }
  };
  try {
    untar();
    fs.rmSync(target, { recursive: true, force: true });
    fs.renameSync(tmp, target);
    console.info(`[launcher] unpacked release ${newest}`);
  } catch (error) {
    console.error(`[launcher] could not unpack release ${newest}`, error);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const ready = unpacked();
if (ready.length === 0) {
  console.error("[launcher] no release to start");
  process.exit(1);
}
const keep = new Set(ready.slice(0, 2));
// An archive newer than the running release that could not be unpacked yet stays for next time.
for (const id of archives()) if (Number(id) > Number(ready[0])) keep.add(id);
for (const id of new Set([...ready, ...archives()])) {
  if (keep.has(id)) continue;
  fs.rmSync(path.join(releases, id), { recursive: true, force: true });
  fs.rmSync(path.join(releases, `${id}.tar.gz`), { force: true });
}

console.info(`[launcher] starting release ${ready[0]}`);
require(path.join(releases, ready[0], "server.js"));
