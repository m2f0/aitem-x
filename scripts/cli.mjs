#!/usr/bin/env node
/**
 * 4AITEAM-X CLI — Instalação simplificada via npx
 *
 * Uso:
 *   npx 4aiteam-x@latest           → instala no diretório atual
 *   npx 4aiteam-x@latest meu-projeto → cria em meu-projeto/
 *
 * Fluxo: degit (baixa template) → mescla arquivos → npm install → npm run setup (abre browser)
 */

import { execSync, spawn } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";
import readline from "readline";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = "INOSX/AITeam#main";
const CLI_VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf-8")).version;

const C = {
  green:  (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  cyan:   (s) => `\x1b[36m${s}\x1b[0m`,
  bold:   (s) => `\x1b[1m${s}\x1b[0m`,
  dim:    (s) => `\x1b[2m${s}\x1b[0m`,
};

function isDirEmpty(dir) {
  if (!fs.existsSync(dir)) return true;
  return fs.readdirSync(dir).length === 0;
}

function detectBmad(dir) {
  return (
    fs.existsSync(path.join(dir, "bmad")) ||
    fs.existsSync(path.join(dir, ".cursor", "rules", "bmad"))
  );
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase());
    });
  });
}

function mergePackageJson(templatePath, targetPath) {
  const tpl = JSON.parse(fs.readFileSync(templatePath, "utf-8"));
  const cur = JSON.parse(fs.readFileSync(targetPath, "utf-8"));
  const merged = {
    ...cur,
    dependencies:    { ...(cur.dependencies    ?? {}), ...(tpl.dependencies    ?? {}) },
    devDependencies: { ...(cur.devDependencies ?? {}), ...(tpl.devDependencies ?? {}) },
    scripts:         { ...(cur.scripts         ?? {}), ...(tpl.scripts         ?? {}) },
  };
  if (tpl.version) merged.version = tpl.version;
  if (tpl.bin) merged.bin = tpl.bin;
  fs.writeFileSync(targetPath, JSON.stringify(merged, null, 2) + "\n", "utf-8");
  console.log(C.dim("     package.json mesclado (deps + scripts adicionados)"));
}

const ALWAYS_UPDATE_DIRS = new Set(["lib", "app", "scripts", "components"]);

