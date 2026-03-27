import fs from "fs";
import path from "path";
import { loadConfig } from "@/lib/aiteam-config";
import { resolveAgentMdcPath, type DiscoveredAgent } from "./discovery";
import { parseAgentManifest } from "@/lib/bmad/parse-agents";

let _agentMapCache: Map<string, DiscoveredAgent> | null = null;

function getAgentMap(): Map<string, DiscoveredAgent> {
  if (_agentMapCache) return _agentMapCache;
  try {
    const agents = parseAgentManifest();
    if (agents.length === 0) return new Map(); // don't cache — allow retry
    const entries: [string, DiscoveredAgent][] = [];
    for (const a of agents) {
      const id = (a.name ?? "").trim();
      if (!id) continue;
      // If path is absent (BMAD v6+ CSV format), derive it from module + id
      const csvPath = a.path || `bmad/${a.module}/agents/${id}.md`;
      const mdcPath = resolveAgentMdcPath(csvPath);
      entries.push([id, { id, name: a.displayName, module: a.module, csvPath, mdcPath } satisfies DiscoveredAgent]);
    }
    if (entries.length === 0) return new Map(); // don't cache — allow retry
    _agentMapCache = new Map(entries);
  } catch {
    return new Map(); // don't cache on error — allow retry
  }
  return _agentMapCache ?? new Map();
}

/** Exposed for testing and config reloads — clears module cache. */
export function _resetAgentMapCache(): void {
  _agentMapCache = null;
}

export type MenuItemType = "workflow" | "validate-workflow" | "action";

export interface StructuredMenuItem {
  cmd: string;
  label: string;
  type: MenuItemType;
}

export interface AgentPersona {
  agentId: string;
  name: string;
  title: string;
  icon: string;
  role: string;
  identity: string;
  communicationStyle: string;
  principles: string;
  menuItems: string[];
  structuredMenu: StructuredMenuItem[];
}

export interface BmadModuleConfig {
  userName: string;
  communicationLanguage: string;
  documentOutputLanguage: string;
  projectName: string;
}

function extractXmlTag(content: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const match = content.match(regex);
  return match?.[1]?.trim() ?? "";
}

function extractXmlAttr(content: string, tag: string, attr: string): string {
  const regex = new RegExp(`<${tag}[^>]*${attr}="([^"]*)"`, "i");
  const match = content.match(regex);
  return match?.[1]?.trim() ?? "";
}

/**
 * Tries to read the agent MDC/MD file from multiple candidate paths.
 * Handles both BMAD v5 (.cursor/rules/bmad/…) and v6 (bmad/…) structures.
 */
function readAgentFile(absRoot: string, agent: DiscoveredAgent): string | null {
  const candidates = [
    path.join(absRoot, agent.mdcPath),
    path.join(absRoot, agent.csvPath),
    path.join(absRoot, agent.csvPath.replace(/\.md$/, ".mdc")),
    path.join(absRoot, agent.csvPath.replace(/\.mdc$/, ".md")),
  ];
  for (const p of candidates) {
    try {
      return fs.readFileSync(p, "utf-8");
    } catch { /* try next */ }
  }
  console.error(`[parse-persona] MDC not found for "${agent.id}" — tried: ${candidates.join(", ")}`);
  return null;
}

