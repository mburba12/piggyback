// Builds dist/Piggyback-Demo-Setup.exe — a per-user Windows x64 installer (also runs on
// Windows on ARM via x64 emulation) that bundles Node.js, the app and demo data.
//
//   node installer/build.mjs
//
// Needs (looked up in installer/cache first, then the FlowForge build cache next door):
//   node-v22.*-win-x64.zip          official Node.js Windows x64 zip
//   innosetup/ISCC.exe              Inno Setup 6 compiler (folder with its DLLs)
// Override with NODE_ZIP=... and ISCC=... environment variables.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, copyFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STAGE = path.join(ROOT, "installer", "stage");
const APP = path.join(STAGE, "app");
const DIST = path.join(ROOT, "dist");
const NODE = process.execPath;
const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
const step = (s) => console.log(`\n▶ ${s}`);
const run = (file, args, opts = {}) => execFileSync(file, args, { cwd: ROOT, stdio: "inherit", ...opts });

function findFirst(candidates, label) {
  for (const c of candidates) {
    if (!c) continue;
    if (c.includes("*")) {
      const dir = path.dirname(c);
      const re = new RegExp("^" + path.basename(c).replace(/\./g, "\\.").replace(/\*/g, ".*") + "$");
      if (existsSync(dir)) {
        const hit = readdirSync(dir).filter((f) => re.test(f)).sort().pop();
        if (hit) return path.join(dir, hit);
      }
    } else if (existsSync(c)) return c;
  }
  throw new Error(`Missing ${label}. Put it in installer/cache or set the environment variable (see top of installer/build.mjs).`);
}

const FLOWFORGE_BUILD = path.join(ROOT, "..", "flowforge-phase1", "deliverables", "_build");
const NODE_ZIP = findFirst([process.env.NODE_ZIP, path.join(ROOT, "installer/cache/node-v22*-win-x64.zip"), path.join(FLOWFORGE_BUILD, "dl/node-v22*-win-x64.zip")], "Node.js win-x64 zip");
const ISCC = findFirst([process.env.ISCC, path.join(ROOT, "installer/cache/innosetup/ISCC.exe"), path.join(FLOWFORGE_BUILD, "innosetup/ISCC.exe")], "Inno Setup ISCC.exe");

/** Copy a package and (recursively) its runtime dependencies into the stage's node_modules. */
function copyPackage(name, seen = new Set()) {
  if (seen.has(name)) return;
  seen.add(name);
  const src = path.join(ROOT, "node_modules", name);
  if (!existsSync(src)) return; // optional dependency not installed
  const dest = path.join(APP, "node_modules", name);
  rmSync(dest, { recursive: true, force: true });
  cpSync(src, dest, { recursive: true, dereference: true });
  const p = JSON.parse(readFileSync(path.join(src, "package.json"), "utf8"));
  for (const dep of Object.keys(p.dependencies ?? {})) copyPackage(dep, seen);
}

function sizeOf(dir) {
  let total = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    total += e.isDirectory() ? sizeOf(p) : statSync(p).size;
  }
  return total;
}

step("Production build (next build)");
run(NODE, [path.join(ROOT, "node_modules/next/dist/bin/next"), "build"], { env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });

step("Staging app");
rmSync(STAGE, { recursive: true, force: true });
mkdirSync(STAGE, { recursive: true });
cpSync(path.join(ROOT, ".next/standalone"), APP, { recursive: true, dereference: true });
if (!existsSync(path.join(APP, "server.js"))) throw new Error("standalone server.js not at the stage root — check outputFileTracingRoot");
cpSync(path.join(ROOT, ".next/static"), path.join(APP, ".next/static"), { recursive: true });
cpSync(path.join(ROOT, "public"), path.join(APP, "public"), { recursive: true });
rmSync(path.join(APP, ".env"), { force: true }); // never ship local secrets
rmSync(path.join(APP, "prisma"), { recursive: true, force: true }); // dev databases
rmSync(path.join(APP, "uploads"), { recursive: true, force: true });

