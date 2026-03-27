import { Router } from "express";
import { spawn } from "child_process";
import os from "os";

const MAX_COMMAND_LENGTH = 4096;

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

export const terminalRouter = Router();

terminalRouter.post("/execute", (req, res) => {
  const { command, cwd } = req.body;

  if (!command || typeof command !== "string") {
    return res.status(400).json({ error: "Missing command" });
  }
  if (command.length > MAX_COMMAND_LENGTH) {
    return res.status(400).json({ error: `Command exceeds ${MAX_COMMAND_LENGTH} chars` });
  }

  const workDir = cwd && typeof cwd === "string" ? cwd : process.cwd();
  const { shell, args } = getShell();

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const sse = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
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
    res.end();
  });

  proc.on("close", (code) => {
    sse({ type: "exit", code: code ?? 1 });
    res.end();
  });

  req.on("close", () => {
    proc.kill("SIGTERM");
  });
});
