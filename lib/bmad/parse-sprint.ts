import fs from "fs";
import path from "path";
import YAML from "yaml";
import type { SprintStatus } from "../types";

const DOCS_ROOT = path.resolve(process.cwd(), "docs");

export function parseSprintStatus(): SprintStatus {
  const filePath = path.join(DOCS_ROOT, "sprint-status.yaml");
  const content = fs.readFileSync(filePath, "utf-8");
  const parsed = YAML.parse(content);

  return {
    generated: parsed.generated ?? "",
    project: parsed.project ?? "",
    projectKey: parsed.project_key ?? "",
    trackingSystem: parsed.tracking_system ?? "file-system",
    storyLocation: parsed.story_location ?? "",
    developmentStatus: parsed.development_status ?? {},
  };
}

export function updateSprintStatus(
  storyKey: string,
  newStatus: string
): SprintStatus {
  const filePath = path.join(DOCS_ROOT, "sprint-status.yaml");
  const content = fs.readFileSync(filePath, "utf-8");
  const parsed = YAML.parse(content);

  if (parsed.development_status && storyKey in parsed.development_status) {
    parsed.development_status[storyKey] = newStatus;
  }

  const doc = new YAML.Document(parsed);
  doc.commentBefore =
    ` generated: ${parsed.generated}\n` +
    ` project: ${parsed.project}\n` +
    ` project_key: ${parsed.project_key}\n` +
    ` tracking_system: ${parsed.tracking_system}\n` +
    ` story_location: ${parsed.story_location}`;

  fs.writeFileSync(filePath, YAML.stringify(parsed), "utf-8");

  return parseSprintStatus();
}
