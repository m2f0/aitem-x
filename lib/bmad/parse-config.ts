import fs from "fs";
import path from "path";
import YAML from "yaml";
import type { BmadConfig } from "../types";
import { loadConfig } from "@/lib/aiteam-config";

function getBmadRoot(): string {
  return path.resolve(loadConfig().bmadRoot, "bmad");
}

function getCfgRoot(): string {
  return path.resolve(loadConfig().bmadRoot, "bmad/_cfg");
}

export function parseConfig(): BmadConfig {
  const bmadRoot = getBmadRoot();
  const cfgRoot = getCfgRoot();

  const corePath = path.join(bmadRoot, "core/config.yaml");
  const bmmPath = path.join(bmadRoot, "bmm/config.yaml");
  const manifestPath = path.join(cfgRoot, "manifest.yaml");

  const core = YAML.parse(fs.readFileSync(corePath, "utf-8"));
  const bmm = YAML.parse(fs.readFileSync(bmmPath, "utf-8"));
  const manifest = YAML.parse(fs.readFileSync(manifestPath, "utf-8"));

  return {
    userName: core.user_name ?? "",
    communicationLanguage: core.communication_language ?? "pt-br",
    documentOutputLanguage: core.document_output_language ?? "pt-br",
    outputFolder: core.output_folder ?? "",
    projectName: bmm.project_name ?? "",
    version: manifest?.installation?.version ?? "",
  };
}
