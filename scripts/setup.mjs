#!/usr/bin/env node
/**
 * AITEAM-X Setup Wizard
 * Run with: node scripts/setup.mjs  (or npm run setup)
 *
 * Guides through 6 steps:
 * 1. Check existing config
 * 2. Discover BMAD installation
 * 3. Check Cursor CLI
 * 4. Confirm project info (projectName, user, language)
 * 5. Assign module locations
 * 6. Create memory files + write config
 */

import readline from "readline/promises";
import fs from "fs";
import path from "path";
import os from "os";
import { stdin as input, stdout as output } from "process";
import YAML from "yaml";

// ── Colours ──────────────────────────────────────────────────────
const C = {
  green:  (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red:    (s) => `\x1b[31m${s}\x1b[0m`,
  cyan:   (s) => `\x1b[36m${s}\x1b[0m`,
  bold:   (s) => `\x1b[1m${s}\x1b[0m`,
  dim:    (s) => `\x1b[2m${s}\x1b[0m`,
};

const CONFIG_PATH = path.resolve(process.cwd(), "aiteam.config.json");
const MEMORY_DIR  = path.resolve(process.cwd(), ".memory");

// ── Discovery helpers (plain JS, no TS imports) ───────────────────

function parseCSVLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (const char of line) {
    if (char === '"') { inQuotes = !inQuotes; }
    else if (char === "," && !inQuotes) { result.push(current); current = ""; }
    else { current += char; }
  }
  result.push(current);
  return result;
}

