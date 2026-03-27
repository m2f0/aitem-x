import { NextRequest, NextResponse } from "next/server";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";

export const dynamic = "force-dynamic";

const ARCHIVE_URL =
  "https://github.com/INOSX/AITeam/archive/main.tar.gz";

const ALWAYS_UPDATE_DIRS = new Set(["lib", "app", "scripts", "components", "hooks"]);

function isLocalhost(req: NextRequest): boolean {
  const fwd = req.headers.get("x-forwarded-for") || "";
  const real = req.headers.get("x-real-ip") || "";
  if (fwd && !/^(127\.|::1|localhost)/.test(fwd.split(",")[0].trim()))
    return false;
  if (real && !/^(127\.|::1|localhost)/.test(real)) return false;
  return true;
}

function mergePackageJson(tplPath: string, destPath: string) {
  const tpl = JSON.parse(fs.readFileSync(tplPath, "utf-8"));
  const cur = JSON.parse(fs.readFileSync(destPath, "utf-8"));
  const merged = {
    ...cur,
    dependencies: { ...(cur.dependencies ?? {}), ...(tpl.dependencies ?? {}) },
    devDependencies: {
      ...(cur.devDependencies ?? {}),
      ...(tpl.devDependencies ?? {}),
    },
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
      copyMerge(
        srcPath,
        destPath,
        forceOverwrite || ALWAYS_UPDATE_DIRS.has(entry.name),
      );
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

export async function POST(req: NextRequest) {
  if (!isLocalhost(req)) {
    return NextResponse.json(
      { error: "Forbidden: localhost only" },
      { status: 403 },
    );
  }

  const encoder = new TextEncoder();
  const projectRoot = process.cwd();

  const stream = new ReadableStream({
    async start(controller) {
      const sse = (data: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aiteam-update-"));

      try {
        sse({ step: "downloading", message: "Baixando template do GitHub..." });
        try {
          execSync(
            `curl -sL "${ARCHIVE_URL}" | tar -xz --strip-components=1 -C "${tmpDir}"`,
            { timeout: 60_000 },
          );
        } catch {
          sse({ step: "error", message: "Falha ao baixar template do GitHub." });
          controller.close();
          return;
        }

        const newPkg = JSON.parse(
          fs.readFileSync(path.join(tmpDir, "package.json"), "utf-8"),
        );
        const newVersion = newPkg.version || "unknown";

        sse({
          step: "merging",
          message: `Mesclando arquivos (v${newVersion})...`,
        });
        try {
          const nextDir = path.join(projectRoot, ".next");
          if (fs.existsSync(nextDir)) {
            fs.rmSync(nextDir, { recursive: true, force: true });
          }
          copyMerge(tmpDir, projectRoot);
        } catch (e) {
          sse({ step: "error", message: `Erro ao mesclar: ${e}` });
          controller.close();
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
          controller.close();
          return;
        }

        sse({
          step: "done",
          message: `Atualização para v${newVersion} completa!`,
          newVersion,
        });
        controller.close();
      } catch (e) {
        sse({ step: "error", message: String(e) });
        controller.close();
      } finally {
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch {}
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