step("Runtime packages (Prisma client + SQLite driver, Windows x64 binary)");
for (const p of ["@prisma/client", "@prisma/adapter-better-sqlite3", "better-sqlite3", "bcryptjs"]) copyPackage(p);
cpSync(path.join(ROOT, "node_modules/.prisma"), path.join(APP, "node_modules/.prisma"), { recursive: true });
for (const f of readdirSync(path.join(APP, "node_modules/.prisma/client"))) {
  if (f.endsWith(".dll.node") || f.startsWith("query_engine")) rmSync(path.join(APP, "node_modules/.prisma/client", f)); // native engine unused ("client" engine)
}
const bsq = path.join(APP, "node_modules/better-sqlite3");
for (const d of ["deps", "src"]) rmSync(path.join(bsq, d), { recursive: true, force: true });
for (const f of readdirSync(path.join(bsq, "prebuilds"))) if (!f.startsWith("win32-")) rmSync(path.join(bsq, "prebuilds", f));
if (!existsSync(path.join(bsq, "prebuilds/win32-x64.node"))) throw new Error("better-sqlite3 has no win32-x64 prebuild");

step("Demo data seeder");
const esbuild = await import("esbuild");
await esbuild.build({
  entryPoints: [path.join(ROOT, "prisma/seed.ts")],
  outfile: path.join(APP, "seed.cjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  external: ["@prisma/client", "@prisma/adapter-better-sqlite3", "better-sqlite3", "bcryptjs"],
  alias: { "@": path.join(ROOT, "src") },
  logLevel: "warning",
});

step("Empty database template");
const template = path.join(APP, "template.db");
run(NODE, [path.join(ROOT, "node_modules/prisma/build/index.js"), "db", "push", "--skip-generate"], {
  env: { ...process.env, DATABASE_URL: `file:${template.replace(/\\/g, "/")}` },
});

step("Launcher, icon and Node.js runtime");
copyFileSync(path.join(ROOT, "installer/launcher.mjs"), path.join(APP, "launcher.mjs"));
copyFileSync(path.join(ROOT, "installer/piggyback.ico"), path.join(STAGE, "piggyback.ico"));
const nodeDir = path.basename(NODE_ZIP, ".zip");
// Windows' bsdtar reads zips; a GNU tar earlier on PATH (Git Bash) would treat "C:" as a remote host.
run(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe"), ["-xf", NODE_ZIP, "-C", STAGE, `${nodeDir}/node.exe`, `${nodeDir}/LICENSE`]);
mkdirSync(path.join(STAGE, "licenses"), { recursive: true });
copyFileSync(path.join(STAGE, nodeDir, "node.exe"), path.join(STAGE, "node.exe"));
copyFileSync(path.join(STAGE, nodeDir, "LICENSE"), path.join(STAGE, "licenses/Node.js-LICENSE.txt"));
rmSync(path.join(STAGE, nodeDir), { recursive: true, force: true });
writeFileSync(path.join(STAGE, "README.txt"), [
  "Piggyback Demo",
  "",
  "Start it from the Start menu or desktop: \"Piggyback Demo\".",
  "A browser window opens with a QR code - scan it with your phone (same Wi-Fi) to try the app on your phone.",
  "Demo logins (password piggyback123): ava@olivet.edu, jordan@olivet.edu, admin@piggyback.test",
  "Everything runs on this computer in test mode: no real payments, no real cards.",
  "\"Reset Piggyback demo data\" in the Start menu starts over with fresh demo trips.",
  "",
].join("\r\n"));
console.log(`  stage size: ${(sizeOf(STAGE) / 1e6).toFixed(0)} MB`);

step("Compiling installer (Inno Setup)");
mkdirSync(DIST, { recursive: true });
run(ISCC, ["/Q", `/DStage=${STAGE}`, `/DOutDir=${DIST}`, `/DAppVersion=${pkg.version}`, path.join(ROOT, "installer/piggyback.iss")]);
const out = path.join(DIST, "Piggyback-Demo-Setup.exe");
console.log(`\n✔ ${out}  (${(statSync(out).size / 1e6).toFixed(1)} MB)`);
