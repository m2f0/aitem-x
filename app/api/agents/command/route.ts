import { NextRequest, NextResponse } from "next/server";
import { spawn, type ChildProcess } from "child_process";
import path from "path";
import fs from "fs";
import {
  parseAgentPersona,
  getAgentMdcContent,
} from "@/lib/bmad/parse-persona";
import { writeSession, clearSession } from "@/lib/bmad/parse-session";
import { parseAgentManifest } from "@/lib/bmad/parse-agents";
import {
  getChatId,
  setChatId,
  clearChatId,
} from "@/lib/bmad/chat-sessions";
import { loadMemoryBank } from "@/lib/bmad/memory-bank";

const WORKSPACE = process.cwd();

function resolveCursorAgent(): { node: string; index: string } {
  const base = path.join(process.env.LOCALAPPDATA ?? "", "cursor-agent");
  const versionsDir = path.join(base, "versions");

  try {
    const dirs = fs
      .readdirSync(versionsDir)
      .filter((d) => /^\d{4}\.\d{1,2}\.\d{1,2}-[a-f0-9]+$/.test(d))
      .sort((a, b) => {
        const toNum = (s: string) => {
          const parts = s.split("-")[0].split(".");
          return parseInt(parts[0] + parts[1].padStart(2, "0") + parts[2].padStart(2, "0"));
        };
        return toNum(b) - toNum(a);
      });

    if (dirs.length > 0) {
      const latest = dirs[0];
      return {
        node: path.join(versionsDir, latest, "node.exe"),
        index: path.join(versionsDir, latest, "index.js"),
      };
    }
  } catch { /* fall through */ }

  return {
    node: path.join(base, "node.exe"),
    index: path.join(base, "index.js"),
  };
}

const CURSOR_AGENT = resolveCursorAgent();

function getAgentEnv() {
  return {
    ...process.env,
    NODE_COMPILE_CACHE: path.join(process.env.LOCALAPPDATA ?? "", "cursor-compile-cache"),
    CURSOR_INVOKED_AS: "agent.cmd",
  };
}

function handleWorkflowCommand(
  cmd: string,
  agentId: string
): string | null {
  const isPartyMode =
    cmd === "party-mode" ||
    cmd === "party mode" ||
    cmd === "4" ||
    (cmd.includes("party") && cmd.includes("mode")) ||
    cmd.includes("party-mode");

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

  const isExit = cmd === "exit" || cmd === "5" || cmd.includes("*exit");
  if (isExit) {
    clearSession();
    return "session-cleared";
  }

  return null;
}

function spawnAgentProcess(args: string[]): ChildProcess {
  return spawn(CURSOR_AGENT.node, [CURSOR_AGENT.index, ...args], {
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { agentId, command, action } = body as {
      agentId: string;
      command?: string;
      action?: string;
    };

    if (!agentId) {
      return NextResponse.json({ error: "agentId is required" }, { status: 400 });
    }

    if (action === "clear-session") {
      clearChatId(agentId);
      return NextResponse.json({ ok: true, agentId, cleared: true });
    }

    if (!command) {
      return NextResponse.json({ error: "command is required" }, { status: 400 });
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

    const normalizedCmd = command.trim().toLowerCase().replace(/^\*/, "");
    const sideEffect = handleWorkflowCommand(normalizedCmd, agentId);

    let chatId = getChatId(agentId);
    let messageToSend: string;

    try {
      if (!chatId) {
        chatId = await createChatSession();
        setChatId(agentId, chatId);

        const mdcContent = getAgentMdcContent(agentId);
        const memory = loadMemoryBank(agentId);

        const parts: string[] = [];
        if (mdcContent) parts.push(mdcContent);
        if (memory) parts.push(`---\nMemory Bank (persistent knowledge):\n${memory}`);
        parts.push(`---\nUser message:\n${command}`);

        messageToSend = parts.join("\n\n");
      } else {
        messageToSend = command;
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
                agentName: persona.name,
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

        proc.stderr!.on("data", (chunk: Buffer) => {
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
            safeEnqueue(encoder.encode(sseEvent({
              type: "error",
              text: isTimeout
                ? "O agente demorou demais para responder."
                : `CLI exited with code ${code}`,
            })));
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
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: `Failed to process command: ${errorMessage}` },
      { status: 500 }
    );
  }
}
