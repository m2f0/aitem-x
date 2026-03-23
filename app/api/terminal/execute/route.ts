import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import os from "os";

const MAX_COMMAND_LENGTH = 4096;

function isLocalhost(req: NextRequest): boolean {
  const fwd = req.headers.get("x-forwarded-for") || "";
  const real = req.headers.get("x-real-ip") || "";
  if (fwd && !/^(127\.|::1|localhost)/.test(fwd.split(",")[0].trim())) return false;
  if (real && !/^(127\.|::1|localhost)/.test(real)) return false;
  return true;
}

function getShell(): { shell: string; args: string[] } {
  const platform = os.platform();
  if (platform === "win32") {
    return { shell: process.env.COMSPEC || "cmd.exe", args: ["/c"] };
  }
  if (platform === "darwin") {
    return { shell: "/bin/zsh", args: ["-c"] };
  }
  return { shell: "/bin/bash", args: ["-c"] };
}

export async function POST(req: NextRequest) {
  if (!isLocalhost(req)) {
    return NextResponse.json({ error: "Forbidden: localhost only" }, { status: 403 });
  }

  let body: { command?: string; cwd?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { command, cwd } = body;

  if (!command || typeof command !== "string") {
    return NextResponse.json({ error: "Missing command" }, { status: 400 });
  }
  if (command.length > MAX_COMMAND_LENGTH) {
    return NextResponse.json({ error: `Command exceeds ${MAX_COMMAND_LENGTH} chars` }, { status: 400 });
  }

  const workDir = cwd && typeof cwd === "string" ? cwd : process.cwd();
  const { shell, args } = getShell();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const sse = (data: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      const proc = spawn(shell, [...args, command], {
        cwd: workDir,
        env: { ...process.env },
        stdio: ["ignore", "pipe", "pipe"],
      });

      proc.stdout.on("data", (chunk: Buffer) => {
        sse({ type: "stdout", data: chunk.toString() });
      });

      proc.stderr.on("data", (chunk: Buffer) => {
        sse({ type: "stderr", data: chunk.toString() });
      });

      proc.on("error", (err) => {
        sse({ type: "error", data: err.message });
        controller.close();
      });

      proc.on("close", (code) => {
        sse({ type: "exit", code: code ?? 1 });
        controller.close();
      });

      req.signal.addEventListener("abort", () => {
        proc.kill("SIGTERM");
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
