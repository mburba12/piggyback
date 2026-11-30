// Piggyback Demo launcher (runs with the bundled node.exe).
// Creates fresh demo data when needed, starts the app, opens the browser on the
// "open on your phone" page, and keeps running until this window is closed.
//   node launcher.mjs           start the demo
//   node launcher.mjs --reset   start over with fresh demo data
import { spawn, spawnSync, exec } from "node:child_process";
import { existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync, statSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.dirname(fileURLToPath(import.meta.url));
const NODE = process.execPath;
const DATA = path.join(process.env.LOCALAPPDATA || os.homedir(), "Piggyback Demo");
const DB = path.join(DATA, "piggyback.db");
const UPLOADS = path.join(DATA, "uploads");
const STAMP = path.join(DATA, "seeded-at.txt");
const SECRETS = path.join(DATA, "secrets.json");
const STALE_HOURS = 12; // demo trips are "leaving in 45 min" — refresh them if older than this

const say = (s = "") => process.stdout.write(s + "\n");
process.title = "Piggyback Demo";

function secrets() {
  if (existsSync(SECRETS)) return JSON.parse(readFileSync(SECRETS, "utf8"));
  const s = { SESSION_SECRET: randomBytes(32).toString("hex"), QR_SECRET: randomBytes(32).toString("hex") };
  writeFileSync(SECRETS, JSON.stringify(s));
  return s;
}

// Fingerprint of the empty database layout. A new version with a different layout gets fresh data.
const BUILD = createHash("sha1").update(readFileSync(path.join(APP, "template.db"))).digest("hex").slice(0, 12);

function needsReset() {
  if (process.argv.includes("--reset") || !existsSync(DB) || !existsSync(STAMP)) return true;
  const [at, build] = readFileSync(STAMP, "utf8").split(" ");
  if (build !== BUILD) return true; // updated app — old data may not fit the new layout
  const age = (Date.now() - Number(at)) / 3600_000;
  return !(age < STALE_HOURS);
}

function freshData(env) {
  say("  Creating fresh demo data...");
  for (const s of ["", "-journal", "-wal", "-shm"]) rmSync(DB + s, { force: true });
  rmSync(UPLOADS, { recursive: true, force: true });
  copyFileSync(path.join(APP, "template.db"), DB);
  const r = spawnSync(NODE, [path.join(APP, "seed.cjs")], { cwd: APP, env, stdio: "pipe", encoding: "utf8" });
  if (r.status !== 0) {
    say(r.stdout + r.stderr);
    throw new Error("Could not create demo data");
  }
  writeFileSync(STAMP, `${Date.now()} ${BUILD}`);
}

function portFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer().once("error", () => resolve(false)).once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, "0.0.0.0");
  });
}

async function pickPort() {
  for (let p = 3400; p < 3420; p++) if (await portFree(p)) return p;
  throw new Error("No free port between 3400 and 3419");
}

function lanAddresses() {
  const virtual = /(vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback|tailscale|zerotier|bluetooth|npcap)/i;
  const out = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== "IPv4" || a.internal || a.address.startsWith("169.254.")) continue;
      let score = 0;
      if (/wi-?fi|wlan|wireless/i.test(name)) score += 3;
      if (a.address.startsWith("192.168.")) score += 2;
      if (virtual.test(name)) score -= 5;
      out.push({ ip: a.address, score });
    }
  }
  return out.sort((x, y) => y.score - x.score).map((x) => x.ip);
}

async function waitUntilUp(url, ms = 60_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("The app did not start in time");
}

async function main() {
  say("");
  say("  🛍️  Piggyback Demo");
  say("  ─────────────────────────────────────────────");
  mkdirSync(DATA, { recursive: true });
  const env = {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: `file:${DB.replace(/\\/g, "/")}`,
    UPLOADS_DIR: UPLOADS,
    ANTHROPIC_API_KEY: process.env.PIGGYBACK_ANTHROPIC_API_KEY ?? "",
    STRIPE_SECRET_KEY: "",
    NEXT_TELEMETRY_DISABLED: "1",
    ...secrets(),
  };
  if (needsReset()) freshData(env);

  const port = await pickPort();
  const server = spawn(NODE, [path.join(APP, "server.js")], {
    cwd: APP,
    env: { ...env, PORT: String(port), HOSTNAME: "0.0.0.0" },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let errors = "";
  server.stderr.on("data", (d) => { errors += d; });
  server.on("exit", (code) => {
    if (code) say(`\n  The app stopped unexpectedly (code ${code}).\n${errors.slice(-2000)}`);
    process.exit(code ?? 0);
  });
  const stop = () => { server.kill(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  say("  Starting...");
  await waitUntilUp(`http://127.0.0.1:${port}/login`);
  const local = `http://localhost:${port}`;
  const phones = lanAddresses().map((ip) => `http://${ip}:${port}`);
  say("");
  say(`  ✔ Running on this computer:  ${local}`);
  if (phones.length) say(`  ✔ On your phone (same Wi-Fi): ${phones[0]}`);
  say("      (scan the QR code in the browser window that just opened)");
  say("");
  say("  Demo logins — password: piggyback123");
  say("      ava@olivet.edu      needs things picked up");
  say("      jordan@olivet.edu   runner with a Target trip");
  say("      admin@piggyback.test  admin dashboard");
  say("");
  say("  If Windows asks whether to allow Node.js on your network, click Allow");
  say("  so your phone can connect.");
  say("");
  say("  Keep this window open while you use the demo. Close it to stop.");
  if (!process.env.PIGGYBACK_NO_BROWSER) exec(`start "" "${local}/phone"`);
}

main().catch((e) => {
  say(`\n  Could not start Piggyback: ${e.message}`);
  say("  Press Enter to close.");
  process.stdin.resume();
  process.stdin.once("data", () => process.exit(1));
});
