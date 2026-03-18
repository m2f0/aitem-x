import fs from "fs";
import path from "path";
import { loadConfig } from "@/lib/aiteam-config";
import { discoverBmad } from "@/lib/bmad/discovery";

export type HealthIssue = {
  level: "error" | "warn";
  message: string;
  action: string;
};

export type HealthReport = {
  setupComplete: boolean;
  bmad: { found: boolean; root: string; version: string; agentCount: number };
  cursorCli: { found: boolean; path: string };
  config: { exists: boolean };
  issues: HealthIssue[];
};

/**
 * Run on each request to the root route.
 * Checks BMAD discovery, Cursor CLI, and config presence.
 * setupComplete is true only when all required components are healthy.
 */
export async function checkHealth(): Promise<HealthReport> {
  const config = loadConfig();
  const discovery = discoverBmad(config.bmadRoot);

  const configPath = path.resolve(process.cwd(), "aiteam.config.json");
  const configExists = fs.existsSync(configPath);

  const issues: HealthIssue[] = [];

  if (!discovery.bmadFound) {
    issues.push({
      level: "error",
      message: `BMAD não encontrado em ${config.bmadRoot}`,
      action: "Execute npm run setup",
    });
  }

  if (!discovery.cursorCliFound) {
    issues.push({
      level: "error",
      message: "Cursor Agent CLI não encontrado",
      action: "Instale o Cursor e abra o projeto pelo menos uma vez",
    });
  }

  if (!configExists) {
    issues.push({
      level: "warn",
      message: "aiteam.config.json ausente, usando defaults",
      action: "Execute npm run setup para personalizar",
    });
  }

  const setupComplete =
    configExists &&
    config.setupComplete &&
    discovery.bmadFound &&
    discovery.agents.length > 0;

  return {
    setupComplete,
    bmad: {
      found: discovery.bmadFound,
      root: config.bmadRoot,
      version: discovery.bmadVersion,
      agentCount: discovery.agents.length,
    },
    cursorCli: {
      found: discovery.cursorCliFound,
      path: discovery.cursorCliPath,
    },
    config: { exists: configExists },
    issues,
  };
}
