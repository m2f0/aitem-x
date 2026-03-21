import { NextRequest, NextResponse } from "next/server";
import { spawn, type ChildProcess } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import os from "os";
import { discoverBmad } from "@/lib/bmad/discovery";
import { loadConfig } from "@/lib/aiteam-config";
import {
  parseAgentPersona,
  getAgentMdcContent,
} from "@/lib/bmad/parse-persona";
import { readSession, writeSession, clearSession } from "@/lib/bmad/parse-session";
import { parseAgentManifest } from "@/lib/bmad/parse-agents";
import {
  getChatId,
  setChatId,
  clearChatId,
} from "@/lib/bmad/chat-sessions";
import { buildContext, buildTextBlock } from "@/lib/memory/inject";
import type { ConversationMessage } from "@/lib/memory/types";
import { MODEL_OPTIONS, BRIDGE_MODEL_ID, isAcpModel, getAcpModelSlug } from "@/lib/model-config";
import { acpManager } from "@/lib/acp-manager";

const WORKSPACE = process.cwd();

const VALID_MODEL_IDS = new Set(MODEL_OPTIONS.map((o) => o.id));
const MAX_COMMAND_LENGTH = 32_000;

function validateAgentId(id: unknown): id is string {
  return typeof id === "string" && /^[\w\-]+$/.test(id) && id.length <= 64;
}

function validateModelId(id: unknown): boolean {
  if (id === undefined || id === null || id === "") return true;
  if (typeof id !== "string") return false;
  if ((VALID_MODEL_IDS as Set<string>).has(id)) return true;
  return isAcpModel(id);
}

let _cursorAgent: { node: string; index: string } | null = null;

function getCursorAgent(): { node: string; index: string } {
  if (_cursorAgent) return _cursorAgent;
  const discovery = discoverBmad(loadConfig().bmadRoot);
  _cursorAgent = {
    node: discovery.cursorCliPath,
    index: discovery.cursorCliIndexPath,
  };
  return _cursorAgent;
}

function getAgentEnv() {
  const compileCache =
    process.platform === "win32"
      ? path.join(process.env.LOCALAPPDATA ?? "", "cursor-compile-cache")
      : path.join(os.homedir(), ".cursor-compile-cache");

  return {
    ...process.env,
    NODE_COMPILE_CACHE: compileCache,
    CURSOR_INVOKED_AS: "agent.cmd",
  };
}

function checkChatsDirectoryPermissions(): { ok: boolean; fixCommand?: string } {
  try {
    const wsHash = crypto.createHash("md5").update(WORKSPACE).digest("hex");
    const chatsDir = path.join(os.homedir(), ".cursor", "chats", wsHash);

    if (!fs.existsSync(chatsDir)) return { ok: true };

    fs.accessSync(chatsDir, fs.constants.W_OK);
    return { ok: true };
  } catch {
    const wsHash = crypto.createHash("md5").update(WORKSPACE).digest("hex");
    const chatsDir = path.join(os.homedir(), ".cursor", "chats", wsHash);
    const user = os.userInfo().username;
    return {
      ok: false,
      fixCommand: `sudo chown -R ${user}:staff ${chatsDir}`,
    };
  }
}

function handleWorkflowCommand(
  cmd: string,
  agentId: string
): string | null {
  const isExit =
    cmd === "exit" ||
    cmd === "5" ||
    cmd.includes("*exit") ||
    cmd.includes("exit party") ||
    cmd.includes("sair do party") ||
    cmd.includes("desativar party") ||
    cmd.includes("encerrar party") ||
    cmd.includes("desativar o party") ||
    cmd.includes("encerrar o party") ||
    cmd.includes("sair party") ||
    (cmd.includes("party") && (cmd.includes("exit") || cmd.includes("sair") || cmd.includes("desativ") || cmd.includes("encerr") || cmd.includes("end") || cmd.includes("stop") || cmd.includes("off")));
  if (isExit) {
    clearSession();
    return "session-cleared";
  }

  const isPartyMode =
    cmd === "party-mode" ||
    cmd === "party mode" ||
    cmd === "4" ||
    (cmd.includes("party") && cmd.includes("mode")) ||
    cmd.includes("party-mode") ||
    (cmd.includes("ativ") && cmd.includes("party"));

  if (isPartyMode) {
    const allAgents = parseAgentManifest();
    const participants = allAgents.map((a) => a.name);
    writeSession({
      activeWorkflow: "party-mode",
      workflowLabel: "Party Mode",
      participants,
      location: "conference",
      startedAt: new Date().toISOString(),
      startedBy: agentId,
    });
    return "party-mode-activated";
  }

  return null;
}

