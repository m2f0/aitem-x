import fs from "fs";
import path from "path";
import os from "os";
import YAML from "yaml";

export type DiscoveredAgent = {
  id: string;        // e.g. "bmad-master"
  name: string;      // display name from CSV
  module: string;    // e.g. "core"
  csvPath: string;   // raw path from CSV: "bmad/core/agents/bmad-master.md"
  mdcPath: string;   // derived: ".cursor/rules/bmad/core/agents/bmad-master.mdc"
};

export type DiscoveryResult = {
  bmadFound: boolean;
  bmadVersion: string;
  agents: DiscoveredAgent[];
  modules: string[];
  cursorCliFound: boolean;
  cursorCliPath: string;
  cursorCliIndexPath: string;
  projectName: string;
  user: string;
  language: string;
  issues: string[];
};

/**
 * Pure function: derives the .mdc path from a CSV agent path.
 * "bmad/core/agents/bmad-master.md" → ".cursor/rules/bmad/core/agents/bmad-master.mdc"
 */
export function resolveAgentMdcPath(csvPath: string): string {
  return csvPath
    .replace(/^bmad\//, ".cursor/rules/bmad/")
    .replace(/\.md$/, ".mdc");
}

function resolveLatestVersionDir(baseDir: string): string | null {
  try {
    const versionsDir = path.join(baseDir, "versions");
    const dirs = fs
      .readdirSync(versionsDir)
      .filter((d) => /^\d{4}\.\d{1,2}\.\d{1,2}-[a-zA-Z0-9-]+$/.test(d))
      .sort((a, b) => {
        const toNum = (s: string) => {
          const parts = s.split("-")[0].split(".");
          return parseInt(
            parts[0] + parts[1].padStart(2, "0") + parts[2].padStart(2, "0")
          );
        };
        return toNum(b) - toNum(a);
      });
    return dirs.length > 0 ? path.join(versionsDir, dirs[0]) : null;
  } catch {
    return null;
  }
}

function getCandidateBaseDirs(): string[] {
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

function detectCursorCli(): {
  found: boolean;
  nodePath: string;
  indexPath: string;
} {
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

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

/**
 * Scan a BMAD installation rooted at `root`.
 * Returns full discovery result including agents, modules, Cursor CLI, and project info.
 */
export function discoverBmad(root: string): DiscoveryResult {
  const absRoot = path.resolve(root);
  const issues: string[] = [];

  const manifestPath = path.join(absRoot, "bmad/_cfg/manifest.yaml");
  if (!fs.existsSync(manifestPath)) {
    return {
      bmadFound: false,
      bmadVersion: "",
      agents: [],
      modules: [],
      cursorCliFound: false,
      cursorCliPath: "",
      cursorCliIndexPath: "",
      projectName: "",
      user: "",
      language: "pt-br",
      issues: [`manifest.yaml not found at ${manifestPath}`],
    };
  }

  let bmadVersion = "";
  let modules: string[] = [];
  try {
    const manifest = YAML.parse(fs.readFileSync(manifestPath, "utf-8")) as {
      installation?: { version?: string };
      modules?: string[];
    };
    bmadVersion = manifest?.installation?.version ?? "";
    modules = manifest?.modules ?? [];
  } catch (e) {
    issues.push(`Failed to parse manifest.yaml: ${String(e)}`);
  }

  // Parse agent-manifest.csv dynamically — no hardcoded agent IDs
  const csvPath = path.join(absRoot, "bmad/_cfg/agent-manifest.csv");
  const agents: DiscoveredAgent[] = [];
  try {
    const content = fs.readFileSync(csvPath, "utf-8");
    const lines = content.split("\n").filter((l) => l.trim());
    const headers = parseCSVLine(lines[0]);
    const nameIdx = headers.indexOf("name");
    const displayNameIdx = headers.indexOf("displayName");
    const moduleIdx = headers.indexOf("module");
    const pathIdx = headers.indexOf("path");

    for (const line of lines.slice(1)) {
      const values = parseCSVLine(line);
      const agentId = values[nameIdx]?.trim() ?? "";
      if (!agentId) continue;

      const csvAgentPath = values[pathIdx]?.trim() ?? "";
      agents.push({
        id: agentId,
        name: values[displayNameIdx]?.trim() ?? agentId,
        module: values[moduleIdx]?.trim() ?? "",
        csvPath: csvAgentPath,
        mdcPath: resolveAgentMdcPath(csvAgentPath),
      });
    }
  } catch (e) {
    issues.push(`Failed to parse agent-manifest.csv: ${String(e)}`);
  }

  // Read user and language from core config
  let user = "";
  let language = "pt-br";
  try {
    const coreConfigPath = path.join(absRoot, "bmad/core/config.yaml");
    const coreContent = fs.readFileSync(coreConfigPath, "utf-8");
    const getVal = (key: string) => {
      const match = coreContent.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
      return match?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? "";
    };
    user = getVal("user_name");
    language = getVal("communication_language") || "pt-br";
  } catch (e) {
    issues.push(`Failed to read core config.yaml: ${String(e)}`);
  }

  // Read project name from first non-core module config
  let projectName = "";
  for (const mod of modules.filter((m) => m !== "core")) {
    try {
      const modConfigPath = path.join(absRoot, `bmad/${mod}/config.yaml`);
      const modContent = fs.readFileSync(modConfigPath, "utf-8");
      const match = modContent.match(/^project_name:\s*(.+)$/m);
      if (match) {
        projectName = match[1].trim().replace(/^['"]|['"]$/g, "");
        break;
      }
    } catch {
      // skip missing module configs — not all modules need config.yaml
    }
  }

  const cursor = detectCursorCli();

  return {
    bmadFound: true,
    bmadVersion,
    agents,
    modules,
    cursorCliFound: cursor.found,
    cursorCliPath: cursor.nodePath,
    cursorCliIndexPath: cursor.indexPath,
    projectName,
    user,
    language,
    issues,
  };
}