function discoverBmad(root) {
  const absRoot = path.resolve(root);
  const manifestPath = path.join(absRoot, "bmad/_cfg/manifest.yaml");

  if (!fs.existsSync(manifestPath)) {
    return { bmadFound: false };
  }

  let bmadVersion = "";
  let modules = [];
  try {
    const manifest = YAML.parse(fs.readFileSync(manifestPath, "utf-8"));
    bmadVersion = manifest?.installation?.version ?? "";
    modules = manifest?.modules ?? [];
  } catch { /* ignore */ }

  const agents = [];
  try {
    const csvPath = path.join(absRoot, "bmad/_cfg/agent-manifest.csv");
    const content = fs.readFileSync(csvPath, "utf-8");
    const lines = content.split("\n").filter((l) => l.trim());
    const headers = parseCSVLine(lines[0]);
    const nameIdx    = headers.indexOf("name");
    const moduleIdx  = headers.indexOf("module");
    const pathIdx    = headers.indexOf("path");
    for (const line of lines.slice(1)) {
      const values = parseCSVLine(line);
      const id = values[nameIdx]?.trim() ?? "";
      if (id) agents.push({ id, module: values[moduleIdx]?.trim() ?? "", csvPath: values[pathIdx]?.trim() ?? "" });
    }
  } catch { /* ignore */ }

  let user = "", language = "pt-br", projectName = "";
  try {
    const coreContent = fs.readFileSync(path.join(absRoot, "bmad/core/config.yaml"), "utf-8");
    const getVal = (key) => {
      const m = coreContent.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
      return m?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? "";
    };
    user     = getVal("user_name");
    language = getVal("communication_language") || "pt-br";
  } catch { /* ignore */ }

  for (const mod of modules.filter((m) => m !== "core")) {
    try {
      const modContent = fs.readFileSync(path.join(absRoot, `bmad/${mod}/config.yaml`), "utf-8");
      const m = modContent.match(/^project_name:\s*(.+)$/m);
      if (m) { projectName = m[1].trim().replace(/^['"]|['"]$/g, ""); break; }
    } catch { /* ignore */ }
  }

  return { bmadFound: true, bmadVersion, modules, agents, user, language, projectName };
}

function getCandidateBaseDirs() {
  const home = os.homedir();
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA ?? path.join(home, "AppData", "Local");
    return [
      path.join(localAppData, "cursor-agent"),
      path.join(home, ".cursor-agent"),
    ];
  }
  return [
    path.join(home, ".local", "share", "cursor-agent"),
    path.join(home, ".cursor-agent"),
  ];
}

function resolveLatestVersionDir(baseDir) {
  const versionsDir = path.join(baseDir, "versions");
  try {
    const dirs = fs.readdirSync(versionsDir)
      .filter((d) => /^\d{4}\.\d{1,2}\.\d{1,2}-[a-zA-Z0-9-]+$/.test(d))
      .sort((a, b) => {
        const toNum = (s) => { const p = s.split("-")[0].split("."); return parseInt(p[0] + p[1].padStart(2,"0") + p[2].padStart(2,"0")); };
        return toNum(b) - toNum(a);
      });
    return dirs.length > 0 ? path.join(versionsDir, dirs[0]) : null;
  } catch { return null; }
}

function detectCursorCli() {
  const nodeBin = process.platform === "win32" ? "node.exe" : "node";

  for (const baseDir of getCandidateBaseDirs()) {
    const versionDir = resolveLatestVersionDir(baseDir);
    const dirToUse = versionDir ?? baseDir;
    const nodePath = path.join(dirToUse, nodeBin);
    const indexPath = path.join(dirToUse, "index.js");
    if (fs.existsSync(nodePath) && fs.existsSync(indexPath)) {
      return { found: true, nodePath, indexPath };
    }
  }

  return { found: false, nodePath: "", indexPath: "" };
}

// ── Wizard ────────────────────────────────────────────────────────

const LOCATION_OPTIONS = ["conference", "office", "kitchen", "workspace"];

const MODULE_DEFAULT_LOCATIONS = {
  core:  "conference",
  bmm:   "office",
  bmgd:  "kitchen",
  bmb:   "workspace",
};

function checkNotRoot() {
  if (process.platform === "win32") return;
  if (process.getuid?.() !== 0) return;

  console.log("\n" + C.bold(C.yellow("⚠  NÃO execute o setup como root/sudo!")));
  console.log(C.yellow("  Arquivos criados como root causam erros de permissão.\n"));
  console.log("  " + C.bold("Use sem sudo:"));
  console.log("  " + C.cyan("npm run setup") + "\n");
  process.exit(1);
}

async function main() {
  checkNotRoot();

  const rl = readline.createInterface({ input, output });
  const ask = (q) => rl.question(q);

  console.log("\n" + C.bold(C.cyan("╔══════════════════════════════╗")));
  console.log(C.bold(C.cyan("║  AITEAM-X — Wizard de Setup  ║")));
  console.log(C.bold(C.cyan("╚══════════════════════════════╝")) + "\n");

  // ── Step 1: Check existing config ──────────────────────────────
  if (fs.existsSync(CONFIG_PATH)) {
    const ans = await ask(C.yellow("Config existente encontrada. Reconfigurar? [s/N]: "));
    if (ans.trim().toLowerCase() !== "s") {
      console.log(C.green("\nSetup cancelado. Config atual mantida."));
      rl.close();
      return;
    }
  }

  // ── Step 2: Discover BMAD ──────────────────────────────────────
  console.log("\n" + C.bold("Passo 2: Buscando instalação BMAD..."));
  let bmadRoot = "./";
  let discovery = discoverBmad(bmadRoot);

  if (!discovery.bmadFound) {
    console.log(C.yellow(`  BMAD não encontrado em ${path.resolve(bmadRoot)}.`));
    let attempts = 0;
    while (!discovery.bmadFound && attempts < 3) {
      const provided = await ask("  Informe o caminho para a raiz do projeto BMAD: ");
      bmadRoot = provided.trim();
      discovery = discoverBmad(bmadRoot);
      if (!discovery.bmadFound) {
        console.log(C.red("  ✗ BMAD não encontrado nesse caminho. Tente novamente."));
      }
      attempts++;
    }
    if (!discovery.bmadFound) {
      console.log(C.red("\nNão foi possível localizar o BMAD. Abortando."));
      console.log(C.dim("  Dica: defina AITEAM_BMAD_ROOT no .env.local para instâncias externas."));
      rl.close();
      return;
    }
    console.log(C.dim("  Dica: defina AITEAM_BMAD_ROOT no .env.local para não precisar informar o caminho novamente."));
  }

  console.log(C.green(`  ✓ BMAD v${discovery.bmadVersion} encontrado — ${discovery.agents.length} agentes, ${discovery.modules.length} módulos`));

  // ── Step 3: Check Cursor CLI ───────────────────────────────────
  console.log("\n" + C.bold("Passo 3: Verificando Cursor Agent CLI..."));
  const cursor = detectCursorCli();
  if (cursor.found) {
    console.log(C.green(`  ✓ Cursor CLI encontrado em ${cursor.nodePath}`));
    console.log(C.dim("    Modos disponíveis: CLI direto (--model), ACP (Agent Client Protocol)"));
    console.log(C.dim("    Para autenticar ACP: agent login"));
  } else {
    console.log(C.yellow("  ⚠ Cursor Agent CLI não encontrado."));
    console.log(C.dim("    Instale o Cursor (cursor.com) e abra o projeto ao menos uma vez para gerar o CLI."));
    console.log(C.dim("    O CLI é necessário tanto para uso direto quanto para Cursor ACP."));
    console.log(C.dim("    Você pode continuar o setup e instalar o Cursor depois."));
  }

  // ── Step 4: Confirm project info ──────────────────────────────
  console.log("\n" + C.bold("Passo 4: Informações do projeto"));

  let projectName = discovery.projectName || "";
  let user        = discovery.user || "";
  let language    = discovery.language || "pt-br";

  const pn = await ask(`  Nome do projeto [${projectName || "AITEAM-X"}]: `);
  if (pn.trim()) projectName = pn.trim();
  if (!projectName) projectName = "AITEAM-X";

  const un = await ask(`  Seu nome [${user || "User"}]: `);
  if (un.trim()) user = un.trim();
  if (!user) user = "User";

  const lg = await ask(`  Idioma de comunicação [${language}]: `);
  if (lg.trim()) language = lg.trim();

  // ── Step 5: Assign module locations ───────────────────────────
  console.log("\n" + C.bold("Passo 5: Localização dos módulos"));
  console.log(C.dim("  Defina em qual sala cada módulo de agentes será exibido."));
  console.log(C.dim("  Salas disponíveis: conference, office, kitchen, workspace\n"));

  const locations = {};
  const agentsByModule = {};
  for (const agent of discovery.agents) {
    agentsByModule[agent.module] = (agentsByModule[agent.module] ?? 0) + 1;
  }

  for (const mod of discovery.modules) {
    const count = agentsByModule[mod] ?? 0;
    const defaultLoc = MODULE_DEFAULT_LOCATIONS[mod] ?? "workspace";
    const ans = await ask(`  Módulo "${C.cyan(mod)}" (${count} agentes) → ${C.yellow(defaultLoc)} [S/n]: `);
    if (ans.trim().toLowerCase() === "n") {
      let loc = "";
      while (!LOCATION_OPTIONS.includes(loc)) {
        loc = (await ask(`    Escolha (${LOCATION_OPTIONS.join(" / ")}): `)).trim().toLowerCase();
        if (!LOCATION_OPTIONS.includes(loc)) console.log(C.red(`    Inválido. Opções: ${LOCATION_OPTIONS.join(", ")}`));
      }
      locations[mod] = loc;
    } else {
      locations[mod] = defaultLoc;
    }
  }

  // ── Step 6: Create memory files + write config ─────────────────
  console.log("\n" + C.bold("Passo 6: Criando arquivos de memória e salvando config..."));

  // Ensure .memory dir exists
  if (!fs.existsSync(MEMORY_DIR)) {
    fs.mkdirSync(MEMORY_DIR, { recursive: true });
  }

  // Create .memory/_project.md if not exists
  const projectMemPath = path.join(MEMORY_DIR, "_project.md");
  if (!fs.existsSync(projectMemPath)) {
    fs.writeFileSync(projectMemPath, `# ${projectName}\n\nContexto compartilhado do projeto para todos os agentes AITEAM-X.\n`, "utf-8");
    console.log(C.green("  ✓ .memory/_project.md criado"));
  } else {
    console.log(C.dim("  · .memory/_project.md já existe, mantido"));
  }

  // Create .memory/{agent-id}.md for each discovered agent
  let created = 0, skipped = 0;
  for (const agent of discovery.agents) {
    const memPath = path.join(MEMORY_DIR, `${agent.id}.md`);
    if (!fs.existsSync(memPath)) {
      fs.writeFileSync(memPath, `# ${agent.id}\n\nBanco de memória para o agente ${agent.id}.\n\n## Decisões\n\n## Aprendizados\n\n## Contexto\n`, "utf-8");
      created++;
    } else {
      skipped++;
    }
  }
  if (created > 0) console.log(C.green(`  ✓ ${created} arquivos de memória de agente criados`));
  if (skipped > 0) console.log(C.dim(`  · ${skipped} arquivos de memória já existentes, mantidos`));

  // Write aiteam.config.json
  const config = {
    bmadRoot,
    locations,
    projectName,
    user,
    language,
    setupComplete: true,
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), "utf-8");
  console.log(C.green("  ✓ aiteam.config.json salvo"));

  // ── Summary ────────────────────────────────────────────────────
  console.log("\n" + C.bold(C.green("══════════════════════════════")));
  console.log(C.bold(C.green("  Setup concluído com sucesso!")));
  console.log(C.bold(C.green("══════════════════════════════")));
  console.log(`\n  Projeto:  ${C.cyan(projectName)}`);
  console.log(`  Usuário:  ${C.cyan(user)}`);
  console.log(`  BMAD:     ${C.cyan(path.resolve(bmadRoot))} (v${discovery.bmadVersion})`);
  console.log(`  Agentes:  ${C.cyan(String(discovery.agents.length))}`);
  console.log(`  Cursor:   ${cursor.found ? C.green("✓ encontrado") : C.yellow("⚠ não encontrado (instale depois)")}`);
  console.log("\n  Inicie o servidor com: " + C.cyan("npm run aiteam") + "\n");

  rl.close();
}

main().catch((err) => {
  console.error("\n" + C.red("Erro no setup:"), err);
  process.exit(1);
});
