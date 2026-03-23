// lib/memory/inject.ts
import fs from "fs";
import path from "path";
import type { InjectContext, ConversationMessage } from "./types";
import { readCategory } from "./vault";
import { search } from "./search";
import { recover } from "./session";

const TOKEN_BUDGET = 2000;

export function memoryDir(): string {
  return process.env.MEMORY_DIR_OVERRIDE ?? path.resolve(process.cwd(), ".memory");
}

function projectPath(): string {
  return path.join(memoryDir(), "_project.md");
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

interface BuildOptions {
  recovering?: boolean;
  recoverySnapshot?: ConversationMessage[];
}

export async function buildContext(
  agentId: string,
  command: string,
  options: BuildOptions = {}
): Promise<InjectContext> {
  // 1. Projeto global
  const projectContext = fs.existsSync(projectPath())
    ? fs.readFileSync(projectPath(), "utf-8")
    : "";

  // 2. Último handoff
  const handoffs = await readCategory(agentId, "handoffs");
  const handoff = handoffs[0]?.content;

  // 3. Decisões relevantes por BM25
  const decisions = await search(command, { agentId, category: "decisions", limit: 3 });

  // 4. Lições relevantes por BM25
  const lessons = await search(command, { agentId, category: "lessons", limit: 2 });

  // 5. Tarefas abertas
  const taskEntries = await readCategory(agentId, "tasks");
  const tasks = taskEntries
    .flatMap((e) => e.content.split("\n"))
    .filter((line) => line.includes("[ ]"))
    .map((line) => line.trim());

  // 5b. Recover checkpoint para determinar recovering/recoverySnapshot
  const checkpoint = await recover(agentId);
  const recovering = options?.recovering ?? !!checkpoint;
  const recoverySnapshot = options?.recoverySnapshot ?? checkpoint?.messages;

  // 6. Estimar tokens e cortar se necessário
  let tokenEstimate = estimateTokens(projectContext);
  let finalDecisions = decisions;
  let finalLessons = lessons;
  let finalHandoff: string | undefined = handoff;

  // Corte na ordem: lessons → decisions → handoff (handoff é o mais valioso)
  tokenEstimate += lessons.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  tokenEstimate += decisions.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  if (handoff) tokenEstimate += estimateTokens(handoff);
  tokenEstimate += tasks.reduce((s, t) => s + estimateTokens(t), 0);

  if (tokenEstimate > TOKEN_BUDGET) {
    finalLessons = [];
    tokenEstimate -= lessons.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  }
  if (tokenEstimate > TOKEN_BUDGET) {
    finalDecisions = [];
    tokenEstimate -= decisions.reduce((s, r) => s + estimateTokens(r.snippet), 0);
  }
  if (tokenEstimate > TOKEN_BUDGET) {
    finalHandoff = undefined;
  }

  return {
    projectContext,
    handoff: finalHandoff,
    decisions: finalDecisions,
    lessons: finalLessons,
    tasks,
    tokenEstimate,
    recovering,
    recoverySnapshot,
  };
}

export function buildTextBlock(ctx: InjectContext): string {
  const lines: string[] = ["\n\n## MEMORY CONTEXT"];

  lines.push(`\nProject:\n${ctx.projectContext.trim()}`);

  if (ctx.handoff) {
    lines.push(`\nLast Session:\n${ctx.handoff.trim()}`);
  }

  if (ctx.decisions.length > 0) {
    lines.push("\nRelevant Decisions:");
    ctx.decisions.forEach((r) => lines.push(`- ${r.snippet}`));
  }

  if (ctx.lessons.length > 0) {
    lines.push("\nRelevant Lessons:");
    ctx.lessons.forEach((r) => lines.push(`- ${r.snippet}`));
  }

  if (ctx.tasks.length > 0) {
    lines.push("\nOpen Tasks:");
    ctx.tasks.forEach((t) => lines.push(t));
  }

  if (ctx.recovering && ctx.recoverySnapshot) {
    const recent = ctx.recoverySnapshot
      .slice(-3)
      .map((m) => `[${m.role}]: ${m.text.slice(0, 100)}`)
      .join("\n");
    lines.push(`\nRecovering previous session:\n${recent}`);
  }

  lines.push("\n---\n");
  return lines.join("\n");
}

/**
 * Build instructions telling agents HOW and WHERE to persist memories.
 * Agents have file-system access (Cursor CLI --trust / ACP auto-approve),
 * so they can write directly to .memory/ files.
 */
export function buildMemoryInstructions(agentId: string): string {
  const dir = memoryDir();
  const agentVaultDir = path.join(dir, agentId);
  const projFile = path.join(dir, "_project.md");

  return [
    "## MEMORY SYSTEM — How to Save Memories",
    "",
    "You have REAL access to the file system. When asked to save, learn, or remember something,",
    "you MUST actually write to files. Do NOT just say you will — DO it using file write/edit tools.",
    "",
    "### Shared Project Memory (all agents read this)",
    `File: ${projFile}`,
    "Format: Markdown with sections ## Stack & Architecture, ## Decisões Técnicas, ## Preferências do Usuário, ## Notas Importantes",
    "Use this for project-wide context: tech stack, architecture decisions, user preferences, conventions.",
    "",
    "### Your Personal Vault (per-agent, per-category)",
    `Directory: ${agentVaultDir}/`,
    "Categories (one .md file each): decisions.md, lessons.md, tasks.md, projects.md, handoffs.md",
    "Entry format:",
    "```",
    "<!-- id:TIMESTAMP -->",
    "## YYYY-MM-DDTHH:MM · #tag1 #tag2",
    "",
    "Content here.",
    "",
    "---",
    "```",
    "Create the directory and file if they don't exist.",
    "Prepend new entries at the top of the file (newest first).",
    "",
    "### When to Save",
    "- User explicitly asks to save/learn/remember → ALWAYS write to files",
    "- Important decision made → write to decisions.md",
    "- Lesson learned from an error or analysis → write to lessons.md",
    "- Session ending → write a handoff summary to handoffs.md",
    "- Project analysis completed → update _project.md with findings",
    "",
    "CRITICAL: Actually use your file write tools. The user WILL check if files were written.",
    "---",
  ].join("\n");
}

/**
 * Build a block that tells agents what the HOST project is and what to focus on.
 * When AITeam-X is installed inside another project, agents must analyze the
 * host project's code, not the AITeam-X dashboard infrastructure.
 */
export function buildProjectScopeBlock(projectName: string, workspace: string): string {
  const isOwnProject = !projectName || projectName === "AITEAM-X" || projectName === "aiteam-x";

  if (isOwnProject) return "";

  return [
    "## PROJECT SCOPE — IMPORTANT",
    "",
    `The project you are working on is "${projectName}", located at: ${workspace}`,
    "",
    "AITeam-X is the DASHBOARD/TOOL you are running inside. It is NOT the project.",
    "When the user asks to analyze, review, or work on 'the project' or 'our project',",
    "they mean the HOST project — NOT the AITeam-X dashboard code.",
    "",
    "### Directories to IGNORE (AITeam-X infrastructure):",
    "- app/ (Next.js pages/routes for the dashboard UI)",
    "- components/ (React components for the dashboard)",
    "- lib/ (AITeam-X backend libraries)",
    "- scripts/ (AITeam-X CLI and setup scripts)",
    "- .memory/ (AITeam-X memory system storage)",
    "- docs/ that are about AITeam-X itself (architecture.md, user-guide.md, etc.)",
    "",
    "### Directories to FOCUS ON (the host project):",
    "- src/ (if present — main source code)",
    "- Any directories NOT listed above",
    "- The host project's own config files (not aiteam.config.json, not next.config.ts from AITeam-X)",
    "- bmad/ and .cursor/rules/bmad/ (BMAD agent definitions — these ARE relevant)",
    "",
    "When analyzing the project, start by understanding the host project's structure,",
    "its package.json dependencies (ignoring AITeam-X deps like next, react, three),",
    "and its own source code.",
    "---",
  ].join("\n");
}
