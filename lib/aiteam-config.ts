import fs from "fs";
import path from "path";

export type AiteamConfig = {
  bmadRoot: string;
  locations: Record<string, "conference" | "office" | "kitchen" | "workspace">;
  projectName: string;
  user: string;
  language: string;
  setupComplete: boolean;
};

const DEFAULT_LOCATIONS: AiteamConfig["locations"] = {
  core: "conference",
  bmm: "office",
  bmgd: "kitchen",
  bmb: "workspace",
};

const DEFAULTS: AiteamConfig = {
  bmadRoot: "./",
  locations: DEFAULT_LOCATIONS,
  projectName: "",
  user: "",
  language: "pt-br",
  setupComplete: false,
};

let _cache: AiteamConfig | null = null;

/**
 * Load 4AITEAM-X config with priority:
 * 1. AITEAM_BMAD_ROOT env var (overrides bmadRoot only)
 * 2. aiteam.config.json at project root
 * 3. Hardcoded defaults
 *
 * Synchronous, module-level cached (safe for server components).
 * Cache is invalidated only by process restart or saveConfig().
 */
export function loadConfig(): AiteamConfig {
  if (_cache) return _cache;

  let fileConfig: Partial<AiteamConfig> = {};
  const configPath = path.resolve(process.cwd(), "aiteam.config.json");
  try {
    const raw = fs.readFileSync(configPath, "utf-8");
    fileConfig = JSON.parse(raw) as Partial<AiteamConfig>;
  } catch {
    // missing config is fine — use defaults
  }

  const envBmadRoot = process.env.AITEAM_BMAD_ROOT;

  _cache = {
    ...DEFAULTS,
    ...fileConfig,
    bmadRoot: envBmadRoot ?? fileConfig.bmadRoot ?? DEFAULTS.bmadRoot,
    locations: {
      ...DEFAULTS.locations,
      ...(fileConfig.locations ?? {}),
    },
  };

  return _cache;
}

/**
 * Persist config to aiteam.config.json and clear module cache.
 * Called only by scripts/setup.mjs — never during a running server.
 */
export function saveConfig(config: AiteamConfig): void {
  const configPath = path.resolve(process.cwd(), "aiteam.config.json");
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), "utf-8");
  _cache = null;
}

/** Exposed for testing only — clears module cache. */
export function _resetConfigCache(): void {
  _cache = null;
}
