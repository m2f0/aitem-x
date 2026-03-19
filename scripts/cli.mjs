#!/usr/bin/env node
/**
 * AITEAM-X CLI — Instalação simplificada via npx
 *
 * Uso:
 *   npx aiteam-x@latest           → cria no diretório atual
 *   npx aiteam-x@latest meu-projeto → cria em meu-projeto/
 *
 * Fluxo: degit (baixa template) → npm install → npm run setup → npm run dev
 */

import { execSync, spawn } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = "INOSX/AITeam";

const C = {
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};

function isDirEmpty(dir) {
  if (!fs.existsSync(dir)) return true;
  const entries = fs.readdirSync(dir);
  return entries.length === 0;
}

function main() {
  const targetDir = process.argv[2] || ".";
  const cwd = process.cwd();
  const absTarget = path.resolve(cwd, targetDir);

  console.log("\n" + C.bold(C.cyan("╔══════════════════════════════════╗")));
  console.log(C.bold(C.cyan("║  AITEAM-X — Instalação rápida       ║")));
  console.log(C.bold(C.cyan("╚══════════════════════════════════╝")) + "\n");

  // Se diretório atual, verificar se está vazio
  if (targetDir === "." && !isDirEmpty(cwd)) {
    console.log(C.yellow("  O diretório atual não está vazio."));
    console.log(C.dim("  Use: npx aiteam-x@latest nome-do-projeto"));
    console.log(C.dim("  Ou crie uma pasta vazia e execute o comando dentro dela.\n"));
    process.exit(1);
  }

  if (targetDir !== "." && fs.existsSync(absTarget) && !isDirEmpty(absTarget)) {
    console.log(C.yellow(`  O diretório "${targetDir}" já existe e não está vazio.\n`));
    process.exit(1);
  }

  try {
    // 1. Baixar template via degit
    console.log(C.bold("1. Baixando template AITEAM-X..."));
    execSync(`npx degit@latest ${REPO} ${targetDir}`, {
      stdio: "inherit",
      cwd,
    });
    console.log(C.green("   ✓ Template baixado\n"));

    // 2. npm install
    console.log(C.bold("2. Instalando dependências..."));
    execSync("npm install", {
      stdio: "inherit",
      cwd: absTarget,
    });
    console.log(C.green("   ✓ Dependências instaladas\n"));

    // 3. npm run setup
    console.log(C.bold("3. Executando wizard de configuração..."));
    execSync("npm run setup", {
      stdio: "inherit",
      cwd: absTarget,
    });
    console.log(C.green("   ✓ Configuração concluída\n"));

    // 4. Iniciar servidor
    console.log(C.bold("4. Iniciando servidor de desenvolvimento..."));
    console.log(C.dim("   Acesse http://localhost:3000 quando estiver pronto.\n"));

    const child = spawn("npm", ["run", "dev"], {
      stdio: "inherit",
      cwd: absTarget,
      shell: true,
    });

    child.on("error", (err) => {
      console.error(C.yellow("Erro ao iniciar:"), err);
      process.exit(1);
    });

    child.on("exit", (code) => {
      process.exit(code ?? 0);
    });
  } catch (err) {
    if (err.status !== undefined) process.exit(err.status);
    console.error("\n" + C.yellow("Erro:"), err.message);
    process.exit(1);
  }
}

main();
