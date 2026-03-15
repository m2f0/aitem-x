import fs from "fs";
import path from "path";

const BMAD_RULES_ROOT = path.join(
  process.cwd(),
  ".cursor",
  "rules",
  "bmad"
);

const BMAD_CONFIG_ROOT = path.join(process.cwd(), "bmad");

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
}

export interface BmadModuleConfig {
  userName: string;
  communicationLanguage: string;
  documentOutputLanguage: string;
  projectName: string;
}

const AGENT_FILE_MAP: Record<string, { file: string; module: string }> = {
  "bmad-master": { file: "bmad-master.mdc", module: "core" },
  analyst: { file: "analyst.mdc", module: "bmm" },
  architect: { file: "architect.mdc", module: "bmm" },
  dev: { file: "dev.mdc", module: "bmm" },
  pm: { file: "pm.mdc", module: "bmm" },
  sm: { file: "sm.mdc", module: "bmm" },
  tea: { file: "tea.mdc", module: "bmm" },
  "tech-writer": { file: "tech-writer.mdc", module: "bmm" },
  "ux-designer": { file: "ux-designer.mdc", module: "bmm" },
  "bmad-builder": { file: "bmad-builder.mdc", module: "bmb" },
  "game-architect": { file: "game-architect.mdc", module: "bmgd" },
  "game-designer": { file: "game-designer.mdc", module: "bmgd" },
  "game-dev": { file: "game-dev.mdc", module: "bmgd" },
  "game-scrum-master": { file: "game-scrum-master.mdc", module: "bmgd" },
};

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

export function parseAgentPersona(agentId: string): AgentPersona | null {
  const info = AGENT_FILE_MAP[agentId];
  if (!info) return null;

  const filePath = path.join(
    BMAD_RULES_ROOT,
    info.module,
    "agents",
    info.file
  );

  try {
    const content = fs.readFileSync(filePath, "utf-8");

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
    };

    const menuMatch = content.match(/<menu>([\s\S]*?)<\/menu>/i);
    if (menuMatch) {
      const items = menuMatch[1].matchAll(
        /<item\s+cmd="([^"]*)"[^>]*>([^<]*)<\/item>/gi
      );
      for (const m of items) {
        persona.menuItems.push(`${m[1]} - ${m[2]}`);
      }
    }

    return persona;
  } catch {
    return null;
  }
}

export function parseModuleConfig(module: string): BmadModuleConfig {
  const configPath = path.join(BMAD_CONFIG_ROOT, module, "config.yaml");
  const defaults: BmadModuleConfig = {
    userName: "User",
    communicationLanguage: "pt-br",
    documentOutputLanguage: "pt-br",
    projectName: "AITeam",
  };

  try {
    const content = fs.readFileSync(configPath, "utf-8");
    const get = (key: string) => {
      const match = content.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
      return match?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? "";
    };

    return {
      userName: get("user_name") || defaults.userName,
      communicationLanguage:
        get("communication_language") || defaults.communicationLanguage,
      documentOutputLanguage:
        get("document_output_language") || defaults.documentOutputLanguage,
      projectName: get("project_name") || defaults.projectName,
    };
  } catch {
    return defaults;
  }
}

export function getAgentMdcContent(agentId: string): string | null {
  const info = AGENT_FILE_MAP[agentId];
  if (!info) return null;

  const filePath = path.join(BMAD_RULES_ROOT, info.module, "agents", info.file);

  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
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
