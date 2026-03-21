#!/usr/bin/env node
/**
 * AITEAM-X CLI — Instalação simplificada via npx
 *
 * Uso:
 *   npx aiteam-x@latest           → instala no diretório atual
 *   npx aiteam-x@latest meu-projeto → cria em meu-projeto/
 *
 * Fluxo: degit (baixa template) → mescla arquivos → npm install → npm run setup → npm run dev
 */

import { execSync, spawn } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";
import readline from "readline";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = "INOSX/AITeam";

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
    dependencies:    { ...(tpl.dependencies    ?? {}), ...(cur.dependencies    ?? {}) },
    devDependencies: { ...(tpl.devDependencies ?? {}), ...(cur.devDependencies ?? {}) },
    scripts:         { ...(tpl.scripts         ?? {}), ...(cur.scripts         ?? {}) },
  };
  if (tpl.bin && !cur.bin) merged.bin = tpl.bin;
  fs.writeFileSync(targetPath, JSON.stringify(merged, null, 2) + "\n", "utf-8");
  console.log(C.dim("     package.json mesclado (deps + scripts adicionados)"));
}

// Directories that are AITeam's internal code and should always be updated.
// User customizations live in public/, bmad/, .memory/ — those are preserved.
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
      // Force overwrite inside AITeam's internal directories
      copyMerge(srcPath, destPath, forceOverwrite || ALWAYS_UPDATE_DIRS.has(entry.name));
    } else if (entry.name === "package.json" && fs.existsSync(destPath)) {
      mergePackageJson(srcPath, destPath);
    } else if (entry.name === "tsconfig.json" && fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(C.dim("     tsconfig.json atualizado (necessário para o Next.js)"));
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

function checkNotRoot() {
  if (process.platform === "win32") return;
  if (process.getuid?.() !== 0) return;

  console.log("\n" + C.bold(C.yellow("╔══════════════════════════════════════════════════╗")));
  console.log(C.bold(C.yellow("║  ⚠  NÃO execute este comando com sudo!           ║")));
  console.log(C.bold(C.yellow("╚══════════════════════════════════════════════════╝")) + "\n");
  console.log(C.yellow("  Rodar como root faz com que todos os arquivos criados"));
  console.log(C.yellow("  pertençam ao root, causando erros de permissão depois.\n"));
  console.log("  " + C.bold("Use sem sudo:"));
  console.log("  " + C.cyan("npx aiteam-x@latest") + "\n");

  const realUser = process.env.SUDO_USER;
  if (realUser) {
    console.log("  " + C.dim(`(detectado: sudo de ${realUser})`));
    console.log("  " + C.dim("Se precisar de permissão para instalar globalmente:"));
    console.log("  " + C.dim("npm config set prefix ~/.npm-global\n"));
  }

  process.exit(1);
}

async function main() {
  checkNotRoot();

  const targetDir = process.argv[2] || ".";
  const cwd       = process.cwd();
  const absTarget = path.resolve(cwd, targetDir);

  console.log("\n" + C.bold(C.cyan("╔══════════════════════════════════╗")));
  console.log(C.bold(C.cyan("║  AITEAM-X — Instalação rápida    ║")));
  console.log(C.bold(C.cyan("╚══════════════════════════════════╝")) + "\n");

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
    const answer = await ask("  Instalar AITEAM-X aqui? (s/N) ");
    if (answer !== "s" && answer !== "sim") {
      console.log(C.dim("\n  Instalação cancelada.\n"));
      process.exit(0);
    }
    console.log();
  }

  fs.mkdirSync(absTarget, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aiteam-x-"));

  try {
    console.log(C.bold("1. Baixando template AITEAM-X..."));
    execSync(`npx degit@latest ${REPO} "${tmpDir}" --force`, { stdio: "inherit", cwd });
    console.log(C.green("   ✓ Template baixado\n"));

    if (!empty) {
      console.log(C.bold("2. Mesclando arquivos (existentes preservados)..."));
      copyMerge(tmpDir, absTarget);
      console.log(C.green("   ✓ Arquivos mesclados\n"));
    } else {
      copyMerge(tmpDir, absTarget);
    }

    const n = empty ? 2 : 3;

    console.log(C.bold(`${n}. Instalando dependências...`));
    execSync("npm install --legacy-peer-deps", { stdio: "inherit", cwd: absTarget });
    console.log(C.green("   ✓ Dependências instaladas\n"));

    console.log(C.bold(`${n + 1}. Executando wizard de configuração...`));
    execSync("npm run setup", { stdio: "inherit", cwd: absTarget });
    console.log(C.green("   ✓ Configuração concluída\n"));

    console.log(C.bold(`${n + 2}. Iniciando servidor de desenvolvimento...`));
    console.log(C.dim("   Acesse http://localhost:3000 quando estiver pronto.\n"));

    const child = spawn("npm", ["run", "aiteam"], {
      stdio: "inherit",
      cwd: absTarget,
      shell: true,
    });
    child.on("error", (err) => {
      console.error(C.yellow("Erro ao iniciar servidor:"), err.message);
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
