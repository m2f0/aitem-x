import fs from "fs";
import path from "path";
import os from "os";
import type { BmadModule, Location } from "@/lib/types";
import { discoverBmad, type DiscoveryResult } from "@/lib/bmad/discovery";

export interface SetupDiscovery {
  bmadFound: boolean;
  bmadRoot: string;
  bmadVersion: string;
  agents: { id: string; displayName: string; module: BmadModule }[];
  agentsByModule: Partial<Record<BmadModule, number>>;
  cursorCliFound: boolean;
  cursorCliPath: string | null;
  configExists: boolean;
  existingConfig: Partial<{
    bmadRoot: string;
    projectName: string;
    user: string;
    language: string;
    locations: Record<string, Location>;
    setupComplete: boolean;
  }> | null;
  resolved: {
    bmadRoot: string;
    projectName: string;
    user: string;
    language: string;
    locations: Record<BmadModule, Location>;
    setupComplete: boolean;
  };
}

const VALID_MODULES: BmadModule[] = ["core", "bmm", "bmgd", "bmb"];

const DEFAULT_LOCATIONS: Record<BmadModule, Location> = {
  core: "conference",
  bmm: "office",
  bmgd: "kitchen",
  bmb: "workspace",
};

export function setupDiscovery(): SetupDiscovery {
  // 1. Lê config existente diretamente (sem loadConfig — evita cache de módulo)
  const configPath = path.resolve(process.cwd(), "aiteam.config.json");
  let configExists = false;
  let existingConfig: SetupDiscovery["existingConfig"] = null;
  try {
    const raw = fs.readFileSync(configPath, "utf-8");
    configExists = true; // file exists on disk
    try {
      existingConfig = JSON.parse(raw) as SetupDiscovery["existingConfig"];
    } catch {
      // config file exists but is malformed JSON — existingConfig stays null
    }
  } catch {
    // file does not exist
  }

  // 2. Determina bmadRoot e descobre BMAD
  const bmadRoot =
    existingConfig?.bmadRoot ??
    process.env.AITEAM_BMAD_ROOT ??
    "./";
  let discovery: DiscoveryResult;
  try {
    discovery = discoverBmad(bmadRoot);
  } catch {
    // filesystem error — treat as BMAD not found
    discovery = {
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
      issues: ["discoverBmad threw an unexpected error"],
    };
  }

  // 3. Filtra agentes para módulos válidos (narrowing string → BmadModule)
  const agents: { id: string; displayName: string; module: BmadModule }[] = discovery.agents
    .filter((a) => (VALID_MODULES as string[]).includes(a.module))
    .map((a) => ({ id: a.id, displayName: a.name, module: a.module as BmadModule }));

  // 4. Conta por módulo
  const agentsByModule: Partial<Record<BmadModule, number>> = {};
  for (const agent of agents) {
    agentsByModule[agent.module] = (agentsByModule[agent.module] ?? 0) + 1;
  }

  // 5. Resolve valores finais (existingConfig > bmad discovery > defaults)
  const resolved: SetupDiscovery["resolved"] = {
    bmadRoot,
    projectName:
      existingConfig?.projectName ||
      discovery.projectName ||
      path.basename(process.cwd()),
    user:
      existingConfig?.user ||
      discovery.user ||
      os.userInfo().username ||
      "user",
    language: existingConfig?.language || discovery.language || "pt-br",
    locations: {
      ...DEFAULT_LOCATIONS,
      ...(existingConfig?.locations as Record<BmadModule, Location> | undefined),
    },
    setupComplete: existingConfig?.setupComplete ?? false,
  };

  return {
    bmadFound: discovery.bmadFound,
    bmadRoot,
    bmadVersion: discovery.bmadVersion,
    agents,
    agentsByModule,
    cursorCliFound: discovery.cursorCliFound,
    cursorCliPath: discovery.cursorCliPath || null,
    configExists,
    existingConfig,
    resolved,
  };
}
