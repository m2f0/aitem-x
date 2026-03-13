import fs from "fs";
import path from "path";
import YAML from "yaml";
import type { BmadConfig } from "../types";

const BMAD_ROOT = path.resolve(process.cwd(), "bmad");
const CFG_ROOT = path.resolve(process.cwd(), "bmad/_cfg");

export function parseConfig(): BmadConfig {
  const corePath = path.join(BMAD_ROOT, "core/config.yaml");
  const bmmPath = path.join(BMAD_ROOT, "bmm/config.yaml");
  const manifestPath = path.join(CFG_ROOT, "manifest.yaml");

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