function copyMerge(src, dest, forceOverwrite = false) {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === ".git") continue;
    if (entry.name === "node_modules") continue;
    const srcPath  = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true });
      copyMerge(srcPath, destPath, forceOverwrite || ALWAYS_UPDATE_DIRS.has(entry.name));
    } else if (entry.name === "package.json" && fs.existsSync(destPath)) {
      mergePackageJson(srcPath, destPath);
    } else if (entry.name === "tsconfig.json" && fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(C.dim("     tsconfig.json atualizado"));
    } else if (entry.name === "next.config.ts" && fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(C.dim("     next.config.ts atualizado"));
    } else if (entry.name === ".gitignore" && fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(C.dim("     .gitignore atualizado"));
    } else if (forceOverwrite || !fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function fixDegitCache() {
  if (process.platform === "win32") return;
  const degitDir = path.join(os.homedir(), ".degit");
  if (!fs.existsSync(degitDir)) return;
  try {
    fs.accessSync(degitDir, fs.constants.W_OK);
    const testFile = path.join(degitDir, ".aiteam-write-test");
    fs.writeFileSync(testFile, "");
    fs.unlinkSync(testFile);
  } catch {
    console.log(C.yellow("  ⚠  Cache do degit (~/.degit) sem permissão de escrita."));
    console.log(C.dim("     Provavelmente criado por uma execução anterior com sudo."));
    console.log(C.dim("     Removendo cache para permitir o download...\n"));
    try {
      execSync(`rm -rf "${degitDir}"`, { stdio: "ignore" });
    } catch {
      console.log(C.yellow("     Não foi possível remover ~/.degit automaticamente."));
      console.log(C.yellow("     Execute manualmente: sudo rm -rf ~/.degit\n"));
    }
  }
}

function checkNotRoot() {
  if (process.platform === "win32") return;
  if (process.getuid?.() !== 0) return;

  console.log("\n" + C.bold(C.yellow("╔══════════════════════════════════════════════════╗")));
  console.log(C.bold(C.yellow("║  ⚠  NÃO execute este comando com sudo!           ║")));
  console.log(C.bold(C.yellow("╚══════════════════════════════════════════════════╝")) + "\n");
  console.log(C.yellow("  Rodar como root faz com que todos os arquivos criados"));
  console.log(C.yellow("  pertençam ao root, causando erros de permissão depois.\n"));
  console.log("  " + C.bold("Use sem sudo:"));
  console.log("  " + C.cyan("npx 4aiteam-x@latest") + "\n");
  process.exit(1);
}

checkNotRoot();

async function main() {
  const targetDir = process.argv[2] || ".";
  const cwd       = process.cwd();
  const absTarget = path.resolve(cwd, targetDir);

  const banner = `4AITEAM-X — Instalação v${CLI_VERSION}`;
  const pad = Math.max(0, 36 - banner.length);
  console.log("\n" + C.bold(C.cyan("╔══════════════════════════════════════╗")));
  console.log(C.bold(C.cyan(`║  ${banner}${" ".repeat(pad)}  ║`)));
  console.log(C.bold(C.cyan("╚══════════════════════════════════════╝")) + "\n");

  const empty   = isDirEmpty(absTarget);
  const hasBmad = !empty && detectBmad(absTarget);

  if (!empty) {
    if (hasBmad) {
      console.log(C.green("  Projeto BMAD detectado!"));
      console.log(C.dim("  Os agentes existentes serão reconhecidos automaticamente."));
      console.log(C.dim("  Arquivos existentes não serão sobrescritos.\n"));
    } else {
      console.log(C.yellow("  Diretório não está vazio."));
      console.log(C.dim("  Arquivos existentes não serão sobrescritos.\n"));
    }
    const answer = await ask("  Instalar 4AITEAM-X aqui? (s/N) ");
    if (answer !== "s" && answer !== "sim") {
      console.log(C.dim("\n  Instalação cancelada.\n"));
      process.exit(0);
    }
    console.log();
  }

  fs.mkdirSync(absTarget, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "4aiteam-x-"));

  try {
    console.log(C.bold("1. Baixando template 4AITEAM-X..."));
    fixDegitCache();
    let downloaded = false;
    try {
      execSync(`npx degit@latest ${REPO} "${tmpDir}" --force`, { stdio: "inherit", cwd });
      downloaded = true;
    } catch (degitErr) {
      console.log(C.yellow("\n   degit falhou, tentando download direto...\n"));
    }
    if (!downloaded) {
      try {
        execSync(
          `curl -sL "https://github.com/INOSX/AITeam/archive/main.tar.gz" | tar -xz --strip-components=1 -C "${tmpDir}"`,
          { stdio: "inherit" },
        );
      } catch {
        console.error(C.yellow("\n   Download direto também falhou."));
        console.error(C.yellow("   Verifique sua conexão e tente novamente.\n"));
        process.exit(1);
      }
    }
    console.log(C.green("   ✓ Template baixado\n"));

    if (!empty) {
      console.log(C.bold("2. Mesclando arquivos (existentes preservados)..."));
      const nextDir = path.join(absTarget, ".next");
      if (fs.existsSync(nextDir)) {
        fs.rmSync(nextDir, { recursive: true, force: true });
        console.log(C.dim("     Cache .next removido"));
      }
      copyMerge(tmpDir, absTarget);
      console.log(C.green("   ✓ Arquivos mesclados\n"));
    } else {
      copyMerge(tmpDir, absTarget);
    }

    const n = empty ? 2 : 3;

    console.log(C.bold(`${n}. Instalando dependências...`));
    execSync("npm install --legacy-peer-deps", { stdio: "inherit", cwd: absTarget });
    console.log(C.green("   ✓ Dependências instaladas\n"));

    console.log(C.bold(`${n + 1}. Abrindo wizard de configuração no navegador...`));
    console.log(C.dim("   O setup será feito no browser. O servidor será iniciado automaticamente.\n"));

    // npm run setup starts the server + opens browser + waits for completion
    const child = spawn("npm", ["run", "setup"], {
      stdio: "inherit",
      cwd: absTarget,
      shell: true,
    });
    child.on("error", (err) => {
      console.error(C.yellow("Erro ao iniciar setup:"), err.message);
      process.exit(1);
    });
    child.on("exit", (code) => process.exit(code ?? 0));

  } catch (err) {
    if (err.status !== undefined) process.exit(err.status);
    console.error("\n" + C.yellow("Erro:"), err.message);
    process.exit(1);
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

main();
