#!/usr/bin/env node
/**
 * 4AITEAM-X Setup Launcher
 * Run with: node scripts/setup.mjs  (or npm run setup)
 *
 * This script only:
 * 1. Ensures setupComplete=false so the web wizard loads
 * 2. Starts Next.js dev server (or detects an existing one)
 * 3. Opens the browser at /setup
 * 4. Watches for setup completion
 *
 * All user interaction happens in the browser wizard.
 */

import { spawn } from "child_process";
import fs from "fs";
import net from "net";
import path from "path";

const C = {
  green:  (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red:    (s) => `\x1b[31m${s}\x1b[0m`,
  cyan:   (s) => `\x1b[36m${s}\x1b[0m`,
  bold:   (s) => `\x1b[1m${s}\x1b[0m`,
  dim:    (s) => `\x1b[2m${s}\x1b[0m`,
};

const PROJECT_ROOT = process.cwd();
const CONFIG_PATH = path.resolve(PROJECT_ROOT, "aiteam.config.json");
const PORT = process.env.PORT || "3000";
const BASE_URL = `http://localhost:${PORT}`;

// ── Helpers ──────────────────────────────────────────────────────

function checkNotRoot() {
  if (process.platform === "win32") return;
  if (process.getuid?.() !== 0) return;
  console.log("\n" + C.bold(C.yellow("⚠  Não execute como root/sudo.")));
  console.log("  " + C.cyan("npm run setup") + "\n");
  process.exit(1);
}

function readConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8")); } catch { return null; }
}

function writeConfig(config) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), "utf-8");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(url, timeoutMs = 60000, abortFn) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (abortFn?.()) return false;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (res.ok || res.status === 307 || res.status === 302) return true;
    } catch { /* not ready */ }
    await sleep(1000);
  }
  return false;
}

function isPortInUse(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", (err) => resolve(err.code === "EADDRINUSE"));
    srv.once("listening", () => { srv.close(); resolve(false); });
    srv.listen(port);
  });
}

async function findAvailablePort(startPort, maxAttempts = 20) {
  for (let p = startPort; p < startPort + maxAttempts; p++) {
    if (!(await isPortInUse(p))) return p;
  }
  return startPort + maxAttempts;
}

function openBrowser(url) {
  const cmd = process.platform === "win32" ? "start"
    : process.platform === "darwin" ? "open"
    : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  const shell = process.platform === "win32" ? "cmd" : undefined;
  spawn(shell ?? cmd, args, {
    stdio: "ignore", detached: true,
    ...(shell ? { shell: true } : {}),
  }).unref();
}

function watchConfigForCompletion(timeoutMs = 600000) {
  return new Promise((resolve) => {
    const check = () => {
      const cfg = readConfig();
      if (cfg?.setupComplete === true) { cleanup(); resolve(true); }
    };
    let watcher;
    try { watcher = fs.watch(CONFIG_PATH, { persistent: false }, () => check()); } catch {}
    const poller = setInterval(check, 2000);
    const timer = setTimeout(() => { cleanup(); resolve(false); }, timeoutMs);
    function cleanup() {
      if (watcher) watcher.close();
      clearTimeout(timer);
      clearInterval(poller);
    }
  });
}

// ── Main ─────────────────────────────────────────────────────────

async function main() {
  checkNotRoot();

  console.log("\n" + C.bold(C.cyan("╔══════════════════════════════════════╗")));
  console.log(C.bold(C.cyan("║       4AITEAM-X — Setup Wizard        ║")));
  console.log(C.bold(C.cyan("╚══════════════════════════════════════╝")) + "\n");

  // Always force setupComplete=false so the web wizard loads
  const existing = readConfig();
  if (existing) {
    writeConfig({ ...existing, setupComplete: false });
  }

  // Find an available port (never reuse another running server)
  let serverProcess = null;
  let actualPort = parseInt(PORT, 10);
  const portBusy = await isPortInUse(actualPort);

  if (portBusy) {
    console.log(C.yellow(`  ⚠ Porta ${actualPort} em uso, buscando porta disponivel...`));
    actualPort = await findAvailablePort(actualPort + 1);
    console.log(C.dim(`     Usando porta ${actualPort}`));
  }

  const actualUrl = `http://localhost:${actualPort}`;

  process.stdout.write(C.dim("  Iniciando servidor..."));
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  serverProcess = spawn(npmCmd, ["run", "dev"], {
    cwd: PROJECT_ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(actualPort) },
  });

  let serverDied = false;
  serverProcess.on("exit", (code) => { serverDied = true; });
  serverProcess.stderr.on("data", (data) => {
    const line = data.toString().trim();
    if (line.includes("EADDRINUSE")) {
      serverDied = true;
    }
    if (line.toLowerCase().includes("error")) console.log("\n" + C.red(`  ✗ ${line}`));
  });

  const spinner = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
  let si = 0;
  const spin = setInterval(() => {
    if (serverDied) return;
    process.stdout.write(`\r  ${C.cyan(spinner[si++ % spinner.length])} Iniciando servidor...`);
  }, 100);

  const ready = await waitForServer(actualUrl, 60000, () => serverDied);
  clearInterval(spin);
  process.stdout.write("\r" + " ".repeat(50) + "\r");

  if (!ready || serverDied) {
    console.log(C.red("  ✗ Servidor não respondeu. Tente: npm run dev"));
    if (serverProcess && !serverDied) serverProcess.kill();
    process.exit(1);
  }
  console.log(C.green(`  ✓ Servidor pronto em ${actualUrl}`));

  // Open browser
  const setupUrl = `${actualUrl}/setup`;
  console.log(C.bold(`\n  Abrindo setup no navegador...`));
  console.log(C.cyan(`  → ${setupUrl}\n`));
  openBrowser(setupUrl);

  console.log(C.dim("  Complete o setup no navegador."));
  console.log(C.dim("  Ctrl+C para cancelar.\n"));

  // Watch for completion
  const completed = await watchConfigForCompletion();

  if (completed) {
    const cfg = readConfig();
    console.log(C.bold(C.green("\n  ✓ Setup concluído!")) +
      C.dim(` — ${cfg?.projectName || "4AITEAM-X"} (${cfg?.user || "User"})`));
    console.log(C.green(`  Dashboard: ${actualUrl}\n`));

    if (serverProcess) {
      console.log(C.dim("  Servidor rodando. Ctrl+C para parar.\n"));
      await new Promise(() => {});
    }
  } else {
    console.log(C.yellow("\n  ⚠ Setup não concluído."));
    if (existing?.setupComplete) {
      writeConfig({ ...readConfig(), setupComplete: true });
      console.log(C.dim("  Config anterior restaurada."));
    }
    if (serverProcess) serverProcess.kill();
  }
}

main().catch((err) => {
  console.error(C.red("\nErro:"), err);
  process.exit(1);
});
