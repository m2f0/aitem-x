import { Router } from "express";
import { APP_VERSION } from "@/lib/version";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";
import { spawn } from "child_process";

const NPM_REGISTRY_URL = "https://registry.npmjs.org/aiteam-x/latest";
const CACHE_TTL_MS = 30 * 60_000;
const FETCH_TIMEOUT_MS = 5_000;
const ARCHIVE_URL = "https://github.com/INOSX/AITeam/archive/main.tar.gz";
const ALWAYS_UPDATE_DIRS = new Set(["lib", "app", "scripts", "components", "hooks"]);

let cached: { version: string; checkedAt: number } | null = null;

function compareSemver(local: string, remote: string): number {
  const a = local.split(".").map(Number);
  const b = remote.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) < (b[i] ?? 0)) return -1;
    if ((a[i] ?? 0) > (b[i] ?? 0)) return 1;
  }
  return 0;
}

function mergePackageJson(tplPath: string, destPath: string) {
  const tpl = JSON.parse(fs.readFileSync(tplPath, "utf-8"));
  const cur = JSON.parse(fs.readFileSync(destPath, "utf-8"));
  const merged = {
    ...cur,
    dependencies: { ...(cur.dependencies ?? {}), ...(tpl.dependencies ?? {}) },
    devDependencies: { ...(cur.devDependencies ?? {}), ...(tpl.devDependencies ?? {}) },
    scripts: { ...(cur.scripts ?? {}), ...(tpl.scripts ?? {}) },
  };
  if (tpl.version) merged.version = tpl.version;
  if (tpl.bin) merged.bin = tpl.bin;
  fs.writeFileSync(destPath, JSON.stringify(merged, null, 2) + "\n", "utf-8");
}

function copyMerge(src: string, dest: string, forceOverwrite = false) {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true });
      copyMerge(srcPath, destPath, forceOverwrite || ALWAYS_UPDATE_DIRS.has(entry.name));
    } else if (entry.name === "package.json" && fs.existsSync(destPath)) {
      mergePackageJson(srcPath, destPath);
    } else if (
      ["tsconfig.json", "next.config.ts", ".gitignore"].includes(entry.name) &&
      fs.existsSync(destPath)
    ) {
      fs.copyFileSync(srcPath, destPath);
    } else if (forceOverwrite || !fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

export const versionRouter = Router();

versionRouter.get("/check", async (_req, res) => {
  const now = Date.now();

  if (cached && now - cached.checkedAt < CACHE_TTL_MS) {
    const hasUpdate = compareSemver(APP_VERSION, cached.version) < 0;
    return res.json({
      current: APP_VERSION,
      latest: cached.version,
      hasUpdate,
      cachedAt: cached.checkedAt,
    });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    const fetchRes = await fetch(NPM_REGISTRY_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timeout);

    if (!fetchRes.ok) throw new Error(`npm registry ${fetchRes.status}`);

    const data = await fetchRes.json();
    const latest = typeof data.version === "string" ? data.version.replace(/[^0-9.]/g, "") : APP_VERSION;

    cached = { version: latest, checkedAt: now };
    const hasUpdate = compareSemver(APP_VERSION, latest) < 0;

    res.json({ current: APP_VERSION, latest, hasUpdate, cachedAt: now });
  } catch {
    res.json({
      current: APP_VERSION,
      latest: cached?.version ?? APP_VERSION,
      hasUpdate: false,
      error: "npm registry unavailable",
    });
  }
});

versionRouter.post("/update", (req, res) => {
  const projectRoot = process.cwd();

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const sse = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aiteam-update-"));

  (async () => {
    try {
      sse({ step: "downloading", message: "Baixando template do GitHub..." });
      try {
        execSync(
          `curl -sL "${ARCHIVE_URL}" | tar -xz --strip-components=1 -C "${tmpDir}"`,
          { timeout: 60_000 },
        );
      } catch {
        sse({ step: "error", message: "Falha ao baixar template do GitHub." });
        res.end();
        return;
      }

      const newPkg = JSON.parse(fs.readFileSync(path.join(tmpDir, "package.json"), "utf-8"));
      const newVersion = newPkg.version || "unknown";

      sse({ step: "merging", message: `Mesclando arquivos (v${newVersion})...` });
      try {
        const nextDir = path.join(projectRoot, ".next");
        if (fs.existsSync(nextDir)) {
          fs.rmSync(nextDir, { recursive: true, force: true });
        }
        copyMerge(tmpDir, projectRoot);
      } catch (e) {
        sse({ step: "error", message: `Erro ao mesclar: ${e}` });
        res.end();
        return;
      }

      sse({ step: "installing", message: "Instalando dependencias..." });
      try {
        execSync("npm install --legacy-peer-deps", {
          cwd: projectRoot,
          timeout: 120_000,
          stdio: "pipe",
        });
      } catch (e: unknown) {
        const msg =
          e && typeof e === "object" && "stderr" in e
            ? String((e as { stderr: unknown }).stderr).slice(0, 500)
            : String(e);
        sse({ step: "error", message: `npm install falhou: ${msg}` });
        res.end();
        return;
      }

      sse({ step: "done", message: `Atualização para v${newVersion} completa!`, newVersion });
      res.end();
    } catch (e) {
      sse({ step: "error", message: String(e) });
      res.end();
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
    }
  })();
});

versionRouter.post("/restart", (req, res) => {
  const cwd = process.cwd();
  const pid = process.pid;
  const platform = os.platform();
  const shell = platform === "darwin" ? "/bin/zsh" : "/bin/bash";

  const child = spawn(
    shell,
    ["-c", `sleep 1 && kill ${pid} 2>/dev/null; cd "${cwd}" && npm run dev`],
    { detached: true, stdio: "ignore", cwd },
  );
  child.unref();

  res.json({ ok: true, restarting: true, pid });
});
