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

  return [
    "## MEMORY: When asked to save/learn/remember, WRITE to files (don't just say you will).",
    `Shared: ${path.join(dir, "_project.md")} | Personal: ${path.join(dir, agentId)}/{decisions,lessons,tasks,handoffs}.md`,
    "---",
  ].join("\n");
}

/**
 * Build a block that tells agents what the HOST project is and what to focus on.
 * When AITeam-X is installed inside another project, agents must analyze the
 * host project's code, not the AITeam-X dashboard infrastructure.
 */
export function buildProjectScopeBlock(projectName: string, workspace: string): string {
  const lower = (projectName || "").toLowerCase();
  const isOwnProject = !projectName || lower === "4aiteam-x" || lower === "aiteam-x" || lower === "aiteam" || lower === "ai-team";

  if (isOwnProject) return "";

  return [
    `## SCOPE: Project is "${projectName}" at ${workspace}. AITeam-X is just the dashboard tool.`,
    "When user says 'the project', analyze the HOST project code, NOT app/, components/, lib/, scripts/ (AITeam-X infra).",
    "Focus on src/, bmad/, and other host project directories.",
    "---",
  ].join("\n");
}