export function parseAgentPersona(agentId: string): AgentPersona | null {
  const map = getAgentMap();
  const agent = map.get(agentId);
  if (!agent) {
    console.error(`[parse-persona] agent "${agentId}" not found. Available keys: [${[...map.keys()].join(", ")}]`);
    return null;
  }

  const absRoot = path.resolve(loadConfig().bmadRoot);
  const content = readAgentFile(absRoot, agent);
  if (!content) return null;

  const persona: AgentPersona = {
    agentId,
    name: extractXmlAttr(content, "agent", "name") || agentId,
    title: extractXmlAttr(content, "agent", "title") || "Agent",
    icon: extractXmlAttr(content, "agent", "icon") || "🤖",
    role: extractXmlTag(content, "role"),
    identity: extractXmlTag(content, "identity"),
    communicationStyle: extractXmlTag(content, "communication_style"),
    principles: extractXmlTag(content, "principles"),
    menuItems: [],
    structuredMenu: [],
  };

  const menuMatch = content.match(/<menu>([\s\S]*?)<\/menu>/i);
  if (menuMatch) {
    const items = menuMatch[1].matchAll(
      /<item\s+cmd="([^"]*)"([^>]*)>([^<]*)<\/item>/gi
    );
    for (const m of items) {
      const cmd = m[1];
      const attrs = m[2];
      const label = m[3].trim();
      persona.menuItems.push(`${cmd} - ${label}`);

      let type: MenuItemType = "action";
      if (/\bworkflow\b/.test(attrs) && !/validate/.test(attrs)) type = "workflow";
      else if (/\bvalidate-workflow\b/.test(attrs)) type = "validate-workflow";

      persona.structuredMenu.push({ cmd, label, type });
    }
  }

  return persona;
}

export function parseModuleConfig(module: string): BmadModuleConfig {
  const appConfig = loadConfig();
  const bmadRoot = path.resolve(appConfig.bmadRoot, "bmad");
  const configPath = path.join(bmadRoot, module, "config.yaml");
  const defaults: BmadModuleConfig = {
    userName: "User",
    communicationLanguage: "pt-br",
    documentOutputLanguage: "pt-br",
    projectName: "4AITEAM-X",
  };

  try {
    const content = fs.readFileSync(configPath, "utf-8");
    const get = (key: string) => {
      const match = content.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
      return match?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? "";
    };

    return {
      // aiteam.config.json user/language/projectName take priority over BMAD yaml
      userName: appConfig.user || get("user_name") || defaults.userName,
      communicationLanguage:
        appConfig.language || get("communication_language") || defaults.communicationLanguage,
      documentOutputLanguage:
        get("document_output_language") || defaults.documentOutputLanguage,
      projectName: appConfig.projectName || get("project_name") || defaults.projectName,
    };
  } catch {
    return {
      userName: appConfig.user || defaults.userName,
      communicationLanguage: appConfig.language || defaults.communicationLanguage,
      documentOutputLanguage: defaults.documentOutputLanguage,
      projectName: appConfig.projectName || defaults.projectName,
    };
  }
}

export function getAllAgentMenus(): Record<string, StructuredMenuItem[]> {
  const map = getAgentMap();
  const result: Record<string, StructuredMenuItem[]> = {};
  for (const agentId of map.keys()) {
    const persona = parseAgentPersona(agentId);
    if (persona) result[agentId] = persona.structuredMenu;
  }
  return result;
}

export function getAgentMdcContent(agentId: string): string | null {
  const agent = getAgentMap().get(agentId);
  if (!agent) return null;

  const absRoot = path.resolve(loadConfig().bmadRoot);
  return readAgentFile(absRoot, agent);
}

export function buildSystemPrompt(
  persona: AgentPersona,
  config: BmadModuleConfig
): string {
  return `You are ${persona.name}, the ${persona.title} (${persona.icon}) of the BMAD framework.

## Your Role
${persona.role}

## Your Identity
${persona.identity}

## Communication Style
${persona.communicationStyle}

## Core Principles
${persona.principles}

## Context
- Project: ${config.projectName}
- User's name: ${config.userName}
- Communication language: ${config.communicationLanguage}

## Available Commands
${persona.menuItems.map((item) => `- ${item}`).join("\n")}

## Instructions
- Always respond in ${config.communicationLanguage}.
- Stay in character as ${persona.name}.
- Be concise but helpful. Keep responses under 3 paragraphs unless asked for detail.
- If the user asks to execute a workflow or command, describe what you would do, but do NOT attempt to modify files.
- Reference your available commands when relevant.`;
}
