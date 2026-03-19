import fs from "fs";
import path from "path";
import type { BmadAgent, BmadModule } from "../types";
import { loadConfig } from "@/lib/aiteam-config";

function getCfgRoot(): string {
  return path.resolve(loadConfig().bmadRoot, "bmad/_cfg");
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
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

export function parseAgentManifest(): BmadAgent[] {
  const filePath = path.join(getCfgRoot(), "agent-manifest.csv");
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.split("\n").filter((l) => l.trim());

  const headers = parseCSVLine(lines[0]);

  return lines.slice(1).map((line) => {
    const values = parseCSVLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = values[i] ?? "";
    });

    return {
      name: row.name,
      displayName: row.displayName,
      title: row.title,
      icon: row.icon,
      role: row.role,
      identity: row.identity,
      communicationStyle: row.communicationStyle,
      principles: row.principles,
      module: row.module as BmadModule,
      path: row.path,
    };
  });
}