function spawnAgentProcess(args: string[]): ChildProcess {
  return spawn(getCursorAgent().node, [getCursorAgent().index, ...args], {
    timeout: 300_000,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    env: getAgentEnv(),
  });
}

async function createChatSession(): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawnAgentProcess(["create-chat"]);
    let stdout = "";
    proc.stdout!.on("data", (d: Buffer) => { stdout += d.toString(); });
    proc.on("error", (err) => reject(new Error(`create-chat error: ${err.message}`)));
    proc.on("close", (code) => {
      if (code !== 0) return reject(new Error(`create-chat exited ${code}`));
      const id = stdout.trim();
      if (!id) return reject(new Error("empty chatId"));
      resolve(id);
    });
  });
}

function sseEvent(data: Record<string, unknown>): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

function streamViaAcp(
  agentId: string,
  agentName: string,
  systemPrompt: string,
  userMessage: string,
  sideEffect: string | null,
  acpModelSlug?: string,
): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      function safeEnqueue(data: Uint8Array): boolean {
        try { controller.enqueue(data); return true; } catch { return false; }
      }

      try {
        const client = await acpManager.getClient();
        const sessionId = await acpManager.getOrCreateSession(agentId, WORKSPACE, acpModelSlug);

        const modelLabel = acpModelSlug ?? "Auto";
        safeEnqueue(encoder.encode(sseEvent({
          type: "status",
          text: `Modelo: Cursor ACP (${modelLabel})`,
        })));

        let fullText = "";
        let promptDone = false;

        client.onNotification((method, params) => {
          if (method !== "session/update" || promptDone) return;

          const update = (params as { update?: {
            sessionUpdate?: string;
            content?: { text?: string };
            text?: string;
          } })?.update;

          if (!update) return;

          if (update.sessionUpdate === "agent_message_chunk" && update.content?.text) {
            fullText += update.content.text;
            safeEnqueue(encoder.encode(sseEvent({ type: "chunk", text: update.content.text })));
          } else if (update.sessionUpdate === "agent_message" && update.content?.text) {
            if (!fullText) {
              fullText = update.content.text;
              safeEnqueue(encoder.encode(sseEvent({ type: "chunk", text: update.content.text })));
            }
          }
        });

        const fullPrompt = systemPrompt
          ? `${systemPrompt}\n\n---\nUser message:\n${userMessage}`
          : userMessage;

        const result = await client.sendPrompt(sessionId, fullPrompt);
        promptDone = true;

        safeEnqueue(encoder.encode(sseEvent({
          type: "done",
          agentName,
          fullText,
          timestamp: new Date().toISOString(),
          tokensIn: 0,
          tokensOut: 0,
          stopReason: result.stopReason,
          ...(sideEffect && { sideEffect }),
        })));

      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        acpManager.clearSession(agentId);

        if (msg.includes("process exited") || msg.includes("not writable")) {
          safeEnqueue(encoder.encode(sseEvent({
            type: "error",
            text: "Cursor ACP process failed. Verifique se o Cursor Agent CLI está instalado e autenticado (execute: agent login).",
          })));
        } else {
          safeEnqueue(encoder.encode(sseEvent({ type: "error", text: `ACP error: ${msg}` })));
        }
      }

      try { controller.close(); } catch { /* ignore */ }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

