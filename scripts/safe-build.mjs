#!/usr/bin/env node
/**
 * safe-build.mjs — Ensures no dev server is running before building,
 * clears .next to prevent stale chunk errors, then runs next build.
 *
 * Usage: npm run build
 */
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const PORT = process.env.PORT || "3000";
const ROOT = path.resolve(import.meta.dirname, "..");
const NEXT_DIR = path.join(ROOT, ".next");

function findNextProcesses(port) {
  try {
    const pids = execSync(`lsof -ti:${port}`, { encoding: "utf-8" })
      .trim()
      .split("\n")
      .filter(Boolean);
    return pids.filter((pid) => {
      try {
        const cmd = execSync(`ps -p ${pid} -o command=`, { encoding: "utf-8" });
        return cmd.includes("next");
      } catch { return false; }
    });
  } catch { return []; }
}

const running = findNextProcesses(PORT);
if (running.length > 0) {
  console.log(`[safe-build] killing dev server on port ${PORT} (PIDs: ${running.join(", ")})...`);
  for (const pid of running) {
    try { process.kill(Number(pid), "SIGTERM"); } catch { /* already gone */ }
  }
  // Wait a moment for processes to release the port
  execSync("sleep 1");
}

if (fs.existsSync(NEXT_DIR)) {
  fs.rmSync(NEXT_DIR, { recursive: true, force: true });
  console.log("[safe-build] cleared stale .next cache");
}

console.log("[safe-build] running next build...");
try {
  execSync("npx next build", { cwd: ROOT, stdio: "inherit" });
} catch (err) {
  process.exit(err.status ?? 1);
}
