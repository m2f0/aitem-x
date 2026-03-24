#!/usr/bin/env node
/**
 * clean-start.mjs — Kill any running Next.js dev server on the target port,
 * clear .next cache, and start a fresh dev server.
 *
 * Usage: npm run dev:clean
 */
import { execSync, spawn } from "child_process";
import fs from "fs";
import path from "path";

const PORT = process.env.PORT || "3000";
const ROOT = path.resolve(import.meta.dirname, "..");
const NEXT_DIR = path.join(ROOT, ".next");

function killPort(port) {
  try {
    const pids = execSync(`lsof -ti:${port}`, { encoding: "utf-8" })
      .trim()
      .split("\n")
      .filter(Boolean);
    for (const pid of pids) {
      try {
        const cmd = execSync(`ps -p ${pid} -o command=`, { encoding: "utf-8" });
        if (cmd.includes("next")) {
          process.kill(Number(pid), "SIGTERM");
          console.log(`[clean-start] killed next process ${pid} on port ${port}`);
        }
      } catch { /* process already gone */ }
    }
  } catch { /* no processes on port */ }
}

function clearCache() {
  if (fs.existsSync(NEXT_DIR)) {
    fs.rmSync(NEXT_DIR, { recursive: true, force: true });
    console.log("[clean-start] cleared .next cache");
  }
}

killPort(PORT);
clearCache();

console.log(`[clean-start] starting next dev on port ${PORT}...`);
const child = spawn("npx", ["next", "dev", "--port", PORT], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, PORT },
});

child.on("exit", (code) => process.exit(code ?? 0));
process.on("SIGINT", () => { child.kill("SIGINT"); });
process.on("SIGTERM", () => { child.kill("SIGTERM"); });