function buildSessionContextBlock(): string {
  const session = readSession();
  if (!session.activeWorkflow || session.participants.length === 0) return "";

  const manifest = parseAgentManifest();
  const nameToDisplay = new Map(manifest.map((a) => [a.name, a.displayName]));
  const participantNames = session.participants
    .map((id) => nameToDisplay.get(id) ?? id)
    .join(", ");

  return [
    "---",
    "SESSION CONTEXT (current state - you must use this):",
    `Party mode is ACTIVE. Workflow: ${session.workflowLabel || session.activeWorkflow}.`,
    `All ${session.participants.length} agents are in the ${session.location} room: ${participantNames}.`,
    "When the user asks who is in the room, list all these agents. They are present and available.",
    "---",
  ].join("\n");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { agentId, command, action, modelId, internalCommand, recovering, recoverySnapshot } = body as {
      agentId: string;
      command?: string;
      action?: string;
      modelId?: string;
      internalCommand?: boolean;
      recovering?: boolean;
      recoverySnapshot?: ConversationMessage[];
    };

    if (!validateAgentId(agentId)) {
      return NextResponse.json({ error: "Invalid agentId" }, { status: 400 });
    }

    if (!validateModelId(modelId)) {
      return NextResponse.json({ error: "Invalid modelId" }, { status: 400 });
    }

    if (action === "clear-session") {
      clearChatId(agentId);
      return NextResponse.json({ ok: true, agentId, cleared: true });
    }

    if (!command) {
      return NextResponse.json({ error: "command is required" }, { status: 400 });
    }

    if (typeof command !== "string" || command.length > MAX_COMMAND_LENGTH) {
      return NextResponse.json({ error: "command too long" }, { status: 400 });
    }

    const persona = parseAgentPersona(agentId);
    if (!persona) {
      return NextResponse.json({
        agentId,
        response: `Agente "${agentId}" não encontrado.`,
        agentName: agentId,
        timestamp: new Date().toISOString(),
        mode: "error",
      });
    }

    // Internal command — only accepted from localhost (127.0.0.1 / ::1).
    // Convention: __internal:{type}__ — strip both delimiters before dispatch.
    const forwardedFor = req.headers.get("x-forwarded-for");
    const remoteAddr = req.headers.get("x-real-ip") ?? "";
    const isLocalhost = !forwardedFor && (remoteAddr === "" || remoteAddr === "127.0.0.1" || remoteAddr === "::1");
    if (internalCommand && !isLocalhost) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (internalCommand && typeof command === "string" && command.startsWith("__internal:")) {
      const internalType = command.replace(/^__internal:|__$/g, "");

      if (internalType === "handoff-summary") {
        const existingChatId = getChatId(agentId);
        if (!existingChatId) return NextResponse.json({ summary: null });

        return new Promise<Response>((resolve) => {
          const { node, index } = getCursorAgent();
          const args = [
            index,
            "prompt",
            "--resume", existingChatId,
            "--output-format", "json",
            "--trust",
            "--workspace", WORKSPACE,
            "Summarize this session in 3 concise bullet points for memory handoff. Reply with only the bullet points.",
          ];

          let output = "";
          const proc = spawn(node, args, { env: getAgentEnv() });
          proc.stdout!.on("data", (d: Buffer) => { output += d.toString(); });
          proc.on("close", () => {
            try {
              const parsed = JSON.parse(output);
              resolve(NextResponse.json({ summary: parsed.result ?? output.trim() }));
            } catch {
              resolve(NextResponse.json({ summary: output.trim() }));
            }
          });
          proc.on("error", () => resolve(NextResponse.json({ summary: null })));
        });
      }

      return NextResponse.json({ summary: null });
    }

    const normalizedCmd = command.trim().toLowerCase().replace(/^\*/, "");
    const sideEffect = handleWorkflowCommand(normalizedCmd, agentId);

    if (sideEffect === "party-mode-activated") {
      const allAgents = parseAgentManifest();
      return NextResponse.json({
        agentId,
        response: `Party mode ativado! ${allAgents.length} agentes na sala de conferência.`,
        agentName: persona.name,
        timestamp: new Date().toISOString(),
        sideEffect: "party-mode-activated",
      });
    }
    if (sideEffect === "session-cleared") {
      return NextResponse.json({
        agentId,
        response: "Party mode encerrado. Os agentes retornaram às suas posições.",
        agentName: persona.name,
        timestamp: new Date().toISOString(),
        sideEffect: "session-cleared",
      });
    }

    const useAcp = modelId ? isAcpModel(modelId) : false;

    if (useAcp && modelId) {
      const mdcContent = getAgentMdcContent(agentId);
      const injectCtx = await buildContext(agentId, command, { recovering, recoverySnapshot });
      const memory = buildTextBlock(injectCtx);
      const sessionContext = buildSessionContextBlock();

      const systemParts: string[] = [];
      if (mdcContent) systemParts.push(mdcContent);
      if (memory) systemParts.push(memory);
      if (sessionContext) systemParts.push(sessionContext);
      const systemPrompt = systemParts.join("\n\n");

      const acpModelSlug = getAcpModelSlug(modelId);
      return streamViaAcp(agentId, persona.name, systemPrompt, command, sideEffect, acpModelSlug);
    }

    const permCheck = checkChatsDirectoryPermissions();
    if (!permCheck.ok) {
      return NextResponse.json({
        agentId,
        response: `Erro de permissão: o diretório de chats do Cursor está com dono root (provavelmente causado por uso anterior com sudo).\n\nPara corrigir, execute no terminal:\n\`\`\`\n${permCheck.fixCommand}\n\`\`\``,
        agentName: persona.name,
        timestamp: new Date().toISOString(),
        mode: "error",
      });
    }

    let chatId = getChatId(agentId);
    let messageToSend: string;

    try {
      const sessionContext = buildSessionContextBlock();

      if (!chatId) {
        chatId = await createChatSession();
        setChatId(agentId, chatId);

        const mdcContent = getAgentMdcContent(agentId);
        const injectCtx = await buildContext(agentId, command, { recovering, recoverySnapshot });
        const memory = buildTextBlock(injectCtx);

        const parts: string[] = [];
        if (mdcContent) parts.push(mdcContent);
        if (memory) parts.push(memory);
        if (sessionContext) parts.push(sessionContext);
        parts.push(`---\nUser message:\n${command}`);

        messageToSend = parts.join("\n\n");
      } else {
        messageToSend = sessionContext
          ? `${sessionContext}\n\nUser message:\n${command}`
          : command;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Session error";
      return NextResponse.json({
        agentId,
        response: `Erro ao criar sessão: ${msg}`,
        agentName: persona.name,
        timestamp: new Date().toISOString(),
        mode: "error",
      });
    }

    const cliArgs = [
      "--print",
      "--output-format", "stream-json",
      "--stream-partial-output",
      "--trust",
      "--workspace", WORKSPACE,
      "--resume", chatId,
      ...(modelId && modelId.trim() ? ["--model", modelId.trim()] : []),
      "--",
      messageToSend,
    ];

    const encoder = new TextEncoder();
    let cliProc: ChildProcess | null = null;
    const stream = new ReadableStream({
      start(controller) {
        const proc = spawnAgentProcess(cliArgs);
        cliProc = proc;
        let fullText = "";
        let lineBuffer = "";
        let totalTokensIn = 0;
        let totalTokensOut = 0;

        function safeEnqueue(data: Uint8Array): boolean {
          try {
            controller.enqueue(data);
            return true;
          } catch {
            return false;
          }
        }

        function processLine(line: string) {
          if (!line.trim()) return;
          try {
            const event = JSON.parse(line);

            if (event.type === "thinking" && event.subtype === "delta") {
              safeEnqueue(encoder.encode(sseEvent({ type: "thinking", text: event.text })));
            } else if (event.type === "assistant" && event.message?.content?.[0]?.text) {
              const text = event.message.content[0].text;
              fullText += text;
              if (event.message?.usage) {
                totalTokensIn += event.message.usage.input_tokens ?? 0;
                totalTokensOut += event.message.usage.output_tokens ?? 0;
              }
              safeEnqueue(encoder.encode(sseEvent({ type: "chunk", text })));
            } else if (event.type === "result") {
              const resultText = event.result ?? fullText;
              if (event.usage) {
                totalTokensIn += event.usage.input_tokens ?? 0;
                totalTokensOut += event.usage.output_tokens ?? 0;
              }
              safeEnqueue(encoder.encode(sseEvent({
                type: "done",
                agentName: persona!.name,
                fullText: resultText,
                timestamp: new Date().toISOString(),
                tokensIn: totalTokensIn,
                tokensOut: totalTokensOut,
                ...(sideEffect && { sideEffect }),
              })));
            } else if (event.type === "system" && event.subtype === "init") {
              safeEnqueue(encoder.encode(sseEvent({
                type: "status",
                text: `Modelo: ${event.model ?? "unknown"}`,
              })));
            }
          } catch { /* skip non-JSON lines */ }
        }

        proc.stdout!.on("data", (chunk: Buffer) => {
          lineBuffer += chunk.toString();
          const lines = lineBuffer.split("\n");
          lineBuffer = lines.pop() ?? "";
          for (const line of lines) processLine(line);
        });

        let stderrBuffer = "";
        proc.stderr!.on("data", (chunk: Buffer) => {
          stderrBuffer += chunk.toString();
          safeEnqueue(encoder.encode(sseEvent({ type: "log", text: chunk.toString() })));
        });

        proc.on("error", (err) => {
          if (safeEnqueue(encoder.encode(sseEvent({
            type: "error",
            text: `CLI error: ${err.message}`,
          })))) {
            try { controller.close(); } catch { /* ignore */ }
          }
        });

        proc.on("close", (code, signal) => {
          if (lineBuffer.trim()) processLine(lineBuffer);

          if (signal || (code !== null && code !== 0)) {
            const isTimeout = !!signal;
            if (!isTimeout) clearChatId(agentId);

            let errorText: string;
            if (isTimeout) {
              errorText = "O agente demorou demais para responder.";
            } else if (stderrBuffer.includes("EACCES")) {
              const pCheck = checkChatsDirectoryPermissions();
              errorText = pCheck.fixCommand
                ? `Erro de permissão. Execute: ${pCheck.fixCommand}`
                : "Erro de permissão no diretório de chats do Cursor.";
            } else {
              errorText = `CLI exited with code ${code}`;
            }

            safeEnqueue(encoder.encode(sseEvent({ type: "error", text: errorText })));
          }
          try { controller.close(); } catch { /* Controller already closed (client disconnected) */ }
        });
      },
      cancel() {
        if (cliProc && !cliProc.killed) {
          cliProc.kill("SIGTERM");
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    console.error("[/api/agents/command] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
